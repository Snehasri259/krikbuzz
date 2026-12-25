import { BallRecord, MatchRecord, PlannedBallItem } from './types';
import { buildInningsScorecard, computeRunRate, formatOvers, templateCommentary } from './cricket';

export interface InningsSummaryResult {
  matchId: string;
  cycle: number;
  innings: number;
  teamName: string;
  teamShort: string;
  scoreText: string;
  highlights: string[];
  source: 'gemini' | 'groq' | 'template';
  createdAt: string;
}

export function buildTemplateInningsSummary(
  match: MatchRecord,
  cycle: number,
  innings: number,
  inningsBalls: BallRecord[]
): InningsSummaryResult {
  const sorted = [...inningsBalls].sort((a, b) => a.seq - b.seq);
  const last = sorted[sorted.length - 1];
  const runs = last?.scoreRuns ?? 0;
  const wickets = last?.scoreWickets ?? 0;
  const legalBalls = last?.scoreLegalBalls ?? 0;
  const overs = formatOvers(legalBalls);
  const rr = computeRunRate(runs, legalBalls);
  const teamShort = last?.teamBatting ?? (innings === 2 ? match.teamBShort : match.teamAShort);
  const teamName = teamShort === match.teamAShort ? match.teamAName : match.teamBName;
  const card = buildInningsScorecard(match, sorted, innings);

  const topBatter = card?.batting.slice().sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const topBowler = card?.bowling.slice().sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  const fours = sorted.filter((b) => b.runsBat === 4).length;
  const sixes = sorted.filter((b) => b.runsBat === 6).length;

  const h1 = `${teamName} posted ${runs}/${wickets} in ${overs} overs (run rate ${rr.toFixed(2)}) with ${fours} fours and ${sixes} sixes.`;
  const h2 = topBatter
    ? `Top batter: ${topBatter.name} scored ${topBatter.runs} off ${topBatter.balls} balls (SR ${topBatter.strikeRate.toFixed(1)}).`
    : `${teamName} rotated strike steadily through the innings.`;
  const h3 = topBowler
    ? `Standout bowler: ${topBowler.name} finished with ${topBowler.wickets}/${topBowler.runs} in ${topBowler.overs} overs (econ ${topBowler.economy.toFixed(2)}).`
    : `Bowling unit conceded ${card?.extras.total ?? 0} extras across the innings.`;

  return {
    matchId: match.id,
    cycle,
    innings,
    teamName,
    teamShort,
    scoreText: `${teamShort} ${runs}/${wickets} (${overs} ov)`,
    highlights: [h1, h2, h3],
    source: 'template',
    createdAt: new Date().toISOString()
  };
}

export interface AiAdapterConfig {
  geminiApiKey: string;
  geminiModel: string;
  geminiDailyQuota: number;
  groqApiKey: string;
  groqModel: string;
}

export interface QuotaTracker {
  date: string;
  calls: number;
}

export interface CommentaryBatchResult {
  lines: string[];
  source: 'gemini' | 'groq' | 'template';
  quotaUsed: number;
  quotaDate: string;
}

export function todayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Validates that an AI-generated commentary line accurately reflects the ball
 * and does NOT invent contradicting numbers, wickets, boundaries, or extras.
 */
export function validateCommentaryLine(line: string, ball: PlannedBallItem): boolean {
  if (!line || typeof line !== 'string') return false;
  const cleaned = line.trim();
  if (cleaned.length < 15 || cleaned.length > 260) return false;
  const lower = cleaned.toLowerCase();

  // Check wicket consistency
  const claimsWicket = /\b(wicket|out|bowled|caught|lbw|stumped|dismissed|run out)\b/.test(lower);
  if (ball.isWicket && !claimsWicket) return false;
  if (!ball.isWicket && /\b(wicket|is out|is bowled|bowled him|bowled out|dismissed|caught out|stumped|lbw|run out)\b/.test(lower)) {
    return false;
  }

  // Check boundary consistency
  const mentionsSix = /\b(six|6 runs|maximum)\b/.test(lower);
  const mentionsFour = /\b(four|4 runs|boundary)\b/.test(lower);
  if (ball.runsBat === 6 && !mentionsSix) return false;
  if (ball.runsBat !== 6 && /\bsix\b|\bmaximum\b/.test(lower)) return false;
  if (ball.runsBat === 4 && !mentionsFour) return false;
  if (ball.runsBat !== 4 && /\bfour\b|\b4 runs\b/.test(lower)) return false;

  // Check extra consistency
  if (ball.extraType === 'wide' && !/\bwide\b/.test(lower)) return false;
  if (ball.extraType !== 'wide' && /\bwide\b/.test(lower)) return false;
  if (ball.extraType === 'noball' && !/\bno[- ]ball\b/.test(lower)) return false;
  if (ball.extraType !== 'noball' && /\bno[- ]ball\b/.test(lower)) return false;

  // Ensure batter or bowler last name appears when provided
  const batterLast = ball.batter.split(' ').slice(-1)[0].toLowerCase();
  const bowlerLast = ball.bowler.split(' ').slice(-1)[0].toLowerCase();
  if (!lower.includes(batterLast) && !lower.includes(bowlerLast)) return false;

  return true;
}

