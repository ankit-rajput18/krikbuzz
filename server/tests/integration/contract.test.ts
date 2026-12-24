import request from 'supertest';
import WebSocket from 'ws';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { config } from '../../src/config.js';
import { createTestHarness, type TestHarness } from '../helpers/testServer.js';

describe('Krikbuzz Live contract tests', () => {
  let harness: TestHarness;
  let fanToken = '';
  let adminToken = '';

  beforeAll(async () => {
    harness = await createTestHarness();
  });

  afterAll(async () => {
    await harness.close();
  });

  it('GET /api/health returns { status: "ok" }', async () => {
    const res = await request(harness.baseUrl).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('allows the Vercel production origin on auth preflight requests', async () => {
    const origin = 'https://krikbuzzz-alpha.vercel.app';
    const res = await request(harness.baseUrl)
      .options('/api/auth/login')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(origin);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    expect(res.headers['access-control-allow-headers']).toContain('authorization');
    expect(res.headers['access-control-allow-headers']).toContain('content-type');
  });

  it('handles signup (always role=fan), login, and admin RBAC', async () => {
    const signupRes = await request(harness.baseUrl)
      .post('/api/auth/signup')
      .send({
        email: 'fan1@test.local',
        password: 'password123',
        name: 'Test Fan',
        role: 'admin', // attempted privilege escalation must be ignored
      });

    expect(signupRes.status).toBe(201);
    expect(signupRes.body.token).toBeTruthy();
    expect(signupRes.body.user.role).toBe('fan');
    fanToken = signupRes.body.token;

    // Fan cannot call admin simulate endpoint
    const forbidden = await request(harness.baseUrl)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({});
    expect(forbidden.status).toBe(403);

    // Unauthenticated cannot simulate
    const unauth = await request(harness.baseUrl)
      .post('/api/matches/demo/simulate')
      .send({});
    expect(unauth.status).toBe(401);

    // Seeded admin login succeeds
    const adminLogin = await request(harness.baseUrl)
      .post('/api/auth/login')
      .send({
        email: config.adminEmail,
        password: config.adminPassword,
      });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.role).toBe('admin');
    adminToken = adminLogin.body.token;
  });

  it('enforces predictions locking, duplicate prevention, scoring, and leaderboard', async () => {
    // Before over 1 starts, predict over 1 as '6-10'
    const p1 = await request(harness.baseUrl)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(p1.status).toBe(201);

    // Duplicate prediction for same over must return 409
    const dup = await request(harness.baseUrl)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '11+' });
    expect(dup.status).toBe(409);

    // Simulate ball 1 of over 1 (2 runs) -> now over 1 is started & locked!
    const b1 = await request(harness.baseUrl)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ outcome: 'TWO' });
    expect(b1.status).toBe(200);
    expect(b1.body.ball.seq).toBe(1);

    // Another user tries to predict over 1 after it started -> 409
    const fan2 = await request(harness.baseUrl)
      .post('/api/auth/signup')
      .send({ email: 'fan2@test.local', password: 'password123', name: 'Fan Two' });
    const latePick = await request(harness.baseUrl)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan2.body.token}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(latePick.status).toBe(409);

    // Bowl remaining 5 legal balls totaling 8 runs (2 + 1 + 1 + 4 + 0 + 0 = 8 -> bucket '6-10' exact = 10 pts)
    for (const outcome of ['SINGLE', 'SINGLE', 'FOUR', 'DOT', 'DOT']) {
      const r = await request(harness.baseUrl)
        .post('/api/matches/demo/simulate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ outcome });
      expect(r.status).toBe(200);
    }

    const lbRes = await request(harness.baseUrl).get('/api/matches/demo/leaderboard');
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.leaderboard[0].totalPoints).toBe(10);
    expect(lbRes.body.leaderboard[0].exactHits).toBe(1);
  });

  it('GET /api/matches/:id/balls?since=<seq> and WS replay missed balls in order', async () => {
    const restReplay = await request(harness.baseUrl).get(
      '/api/matches/demo/balls?since=2',
    );
    expect(restReplay.status).toBe(200);
    expect(restReplay.body.balls.map((b: { seq: number }) => b.seq)).toEqual([3, 4, 5, 6]);

    // Connect WS with since=3 and verify balls 4, 5, 6 arrive in order before live ball 7
    const receivedSeqs: number[] = [];
    const ws = new WebSocket(`${harness.wsUrl}/ws?matchId=demo&since=3`);

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('WS timeout')), 5000);
      ws.on('message', (data) => {
        const msg = JSON.parse(String(data));
        if (msg.type === 'ball') {
          receivedSeqs.push(msg.seq);
          if (msg.seq === 7) {
            clearTimeout(timeout);
            resolve();
          }
        }
        if (msg.type === 'ready') {
          // Trigger live ball 7 after replay finishes
          request(harness.baseUrl)
            .post('/api/matches/demo/simulate')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ outcome: 'SIX' })
            .end(() => {});
        }
      });
      ws.on('error', reject);
    });

    ws.close();
    expect(receivedSeqs).toEqual([4, 5, 6, 7]);
  });

  it('enforces chat AI moderation (422) and rate limit (5 per 10s -> 429)', async () => {
    // Moderation blocks abuse with HTTP 422
    const abused = await request(harness.baseUrl)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'shut up stupid idiot' });
    expect(abused.status).toBe(422);

    // 5 allowed messages
    for (let i = 1; i <= 5; i += 1) {
      const ok = await request(harness.baseUrl)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ text: `Great shot #${i}!` });
      expect(ok.status).toBe(201);
    }

    // 6th message within 10s hits rate limit 429
    const limited = await request(harness.baseUrl)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Too fast message!' });
    expect(limited.status).toBe(429);
  });

  it('POST /api/matches/:id/ask returns grounded stats and refuses out-of-scope questions', async () => {
    const statsRes = await request(harness.baseUrl)
      .post('/api/matches/demo/ask')
      .send({ question: 'Who is the top scorer?' });
    expect(statsRes.status).toBe(200);
    expect(typeof statsRes.body.answer).toBe('string');
    expect(statsRes.body.grounded).toBe(true);

    const refuseRes = await request(harness.baseUrl)
      .post('/api/matches/demo/ask')
      .send({ question: 'What will be the weather forecast tomorrow?' });
    expect(refuseRes.status).toBe(200);
    expect(refuseRes.body.grounded).toBe(false);
    expect(refuseRes.body.refused).toBe(true);
  });
});
