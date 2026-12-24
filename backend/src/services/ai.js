import { config } from '../config.js';

/**
 * Unified optional LLM caller supporting Gemini and OpenAI-compatible endpoints (OpenAI, Groq, OpenRouter).
 * Returns null if no API key is configured or if the call fails/times out, so callers cleanly fall back.
 */
async function callLLM(systemPrompt, userPrompt, { maxTokens = 160, temperature = 0.2, timeoutMs = 4500 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (config.geminiApiKey) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        config.geminiModel
      )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            maxOutputTokens: maxTokens,
            temperature,
          },
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      return text || null;
    }

    if (config.openaiApiKey) {
      const url = `${config.openaiBaseUrl}/chat/completions`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.openaiApiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: config.openaiModel,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          max_tokens: maxTokens,
          temperature,
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content?.trim();
      return text || null;
    }

    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* -------------------------------------------------------------------------- */
/* 1. Grounded One-Line Ball Commentary (M6a)                                 */
/* -------------------------------------------------------------------------- */

function deterministicCommentary(ball) {
  const { bowler, batter, overLabel, runsBat, runsExtra, totalRuns, extraType, isWicket, wicketType, dismissedPlayer } = ball;

  if (isWicket) {
    const out = dismissedPlayer || batter;
    const mode = wicketType || 'bowled';
    const templates = {
      bowled: `${overLabel} ${bowler} to ${batter}: OUT! Clean bowled! ${out} walks back after ${bowler} shatters the stumps.`,
      caught: `${overLabel} ${bowler} to ${batter}: WICKET! ${out} is caught out! Big breakthrough for ${ball.bowlingTeam}.`,
      lbw: `${overLabel} ${bowler} to ${batter}: OUT! LBW! Umpire raises the finger and ${out} has to depart.`,
      stumped: `${overLabel} ${bowler} to ${batter}: WICKET! ${out} is stumped cleanly behind the stumps.`,
      'run out': `${overLabel} ${bowler} to ${batter}: WICKET! Run out! Mix-up in the middle and ${out} is short of the crease.`,
    };
    return templates[mode] || `${overLabel} ${bowler} to ${batter}: WICKET! ${out} is dismissed (${mode}).`;
  }

  if (extraType === 'wide') {
    return `${overLabel} ${bowler} to ${batter}: Wide ball, ${totalRuns} extra run${totalRuns === 1 ? '' : 's'} added to ${ball.battingTeam}.`;
  }
  if (extraType === 'noball') {
    return `${overLabel} ${bowler} to ${batter}: No ball! ${totalRuns} run${totalRuns === 1 ? '' : 's'} scored (${runsBat} off the bat, ${runsExtra} extra).`;
  }
  if (extraType === 'bye') {
    return `${overLabel} ${bowler} to ${batter}: ${totalRuns} bye${totalRuns === 1 ? '' : 's'} taken as the batters sneak through.`;
  }
  if (extraType === 'legbye') {
    return `${overLabel} ${bowler} to ${batter}: ${totalRuns} leg bye${totalRuns === 1 ? '' : 's'}, off the pad into space.`;
  }

  if (runsBat === 6) {
    return `${overLabel} ${bowler} to ${batter}: SIX! Massive hit by ${batter} for 6 runs!`;
  }
  if (runsBat === 4) {
    return `${overLabel} ${bowler} to ${batter}: FOUR! Cracked away by ${batter} to the boundary for 4 runs.`;
  }
  if (runsBat === 3) {
    return `${overLabel} ${bowler} to ${batter}: Good running between the wickets, 3 runs to ${batter}.`;
  }
  if (runsBat === 2) {
    return `${overLabel} ${bowler} to ${batter}: Driven into the gap for a sharp couple — 2 runs to ${batter}.`;
  }
  if (runsBat === 1) {
    return `${overLabel} ${bowler} to ${batter}: Worked away calmly for a single — 1 run.`;
  }
  return `${overLabel} ${bowler} to ${batter}: Dot ball, no run scored.`;
}

