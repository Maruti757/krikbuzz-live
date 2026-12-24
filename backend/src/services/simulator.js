import { config } from '../config.js';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { Prediction } from '../models/Prediction.js';
import { buildMatchScorecard, formatOvers } from './scorecard.js';
import { scoreCompletedOver, getMatchLeaderboard } from './predictions.js';
import { generateBallCommentary, generateInningsSummary } from './ai.js';
import { wsHub, formatBallMessage } from './wsHub.js';
import { DEMO_MATCH_ID } from '../utils/seed.js';

/**
 * Generates realistic cricket delivery outcomes weighted for exciting T20 action.
 */
function rollDeliveryOutcome(forcedOutcome = null) {
  if (forcedOutcome) return forcedOutcome;

  const r = Math.random();
  if (r < 0.24) return { runsBat: 0, runsExtra: 0, extraType: null, isLegal: true, isWicket: false };
  if (r < 0.56) return { runsBat: 1, runsExtra: 0, extraType: null, isLegal: true, isWicket: false };
  if (r < 0.69) return { runsBat: 2, runsExtra: 0, extraType: null, isLegal: true, isWicket: false };
  if (r < 0.72) return { runsBat: 3, runsExtra: 0, extraType: null, isLegal: true, isWicket: false };
  if (r < 0.85) return { runsBat: 4, runsExtra: 0, extraType: null, isLegal: true, isWicket: false };
  if (r < 0.91) return { runsBat: 6, runsExtra: 0, extraType: null, isLegal: true, isWicket: false };
  if (r < 0.945) {
    const types = ['bowled', 'caught', 'lbw', 'caught', 'run out', 'stumped'];
    return {
      runsBat: 0,
      runsExtra: 0,
      extraType: null,
      isLegal: true,
      isWicket: true,
      wicketType: types[Math.floor(Math.random() * types.length)],
    };
  }
  if (r < 0.97) return { runsBat: 0, runsExtra: 1, extraType: 'wide', isLegal: false, isWicket: false };
  if (r < 0.985) return { runsBat: 1, runsExtra: 1, extraType: 'noball', isLegal: false, isWicket: false };
  if (r < 0.993) return { runsBat: 0, runsExtra: 1, extraType: 'legbye', isLegal: true, isWicket: false };
  return { runsBat: 0, runsExtra: 1, extraType: 'bye', isLegal: true, isWicket: false };
}

/**
 * Determines the current striker, non-striker, bowler, and next batter index strictly from stored balls.
 */
function deriveInningsState(match, inningsBalls, inningsNumber) {
  const battingTeamObj = inningsNumber === 1 ? match.teams[0] : match.teams[1];
  const bowlingTeamObj = inningsNumber === 1 ? match.teams[1] : match.teams[0];
  const battersList = battingTeamObj.players;
  const bowlersList = bowlingTeamObj.players.slice(-5).reverse(); // Use specialist bowlers

  let legalBalls = 0;
  let wickets = 0;
  let striker = battersList[0];
  let nonStriker = battersList[1];
  let nextBatterIdx = 2;

  for (const b of inningsBalls) {
    striker = b.batter;
    nonStriker = b.nonStriker;
    if (b.isLegal) legalBalls += 1;

    if (b.isWicket) {
      wickets += 1;
      const incoming = battersList[nextBatterIdx] || `Batter ${nextBatterIdx + 1}`;
      nextBatterIdx += 1;
      if (b.dismissedPlayer === nonStriker) {
        nonStriker = incoming;
      } else {
        striker = incoming;
      }
    } else if (b.runsBat % 2 === 1 || ((b.extraType === 'bye' || b.extraType === 'legbye') && b.runsExtra % 2 === 1)) {
      // Rotate strike on odd runs
      [striker, nonStriker] = [nonStriker, striker];
    }

    // End of over strike swap
    if (b.isLegal && legalBalls % 6 === 0) {
      [striker, nonStriker] = [nonStriker, striker];
    }
  }

  const currentOver = Math.floor(legalBalls / 6);
  const bowler = bowlersList[currentOver % bowlersList.length];

  return {
    battingTeam: battingTeamObj.name,
    bowlingTeam: bowlingTeamObj.name,
    striker,
    nonStriker,
    bowler,
    legalBalls,
    wickets,
    currentOver,
  };
}

// Per-match mutex so simulator ticks & admin simulate calls never collide on seq
const locks = new Set();

