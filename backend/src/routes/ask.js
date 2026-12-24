import { Router } from 'express';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { buildMatchScorecard } from '../services/scorecard.js';
import { answerMatchQuestion } from '../services/ai.js';

const router = Router({ mergeParams: true });

// POST /api/matches/:id/ask  { question } -> { answer, grounded, source }
router.post('/ask', async (req, res) => {
  try {
    const matchId = req.params.id;
    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }

    const question = String(req.body?.question || '').trim();
    if (!question) {
      return res.status(400).json({ error: 'Question text is required.' });
    }

    const balls = await Ball.find({ matchId }).sort({ seq: 1 }).lean();
    const scorecard = buildMatchScorecard(match, balls);

    const result = await answerMatchQuestion(question, scorecard, balls);
    return res.json({
      matchId,
      question,
      answer: result.answer,
      grounded: result.grounded,
      source: result.source,
    });
  } catch {
    return res.status(500).json({ error: 'Failed to answer match question.' });
  }
});

export default router;
