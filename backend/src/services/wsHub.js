import { WebSocketServer, WebSocket } from 'ws';
import { createClient } from 'redis';
import { config } from '../config.js';
import { Ball } from '../models/Ball.js';

const REDIS_CHANNEL = 'krikbuzz:match:events';

/**
 * High-throughput WebSocket Hub mounted at /ws?matchId=<id>&since=<seq>.
 *
 * Guarantees:
 * - Replay-before-live: while loading missed balls (seq > since) from MongoDB,
 *   any live events arriving for that client are buffered, then deduplicated and
 *   flushed in strictly ascending seq order after the replay completes.
 * - Optional Redis pub/sub scaling (G1): if REDIS_URL is configured and reachable,
 *   publishes all match events to Redis so multiple server instances stay in sync.
 */
class MatchWebSocketHub {
  constructor() {
    this.wss = null;
    this.rooms = new Map(); // matchId -> Set<ClientState>
    this.redisPub = null;
    this.redisSub = null;
    this.redisReady = false;
  }

  async attach(server) {
    this.wss = new WebSocketServer({
      server,
      path: '/ws',
      perMessageDeflate: false, // Faster low-latency fan-out for many concurrent fans
    });

    this.wss.on('connection', (ws, req) => {
      this._handleConnection(ws, req).catch((err) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'error', message: err.message || 'WebSocket error' }));
        }
        ws.close();
      });
    });

    // Heartbeat to clean up dead sockets
    this._pingTimer = setInterval(() => {
      for (const clients of this.rooms.values()) {
        for (const client of clients) {
          if (!client.isAlive) {
            client.ws.terminate();
            clients.delete(client);
            continue;
          }
          client.isAlive = false;
          if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.ping();
          }
        }
      }
    }, 30000);
    if (typeof this._pingTimer.unref === 'function') this._pingTimer.unref();

    // Optional Redis Pub/Sub (G1)
    if (config.redisUrl) {
      await this._initRedis(config.redisUrl);
    }
  }

  async _initRedis(url) {
    try {
      const pub = createClient({ url });
      const sub = pub.duplicate();
      pub.on('error', (err) => console.warn('[Redis pub]', err.message));
      sub.on('error', (err) => console.warn('[Redis sub]', err.message));
      await Promise.all([pub.connect(), sub.connect()]);
      await sub.subscribe(REDIS_CHANNEL, (raw) => {
        try {
          const { matchId, payload } = JSON.parse(raw);
          this._fanOutLocal(matchId, payload);
        } catch (e) {
          console.warn('[Redis sub parse error]', e.message);
        }
      });
      this.redisPub = pub;
      this.redisSub = sub;
      this.redisReady = true;
      console.log('✓ Redis pub/sub enabled for multi-instance WebSocket scaling');
    } catch (err) {
      console.warn('⚠ Redis unavailable, running in single-instance WS mode:', err.message);
      this.redisReady = false;
    }
  }

  async _handleConnection(ws, req) {
    const parsedUrl = new URL(req.url || '/ws', 'http://localhost');
    const matchId = parsedUrl.searchParams.get('matchId') || 'demo';
    const sinceParam = parsedUrl.searchParams.get('since');
    const hasSince = sinceParam !== null && sinceParam !== '';
    const since = hasSince ? Number(sinceParam) : null;

    const client = {
      ws,
      matchId,
      isAlive: true,
      replaying: hasSince && Number.isFinite(since),
      buffer: [],
      lastSentSeq: hasSince && Number.isFinite(since) ? since : -1,
    };

    if (!this.rooms.has(matchId)) {
      this.rooms.set(matchId, new Set());
    }
    this.rooms.get(matchId).add(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('close', () => {
      const set = this.rooms.get(matchId);
      if (set) {
        set.delete(client);
        if (set.size === 0) this.rooms.delete(matchId);
      }
    });

    ws.on('error', () => {
      const set = this.rooms.get(matchId);
      if (set) set.delete(client);
    });

    // Allow client to send a JSON ping or dynamic replay request if desired
    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(String(data));
        if (msg.type === 'ping') {
          this._safeSend(ws, { type: 'pong', ts: Date.now() });
        }
      } catch {
        // Ignore non-JSON pings
      }
    });

    // Replay missed balls (strictly ordered seq > since) BEFORE releasing live buffer
    if (client.replaying) {
      const missedBalls = await Ball.find({ matchId, seq: { $gt: since } })
        .sort({ seq: 1 })
        .lean();

      for (const ball of missedBalls) {
        if (ws.readyState !== WebSocket.OPEN) break;
        const msg = formatBallMessage(ball, true);
        this._safeSend(ws, msg);
        if (ball.seq > client.lastSentSeq) {
          client.lastSentSeq = ball.seq;
        }
      }

      // Flush buffered live events that arrived during DB replay
      const bufferedBalls = client.buffer
        .filter((ev) => ev.type === 'ball')
        .sort((a, b) => a.seq - b.seq);
      const bufferedOthers = client.buffer.filter((ev) => ev.type !== 'ball');

      for (const ev of bufferedBalls) {
        if (ev.seq > client.lastSentSeq) {
          this._safeSend(ws, ev);
          client.lastSentSeq = ev.seq;
        }
      }
      for (const ev of bufferedOthers) {
        this._safeSend(ws, ev);
      }

      client.buffer = [];
      client.replaying = false;

      this._safeSend(ws, {
        type: 'replay_complete',
        matchId,
        since,
        replayedCount: missedBalls.length,
        lastSeq: client.lastSentSeq,
      });
    } else {
      this._safeSend(ws, {
        type: 'connected',
        matchId,
        ts: Date.now(),
      });
    }
  }

  _safeSend(ws, payload) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(typeof payload === 'string' ? payload : JSON.stringify(payload));
    }
  }

  _fanOutLocal(matchId, payload) {
    const clients = this.rooms.get(matchId);
    if (!clients || clients.size === 0) return;

    const serialized = JSON.stringify(payload);
    const isBall = payload && payload.type === 'ball' && typeof payload.seq === 'number';

    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) {
        clients.delete(client);
        continue;
      }
      if (client.replaying) {
        client.buffer.push(payload);
        continue;
      }
      if (isBall) {
        if (payload.seq <= client.lastSentSeq) continue; // Deduplicate
        client.lastSentSeq = payload.seq;
      }
      client.ws.send(serialized);
    }
  }

  broadcast(matchId, payload) {
    if (this.redisReady && this.redisPub) {
      this.redisPub
        .publish(REDIS_CHANNEL, JSON.stringify({ matchId, payload }))
        .catch(() => this._fanOutLocal(matchId, payload));
    } else {
      this._fanOutLocal(matchId, payload);
    }
  }

  getClientCount(matchId) {
    if (!matchId) {
      let total = 0;
      for (const set of this.rooms.values()) total += set.size;
      return total;
    }
    return this.rooms.get(matchId)?.size || 0;
  }

  async close() {
    if (this._pingTimer) clearInterval(this._pingTimer);
    if (this.wss) {
      for (const ws of this.wss.clients) ws.terminate();
      await new Promise((resolve) => this.wss.close(resolve));
    }
    if (this.redisSub) await this.redisSub.quit().catch(() => {});
    if (this.redisPub) await this.redisPub.quit().catch(() => {});
  }
}

export function formatBallMessage(ballDoc, isReplay = false) {
  const b = typeof ballDoc.toObject === 'function' ? ballDoc.toObject() : ballDoc;
  return {
    type: 'ball',
    isReplay,
    matchId: b.matchId,
    seq: b.seq,
    innings: b.innings,
    over: b.over,
    ballInOver: b.ballInOver,
    overLabel: b.overLabel,
    battingTeam: b.battingTeam,
    bowlingTeam: b.bowlingTeam,
    batter: b.batter,
    nonStriker: b.nonStriker,
    bowler: b.bowler,
    runsBat: b.runsBat,
    runsExtra: b.runsExtra,
    totalRuns: b.totalRuns,
    extraType: b.extraType,
    isLegal: b.isLegal,
    isBoundary: b.isBoundary,
    isSix: b.isSix,
    isWicket: b.isWicket,
    wicketType: b.wicketType,
    dismissedPlayer: b.dismissedPlayer,
    commentary: b.commentary || '',
    commentarySource: b.commentarySource || 'pending',
    ts: b.ts instanceof Date ? b.ts.toISOString() : b.ts,
  };
}

export const wsHub = new MatchWebSocketHub();
