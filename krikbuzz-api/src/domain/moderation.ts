import { AiClient, QuotaTracker } from './commentary';

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
  source: 'rules' | 'gemini' | 'groq';
}

const BLOCKED_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  { re: /\b(fuck|shit|bitch|asshole|bastard|dickhead|motherfucker|cunt)\b/i, reason: 'Profanity is not allowed in match chat.' },
  { re: /\b(kill yourself|kys|i will kill you|die you)\b/i, reason: 'Threats or harassment are not allowed in match chat.' },
  { re: /\b(nigger|faggot|retard|chutiya|madarchod|behenchod|bhosdike)\b/i, reason: 'Abusive or hateful language is not allowed in match chat.' },
  { re: /\b(idiot|moron|stupid loser|hate you all)\b/i, reason: 'Please keep chat respectful and focused on the match.' },
  { re: /(.)\1{9,}/, reason: 'Repeated spam characters are not allowed.' }
];

export function checkRulesModeration(text: string): ModerationResult {
  const normalized = text.trim();
  if (!normalized) {
    return { allowed: false, reason: 'Message cannot be empty.', source: 'rules' };
  }
  for (const rule of BLOCKED_PATTERNS) {
    if (rule.re.test(normalized)) {
      return { allowed: false, reason: rule.reason, source: 'rules' };
    }
  }
  return { allowed: true, source: 'rules' };
}

export async function moderateChatMessage(
  text: string,
  aiClient: AiClient | null,
  quota: QuotaTracker
): Promise<{ result: ModerationResult; quota: QuotaTracker }> {
  const ruleCheck = checkRulesModeration(text);
  if (!ruleCheck.allowed) {
    return { result: ruleCheck, quota };
  }

  // Optional AI moderation pass when API keys are configured
  if (aiClient && (aiClient.hasGemini() || aiClient.hasGroq())) {
    const prompt = [
      'You are a strict chat moderator for a live cricket match fan room.',
      'Reply ONLY with JSON: {"allowed": true} or {"allowed": false, "reason": "short reason"}.',
      'Block hate speech, slurs, harassment, threats, explicit sexual content, scams, or severe abuse.',
      'Allow normal cricket banter like "what a shot!", "poor bowling", "oh no wicket!".',
      `MESSAGE: ${JSON.stringify(text.slice(0, 400))}`
    ].join('\n');

    const aiRes = await aiClient.generateText(prompt, quota, 5000);
    if (aiRes) {
      try {
        const match = aiRes.text.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]) as { allowed?: boolean; reason?: string };
          if (typeof parsed.allowed === 'boolean') {
            return {
              result: {
                allowed: parsed.allowed,
                reason: parsed.allowed ? undefined : (parsed.reason || 'Flagged by AI moderation.'),
                source: aiRes.source
              },
              quota: aiRes.quota
            };
          }
        }
      } catch {
        // Ignore unparseable moderation response and keep rule result
      }
      return { result: ruleCheck, quota: aiRes.quota };
    }
  }

  return { result: ruleCheck, quota };
}
