import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { getPool } from '../db/pool.js';
import { mapBallRow } from '../db/mappers.js';
import { pubsub } from '../services/pubsubService.js';
import type { RealtimeEvent } from '../types.js';

interface ClientSession {
  ws: WebSocket;
  matchId: string;
  lastSentSeq: number;
  replaying: boolean;
  buffer: RealtimeEvent[];
  alive: boolean;
}

export class MatchWebSocketHub {
  private wss: WebSocketServer | null = null;
  private rooms = new Map<string, Set<ClientSession>>();
  private roomUnsubscribers = new Map<string, () => void>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  attach(server: HttpServer): void {
    this.wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (req, socket, head) => {
      try {
        const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
        if (url.pathname !== '/ws') {
          socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
          socket.destroy();
          return;
        }

        this.wss!.handleUpgrade(req, socket, head, (ws) => {
          this.wss!.emit('connection', ws, req);
        });
      } catch {
        socket.destroy();
      }
    });

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req);
    });

    this.heartbeatTimer = setInterval(() => {
      for (const clients of this.rooms.values()) {
        for (const client of clients) {
          if (!client.alive) {
            client.ws.terminate();
            continue;
          }
          client.alive = false;
          if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.ping();
          }
        }
      }
    }, 30_000);
  }

  private sendJson(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  private async ensureRoomSubscription(matchId: string): Promise<void> {
    if (this.roomUnsubscribers.has(matchId)) return;
    const unsub = await pubsub.subscribe(matchId, (event) => {
      this.broadcastToRoom(matchId, event);
    });
    this.roomUnsubscribers.set(matchId, unsub);
  }

  private broadcastToRoom(matchId: string, event: RealtimeEvent): void {
    const clients = this.rooms.get(matchId);
    if (!clients || clients.size === 0) return;

    const serialized = JSON.stringify(event);

    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (client.replaying) {
        // Buffer live events during DB catch-up so NO ball is lost or sent out of order!
        client.buffer.push(event);
        continue;
      }

      if (event.type === 'ball') {
        if (event.seq <= client.lastSentSeq) continue;
        client.lastSentSeq = event.seq;
      }

      client.ws.send(serialized);
    }
  }

  private async handleConnection(ws: WebSocket, req: IncomingMessage): Promise<void> {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const matchId = (url.searchParams.get('matchId') || 'demo').trim();
    const rawSince = url.searchParams.get('since');
    const sinceSeq = rawSince !== null && rawSince !== '' ? Number.parseInt(rawSince, 10) : 0;

    if (!Number.isFinite(sinceSeq) || sinceSeq < 0) {
      ws.close(1008, 'Invalid since query parameter');
      return;
    }

    // Verify match exists
    try {
      const check = await getPool().query('SELECT id, last_seq FROM matches WHERE id = $1', [
        matchId,
      ]);
      if (!check.rowCount || check.rowCount === 0) {
        this.sendJson(ws, { type: 'error', error: 'Match not found' });
        ws.close(1008, 'Match not found');
        return;
      }
    } catch {
      ws.close(1011, 'Database unavailable');
      return;
    }

    const session: ClientSession = {
      ws,
      matchId,
      lastSentSeq: sinceSeq,
      replaying: true,
      buffer: [],
      alive: true,
    };

    ws.on('pong', () => {
      session.alive = true;
    });

    ws.on('close', () => {
      const room = this.rooms.get(matchId);
      if (room) {
        room.delete(session);
        if (room.size === 0) {
          this.rooms.delete(matchId);
          const unsub = this.roomUnsubscribers.get(matchId);
          if (unsub) {
            unsub();
            this.roomUnsubscribers.delete(matchId);
          }
        }
      }
    });

    ws.on('error', () => {
      ws.close();
    });

    // 1. Register client & subscribe to pub/sub BEFORE querying Postgres for replay
    await this.ensureRoomSubscription(matchId);
    let room = this.rooms.get(matchId);
    if (!room) {
      room = new Set();
      this.rooms.set(matchId, room);
    }
    room.add(session);

    try {
      // 2. Fetch every missed ball strictly after `sinceSeq` in ascending `seq` order
      const replayRes = await getPool().query(
        `SELECT * FROM balls
         WHERE match_id = $1 AND seq > $2
         ORDER BY seq ASC`,
        [matchId, sinceSeq],
      );
      const missedBalls = replayRes.rows.map(mapBallRow);

      // 3. Emit replay frames in strict order
      for (const ball of missedBalls) {
        if (ws.readyState !== WebSocket.OPEN) return;
        this.sendJson(ws, {
          type: 'ball',
          matchId: ball.matchId,
          seq: ball.seq,
          ball,
          loopNumber: ball.loopNumber,
          innings: ball.innings,
          over: ball.over,
          ballInOver: ball.ballInOver,
          isLegal: ball.isLegal,
          runsBatter: ball.runsBatter,
          runsExtra: ball.runsExtra,
          totalRuns: ball.totalRuns,
          extraType: ball.extraType,
          isWicket: ball.isWicket,
          wicketType: ball.wicketType,
          batsman: ball.batsman,
          bowler: ball.bowler,
          commentary: ball.commentary,
          replayed: true,
        });
        if (ball.seq > session.lastSentSeq) {
          session.lastSentSeq = ball.seq;
        }
      }

      // 4. Drain buffered live events that arrived during the replay query (deduping by seq!)
      for (const event of session.buffer) {
        if (ws.readyState !== WebSocket.OPEN) return;
        if (event.type === 'ball') {
          if (event.seq <= session.lastSentSeq) continue;
          session.lastSentSeq = event.seq;
        }
        this.sendJson(ws, event);
      }
      session.buffer = [];
      session.replaying = false;

      // 5. Inform client that catch-up finished (UI uses this to show "LIVE")
      this.sendJson(ws, {
        type: 'ready',
        matchId,
        lastSeq: session.lastSentSeq,
        replayedCount: missedBalls.length,
      });
    } catch {
      ws.close(1011, 'Failed to replay balls');
    }
  }

  getConnectedCount(matchId?: string): number {
    if (matchId) return this.rooms.get(matchId)?.size ?? 0;
    let total = 0;
    for (const room of this.rooms.values()) total += room.size;
    return total;
  }

  async close(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const unsub of this.roomUnsubscribers.values()) unsub();
    this.roomUnsubscribers.clear();
    for (const room of this.rooms.values()) {
      for (const client of room) {
        client.ws.close(1001, 'Server shutting down');
      }
    }
    this.rooms.clear();
    await new Promise<void>((resolve) => {
      if (!this.wss) return resolve();
      this.wss.close(() => resolve());
    });
    this.wss = null;
  }
}

export const wsHub = new MatchWebSocketHub();
