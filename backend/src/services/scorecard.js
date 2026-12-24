/**
 * Pure, deterministic, ball-accurate scorecard engine.
 * Computes runs, wickets, overs (legal balls only), run rate, batter & bowler tables,
 * fall of wickets, extras, and over-by-over summaries strictly from Ball records.
 */

export function formatOvers(legalBalls) {
  const completed = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${completed}.${rem}`;
}

export function computeRunRate(runs, legalBalls) {
  if (legalBalls <= 0) return '0.00';
  return ((runs * 6) / legalBalls).toFixed(2);
}

export function computeStrikeRate(runs, ballsFaced) {
  if (ballsFaced <= 0) return '0.0';
  return ((runs * 100) / ballsFaced).toFixed(1);
}

export function computeEconomy(runsConceded, legalBalls) {
  if (legalBalls <= 0) return '0.00';
  return ((runsConceded * 6) / legalBalls).toFixed(2);
}

export function buildInningsScorecard(balls, inningsNumber, teamInfo = null, totalOvers = 20) {
  const inningsBalls = balls
    .filter((b) => b.innings === inningsNumber)
    .sort((a, b) => a.seq - b.seq);

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  const extras = { total: 0, wide: 0, noball: 0, bye: 0, legbye: 0 };
  const battersMap = new Map();
  const bowlersMap = new Map();
  const fallOfWickets = [];
  const oversMap = new Map();
  let battingTeam = teamInfo?.name || '';
  let bowlingTeam = '';
  let lastBatter = '';
  let lastNonStriker = '';
  let lastBowler = '';

  const ensureBatter = (name) => {
    if (!name) return null;
    if (!battersMap.has(name)) {
      battersMap.set(name, {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        isOut: false,
        dismissal: 'not out',
        bowler: null,
        order: battersMap.size,
      });
    }
    return battersMap.get(name);
  };

  const ensureBowler = (name) => {
    if (!name) return null;
    if (!bowlersMap.has(name)) {
      bowlersMap.set(name, {
        name,
        legalBalls: 0,
        runs: 0,
        wickets: 0,
        wides: 0,
        noballs: 0,
        dots: 0,
        maidens: 0,
        order: bowlersMap.size,
      });
    }
    return bowlersMap.get(name);
  };

  for (const b of inningsBalls) {
    battingTeam = b.battingTeam || battingTeam;
    bowlingTeam = b.bowlingTeam || bowlingTeam;
    lastBatter = b.batter;
    lastNonStriker = b.nonStriker;
    lastBowler = b.bowler;

    const total = Number(b.totalRuns ?? (b.runsBat + b.runsExtra));
    runs += total;

    if (b.isLegal) {
      legalBalls += 1;
    }

    if (b.runsExtra > 0) {
      extras.total += b.runsExtra;
      if (b.extraType && Object.prototype.hasOwnProperty.call(extras, b.extraType)) {
        extras[b.extraType] += b.runsExtra;
      }
    }

    // Batter stats (wides do not count as balls faced)
    const batter = ensureBatter(b.batter);
    ensureBatter(b.nonStriker);
    if (batter) {
      if (b.extraType !== 'wide') {
        batter.balls += 1;
      }
      batter.runs += b.runsBat;
      if (b.runsBat === 4) batter.fours += 1;
      if (b.runsBat === 6) batter.sixes += 1;
    }

    // Bowler stats (byes & legbyes do not count against bowler runs)
    const bowler = ensureBowler(b.bowler);
    if (bowler) {
      if (b.isLegal) bowler.legalBalls += 1;
      const chargedToBowler =
        b.extraType === 'bye' || b.extraType === 'legbye' ? b.runsBat : total;
      bowler.runs += chargedToBowler;
      if (b.extraType === 'wide') bowler.wides += 1;
      if (b.extraType === 'noball') bowler.noballs += 1;
      if (b.isLegal && chargedToBowler === 0) bowler.dots += 1;
      if (b.isWicket && b.wicketType !== 'run out') {
        bowler.wickets += 1;
      }
    }

    // Wicket handling
    if (b.isWicket) {
      wickets += 1;
      const dismissedName = b.dismissedPlayer || b.batter;
      const dismissedBatter = ensureBatter(dismissedName);
      if (dismissedBatter) {
        dismissedBatter.isOut = true;
        dismissedBatter.bowler = b.bowler;
        if (b.wicketType === 'run out') {
          dismissedBatter.dismissal = 'run out';
        } else if (b.wicketType === 'caught') {
          dismissedBatter.dismissal = `c fielder b ${b.bowler}`;
        } else if (b.wicketType === 'lbw') {
          dismissedBatter.dismissal = `lbw b ${b.bowler}`;
        } else if (b.wicketType === 'stumped') {
          dismissedBatter.dismissal = `st wk b ${b.bowler}`;
        } else {
          dismissedBatter.dismissal = `b ${b.bowler}`;
        }
      }
      fallOfWickets.push({
        wicket: wickets,
        runs,
        over: formatOvers(legalBalls),
        player: dismissedName,
        wicketType: b.wicketType || 'bowled',
        bowler: b.bowler,
        seq: b.seq,
      });
    }

    // Over-by-over summary
    if (!oversMap.has(b.over)) {
      oversMap.set(b.over, {
        over: b.over,
        overDisplay: b.over + 1,
        bowler: b.bowler,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        balls: [],
        isComplete: false,
      });
    }
    const overEntry = oversMap.get(b.over);
    overEntry.runs += total;
    if (b.isWicket) overEntry.wickets += 1;
    if (b.isLegal) overEntry.legalBalls += 1;
    overEntry.isComplete = overEntry.legalBalls >= 6;
    overEntry.balls.push({
      seq: b.seq,
      label: b.isWicket
        ? 'W'
        : b.extraType === 'wide'
        ? `${total > 1 ? total : ''}WD`
        : b.extraType === 'noball'
        ? `${total > 1 ? total : ''}NB`
        : b.extraType === 'bye'
        ? `${total}B`
        : b.extraType === 'legbye'
        ? `${total}LB`
        : String(b.runsBat),
      totalRuns: total,
      isWicket: b.isWicket,
      isBoundary: b.runsBat === 4,
      isSix: b.runsBat === 6,
      isLegal: b.isLegal,
    });
  }

  // Maiden overs
  const bowlerMaidenCounts = new Map();
  for (const ov of oversMap.values()) {
    if (ov.isComplete && ov.runs === 0) {
      bowlerMaidenCounts.set(ov.bowler, (bowlerMaidenCounts.get(ov.bowler) || 0) + 1);
    }
  }

  const batters = Array.from(battersMap.values())
    .sort((a, b) => a.order - b.order)
    .map((bt) => ({
      name: bt.name,
      runs: bt.runs,
      balls: bt.balls,
      fours: bt.fours,
      sixes: bt.sixes,
      strikeRate: computeStrikeRate(bt.runs, bt.balls),
      isOut: bt.isOut,
      dismissal: bt.dismissal,
      isOnStrike: bt.name === lastBatter && !bt.isOut,
    }));

  const bowlers = Array.from(bowlersMap.values())
    .sort((a, b) => a.order - b.order)
    .map((bw) => ({
      name: bw.name,
      overs: formatOvers(bw.legalBalls),
      legalBalls: bw.legalBalls,
      maidens: bowlerMaidenCounts.get(bw.name) || 0,
      runs: bw.runs,
      wickets: bw.wickets,
      economy: computeEconomy(bw.runs, bw.legalBalls),
      wides: bw.wides,
      noballs: bw.noballs,
      dots: bw.dots,
      isCurrent: bw.name === lastBowler,
    }));

  const overs = Array.from(oversMap.values()).sort((a, b) => a.over - b.over);

  // Current not-out batters on field
  const activeBatters = batters.filter((bt) => !bt.isOut);
  const currentOverNumber = Math.floor(legalBalls / 6);
  const currentOverObj = oversMap.get(currentOverNumber) || null;
  const ballsRemaining = Math.max(0, totalOvers * 6 - legalBalls);

  return {
    innings: inningsNumber,
    battingTeam,
    bowlingTeam,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: computeRunRate(runs, legalBalls),
    ballsRemaining,
    totalOvers,
    currentOver: currentOverNumber,
    currentOverBalls: currentOverObj ? currentOverObj.balls : [],
    extras,
    batters,
    activeBatters,
    bowlers,
    currentBowler: bowlers.find((bw) => bw.name === lastBowler) || null,
    lastBatter,
    lastNonStriker,
    fallOfWickets,
    oversBreakdown: overs,
    ballCount: inningsBalls.length,
    lastSeq: inningsBalls.length > 0 ? inningsBalls[inningsBalls.length - 1].seq : 0,
    isComplete: wickets >= 10 || legalBalls >= totalOvers * 6,
  };
}

export function buildMatchScorecard(match, balls) {
  const innings1 = buildInningsScorecard(balls, 1, match.teams?.[0], match.totalOvers);
  const innings2 = buildInningsScorecard(balls, 2, match.teams?.[1], match.totalOvers);
  const hasInnings2 = innings2.ballCount > 0 || match.currentInnings === 2;

  const active = hasInnings2 ? innings2 : innings1;
  const target = hasInnings2 ? innings1.runs + 1 : null;
  const runsNeeded = target !== null ? Math.max(0, target - innings2.runs) : null;
  const requiredRunRate =
    target !== null && innings2.ballsRemaining > 0
      ? ((runsNeeded * 6) / innings2.ballsRemaining).toFixed(2)
      : target !== null && runsNeeded === 0
      ? '0.00'
      : null;

  const lastBall = balls.length > 0 ? balls[balls.length - 1] : null;
  const lastSeq = lastBall ? lastBall.seq : 0;

  // Next open prediction over for the active innings
  const nextPredictableOver = Math.floor(active.legalBalls / 6) + (active.legalBalls % 6 === 0 && active.legalBalls > 0 ? 0 : 1);
  // Actually: if 0.0 (no balls bowled in over 0 yet), over 0 is predictable; once over 0 starts (0.1+), over 1 is next!
  const activeOverHasStarted = active.oversBreakdown.some(
    (ov) => ov.over === active.currentOver && ov.balls.length > 0
  );
  const openOver = activeOverHasStarted ? active.currentOver + 1 : active.currentOver;

  return {
    matchId: match.matchId,
    title: match.title,
    subtitle: match.subtitle,
    venue: match.venue,
    format: match.format,
    totalOvers: match.totalOvers,
    status: match.status,
    toss: match.toss,
    teams: match.teams,
    currentInnings: hasInnings2 ? 2 : 1,
    runs: active.runs,
    wickets: active.wickets,
    overs: active.overs,
    legalBalls: active.legalBalls,
    runRate: active.runRate,
    battingTeam: active.battingTeam,
    bowlingTeam: active.bowlingTeam,
    target,
    runsNeeded,
    ballsRemaining: active.ballsRemaining,
    requiredRunRate,
    result: match.result || '',
    cycleNumber: match.cycleNumber || 1,
    lastSeq,
    openPrediction: {
      innings: hasInnings2 ? 2 : 1,
      over: openOver,
      overDisplay: openOver + 1,
      isOpen: match.status === 'live' && openOver < match.totalOvers,
    },
    activeInnings: active,
    innings: hasInnings2 ? [innings1, innings2] : [innings1],
    inningsSummaries: match.inningsSummaries || [],
    updatedAt: new Date().toISOString(),
  };
}