export async function generateBallCommentary(ball) {
  const hasLLM = Boolean(config.geminiApiKey || config.openaiApiKey);
  if (hasLLM) {
    const systemPrompt =
      'You are a concise cricket commentator. Write EXACTLY ONE lively sentence describing ONLY the given delivery. Never invent match totals, weather, crowds, shot distances, or stats not present in the input JSON.';
    const payload = {
      over: ball.overLabel,
      battingTeam: ball.battingTeam,
      bowlingTeam: ball.bowlingTeam,
      batter: ball.batter,
      bowler: ball.bowler,
      runsBat: ball.runsBat,
      runsExtra: ball.runsExtra,
      totalRuns: ball.totalRuns,
      extraType: ball.extraType,
      isWicket: ball.isWicket,
      wicketType: ball.wicketType,
      dismissedPlayer: ball.dismissedPlayer,
    };
    const llmText = await callLLM(systemPrompt, JSON.stringify(payload), {
      maxTokens: 70,
      temperature: 0.4,
      timeoutMs: 3500,
    });
    if (llmText) {
      return { text: llmText.replace(/\s+/g, ' ').trim(), source: 'llm' };
    }
  }
  return { text: deterministicCommentary(ball), source: 'template' };
}

/* -------------------------------------------------------------------------- */
/* 2. Fan Chat AI Moderation (M5)                                             */
/* -------------------------------------------------------------------------- */

// Normalize common leetspeak / obfuscations for reliable abuse detection
function normalizeForModeration(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[5$]/g, 's')
    .replace(/[7]/g, 't')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/(.)\1{2,}/g, '$1$1')
    .replace(/\s+/g, ' ')
    .trim();
}

const ABUSIVE_PATTERNS = [
  /\b(fuck|fucker|fucking|fck|fuk|mf|motherfucker)\b/,
  /\b(shit|bullshit|bitch|asshole|arsehole|bastard|dick|cunt|prick|slut|whore|twat)\b/,
  /\b(idiot|moron|stupid|loser|scum|trash|pathetic|shut up|dumbass|retard|retarded)\b/,
  /\b(kill yourself|kys|go die|i will kill|stab you|beat you up|hope you die)\b/,
  /\b(nigger|nigga|faggot|fag|chink|paki|spic|kike)\b/,
  /\b(mc|bc|bhenchod|madarchod|chutiya|gandu|harami|kutta|kamina|sala|randi)\b/,
  /\b(hate all|terrorist|subhuman)\b/,
];

export async function moderateChatMessage(text) {
  const raw = String(text || '').trim();
  if (!raw) {
    return { allowed: false, reason: 'Message cannot be empty.' };
  }
  if (raw.length > 400) {
    return { allowed: false, reason: 'Message must be 400 characters or fewer.' };
  }

  // Deterministic rule check first (fast, reliable, always blocks obvious abuse even offline)
  const normalized = normalizeForModeration(raw);
  const compact = raw.toLowerCase().replace(/[^a-z]/g, '');
  for (const pattern of ABUSIVE_PATTERNS) {
    if (pattern.test(normalized) || pattern.test(raw.toLowerCase())) {
      return {
        allowed: false,
        reason: 'Message blocked by moderation: abusive, hateful, or harassing language is not allowed.',
      };
    }
  }
  // Catch space-separated profanity like "f u c k" or "i d i o t"
  if (/(fuck|bitch|shit|asshole|nigger|faggot|chutiya|madarchod|bhenchod|kys)/.test(compact)) {
    return {
      allowed: false,
      reason: 'Message blocked by moderation: abusive or obfuscated profanity detected.',
    };
  }

  // Optional LLM moderation pass for subtle harassment/hate speech
  if (config.geminiApiKey || config.openaiApiKey) {
    const systemPrompt =
      'You are a strict live cricket fan-chat moderator. Classify if the message contains harassment, hate speech, threats, sexual abuse, severe insults, or spam. Reply with ONLY valid JSON: {"allowed": true} or {"allowed": false, "reason": "short reason"}.';
    const llmReply = await callLLM(systemPrompt, raw, {
      maxTokens: 60,
      temperature: 0,
      timeoutMs: 3000,
    });
    if (llmReply) {
      try {
        const jsonMatch = llmReply.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (parsed.allowed === false) {
            return {
              allowed: false,
              reason: parsed.reason || 'Message blocked by AI moderation.',
            };
          }
        }
      } catch {
        // Ignore malformed LLM response; deterministic check already passed
      }
    }
  }

  return { allowed: true, reason: null };
}

