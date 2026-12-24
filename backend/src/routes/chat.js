import { Router } from 'express';
import { Match } from '../models/Match.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { requireAuth } from '../middleware/auth.js';
import { createSlidingWindowLimiter } from '../middleware/rateLimit.js';
import { moderateChatMessage } from '../services/ai.js';
import { wsHub } from '../services/wsHub.js';

const router = Router({ mergeParams: true });

// M5 requirement: 5 messages per 10 seconds per user
const chatRateLimiter = createSlidingWindowLimiter({
  maxRequests: 5,
  windowMs: 10000,
  message: 'Slow down! Rate limit is 5 chat messages per 10 seconds.',
});

// GET /api/matches/:id/chat
router.get('/chat', async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit || 50), 1), 100);
    const messages = await ChatMessage.find({ matchId: req.params.id })
      .sort({ ts: -1 })
      .limit(limit)
      .lean();

    return res.json({
      messages: messages.reverse().map((m) => ({
        id: String(m._id),
        matchId: m.matchId,
        userId: String(m.userId),
        userName: m.userName,
        userRole: m.userRole,
        text: m.text,
        ts: m.ts,
      })),
    });
  } catch {
    return res.status(500).json({ error: 'Failed to fetch chat messages.' });
  }
});

// POST /api/matches/:id/chat  { text }
router.post('/chat', requireAuth, chatRateLimiter, async (req, res) => {
  try {
    const matchId = req.params.id;
    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }

    const text = String(req.body?.text || '').trim();
    if (!text) {
      return res.status(400).json({ error: 'Message text is required.' });
    }

    // M5 AI Moderation: block abuse with HTTP 422
    const mod = await moderateChatMessage(text);
    if (!mod.allowed) {
      return res.status(422).json({
        error: mod.reason || 'Message rejected by moderation.',
        moderated: true,
      });
    }

    const doc = await ChatMessage.create({
      matchId,
      userId: req.user._id,
      userName: req.user.name,
      userRole: req.user.role,
      text,
      ts: new Date(),
    });

    const msgPayload = {
      type: 'chat',
      id: String(doc._id),
      matchId,
      userId: String(doc.userId),
      userName: doc.userName,
      userRole: doc.userRole,
      text: doc.text,
      ts: doc.ts.toISOString(),
    };

    wsHub.broadcast(matchId, msgPayload);

    return res.status(201).json({ message: msgPayload });
  } catch {
    return res.status(500).json({ error: 'Failed to post chat message.' });
  }
});

export default router;
