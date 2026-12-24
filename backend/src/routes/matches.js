import { Router } from 'express';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { buildMatchScorecard } from '../services/scorecard.js';
import { bowlNextDelivery, resetMatchState } from '../services/simulator.js';
import { wsHub, formatBallMessage } from '../services/wsHub.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

// GET /api/matches
router.get('/', async (_req, res) => {
  try {
    const matches = await Match.find().sort({ createdAt: 1 }).lean();
    const enriched = await Promise.all(
      matches.map(async (m) => {
        const balls = await Ball.find({ matchId: m.matchId }).sort({ seq: 1 }).lean();
        const scorecard = buildMatchScorecard(m, balls);
        return {
          id: m.matchId,
          matchId: m.matchId,
          title: m.title,
          subtitle: m.subtitle,
          venue: m.venue,
          format: m.format,
          totalOvers: m.totalOvers,
          status: m.status,
          teams: m.teams,
          toss: m.toss,
          currentInnings: scorecard.currentInnings,
          runs: scorecard.runs,
          wickets: scorecard.wickets,
          overs: scorecard.overs,
          runRate: scorecard.runRate,
          battingTeam: scorecard.battingTeam,
          bowlingTeam: scorecard.bowlingTeam,
          lastSeq: scorecard.lastSeq,
          result: scorecard.result,
          connectedFans: wsHub.getClientCount(m.matchId),
        };
      })
    );
    return res.json({ matches: enriched });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load matches.' });
  }
});

// GET /api/matches/:id
router.get('/:id', async (req, res) => {
  try {
    const match = await Match.findOne({ matchId: req.params.id }).lean();
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const balls = await Ball.find({ matchId: match.matchId }).sort({ seq: 1 }).lean();
    const scorecard = buildMatchScorecard(match, balls);
    return res.json({
      match: {
        ...match,
        id: match.matchId,
        connectedFans: wsHub.getClientCount(match.matchId),
      },
      scorecard,
    });
  } catch {
    return res.status(500).json({ error: 'Failed to load match.' });
  }
});

// GET /api/matches/:id/balls?since=<seq>
router.get('/:id/balls', async (req, res) => {
  try {
    const match = await Match.findOne({ matchId: req.params.id }).lean();
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }

    const sinceRaw = req.query.since;
    const since = sinceRaw !== undefined && sinceRaw !== '' ? Number(sinceRaw) : 0;
    const filter = { matchId: req.params.id };
    if (Number.isFinite(since)) {
      filter.seq = { $gt: since };
    }

    const balls = await Ball.find(filter).sort({ seq: 1 }).lean();
    return res.json({
      matchId: req.params.id,
      since: Number.isFinite(since) ? since : 0,
      balls: balls.map((b) => formatBallMessage(b, false)),
    });
  } catch {
    return res.status(500).json({ error: 'Failed to fetch balls.' });
  }
});

// GET /api/matches/:id/scorecard
router.get('/:id/scorecard', async (req, res) => {
  try {
    const match = await Match.findOne({ matchId: req.params.id }).lean();
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const balls = await Ball.find({ matchId: req.params.id }).sort({ seq: 1 }).lean();
    const scorecard = buildMatchScorecard(match, balls);
    return res.json({ scorecard });
  } catch {
    return res.status(500).json({ error: 'Failed to compute scorecard.' });
  }
});

// POST /api/matches/:id/simulate  (ADMIN ONLY)
router.post('/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
  try {
    const match = await Match.findOne({ matchId: req.params.id });
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }

    const action = req.body?.action || 'ball';

    if (action === 'reset') {
      await resetMatchState(match);
      const scorecard = buildMatchScorecard(match, []);
      wsHub.broadcast(match.matchId, { type: 'scorecard', matchId: match.matchId, scorecard });
      return res.json({ status: 'reset', scorecard });
    }

    if (action === 'over') {
      const results = [];
      let safety = 0;
      while (results.filter((r) => r.ball?.isLegal).length < 6 && safety < 14) {
        safety += 1;
        const r = await bowlNextDelivery(match.matchId);
        if (!r || r.completed) break;
        results.push(r);
      }
      const last = results[results.length - 1];
      return res.json({
        status: 'simulated_over',
        ballsBowled: results.length,
        scorecard: last?.scorecard || null,
      });
    }

    // Optional forced outcome for deterministic admin testing
    const forced = req.body?.outcome || null;
    const result = await bowlNextDelivery(match.matchId, forced);
    if (!result) {
      return res.status(409).json({ error: 'Simulation tick already in progress. Try again.' });
    }
    if (result.completed) {
      return res.status(200).json({ status: 'completed', message: 'Match has already completed.' });
    }

    return res.status(201).json({
      status: 'simulated_ball',
      ball: formatBallMessage(result.ball, false),
      scorecard: result.scorecard,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Simulation failed.' });
  }
});

export default router;
