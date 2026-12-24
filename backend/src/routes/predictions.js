import { Router } from 'express';
import { Match } from '../models/Match.js';
import { Prediction } from '../models/Prediction.js';
import { BUCKETS, isOverLocked, getMatchLeaderboard } from '../services/predictions.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router({ mergeParams: true });

// GET /api/matches/:id/predictions  (current authenticated user's predictions for the match)
router.get('/predictions', requireAuth, async (req, res) => {
  try {
    const preds = await Prediction.find({
      matchId: req.params.id,
      userId: req.user._id,
    })
      .sort({ innings: -1, over: -1 })
      .lean();

    return res.json({
      predictions: preds.map((p) => ({
        id: String(p._id),
        innings: p.innings,
        over: p.over,
        overDisplay: p.over + 1,
        bucket: p.bucket,
        status: p.status,
        actualRuns: p.actualRuns,
        actualBucket: p.actualBucket,
        points: p.points,
        createdAt: p.createdAt,
      })),
    });
  } catch {
    return res.status(500).json({ error: 'Failed to fetch predictions.' });
  }
});

// POST /api/matches/:id/predictions  { innings, over, bucket }
router.post('/predictions', requireAuth, async (req, res) => {
  try {
    const matchId = req.params.id;
    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }

    const innings = Number(req.body?.innings);
    const over = Number(req.body?.over);
    const bucket = String(req.body?.bucket || '').trim();

    if (![1, 2].includes(innings)) {
      return res.status(400).json({ error: 'innings must be 1 or 2.' });
    }
    if (!Number.isInteger(over) || over < 0 || over >= match.totalOvers) {
      return res.status(400).json({
        error: `over must be an integer between 0 and ${match.totalOvers - 1}.`,
      });
    }
    if (!BUCKETS.includes(bucket)) {
      return res.status(400).json({ error: `bucket must be one of: ${BUCKETS.join(', ')}.` });
    }

    // Lock check: once the over has started (any delivery recorded), predictions are rejected
    const locked = await isOverLocked(matchId, innings, over);
    if (locked) {
      return res.status(409).json({
        error: `Predictions for innings ${innings}, over ${over + 1} are locked because the over has already started.`,
      });
    }

    // Duplicate check: one prediction per fan per over
    const existing = await Prediction.findOne({
      matchId,
      userId: req.user._id,
      innings,
      over,
    });
    if (existing) {
      return res.status(409).json({
        error: `You have already submitted a prediction (${existing.bucket}) for innings ${innings}, over ${over + 1}.`,
      });
    }

    const pred = await Prediction.create({
      matchId,
      userId: req.user._id,
      userName: req.user.name,
      innings,
      over,
      bucket,
      status: 'pending',
    });

    return res.status(201).json({
      prediction: {
        id: String(pred._id),
        matchId: pred.matchId,
        innings: pred.innings,
        over: pred.over,
        overDisplay: pred.over + 1,
        bucket: pred.bucket,
        status: pred.status,
        points: pred.points,
        createdAt: pred.createdAt,
      },
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        error: 'Duplicate prediction: only one prediction is allowed per fan per over.',
      });
    }
    return res.status(500).json({ error: 'Failed to submit prediction.' });
  }
});

// GET /api/matches/:id/leaderboard
router.get('/leaderboard', async (req, res) => {
  try {
    const match = await Match.findOne({ matchId: req.params.id }).lean();
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const leaderboard = await getMatchLeaderboard(req.params.id);
    return res.json({ matchId: req.params.id, leaderboard });
  } catch {
    return res.status(500).json({ error: 'Failed to fetch leaderboard.' });
  }
});

export default router;
