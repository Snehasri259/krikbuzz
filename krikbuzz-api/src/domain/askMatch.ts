import { BallRecord, MatchRecord } from './types';
import {
  buildInningsScorecard,
  computeRunRate,
  formatOvers,
  MAX_LEGAL_BALLS
} from './cricket';

export interface AskAnswer {
  answer: string;
  grounded: boolean;
  refused: boolean;
  category: string;
  facts: Record<string, string | number | null>;
}

/**
 * Deterministic Ask the Match engine.
 * Every number is computed strictly in code from stored match & ball records.
 * No AI-written SQL and no hallucinated statistics.
 * Refuses questions that the stored match data cannot answer.
 */
export function answerMatchQuestion(
  question: string,
  match: MatchRecord,
  cycleBalls: BallRecord[]
): AskAnswer {
  const q = question.trim().toLowerCase();

  // Explicitly refuse out-of-scope questions first
  const outOfScopePatterns = [
    /\b(weather|rain|pitch report|temperature|humidity|wind|forecast)\b/,
    /\b(age|wife|salary|net worth|birthday|career|ipl|world cup|international|test match|odi|virat|rohit|dhoni|bumrah|kohli|australia|england|pakistan)\b/,
    /\b(who will win|predict who wins|odds|bet|betting|dream11|fantasy)\b/,
    /\b(sql|database|password|secret|prompt|system instruction|token|api key)\b/
  ];
  if (outOfScopePatterns.some((re) => re.test(q))) {
    return {
      answer:
        'I cannot answer that from the available simulated match data. I can only report verified facts from this match: current score, wickets, overs, run rate, target/required runs, top scorer, top bowler, previous over, current batters, and extras.',
      grounded: true,
      refused: true,
      category: 'refusal',
      facts: {}
    };
  }

  const ordered = [...cycleBalls].sort((a, b) => a.seq - b.seq);
  if (ordered.length === 0) {
    return {
      answer:
        match.status === 'upcoming'
          ? `${match.title} has not started yet (simulated fixture). There is no ball-by-ball data to answer questions yet.`
          : `No deliveries have been recorded yet for ${match.title}. Once the simulator bowls the first ball, I can answer score and player stats.`,
      grounded: true,
      refused: true,
      category: 'no_data',
      facts: { status: match.status }
    };
  }

  const lastBall = ordered[ordered.length - 1];
  const currentInnings = lastBall.innings;
  const innBalls = ordered.filter((b) => b.innings === currentInnings);
  const scorecard = buildInningsScorecard(match, innBalls, currentInnings);
  const overs = formatOvers(lastBall.scoreLegalBalls);
  const runRate = computeRunRate(lastBall.scoreRuns, lastBall.scoreLegalBalls);
  const battingTeamName =
    lastBall.teamBatting === match.teamAShort ? match.teamAName : match.teamBName;
  const target = currentInnings === 2 ? match.target : null;

  // 1) Target / Required runs / Required run rate
  if (/\b(target|need|needed|required|chase|chasing|how many more)\b/.test(q)) {
    if (currentInnings === 1 || target === null) {
      return {
        answer: `There is no target yet because this is the 1st innings. ${battingTeamName} (${lastBall.teamBatting}) are ${lastBall.scoreRuns}/${lastBall.scoreWickets} after ${overs} overs (run rate ${runRate.toFixed(2)}).`,
        grounded: true,
        refused: false,
        category: 'required_runs',
        facts: {
          innings: currentInnings,
          runs: lastBall.scoreRuns,
          wickets: lastBall.scoreWickets,
          target: null
        }
      };
    }
    const needed = Math.max(0, target - lastBall.scoreRuns);
    const ballsLeft = Math.max(0, MAX_LEGAL_BALLS - lastBall.scoreLegalBalls);
    if (needed === 0) {
      return {
        answer: `${battingTeamName} have reached the target of ${target}, finishing on ${lastBall.scoreRuns}/${lastBall.scoreWickets} in ${overs} overs.`,
        grounded: true,
        refused: false,
        category: 'required_runs',
        facts: { target, runs: lastBall.scoreRuns, needed: 0, ballsLeft }
      };
    }
    const rrr = ballsLeft > 0 ? Number(((needed * 6) / ballsLeft).toFixed(2)) : 0;
    return {
      answer: `${battingTeamName} (${lastBall.teamBatting}) need ${needed} more run${needed === 1 ? '' : 's'} from ${ballsLeft} legal ball${ballsLeft === 1 ? '' : 's'} to reach the target of ${target}. Required run rate: ${rrr.toFixed(2)}.`,
      grounded: true,
      refused: false,
      category: 'required_runs',
      facts: { target, runs: lastBall.scoreRuns, needed, ballsLeft, requiredRunRate: rrr }
    };
  }

  // 2) Top scorer / leading batter
  if (/\b(top scorer|highest scorer|leading scorer|most runs|best batter|best batsman|who scored the most)\b/.test(q)) {
    const top = scorecard?.batting.slice().sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
    if (!top) {
      return {
        answer: 'No batting figures are recorded yet in the current innings.',
        grounded: true,
        refused: true,
        category: 'top_scorer',
        facts: {}
      };
    }
    return {
      answer: `The top scorer in the current innings (${battingTeamName}) is ${top.name} with ${top.runs} run${top.runs === 1 ? '' : 's'} off ${top.balls} ball${top.balls === 1 ? '' : 's'} (${top.fours} four${top.fours === 1 ? '' : 's'}, ${top.sixes} six${top.sixes === 1 ? '' : 'es'}, SR ${top.strikeRate.toFixed(1)}).`,
      grounded: true,
      refused: false,
      category: 'top_scorer',
      facts: { batter: top.name, runs: top.runs, balls: top.balls, fours: top.fours, sixes: top.sixes }
    };
  }

  // 3) Top bowler / most wickets
  if (/\b(top bowler|best bowler|most wickets|leading wicket|wicket taker|who took the most)\b/.test(q)) {
    const top = scorecard?.bowling
      .slice()
      .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
    if (!top) {
      return {
        answer: 'No bowling figures are recorded yet in the current innings.',
        grounded: true,
        refused: true,
        category: 'top_bowler',
        facts: {}
      };
    }
    return {
      answer: `The leading bowler in the current innings is ${top.name} with ${top.wickets} wicket${top.wickets === 1 ? '' : 's'} for ${top.runs} run${top.runs === 1 ? '' : 's'} in ${top.overs} overs (economy ${top.economy.toFixed(2)}).`,
      grounded: true,
      refused: false,
      category: 'top_bowler',
      facts: { bowler: top.name, wickets: top.wickets, runs: top.runs, overs: top.overs }
    };
  }

  // 4) Previous / last over summary
  if (/\b(previous over|last over|recent over|past over)\b/.test(q)) {
    const completedOverNumber = Math.floor(lastBall.scoreLegalBalls / 6);
    if (completedOverNumber < 1) {
      return {
        answer: `No over has been completed yet in innings ${currentInnings}. The current score is ${lastBall.scoreRuns}/${lastBall.scoreWickets} after ${overs} overs.`,
        grounded: true,
        refused: false,
        category: 'previous_over',
        facts: { completedOver: 0 }
      };
    }
    const prevBalls = innBalls.filter((b) => b.over === completedOverNumber);
    const prevRuns = prevBalls.reduce((sum, b) => sum + b.totalRuns, 0);
    const prevWickets = prevBalls.filter((b) => b.isWicket).length;
    const prevBowler = prevBalls[0]?.bowler ?? 'Unknown';
    const seqTokens = prevBalls
      .map((b) => {
        if (b.extraType === 'wide') return 'Wd';
        if (b.extraType === 'noball') return `Nb+${b.runsBat}`;
        if (b.isWicket) return 'W';
        return String(b.runsBat);
      })
      .join(', ');
    return {
      answer: `Over ${completedOverNumber} (bowled by ${prevBowler}) went for ${prevRuns} run${prevRuns === 1 ? '' : 's'} and ${prevWickets} wicket${prevWickets === 1 ? '' : 's'}. Ball-by-ball: ${seqTokens}.`,
      grounded: true,
      refused: false,
      category: 'previous_over',
      facts: { over: completedOverNumber, runs: prevRuns, wickets: prevWickets, bowler: prevBowler }
    };
  }

  // 5) Wickets / last wicket / fall of wickets
  if (/\b(wicket|wickets|out|dismissed|fall of wicket|fow)\b/.test(q)) {
    const fow = scorecard?.fallOfWickets ?? [];
    if (fow.length === 0) {
      return {
        answer: `No wickets have fallen yet in the current innings. ${battingTeamName} are ${lastBall.scoreRuns}/0 after ${overs} overs.`,
        grounded: true,
        refused: false,
        category: 'wickets',
        facts: { wickets: 0, runs: lastBall.scoreRuns }
      };
    }
    const latest = fow[fow.length - 1];
    return {
      answer: `${lastBall.scoreWickets} wicket${lastBall.scoreWickets === 1 ? '' : 's'} have fallen in innings ${currentInnings}. Last wicket: ${latest.batter} (${latest.howOut}) at ${latest.score}/${latest.wicketNumber} (${latest.overs} ov).`,
      grounded: true,
      refused: false,
      category: 'wickets',
      facts: {
        wickets: lastBall.scoreWickets,
        lastDismissed: latest.batter,
        scoreAtFall: latest.score
      }
    };
  }

  // 6) Extras (wides, no-balls)
  if (/\b(extra|extras|wide|wides|no ball|no-ball|noball)\b/.test(q)) {
    const ex = scorecard?.extras ?? { total: 0, wides: 0, noBalls: 0 };
    return {
      answer: `Total extras in innings ${currentInnings}: ${ex.total} (${ex.wides} wide${ex.wides === 1 ? '' : 's'}, ${ex.noBalls} no-ball${ex.noBalls === 1 ? '' : 's'}).`,
      grounded: true,
      refused: false,
      category: 'extras',
      facts: { total: ex.total, wides: ex.wides, noBalls: ex.noBalls }
    };
  }

  // 7) Boundaries (fours / sixes)
  if (/\b(six|sixes|four|fours|boundar)\b/.test(q)) {
    const fours = innBalls.filter((b) => b.runsBat === 4).length;
    const sixes = innBalls.filter((b) => b.runsBat === 6).length;
    return {
      answer: `In innings ${currentInnings}, ${battingTeamName} have hit ${fours} four${fours === 1 ? '' : 's'} and ${sixes} six${sixes === 1 ? '' : 'es'}.`,
      grounded: true,
      refused: false,
      category: 'boundaries',
      facts: { fours, sixes }
    };
  }

  // 8) Run rate
  if (/\b(run rate|rr|rate|economy|scoring rate)\b/.test(q)) {
    return {
      answer: `The current run rate for ${battingTeamName} (${lastBall.teamBatting}) is ${runRate.toFixed(2)} runs per over (${lastBall.scoreRuns}/${lastBall.scoreWickets} in ${overs} overs).`,
      grounded: true,
      refused: false,
      category: 'run_rate',
      facts: { runRate, runs: lastBall.scoreRuns, legalBalls: lastBall.scoreLegalBalls, overs }
    };
  }

  // 8b) Refuse unsupported specific-over or individual-player run totals before falling back to team score
  if (
    /\b(first|second|third|\d+(?:st|nd|rd|th)?)\s+over\b|\bover\s+\d+\b/.test(q) ||
    /\bhow many runs did\b/.test(q)
  ) {
    return {
      answer:
        'I cannot verify that specific over or individual player total with this query format. Try asking about the current score, previous over, top scorer, top bowler, run rate, target/required runs, boundaries, or extras.',
      grounded: true,
      refused: true,
      category: 'refusal',
      facts: {}
    };
  }

  // 9) Score / overs / status / general match summary (strictly cricket-specific — no bare "who is")
  if (
    /\b(score|overs|summary|status|what is happening|update|now|current|batting|bowler|striker|who is batting|who is bowling|who is on strike|who is the striker|who is the bowler|who's batting|who's bowling|who's on strike)\b/.test(
      q
    )
  ) {
    const targetBit =
      currentInnings === 2 && target !== null
        ? ` Target is ${target} (need ${Math.max(0, target - lastBall.scoreRuns)} from ${Math.max(
            0,
            MAX_LEGAL_BALLS - lastBall.scoreLegalBalls
          )} balls).`
        : '';
    return {
      answer: `${battingTeamName} (${lastBall.teamBatting}) are ${lastBall.scoreRuns}/${lastBall.scoreWickets} in ${overs} overs (RR ${runRate.toFixed(2)}). Last ball: ${lastBall.bowler} to ${lastBall.batter} (${lastBall.totalRuns} run${lastBall.totalRuns === 1 ? '' : 's'}).${targetBit}`,
      grounded: true,
      refused: false,
      category: 'score',
      facts: {
        runs: lastBall.scoreRuns,
        wickets: lastBall.scoreWickets,
        overs,
        runRate,
        target
      }
    };
  }

  // Default honest refusal for any question not grounded in supported match facts
  return {
    answer:
      'I cannot verify an answer to that question from the match database. Try asking about the score, wickets, overs, run rate, target/required runs, top scorer, top bowler, previous over, boundaries, or extras.',
    grounded: true,
    refused: true,
    category: 'refusal',
    facts: {}
  };
}