/* -------------------------------------------------------------------------- */
/* 3. Grounded "Ask the Match" QA (M6b)                                       */
/* -------------------------------------------------------------------------- */

function buildFactSheet(scorecard, balls) {
  const allBatters = [];
  const allBowlers = [];
  for (const inn of scorecard.innings) {
    for (const bt of inn.batters) {
      allBatters.push({ ...bt, innings: inn.innings, team: inn.battingTeam });
    }
    for (const bw of inn.bowlers) {
      allBowlers.push({ ...bw, innings: inn.innings, team: inn.bowlingTeam });
    }
  }

  const topScorer = [...allBatters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0] || null;
  const topWicketTaker = [...allBowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0] || null;
  const recentBalls = balls.slice(-6).map((b) => ({
    seq: b.seq,
    over: b.overLabel,
    batter: b.batter,
    bowler: b.bowler,
    totalRuns: b.totalRuns,
    extraType: b.extraType,
    isWicket: b.isWicket,
    wicketType: b.wicketType,
    commentary: b.commentary,
  }));

  return {
    title: scorecard.title,
    venue: scorecard.venue,
    toss: scorecard.toss,
    status: scorecard.status,
    currentInnings: scorecard.currentInnings,
    battingTeam: scorecard.battingTeam,
    bowlingTeam: scorecard.bowlingTeam,
    score: `${scorecard.runs}/${scorecard.wickets}`,
    runs: scorecard.runs,
    wickets: scorecard.wickets,
    overs: scorecard.overs,
    runRate: scorecard.runRate,
    target: scorecard.target,
    runsNeeded: scorecard.runsNeeded,
    ballsRemaining: scorecard.ballsRemaining,
    requiredRunRate: scorecard.requiredRunRate,
    totalBallsRecorded: balls.length,
    topScorer,
    topWicketTaker,
    innings: scorecard.innings.map((inn) => ({
      innings: inn.innings,
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: inn.overs,
      runRate: inn.runRate,
      extras: inn.extras,
      batters: inn.batters.map((b) => ({
        name: b.name,
        runs: b.runs,
        balls: b.balls,
        fours: b.fours,
        sixes: b.sixes,
        strikeRate: b.strikeRate,
        dismissal: b.dismissal,
      })),
      bowlers: inn.bowlers.map((b) => ({
        name: b.name,
        overs: b.overs,
        runs: b.runs,
        wickets: b.wickets,
        economy: b.economy,
        maidens: b.maidens,
      })),
      fallOfWickets: inn.fallOfWickets,
    })),
    recentBalls,
  };
}

/**
 * Checks if a question asks for external / unrecorded information that cannot be derived from match data.
 */
function isUnanswerableQuestion(q) {
  const unanswerablePatterns = [
    /\b(weather|rain|temperature|humidity|pitch report|wind)\b/,
    /\b(salary|net worth|contract|ipl price|auction|paid|money|endorsement)\b/,
    /\b(age|birthday|born|wife|married|height|family|nationality|hometown)\b/,
    /\b(next match|world cup|champion|career|all[- ]time|history|ranking|icc)\b/,
    /\b(president|prime minister|capital of|stock|crypto|bitcoin|recipe|movie)\b/,
    /\b(who will win|guarantee|probability|win predictor|bet|odds)\b/,
    /\b(speed|km\/h|mph|swing|spin rate|exit velocity|distance in meters|wagon wheel|pitch map)\b/,
    /\b(attendance|crowd size|ticket|tv rating|viewers|umpire name|commentator name)\b/,
  ];
  return unanswerablePatterns.some((re) => re.test(q));
}