function buildCommentaryPrompt(balls: PlannedBallItem[]): string {
  const compact = balls.map((b, idx) => ({
    i: idx,
    over: `${b.over - 1}.${b.ballInOver}`,
    batter: b.batter,
    bowler: b.bowler,
    runsBat: b.runsBat,
    extra: b.extraType ?? 'none',
    totalRuns: b.totalRuns,
    wicket: b.isWicket ? b.wicketType ?? 'out' : 'no',
    score: `${b.scoreRuns}/${b.scoreWickets}`
  }));

  return [
    'You are a crisp T20 cricket commentator writing ONE short line (max 25 words) per delivery.',
    'STRICT RULES:',
    '- Use ONLY the facts in each JSON item. Never invent speeds, stadium names, player history, or extra numbers.',
    '- Include the batter or bowler last name.',
    '- If wicket != "no", explicitly mention WICKET and the dismissal.',
    '- If extra == "wide", explicitly say wide. If extra == "noball", explicitly say no-ball.',
    '- If runsBat == 4, say FOUR. If runsBat == 6, say SIX. Never mention FOUR/SIX for other deliveries.',
    '- Return ONLY a JSON array of strings with the exact same length as the input.',
    `INPUT:\n${JSON.stringify(compact)}`
  ].join('\n');
}

function extractJsonArray(rawText: string): string[] | null {
  try {
    const direct = JSON.parse(rawText);
    if (Array.isArray(direct) && direct.every((x) => typeof x === 'string')) return direct;
  } catch {
    // Try extracting fenced/embedded array
  }
  const match = rawText.match(/\[[\s\S]*\]/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]);
    if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) return parsed;
  } catch {
    return null;
  }
  return null;
}

export class AiClient {
  constructor(private readonly config: AiAdapterConfig) {}

  hasGemini(): boolean {
    return Boolean(this.config.geminiApiKey && this.config.geminiApiKey.trim().length > 10);
  }

  hasGroq(): boolean {
    return Boolean(this.config.groqApiKey && this.config.groqApiKey.trim().length > 10);
  }

  getProviderSummary(quota: QuotaTracker) {
    const today = todayUtcDate();
    const callsToday = quota.date === today ? quota.calls : 0;
    return {
      geminiConfigured: this.hasGemini(),
      geminiModel: this.config.geminiModel,
      groqConfigured: this.hasGroq(),
      groqModel: this.config.groqModel,
      dailyQuota: this.config.geminiDailyQuota,
      callsToday,
      remainingToday: Math.max(0, this.config.geminiDailyQuota - callsToday)
    };
  }

