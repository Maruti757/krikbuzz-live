import { Ball } from '../models/Ball.js';
import { Prediction } from '../models/Prediction.js';

export const BUCKETS = ['0-5', '6-10', '11+'];

export function runsToBucket(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function scorePredictionBucket(predictedBucket, actualRuns) {
  const actualBucket = runsToBucket(actualRuns);
  if (predictedBucket === actualBucket) {
    return { actualBucket, points: 10 };
  }
  const pIdx = BUCKETS.indexOf(predictedBucket);
  const aIdx = BUCKETS.indexOf(actualBucket);
  if (pIdx !== -1 && aIdx !== -1 && Math.abs(pIdx - aIdx) === 1) {
    return { actualBucket, points: 3 };
  }
  return { actualBucket, points: 0 };
}

/**
 * Checks whether an over has already started (any delivery recorded for that innings & over).
 * Locked as soon as the first ball of the over is bowled.
 */
export async function isOverLocked(matchId, innings, over) {
  const existingBall = await Ball.exists({ matchId, innings, over });
  return Boolean(existingBall);
}

/**
 * Scores all pending predictions for a completed over.
 * Returns the list of newly scored predictions so WS hub can broadcast updates.
 */
export async function scoreCompletedOver(matchId, innings, over) {
  const overBalls = await Ball.find({ matchId, innings, over }).lean();
  if (overBalls.length === 0) return [];

  const actualRuns = overBalls.reduce(
    (sum, b) => sum + Number(b.totalRuns ?? b.runsBat + b.runsExtra),
    0
  );

  const pending = await Prediction.find({
    matchId,
    innings,
    over,
    status: 'pending',
  });

  if (pending.length === 0) return [];

  const scored = [];
  for (const pred of pending) {
    const { actualBucket, points } = scorePredictionBucket(pred.bucket, actualRuns);
    pred.status = 'scored';
    pred.actualRuns = actualRuns;
    pred.actualBucket = actualBucket;
    pred.points = points;
    await pred.save();
    scored.push({
      id: String(pred._id),
      userId: String(pred.userId),
      userName: pred.userName,
      innings,
      over,
      bucket: pred.bucket,
      actualRuns,
      actualBucket,
      points,
    });
  }

  return scored;
}

/**
 * Aggregates live leaderboard across all predictions for a match.
 */
export async function getMatchLeaderboard(matchId, limit = 50) {
  const rows = await Prediction.aggregate([
    { $match: { matchId } },
    {
      $group: {
        _id: '$userId',
        userName: { $last: '$userName' },
        points: { $sum: '$points' },
        totalPredictions: { $sum: 1 },
        scoredPredictions: {
          $sum: { $cond: [{ $eq: ['$status', 'scored'] }, 1, 0] },
        },
        exactHits: {
          $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] },
        },
        nearHits: {
          $sum: { $cond: [{ $eq: ['$points', 3] }, 1, 0] },
        },
      },
    },
    {
      $sort: {
        points: -1,
        exactHits: -1,
        nearHits: -1,
        userName: 1,
      },
    },
    { $limit: limit },
  ]);

  return rows.map((row, idx) => ({
    rank: idx + 1,
    userId: String(row._id),
    userName: row.userName,
    points: row.points,
    totalPredictions: row.totalPredictions,
    scoredPredictions: row.scoredPredictions,
    exactHits: row.exactHits,
    nearHits: row.nearHits,
  }));
}
