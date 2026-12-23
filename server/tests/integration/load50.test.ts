import request from 'supertest';
import WebSocket from 'ws';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { config } from '../../src/config.js';
import { createTestHarness, type TestHarness } from '../helpers/testServer.js';

describe('50-client realtime fan-out & reconnect replay', () => {
  let harness: TestHarness;
  let adminToken = '';

  beforeAll(async () => {
    harness = await createTestHarness();
    const login = await request(harness.baseUrl)
      .post('/api/auth/login')
      .send({ email: config.adminEmail, password: config.adminPassword });
    adminToken = login.body.token;
  });

  afterAll(async () => {
    await harness.close();
  });

  it('delivers every ball to 50 concurrent WS clients within 1 second', async () => {
    const CLIENT_COUNT = 50;
    const sockets: WebSocket[] = [];
    const receivedByClient: number[][] = Array.from({ length: CLIENT_COUNT }, () => []);
    const readyPromises: Promise<void>[] = [];

    for (let i = 0; i < CLIENT_COUNT; i += 1) {
      const ws = new WebSocket(`${harness.wsUrl}/ws?matchId=demo&since=0`);
      sockets.push(ws);
      readyPromises.push(
        new Promise<void>((resolve, reject) => {
          ws.on('message', (data) => {
            const msg = JSON.parse(String(data));
            if (msg.type === 'ready') resolve();
            if (msg.type === 'ball') receivedByClient[i].push(msg.seq);
          });
          ws.on('error', reject);
        }),
      );
    }

    await Promise.all(readyPromises);

    // Measure live fan-out latency across all 50 clients for 3 consecutive deliveries
    for (let expectedSeq = 1; expectedSeq <= 3; expectedSeq += 1) {
      const startedAt = Date.now();

      const waitAll = sockets.map(
        (ws) =>
          new Promise<number>((resolve, reject) => {
            const timer = setTimeout(
              () => reject(new Error(`Client missed seq ${expectedSeq} within 1s`)),
              1000,
            );
            const listener = (data: WebSocket.RawData) => {
              const msg = JSON.parse(String(data));
              if (msg.type === 'ball' && msg.seq === expectedSeq) {
                clearTimeout(timer);
                ws.off('message', listener);
                resolve(Date.now() - startedAt);
              }
            };
            ws.on('message', listener);
          }),
      );

      await request(harness.baseUrl)
        .post('/api/matches/demo/simulate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ outcome: expectedSeq === 2 ? 'SIX' : 'FOUR' });

      const latencies = await Promise.all(waitAll);
      const maxLatency = Math.max(...latencies);
      expect(maxLatency).toBeLessThan(1000);
    }

    for (const seqs of receivedByClient) {
      expect(seqs).toEqual([1, 2, 3]);
    }

    // Verify reconnect replay: bowl 2 more balls while a client is disconnected,
    // then reconnect with since=3 and assert it gets [4, 5] in order before live [6].
    await request(harness.baseUrl)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ outcome: 'SINGLE' });
    await request(harness.baseUrl)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ outcome: 'WICKET' });

    const replayed: number[] = [];
    const reconnectWs = new WebSocket(`${harness.wsUrl}/ws?matchId=demo&since=3`);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Reconnect replay timeout')), 3000);
      reconnectWs.on('message', (data) => {
        const msg = JSON.parse(String(data));
        if (msg.type === 'ball') {
          replayed.push(msg.seq);
          if (msg.seq === 6) {
            clearTimeout(timer);
            resolve();
          }
        }
        if (msg.type === 'ready') {
          request(harness.baseUrl)
            .post('/api/matches/demo/simulate')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ outcome: 'TWO' })
            .end(() => {});
        }
      });
      reconnectWs.on('error', reject);
    });

    expect(replayed).toEqual([4, 5, 6]);
    reconnectWs.close();
    for (const ws of sockets) ws.close();
  });
});