function deterministicAnswer(question, facts) {
  const q = question.toLowerCase().trim();

  if (!q) {
    return "Please ask a question about the match (for example: 'What is the score?', 'Who is the top scorer?', or 'Who took the most wickets?').";
  }

  if (isUnanswerableQuestion(q)) {
    return "I can't answer that from the stored match data. I only have ball-by-ball deliveries, scorecard totals, batter/bowler figures, extras, and fall of wickets for this match.";
  }

  if (facts.totalBallsRecorded === 0) {
    return `No balls have been bowled yet in ${facts.title}. Once deliveries are recorded, I can answer questions from the live scorecard.`;
  }

  // Top scorer / most runs
  if (/(top scorer|highest scorer|most runs|leading run|best batter|best batsman)/.test(q)) {
    if (!facts.topScorer) return "No batting data is recorded yet.";
    const t = facts.topScorer;
    return `The top scorer so far is ${t.name} (${t.team}, Innings ${t.innings}) with ${t.runs} runs off ${t.balls} balls (${t.fours} fours, ${t.sixes} sixes, SR ${t.strikeRate}).`;
  }

  // Top wicket taker / best bowler / most wickets
  if (/(most wickets|top wicket|leading wicket|best bowler|highest wicket)/.test(q)) {
    if (!facts.topWicketTaker || facts.topWicketTaker.wickets === 0) {
      return "No wickets have fallen yet in the stored match data.";
    }
    const bw = facts.topWicketTaker;
    return `The leading wicket-taker is ${bw.name} (${bw.team}, Innings ${bw.innings}) with ${bw.wickets} wicket${bw.wickets === 1 ? '' : 's'} for ${bw.runs} runs in ${bw.overs} overs (economy ${bw.economy}).`;
  }

  // Specific player stats lookup
  const allBatters = facts.innings.flatMap((i) => i.batters.map((b) => ({ ...b, team: i.battingTeam, innings: i.innings })));
  const allBowlers = facts.innings.flatMap((i) => i.bowlers.map((b) => ({ ...b, team: i.bowlingTeam, innings: i.innings })));
  const matchedBatter = allBatters.find((b) => q.includes(b.name.toLowerCase()) || q.includes(b.name.split(' ').pop().toLowerCase()));
  const matchedBowler = allBowlers.find((b) => q.includes(b.name.toLowerCase()) || q.includes(b.name.split(' ').pop().toLowerCase()));

  if ((matchedBatter || matchedBowler) && /(how many|stats|score|figure|runs|wicket|did|playing)/.test(q)) {
    const parts = [];
    if (matchedBatter) {
      parts.push(
        `${matchedBatter.name} has scored ${matchedBatter.runs} runs off ${matchedBatter.balls} balls (${matchedBatter.fours} fours, ${matchedBatter.sixes} sixes, SR ${matchedBatter.strikeRate}, ${matchedBatter.dismissal}).`
      );
    }
    if (matchedBowler) {
      parts.push(
        `With the ball, ${matchedBowler.name} has figures of ${matchedBowler.wickets}/${matchedBowler.runs} in ${matchedBowler.overs} overs (economy ${matchedBowler.economy}).`
      );
    }
    return parts.join(' ');
  }

  // Current score / overs / run rate
  if (/(score|total|runs|overs|run rate|rrr|target|need|chase|status)/.test(q)) {
    let ans = `${facts.battingTeam} are currently ${facts.runs}/${facts.wickets} after ${facts.overs} overs (run rate ${facts.runRate}).`;
    if (facts.target !== null) {
      ans += ` Target is ${facts.target}; ${facts.battingTeam} need ${facts.runsNeeded} more run${facts.runsNeeded === 1 ? '' : 's'} from ${facts.ballsRemaining} ball${facts.ballsRemaining === 1 ? '' : 's'} (RRR ${facts.requiredRunRate}).`;
    }
    return ans;
  }

  // Wickets / fall of wickets
  if (/(wicket|dismiss|out|fall of wickets|fow)/.test(q)) {
    const activeInn = facts.innings[facts.currentInnings - 1];
    if (!activeInn || activeInn.fallOfWickets.length === 0) {
      return `No wickets have fallen yet in innings ${facts.currentInnings} (${facts.battingTeam}).`;
    }
    const list = activeInn.fallOfWickets
      .map((w) => `${w.player} (${w.wicketType} b ${w.bowler} at ${w.runs}/${w.wicket}, ${w.over} ov)`)
      .join('; ');
    return `Fall of wickets for ${activeInn.battingTeam}: ${list}.`;
  }

  // Extras
  if (/(extra|wide|no ball|noball|bye|legbye)/.test(q)) {
    const activeInn = facts.innings[facts.currentInnings - 1];
    const ex = activeInn.extras;
    return `${activeInn.battingTeam} extras: ${ex.total} total (${ex.wide} wides, ${ex.noball} no-balls, ${ex.bye} byes, ${ex.legbye} leg-byes).`;
  }

  // Toss / venue
  if (/(toss|venue|stadium|where|ground)/.test(q)) {
    return `${facts.title} is at ${facts.venue}. ${facts.toss}.`;
  }

  // Last / recent balls
  if (/(last ball|recent|previous ball|latest)/.test(q)) {
    const last = facts.recentBalls[facts.recentBalls.length - 1];
    if (!last) return 'No deliveries recorded yet.';
    return `Latest delivery (${last.over}): ${last.bowler} to ${last.batter} — ${last.totalRuns} run${last.totalRuns === 1 ? '' : 's'}${last.isWicket ? `, WICKET (${last.wicketType})` : ''}${last.extraType ? ` (${last.extraType})` : ''}.`;
  }

  // Boundaries
  if (/(six|four|boundary|boundaries)/.test(q)) {
    const fours = allBatters.reduce((s, b) => s + b.fours, 0);
    const sixes = allBatters.reduce((s, b) => s + b.sixes, 0);
    return `Across the recorded match data, there have been ${fours} fours and ${sixes} sixes.`;
  }

  // Default refusal when data cannot confidently answer the question
  return "I couldn't verify an answer to that from the stored match data. Try asking about the current score, top scorer, leading wicket-taker, extras, fall of wickets, target, toss, venue, or a specific player's figures.";
}