  async generateText(
    prompt: string,
    quota: QuotaTracker,
    timeoutMs = 12000
  ): Promise<{ text: string; source: 'gemini' | 'groq'; quota: QuotaTracker } | null> {
    const today = todayUtcDate();
    const currentQuota: QuotaTracker =
      quota.date === today ? { ...quota } : { date: today, calls: 0 };

    // 1) Try Gemini primary if configured and within daily quota
    if (this.hasGemini() && currentQuota.calls < this.config.geminiDailyQuota) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          this.config.geminiModel
        )}:generateContent?key=${encodeURIComponent(this.config.geminiApiKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.4, maxOutputTokens: 2048 }
          }),
          signal: controller.signal
        });
        clearTimeout(timer);

        if (res.ok) {
          const json = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          currentQuota.calls += 1;
          if (text) return { text, source: 'gemini', quota: currentQuota };
        }
      } catch {
        // Fall through to Groq
      }
    }

    // 2) Try Groq fallback if configured
    if (this.hasGroq()) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.config.groqApiKey}`
          },
          body: JSON.stringify({
            model: this.config.groqModel,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.4,
            max_tokens: 4096
          }),
          signal: controller.signal
        });
        clearTimeout(timer);

        if (res.ok) {
          const json = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const text = json.choices?.[0]?.message?.content?.trim();
          if (text) return { text, source: 'groq', quota: currentQuota };
        }
      } catch {
        // Fall through to null (template/rules fallback)
      }
    }

    return null;
  }

  async generateBatchCommentary(
    balls: PlannedBallItem[],
    quota: QuotaTracker
  ): Promise<CommentaryBatchResult> {
    const today = todayUtcDate();
    const fallbackLines = balls.map((b) => templateCommentary(b));
    if (balls.length === 0) {
      return { lines: [], source: 'template', quotaUsed: quota.calls, quotaDate: today };
    }

    const aiRes = await this.generateText(buildCommentaryPrompt(balls), quota, 12000);
    if (!aiRes) {
      return {
        lines: fallbackLines,
        source: 'template',
        quotaUsed: quota.date === today ? quota.calls : 0,
        quotaDate: today
      };
    }

    const parsed = extractJsonArray(aiRes.text);
    if (!parsed || parsed.length !== balls.length) {
      return {
        lines: fallbackLines,
        source: 'template',
        quotaUsed: aiRes.quota.calls,
        quotaDate: aiRes.quota.date
      };
    }

    // Verify EVERY single line against its ball; replace any failing line with template
    let accepted = 0;
    const verifiedLines = balls.map((ball, idx) => {
      const candidate = parsed[idx]?.trim() ?? '';
      if (validateCommentaryLine(candidate, ball)) {
        accepted += 1;
        return candidate;
      }
      return fallbackLines[idx];
    });

    return {
      lines: verifiedLines,
      source: accepted > 0 ? aiRes.source : 'template',
      quotaUsed: aiRes.quota.calls,
      quotaDate: aiRes.quota.date
    };
  }

  /**
   * G2: Generates an AI innings summary with EXACTLY 3 grounded highlights.
   * Uses strictly verified innings totals & player stats; falls back to template if invalid/unavailable.
   */
  async generateInningsSummary(
    match: MatchRecord,
    cycle: number,
    innings: number,
    inningsBalls: BallRecord[],
    quota: QuotaTracker
  ): Promise<{ summary: InningsSummaryResult; quotaDate: string; quotaUsed: number }> {
    const base = buildTemplateInningsSummary(match, cycle, innings, inningsBalls);
    const today = todayUtcDate();

    if ((!this.hasGemini() && !this.hasGroq()) || inningsBalls.length === 0) {
      return { summary: base, quotaDate: today, quotaUsed: quota.date === today ? quota.calls : 0 };
    }

    const sorted = [...inningsBalls].sort((a, b) => a.seq - b.seq);
    const last = sorted[sorted.length - 1];
    const card = buildInningsScorecard(match, sorted, innings);
    const topBatter = card?.batting.slice().sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
    const topBowler = card?.bowling.slice().sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
    const facts = {
      team: base.teamName,
      innings,
      runs: last.scoreRuns,
      wickets: last.scoreWickets,
      overs: formatOvers(last.scoreLegalBalls),
      runRate: computeRunRate(last.scoreRuns, last.scoreLegalBalls),
      fours: sorted.filter((b) => b.runsBat === 4).length,
      sixes: sorted.filter((b) => b.runsBat === 6).length,
      extras: card?.extras.total ?? 0,
      topBatter: topBatter ? { name: topBatter.name, runs: topBatter.runs, balls: topBatter.balls } : null,
      topBowler: topBowler ? { name: topBowler.name, wickets: topBowler.wickets, runs: topBowler.runs, overs: topBowler.overs } : null
    };

    const prompt = [
      'Write EXACTLY 3 crisp cricket innings highlights (each max 22 words) from this JSON.',
      'Use ONLY numbers and names present in the JSON. Do NOT invent venues, weather, or extra stats.',
      'Return ONLY a JSON array of 3 strings.',
      `FACTS:\n${JSON.stringify(facts)}`
    ].join('\n');

    const aiRes = await this.generateText(prompt, quota, 10000);
    if (!aiRes) {
      return { summary: base, quotaDate: today, quotaUsed: quota.date === today ? quota.calls : 0 };
    }

    const parsed = extractJsonArray(aiRes.text);
    const valid =
      parsed &&
      parsed.length === 3 &&
      parsed.every((h) => typeof h === 'string' && h.trim().length >= 12 && h.trim().length <= 180) &&
      parsed.some((h) => h.includes(String(facts.runs)) || h.includes(base.teamShort));

    if (!valid || !parsed) {
      return { summary: base, quotaDate: aiRes.quota.date, quotaUsed: aiRes.quota.calls };
    }

    return {
      summary: {
        ...base,
        highlights: parsed.map((h) => h.trim()),
        source: aiRes.source
      },
      quotaDate: aiRes.quota.date,
      quotaUsed: aiRes.quota.calls
    };
  }
}
