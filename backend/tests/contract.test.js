import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { startServer } from '../src/index.js';
import { config } from '../src/config.js';

let mongod;
let ctx;
let baseUrl;
let wsBaseUrl;
let fanToken;
let adminToken;

function waitForOpen(ws) {
  return new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });
}

describe('Krikbuzz Live Contract & 50-Client Realtime Suite', { timeout: 60000 }, () => {
  before(async () => {
    mongod = await MongoMemoryServer.create();
    const uri = mongod.getUri();
    ctx = await startServer({
      port: 0,
      mongoUri: uri,
      enableSimulator: false, // Drive deliveries deterministically in tests
    });
    baseUrl = `http://127.0.0.1:${ctx.port}`;
    wsBaseUrl = `ws://127.0.0.1:${ctx.port}`;
  });

  after(async () => {
    if (ctx) await ctx.stop();
    if (mongod) await mongod.stop();
  });

  it('GET /api/health returns { status: "ok" }', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
  });

  it('M1: Signup forces fan role; admin login works; /simulate is admin-only', async () => {
    const sRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Fan',
        email: 'fan@test.com',
        password: 'password123',
        role: 'admin', // Must be ignored by server!
      }),
    });
    assert.equal(sRes.status, 201);
    const sBody = await sRes.json();
    assert.ok(sBody.token);
    assert.equal(sBody.user.role, 'fan');
    fanToken = sBody.token;

    // Login as seeded admin
    const aRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: config.adminEmail,
        password: config.adminPassword,
      }),
    });
    assert.equal(aRes.status, 200);
    const aBody = await aRes.json();
    assert.equal(aBody.user.role, 'admin');
    adminToken = aBody.token;

    // Unauthenticated simulate -> 401
    const unauth = await fetch(`${baseUrl}/api/matches/demo/simulate`, { method: 'POST' });
    assert.equal(unauth.status, 401);

    // Fan simulate -> 403
    const forbid = await fetch(`${baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
    });
    assert.equal(forbid.status, 403);
  });

  it('M4: Predictions allowed before over starts, reject duplicates, lock once started, score on completion', async () => {
    // Submit prediction for innings 1, over 0 (before first ball)
    const p1 = await fetch(`${baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ innings: 1, over: 0, bucket: '6-10' }),
    });
    assert.equal(p1.status, 201);

    // Duplicate prediction -> 409
    const dup = await fetch(`${baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ innings: 1, over: 0, bucket: '0-5' }),
    });
    assert.equal(dup.status, 409);

    // Bowl 1 ball of over 0 (2 runs)
    const b1 = await fetch(`${baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        outcome: { runsBat: 2, runsExtra: 0, extraType: null, isLegal: true, isWicket: false },
      }),
    });
    assert.equal(b1.status, 201);

    // Another user tries to predict over 0 after it started -> 409 locked!
    const s2 = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Late Fan', email: 'late@test.com', password: 'password123' }),
    });
    const lateToken = (await s2.json()).token;
    const lockedRes = await fetch(`${baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${lateToken}`,
      },
      body: JSON.stringify({ innings: 1, over: 0, bucket: '0-5' }),
    });
    assert.equal(lockedRes.status, 409);
  });

  it('M3: 50 concurrent WS clients receive live ball within 1s, and reconnect replay delivers missed balls in order', async () => {
    const CLIENT_COUNT = 50;
    const sockets = [];
    const received = new Array(CLIENT_COUNT).fill(null);

    try {
      for (let i = 0; i < CLIENT_COUNT; i++) {
        const ws = new WebSocket(`${wsBaseUrl}/ws?matchId=demo`);
        sockets.push(ws);
        await waitForOpen(ws);
        ws.on('message', (raw) => {
          const msg = JSON.parse(String(raw));
          if (msg.type === 'ball' && msg.seq === 2) {
            received[i] = { seq: msg.seq, at: Date.now() };
          }
        });
      }

      const start = Date.now();
      const simRes = await fetch(`${baseUrl}/api/matches/demo/simulate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          outcome: { runsBat: 4, runsExtra: 0, extraType: null, isLegal: true, isWicket: false },
        }),
      });
      assert.equal(simRes.status, 201);

      // Wait up to 1000ms for all 50 clients
      await new Promise((resolve, reject) => {
        const deadline = start + 1000;
        const check = setInterval(() => {
          if (received.every(Boolean)) {
            clearInterval(check);
            resolve();
          } else if (Date.now() > deadline) {
            clearInterval(check);
            const missing = received.filter((x) => !x).length;
            reject(new Error(`Timeout: ${missing}/${CLIENT_COUNT} clients missed ball seq=2 within 1s`));
          }
        }, 15);
      });

      const maxLatencyMs = Math.max(...received.map((r) => r.at - start));
      assert.ok(maxLatencyMs < 1000, `Expected <1000ms fan-out, got ${maxLatencyMs}ms`);
    } finally {
      for (const ws of sockets) ws.close();
    }

    // Reconnect replay: ask since=0 and expect seq 1, 2 in order before replay_complete
    const replayBalls = [];
    const replayWs = new WebSocket(`${wsBaseUrl}/ws?matchId=demo&since=0`);
    await new Promise((resolve, reject) => {
      replayWs.on('message', (raw) => {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'ball') replayBalls.push(msg.seq);
        if (msg.type === 'replay_complete') resolve();
      });
      replayWs.once('error', reject);
      setTimeout(() => reject(new Error('Replay timeout')), 3000);
    });
    replayWs.close();
    assert.deepEqual(replayBalls, [1, 2]);
  });

  it('M4 scoring: Completing over 0 scores exact bucket (10 pts) on leaderboard', async () => {
    // Over 0 currently has 2 + 4 = 6 runs (2 legal balls). Bowl 4 dots to finish over 0 at 6 runs -> exact hit for '6-10'!
    for (let i = 0; i < 4; i++) {
      await fetch(`${baseUrl}/api/matches/demo/simulate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          outcome: { runsBat: 0, runsExtra: 0, extraType: null, isLegal: true, isWicket: false },
        }),
      });
    }

    const lbRes = await fetch(`${baseUrl}/api/matches/demo/leaderboard`);
    assert.equal(lbRes.status, 200);
    const lbBody = await lbRes.json();
    assert.equal(lbBody.leaderboard.length, 1);
    assert.equal(lbBody.leaderboard[0].userName, 'Test Fan');
    assert.equal(lbBody.leaderboard[0].points, 10);
  });

  it('M5: Fan chat blocks abuse with 422 and enforces 5 messages per 10s rate limit (429)', async () => {
    // Abusive message -> 422
    const abuse = await fetch(`${baseUrl}/api/matches/demo/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${fanToken}`,
      },
      body: JSON.stringify({ text: 'shut up you stupid idiot' }),
    });
    assert.equal(abuse.status, 422);

    // Rate limit test on a fresh fan user (1st message was rejected above, still counted in window or let's use new user)
    const s3 = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Chatty Fan', email: 'chatty@test.com', password: 'password123' }),
    });
    const chattyToken = (await s3.json()).token;

    for (let i = 1; i <= 5; i++) {
      const ok = await fetch(`${baseUrl}/api/matches/demo/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${chattyToken}`,
        },
        body: JSON.stringify({ text: `Go team! Cheer #${i}` }),
      });
      assert.equal(ok.status, 201, `Message ${i} should succeed`);
    }

    const blocked = await fetch(`${baseUrl}/api/matches/demo/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${chattyToken}`,
      },
      body: JSON.stringify({ text: 'Message 6 should be rate limited' }),
    });
    assert.equal(blocked.status, 429);
  });

  it('M6: GET /api/matches/:id/balls?since= and POST /api/matches/:id/ask work accurately', async () => {
    const ballsRes = await fetch(`${baseUrl}/api/matches/demo/balls?since=2`);
    assert.equal(ballsRes.status, 200);
    const ballsBody = await ballsRes.json();
    assert.equal(ballsBody.balls.length, 4);
    assert.deepEqual(ballsBody.balls.map((b) => b.seq), [3, 4, 5, 6]);

    const askRes = await fetch(`${baseUrl}/api/matches/demo/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'What is the current score?' }),
    });
    assert.equal(askRes.status, 200);
    const askBody = await askRes.json();
    assert.ok(askBody.answer.includes('6/0'));
    assert.ok(askBody.answer.includes('1.0'));
  });
});