/**
 * Guardrail: verify that every integer/decimal number appearing in an LLM answer
 * actually appears somewhere in the serialized match fact sheet (prevents hallucinated stats).
 */
function hasUnverifiedNumbers(answerText, facts) {
  const factStr = JSON.stringify(facts);
  const allowedNumbers = new Set(factStr.match(/\d+(?:\.\d+)?/g) || []);
  // Allow common small structural numbers like "1st", "2nd" or "0"
  allowedNumbers.add('0');
  allowedNumbers.add('1');
  allowedNumbers.add('2');
  const answerNumbers = answerText.match(/\d+(?:\.\d+)?/g) || [];
  return answerNumbers.some((n) => !allowedNumbers.has(n));
}

export async function answerMatchQuestion(question, scorecard, balls) {
  const facts = buildFactSheet(scorecard, balls);
  const q = String(question || '').trim();

  if (!q) {
    return { answer: deterministicAnswer(q, facts), grounded: true, source: 'rules' };
  }

  if (isUnanswerableQuestion(q)) {
    return { answer: deterministicAnswer(q, facts), grounded: true, source: 'guardrail-refusal' };
  }

  if (config.geminiApiKey || config.openaiApiKey) {
    const systemPrompt = [
      'You are Krikbuzz Live AI, a strict cricket match assistant.',
      'Answer the user question using ONLY the provided MATCH_DATA JSON.',
      'CRITICAL RULES:',
      '1. Never invent, estimate, or extrapolate ANY statistic or number.',
      '2. If the MATCH_DATA does not contain enough information to answer, clearly refuse by saying you cannot answer from the stored match data.',
      '3. Keep answers concise (1 to 3 sentences).',
    ].join('\n');

    const llmAnswer = await callLLM(
      systemPrompt,
      `MATCH_DATA:\n${JSON.stringify(facts)}\n\nQUESTION: ${q}`,
      { maxTokens: 160, temperature: 0, timeoutMs: 5000 }
    );

    if (llmAnswer) {
      // Post-generation number verification guardrail
      if (hasUnverifiedNumbers(llmAnswer, facts)) {
        return {
          answer: deterministicAnswer(q, facts),
          grounded: true,
          source: 'guardrail-fallback',
        };
      }
      return {
        answer: llmAnswer.trim(),
        grounded: true,
        source: 'llm',
      };
    }
  }

  return {
    answer: deterministicAnswer(q, facts),
    grounded: true,
    source: 'grounded-engine',
  };
}

