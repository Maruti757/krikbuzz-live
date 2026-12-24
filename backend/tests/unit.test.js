import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildInningsScorecard, formatOvers, computeRunRate } from '../src/services/scorecard.js';
import { runsToBucket, scorePredictionBucket } from '../src/services/predictions.js';
import { moderateChatMessage, answerMatchQuestion, generateBallCommentary } from '../src/services/ai.js';
import { buildMatchScorecard } from '../src/services/scorecard.js';

describe('Scorecard math (legal balls only)', () => {
  it('computes overs, runs, wickets, extras, and run rate accurately', () => {
    const balls = [
      { seq: 1, innings: 1, over: 0, ballInOver: 1, overLabel: '0.1', battingTeam: 'India', bowlingTeam: 'Australia', batter: 'Rohit', nonStriker: 'Virat', bowler: 'Starc', runsBat: 4, runsExtra: 0, totalRuns: 4, extraType: null, isLegal: true, isWicket: false },
      // Wide: does NOT count as a legal ball or ball faced by batter
      { seq: 2, innings: 1, over: 0, ballInOver: 1, overLabel: '0.1+', battingTeam: 'India', bowlingTeam: 'Australia', batter: 'Rohit', nonStriker: 'Virat', bowler: 'Starc', runsBat: 0, runsExtra: 1, totalRuns: 1, extraType: 'wide', isLegal: false, isWicket: false },
      { seq: 3, innings: 1, over: 0, ballInOver: 2, overLabel: '0.2', battingTeam: 'India', bowlingTeam: 'Australia', batter: 'Rohit', nonStriker: 'Virat', bowler: 'Starc', runsBat: 6, runsExtra: 0, totalRuns: 6, extraType: null, isLegal: true, isWicket: false },
      // Leg bye: legal ball, NOT charged to bowler
      { seq: 4, innings: 1, over: 0, ballInOver: 3, overLabel: '0.3', battingTeam: 'India', bowlingTeam: 'Australia', batter: 'Rohit', nonStriker: 'Virat', bowler: 'Starc', runsBat: 0, runsExtra: 1, totalRuns: 1, extraType: 'legbye', isLegal: true, isWicket: false },
      // Wicket
      { seq: 5, innings: 1, over: 0, ballInOver: 4, overLabel: '0.4', battingTeam: 'India', bowlingTeam: 'Australia', batter: 'Virat', nonStriker: 'Rohit', bowler: 'Starc', runsBat: 0, runsExtra: 0, totalRuns: 0, extraType: null, isLegal: true, isWicket: true, wicketType: 'bowled', dismissedPlayer: 'Virat' },
    ];

    const inn = buildInningsScorecard(balls, 1, { name: 'India' }, 6);
    assert.equal(inn.runs, 12);
    assert.equal(inn.wickets, 1);
    assert.equal(inn.legalBalls, 4);
    assert.equal(inn.overs, '0.4');
    assert.equal(inn.runRate, '18.00');
    assert.equal(inn.extras.total, 2);
    assert.equal(inn.extras.wide, 1);
    assert.equal(inn.extras.legbye, 1);

    const rohit = inn.batters.find((b) => b.name === 'Rohit');
    assert.equal(rohit.runs, 10);
    assert.equal(rohit.balls, 3); // Wide excluded from balls faced
    assert.equal(rohit.fours, 1);
    assert.equal(rohit.sixes, 1);

    const starc = inn.bowlers.find((b) => b.name === 'Starc');
    assert.equal(starc.overs, '0.4');
    assert.equal(starc.runs, 11); // Legbye excluded from bowler runs
    assert.equal(starc.wickets, 1);
    assert.equal(formatOvers(6), '1.0');
    assert.equal(computeRunRate(12, 6), '12.00');
  });
});

describe('Predictions scoring rules', () => {
  it('maps runs to correct buckets', () => {
    assert.equal(runsToBucket(0), '0-5');
    assert.equal(runsToBucket(5), '0-5');
    assert.equal(runsToBucket(6), '6-10');
    assert.equal(runsToBucket(10), '6-10');
    assert.equal(runsToBucket(11), '11+');
    assert.equal(runsToBucket(24), '11+');
  });

  it('awards 10 for exact, 3 for adjacent, 0 for far', () => {
    assert.deepEqual(scorePredictionBucket('0-5', 4), { actualBucket: '0-5', points: 10 });
    assert.deepEqual(scorePredictionBucket('0-5', 8), { actualBucket: '6-10', points: 3 });
    assert.deepEqual(scorePredictionBucket('0-5', 14), { actualBucket: '11+', points: 0 });
    assert.deepEqual(scorePredictionBucket('6-10', 12), { actualBucket: '11+', points: 3 });
    assert.deepEqual(scorePredictionBucket('11+', 2), { actualBucket: '0-5', points: 0 });
  });
});

describe('AI Moderation', () => {
  it('allows friendly cricket messages', async () => {
    const res = await moderateChatMessage('What a magnificent cover drive by Kohli! Go India!');
    assert.equal(res.allowed, true);
  });

  it('blocks abusive and obfuscated profanity', async () => {
    const r1 = await moderateChatMessage('You are a fucking idiot');
    assert.equal(r1.allowed, false);
    const r2 = await moderateChatMessage('f u c k this umpire');
    assert.equal(r2.allowed, false);
  });
});

describe('AI Commentary & Ask-the-match grounding', () => {
  it('generates one-line grounded commentary for a ball', async () => {
    const { text } = await generateBallCommentary({
      overLabel: '1.2',
      battingTeam: 'India',
      bowlingTeam: 'Australia',
      batter: 'Virat Kohli',
      bowler: 'Pat Cummins',
      runsBat: 6,
      runsExtra: 0,
      totalRuns: 6,
      extraType: null,
      isWicket: false,
    });
    assert.ok(text.includes('Virat Kohli'));
    assert.ok(text.includes('6') || text.includes('SIX'));
  });

  it('answers top scorer strictly from data and refuses unanswerable questions', async () => {
    const match = {
      matchId: 'demo',
      title: 'India vs Australia',
      venue: 'Wankhede',
      toss: 'India batted first',
      status: 'live',
      totalOvers: 6,
      currentInnings: 1,
      teams: [{ name: 'India', shortName: 'IND', players: [] }, { name: 'Australia', shortName: 'AUS', players: [] }],
      inningsSummaries: [],
    };
    const balls = [
      { seq: 1, innings: 1, over: 0, ballInOver: 1, overLabel: '0.1', battingTeam: 'India', bowlingTeam: 'Australia', batter: 'Rohit Sharma', nonStriker: 'Virat Kohli', bowler: 'Mitchell Starc', runsBat: 6, runsExtra: 0, totalRuns: 6, extraType: null, isLegal: true, isWicket: false },
      { seq: 2, innings: 1, over: 0, ballInOver: 2, overLabel: '0.2', battingTeam: 'India', bowlingTeam: 'Australia', batter: 'Virat Kohli', nonStriker: 'Rohit Sharma', bowler: 'Mitchell Starc', runsBat: 1, runsExtra: 0, totalRuns: 1, extraType: null, isLegal: true, isWicket: false },
    ];
    const scorecard = buildMatchScorecard(match, balls);

    const top = await answerMatchQuestion('Who is the top scorer?', scorecard, balls);
    assert.ok(top.answer.includes('Rohit Sharma'));
    assert.ok(top.answer.includes('6'));

    const refused = await answerMatchQuestion('What is Rohit Sharma net worth and tomorrow weather?', scorecard, balls);
    assert.ok(refused.answer.toLowerCase().includes("can't answer"));
  });
});