export async function bowlNextDelivery(matchId, forcedOutcome = null) {
  if (locks.has(matchId)) return null;
  locks.add(matchId);

  try {
    const match = await Match.findOne({ matchId });
    if (!match) return null;

    // Fetch existing balls for this match
    let balls = await Ball.find({ matchId }).sort({ seq: 1 }).lean();

    // If demo match completed on previous tick, loop cleanly with a new cycle
    if (match.status === 'completed') {
      if (matchId === DEMO_MATCH_ID) {
        await resetMatchState(match);
        balls = [];
      } else {
        return { completed: true, match };
      }
    }

    const inningsNumber = match.currentInnings;
    const inningsBalls = balls.filter((b) => b.innings === inningsNumber);
    const state = deriveInningsState(match, inningsBalls, inningsNumber);

    const outcome = rollDeliveryOutcome(forcedOutcome);
    const totalRuns = outcome.runsBat + outcome.runsExtra;
    const newLegalBalls = state.legalBalls + (outcome.isLegal ? 1 : 0);
    const ballInOver = outcome.isLegal ? ((state.legalBalls % 6) + 1) : (state.legalBalls % 6);
    const overLabel = outcome.isLegal
      ? formatOvers(newLegalBalls)
      : `${state.currentOver}.${state.legalBalls % 6}+`;

    const seq = (balls.length > 0 ? balls[balls.length - 1].seq : 0) + 1;

    const ballDoc = await Ball.create({
      matchId,
      seq,
      innings: inningsNumber,
      over: state.currentOver,
      ballInOver,
      overLabel,
      battingTeam: state.battingTeam,
      bowlingTeam: state.bowlingTeam,
      batter: state.striker,
      nonStriker: state.nonStriker,
      bowler: state.bowler,
      runsBat: outcome.runsBat,
      runsExtra: outcome.runsExtra,
      totalRuns,
      extraType: outcome.extraType || null,
      isLegal: outcome.isLegal,
      isBoundary: outcome.runsBat === 4,
      isSix: outcome.runsBat === 6,
      isWicket: Boolean(outcome.isWicket),
      wicketType: outcome.isWicket ? outcome.wicketType || 'bowled' : null,
      dismissedPlayer: outcome.isWicket ? state.striker : null,
      commentary: '',
      commentarySource: 'pending',
      ts: new Date(),
    });

    match.lastSeq = seq;
    const updatedBalls = [...balls, ballDoc.toObject()];

    // Check if an over just completed -> score predictions for that over!
    const overCompleted = outcome.isLegal && newLegalBalls % 6 === 0;
    let scoredPredictions = [];
    if (overCompleted) {
      scoredPredictions = await scoreCompletedOver(matchId, inningsNumber, state.currentOver);
    }

    // Check innings / match completion
    const scorecardBeforeStatus = buildMatchScorecard(match, updatedBalls);
    const activeInn = scorecardBeforeStatus.activeInnings;
    const inningsEnded = activeInn.isComplete || (inningsNumber === 2 && scorecardBeforeStatus.runsNeeded === 0);

    let newInningsSummary = null;
    if (inningsEnded) {
      newInningsSummary = await generateInningsSummary(activeInn);
      match.inningsSummaries.push(newInningsSummary);

      if (inningsNumber === 1) {
        match.currentInnings = 2;
        match.target = activeInn.runs + 1;
        match.status = 'live';
      } else {
        match.status = 'completed';
        const inn1 = scorecardBeforeStatus.innings[0];
        const inn2 = scorecardBeforeStatus.innings[1];
        if (inn2.runs > inn1.runs) {
          match.result = `${inn2.battingTeam} won by ${10 - inn2.wickets} wicket${10 - inn2.wickets === 1 ? '' : 's'}`;
        } else if (inn1.runs > inn2.runs) {
          match.result = `${inn1.battingTeam} won by ${inn1.runs - inn2.runs} run${inn1.runs - inn2.runs === 1 ? '' : 's'}`;
        } else {
          match.result = 'Match tied!';
        }
      }
    }

    await match.save();

    const finalScorecard = buildMatchScorecard(match, updatedBalls);
    const ballMessage = formatBallMessage(ballDoc, false);

    // 1. IMMEDIATELY broadcast the ball & scorecard (never blocked by AI commentary!)
    wsHub.broadcast(matchId, ballMessage);
    wsHub.broadcast(matchId, { type: 'scorecard', matchId, scorecard: finalScorecard });

    if (scoredPredictions.length > 0) {
      const leaderboard = await getMatchLeaderboard(matchId);
      wsHub.broadcast(matchId, {
        type: 'prediction_scored',
        matchId,
        innings: inningsNumber,
        over: state.currentOver,
        scored: scoredPredictions,
        leaderboard,
      });
    }

    if (newInningsSummary) {
      wsHub.broadcast(matchId, {
        type: 'innings_summary',
        matchId,
        summary: newInningsSummary,
      });
    }

    // 2. ASYNC non-blocking AI commentary generation (updates DB + broadcasts patch event)
    generateBallCommentary(ballDoc.toObject())
      .then(async ({ text, source }) => {
        await Ball.updateOne(
          { _id: ballDoc._id },
          { $set: { commentary: text, commentarySource: source } }
        );
        wsHub.broadcast(matchId, {
          type: 'commentary',
          matchId,
          seq: ballDoc.seq,
          commentary: text,
          commentarySource: source,
        });
      })
      .catch((err) => {
        console.warn('[AI Commentary]', err.message);
      });

    return { ball: ballDoc, scorecard: finalScorecard };
  } finally {
    locks.delete(matchId);
  }
}

export async function resetMatchState(match) {
  await Ball.deleteMany({ matchId: match.matchId });
  await Prediction.deleteMany({ matchId: match.matchId });
  match.currentInnings = 1;
  match.lastSeq = 0;
  match.target = null;
  match.result = '';
  match.status = 'live';
  match.inningsSummaries = [];
  match.cycleNumber = (match.cycleNumber || 1) + 1;
  await match.save();
  wsHub.broadcast(match.matchId, {
    type: 'match_reset',
    matchId: match.matchId,
    cycleNumber: match.cycleNumber,
    message: `New live cycle #${match.cycleNumber} started!`,
  });
}

class MatchSimulator {
  constructor() {
    this.timer = null;
    this.running = false;
  }

  start() {
    if (this.running || !config.simulatorEnabled) return;
    this.running = true;
    console.log(
      `✓ Live demo simulator started (matchId="${DEMO_MATCH_ID}", interval=${config.simulatorIntervalMs}ms)`
    );
    this.timer = setInterval(() => {
      bowlNextDelivery(DEMO_MATCH_ID).catch((err) => {
        console.error('[Simulator error]', err.message);
      });
    }, config.simulatorIntervalMs);
    if (typeof this.timer.unref === 'function') this.timer.unref();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.running = false;
  }
}

export const simulator = new MatchSimulator();