/* -------------------------------------------------------------------------- */
/* 4. Innings Summary with 3 Highlights (G2)                                  */
/* -------------------------------------------------------------------------- */

export async function generateInningsSummary(inningsCard) {
  const topBatter = [...inningsCard.batters].sort((a, b) => b.runs - a.runs)[0];
  const topBowler = [...inningsCard.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  const bestOver = [...inningsCard.oversBreakdown].sort((a, b) => b.runs - a.runs)[0];

  const fallbackHighlights = [
    topBatter
      ? `Top knock: ${topBatter.name} smashed ${topBatter.runs} off ${topBatter.balls} balls (${topBatter.fours} fours, ${topBatter.sixes} sixes).`
      : `${inningsCard.battingTeam} posted ${inningsCard.runs}/${inningsCard.wickets}.`,
    topBowler
      ? `Standout bowler: ${topBowler.name} returned figures of ${topBowler.wickets}/${topBowler.runs} in ${topBowler.overs} overs.`
      : `${inningsCard.bowlingTeam} bowled ${inningsCard.overs} overs.`,
    bestOver
      ? `Biggest over: Over ${bestOver.overDisplay} yielded ${bestOver.runs} runs (${bestOver.wickets} wicket${bestOver.wickets === 1 ? '' : 's'}).`
      : `Final run rate stood at ${inningsCard.runRate}.`,
  ];

  const fallbackSummary = `${inningsCard.battingTeam} finished innings ${inningsCard.innings} at ${inningsCard.runs}/${inningsCard.wickets} in ${inningsCard.overs} overs (run rate ${inningsCard.runRate}).`;

  if (config.geminiApiKey || config.openaiApiKey) {
    const systemPrompt =
      'Write a concise cricket innings summary and EXACTLY 3 bullet highlights using ONLY the supplied JSON stats. Reply with valid JSON: {"summary": "...", "highlights": ["...", "...", "..."]}.';
    const data = {
      innings: inningsCard.innings,
      battingTeam: inningsCard.battingTeam,
      bowlingTeam: inningsCard.bowlingTeam,
      runs: inningsCard.runs,
      wickets: inningsCard.wickets,
      overs: inningsCard.overs,
      runRate: inningsCard.runRate,
      topBatter,
      topBowler,
      bestOver: bestOver ? { over: bestOver.overDisplay, runs: bestOver.runs, wickets: bestOver.wickets } : null,
    };
    const reply = await callLLM(systemPrompt, JSON.stringify(data), {
      maxTokens: 200,
      temperature: 0.2,
      timeoutMs: 4500,
    });
    if (reply) {
      try {
        const match = reply.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          if (parsed.summary && Array.isArray(parsed.highlights) && parsed.highlights.length === 3) {
            return {
              innings: inningsCard.innings,
              battingTeam: inningsCard.battingTeam,
              runs: inningsCard.runs,
              wickets: inningsCard.wickets,
              overs: inningsCard.overs,
              summary: parsed.summary,
              highlights: parsed.highlights,
              generatedAt: new Date(),
            };
          }
        }
      } catch {
        // Fallback below
      }
    }
  }

  return {
    innings: inningsCard.innings,
    battingTeam: inningsCard.battingTeam,
    runs: inningsCard.runs,
    wickets: inningsCard.wickets,
    overs: inningsCard.overs,
    summary: fallbackSummary,
    highlights: fallbackHighlights,
    generatedAt: new Date(),
  };
}
