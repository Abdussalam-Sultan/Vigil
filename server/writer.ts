import {
  GEMINI_MODEL,
  formatGeminiError,
  getGeminiClient,
  safeParseJson,
  withRetry,
  withTimeout,
} from './gemini.ts';

export type WritingTone = 'natural' | 'warm' | 'concise' | 'confident' | 'academic';

const TONE_DIRECTIVES: Record<WritingTone, string> = {
  natural: 'Tone: Natural and grounded. Write like a real, thoughtful applicant speaking plainly and professionally.',
  warm: 'Tone: Warm and genuine. Sound approachable, human, and motivated without overdoing enthusiasm.',
  concise: 'Tone: Crisp and concise. Trim filler ruthlessly, use tight sentences, and get straight to concrete proof.',
  confident: 'Tone: Sharp and confident. Lead with concrete outcomes and ownership, staying calm rather than boastful.',
  academic: 'Tone: Thoughtful and academic. Emphasize analytical rigor, research curiosity, and clear intellectual framing.',
};

export function normalizeWritingTone(raw: unknown): WritingTone {
  return raw === 'warm' || raw === 'concise' || raw === 'confident' || raw === 'academic'
    ? raw
    : 'natural';
}

export function buildToneInstruction(tone?: unknown, styleNote?: string): string {
  const normalized = normalizeWritingTone(tone);
  const note = (styleNote || '').trim().slice(0, 300);
  return note
    ? `${TONE_DIRECTIVES[normalized]}\nPersonal style preference from the applicant: ${note}`
    : TONE_DIRECTIVES[normalized];
}

export const HUMAN_VOICE_RULES = `
Voice & style rules (critical):
- Write like a sharp, grounded, real person writing for themselves—clear, warm, direct, and confident without sounding boastful.
- Vary sentence length naturally. Prefer concrete verbs, plain English, and specific facts over vague hype.
- Write in natural first person ("I", "my") for bios, goals, essays, letters, and application answers unless the user's current text explicitly uses third person.
- Never use robotic AI clichés or inflated filler words: avoid "delve", "tapestry", "testament", "unwavering", "passionate", "leverage", "synergy", "embark", "beacon", "cutting-edge", "realm", "holistic", "foster", "spearhead", "elevate", "hone", "myriad", "pivotal", "underscore", "showcase", "thrilled", "keen interest", "fast-paced world", or "I am writing to express".
- Avoid excessive em-dashes and repetitive three-item lists.
- Never invent facts, GPAs, employers, degrees, dates, awards, metrics, or stories that are not in the user's saved profile, essays, awards, or existing draft.
- Output ONLY the requested text/JSON—no preamble, no explanations, no quotation marks wrapping the whole answer.
`.trim();

const SKIP_SECRET_KEY_RE = /pass(word|code)?|secret|token|pin|ssn|api[_-]?key|auth/i;

function sanitizeRecord(raw: unknown, maxKeys = 30, maxLen = 1200): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, maxKeys)) {
    const key = k.trim().slice(0, 60);
    if (!key || SKIP_SECRET_KEY_RE.test(key)) continue;
    if (typeof v === 'string' && v.trim()) {
      out[key] = v.trim().slice(0, maxLen);
    }
  }
  return out;
}

function buildContextSummary(input: {
  profile: Record<string, string>;
  extra?: Array<{ l?: string; label?: string; v?: string; value?: string }>;
  essays?: Array<{ title?: string; body?: string; isSample?: boolean }>;
  awards?: Array<{ title?: string; issuer?: string; year?: string; note?: string }>;
  referees?: Array<{ name?: string; role?: string; relation?: string }>;
}): string {
  const parts: string[] = [];
  const profileLines = Object.entries(input.profile).map(([k, v]) => `- ${k}: ${v}`);
  if (profileLines.length > 0) parts.push(`Profile:\n${profileLines.join('\n')}`);

  const extras = (input.extra || [])
    .map((e) => {
      const l = (e.l || e.label || '').trim();
      const v = (e.v || e.value || '').trim();
      return l && v && !SKIP_SECRET_KEY_RE.test(l) ? `- ${l}: ${v.slice(0, 500)}` : '';
    })
    .filter(Boolean);
  if (extras.length > 0) parts.push(`Custom details:\n${extras.join('\n')}`);

  const awards = (input.awards || [])
    .map((a) =>
      a.title ? `- ${a.title}${a.issuer ? ` (${a.issuer}${a.year ? `, ${a.year}` : ''})` : ''}${a.note ? `: ${a.note}` : ''}` : ''
    )
    .filter(Boolean);
  if (awards.length > 0) parts.push(`Awards:\n${awards.join('\n')}`);

  const allEssays = (input.essays || []).filter((e) => e.body?.trim());
  const pinnedSamples = allEssays.filter((e) => e.isSample);
  const prioritized = pinnedSamples.length > 0
    ? [...pinnedSamples, ...allEssays.filter((e) => !e.isSample)].slice(0, 5)
    : allEssays.slice(0, 4);
  const essays = prioritized.map((e) =>
    `[${e.isSample ? 'Voice sample · ' : ''}${e.title || 'Essay'}] ${e.body!.trim().slice(0, 900)}`
  );
  if (essays.length > 0) {
    const label = pinnedSamples.length > 0
      ? 'Personal writing samples (match this exact sentence rhythm, vocabulary, and voice without copying verbatim)'
      : 'Saved writing samples (match this natural tone when relevant)';
    parts.push(`${label}:\n${essays.join('\n\n')}`);
  }

  return parts.join('\n\n') || 'Minimal profile details provided.';
}

export interface WriteFieldInput {
  fieldLabel: string;
  fieldKey?: string;
  fieldType?: string;
  currentValue?: string;
  instruction?: string;
  tone?: WritingTone;
  styleNote?: string;
  profile: unknown;
  extra?: Array<{ l?: string; label?: string; v?: string; value?: string }>;
  essays?: Array<{ title?: string; body?: string; isSample?: boolean }>;
  awards?: Array<{ title?: string; issuer?: string; year?: string; note?: string }>;
  opportunity?: {
    title?: string;
    provider?: string;
    category?: string;
    amount?: string;
    deadline?: string;
    url?: string;
    fit?: string[];
  };
}

export async function writeOrRewriteField(input: WriteFieldInput): Promise<string> {
  const ai = getGeminiClient();
  const profile = sanitizeRecord(input.profile);
  const currentValue = (input.currentValue || '').trim().slice(0, 4000);
  const isRewrite = currentValue.length > 0;
  const fieldLabel = (input.fieldLabel || 'Response').trim().slice(0, 140);
  const instruction = (input.instruction || '').trim().slice(0, 300);

  const opp = input.opportunity;
  const oppBlock =
    opp && (opp.title || opp.provider)
      ? `\nOpportunity context:\n- Title: ${opp.title || ''}\n- Organization: ${opp.provider || ''}\n- Type: ${opp.category || ''}\n- Fit notes: ${(opp.fit || []).join('; ')}`
      : '';

  const contextBlock = buildContextSummary({
    profile,
    extra: input.extra,
    essays: input.essays,
    awards: input.awards,
  });

  const isShort =
    input.fieldType === 'text' &&
    !/\b(bio|goal|about|why|describe|explain|story|statement|motivation|cover|letter|essay|project|experience|plan|summary|skills|interests|need)\b/i.test(
      `${fieldLabel} ${input.fieldKey || ''}`
    );

  const actionLine = isRewrite
    ? `Rewrite the user's current text for the field "${fieldLabel}" so it reads naturally, clearly, and professionally while keeping every real fact intact.`
    : `Write a strong, natural, grounded response for the field "${fieldLabel}" using only facts from the user's profile context.`;

  const lengthHint = isShort
    ? 'Keep it crisp and concise (a short phrase or 1 sentence max).'
    : input.fieldKey === 'skills' || input.fieldKey === 'interests' || input.fieldKey === 'testScores'
      ? 'Keep it scannable and concise (clean comma-separated items or short crisp phrasing, no fluff).'
      : opp
        ? 'Aim for 80–200 words unless the field label or instruction asks for a shorter answer.'
        : 'Aim for 2–4 clean, well-paced sentences.';

  const prompt = `${actionLine}
${lengthHint}
${instruction ? `Additional direction from user: ${instruction}` : ''}

${isRewrite ? `Current text:\n${currentValue}\n` : ''}${oppBlock}

User context:
${contextBlock}`;

  try {
    const toneBlock = buildToneInstruction(input.tone, input.styleNote);
    const interaction = await withRetry(() =>
      withTimeout(
        ai.interactions.create({
          model: GEMINI_MODEL,
          input: prompt,
          system_instruction: `You are Vigil's human writing editor.\n${toneBlock}\n${HUMAN_VOICE_RULES}`,
          store: false,
        }),
        45_000,
        'AI writer'
      )
    );
    const out = (interaction.output_text || '').trim().replace(/^["']|["']$/g, '').trim();
    if (!out) {
      throw new Error('Could not generate text. Please try again.');
    }
    return out;
  } catch (err) {
    const formatted = formatGeminiError(err);
    const e = new Error(formatted.message) as Error & { statusCode?: number; code?: string };
    e.statusCode = formatted.status;
    e.code = formatted.code;
    throw e;
  }
}

export interface WriteLetterInput {
  opportunity: {
    title: string;
    provider: string;
    category?: string;
    amount?: string;
    deadline?: string;
    fit?: string[];
  };
  currentLetter?: string;
  instruction?: string;
  tone?: WritingTone;
  styleNote?: string;
  profile: unknown;
  extra?: Array<{ l?: string; label?: string; v?: string; value?: string }>;
  essays?: Array<{ title?: string; body?: string; isSample?: boolean }>;
  awards?: Array<{ title?: string; issuer?: string; year?: string; note?: string }>;
}

export async function writeCoverLetter(input: WriteLetterInput): Promise<string> {
  const ai = getGeminiClient();
  const profile = sanitizeRecord(input.profile);
  const currentLetter = (input.currentLetter || '').trim().slice(0, 6000);
  const instruction = (input.instruction || '').trim().slice(0, 300);

  const contextBlock = buildContextSummary({
    profile,
    extra: input.extra,
    essays: input.essays,
    awards: input.awards,
  });

  const action = currentLetter
    ? 'Rewrite this cover/motivation letter so it reads like a real, thoughtful applicant wrote it—natural, specific, and human.'
    : 'Write a tailored cover/motivation letter for this application using only real facts from the applicant context.';

  const prompt = `${action}
Target around 220–320 words (3–4 tight paragraphs with a clean greeting and sign-off using the applicant's real name if present). Do not use bracketed placeholders like [Insert Date] or [Company Name].
${instruction ? `User request: ${instruction}` : ''}

Opportunity:
- Title: ${input.opportunity.title}
- Organization: ${input.opportunity.provider}
- Category: ${input.opportunity.category || 'Opportunity'}
- Fit notes: ${(input.opportunity.fit || []).join('; ')}

${currentLetter ? `Current draft:\n${currentLetter}\n` : ''}
Applicant context:
${contextBlock}`;

  try {
    const toneBlock = buildToneInstruction(input.tone, input.styleNote);
    const interaction = await withRetry(() =>
      withTimeout(
        ai.interactions.create({
          model: GEMINI_MODEL,
          input: prompt,
          system_instruction: `You are Vigil's personal letter editor. Write authentic, sharp, human cover letters and statements of purpose that pass any careful human reviewer.\n${toneBlock}\n${HUMAN_VOICE_RULES}`,
          store: false,
        }),
        60_000,
        'Letter writer'
      )
    );
    const out = (interaction.output_text || '').trim();
    if (!out) {
      throw new Error('Could not draft a letter right now. Please try again.');
    }
    return out;
  } catch (err) {
    const formatted = formatGeminiError(err);
    const e = new Error(formatted.message) as Error & { statusCode?: number; code?: string };
    e.statusCode = formatted.status;
    e.code = formatted.code;
    throw e;
  }
}

const REWRITABLE_PROFILE_KEYS = [
  'bio',
  'experience',
  'careerGoals',
  'skills',
  'interests',
  'financialNeed',
  'availability',
] as const;

export interface RewriteProfileResult {
  fields: Record<string, string>;
  extra: Array<{ id: string; l: string; v: string }>;
}

export async function rewriteWholeProfile(input: {
  profile: unknown;
  extra?: Array<{ id?: string; l?: string; v?: string }>;
  essays?: Array<{ title?: string; body?: string; isSample?: boolean }>;
  awards?: Array<{ title?: string; issuer?: string; year?: string; note?: string }>;
  instruction?: string;
  tone?: WritingTone;
  styleNote?: string;
}): Promise<RewriteProfileResult> {
  const ai = getGeminiClient();
  const profile = sanitizeRecord(input.profile);
  const instruction = (input.instruction || '').trim().slice(0, 300);

  const editableFields: Record<string, string> = {};
  for (const key of REWRITABLE_PROFILE_KEYS) {
    if (profile[key]?.trim()) {
      editableFields[key] = profile[key].trim();
    }
  }

  // Also allow drafting bio / careerGoals from scratch if the user has academics/skills
  const hasBaseFacts = Boolean(
    profile.course || profile.school || profile.skills || profile.interests || profile.name
  );
  if (!editableFields.bio && hasBaseFacts) editableFields.bio = '';
  if (!editableFields.careerGoals && hasBaseFacts) editableFields.careerGoals = '';

  const textExtras = (input.extra || [])
    .filter((item) => {
      const label = (item.l || '').trim();
      const val = (item.v || '').trim();
      if (!item.id || !label || !val || SKIP_SECRET_KEY_RE.test(label)) return false;
      // Skip pure emails, URLs, short IDs, phone numbers, or numeric codes
      if (/^https?:\/\//i.test(val) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) return false;
      return val.split(/\s+/).length >= 4 || val.length >= 28;
    })
    .slice(0, 12)
    .map((item) => ({
      id: String(item.id),
      l: String(item.l).trim().slice(0, 80),
      v: String(item.v).trim().slice(0, 800),
    }));

  if (Object.keys(editableFields).length === 0 && textExtras.length === 0) {
    throw new Error('Add a bit of info (school, course, skills, or bio) before rewriting your profile.');
  }

  const contextBlock = buildContextSummary({
    profile,
    extra: input.extra,
    essays: input.essays,
    awards: input.awards,
  });

  const prompt = `Polish and rewrite these profile sections (and write any blank "bio" or "careerGoals" strictly from verified facts) so the entire profile reads like one coherent, sharp, natural human applicant—professional without sounding stiff or AI-generated.
${instruction ? `User preference: ${instruction}` : ''}

Editable profile fields to return in "fields":
${JSON.stringify(editableFields, null, 2)}

Custom text details to polish and return in "extra" (preserve exact "id" and "l"):
${JSON.stringify(textExtras, null, 2)}

Full factual context (do NOT invent anything outside this):
${contextBlock}

Return JSON with:
- "fields": array of { "key": string, "value": string } for the editable profile fields above
- "extra": array of { "id": string, "value": string } for any custom text details above`;

  try {
    const toneBlock = buildToneInstruction(input.tone, input.styleNote);
    const interaction = await withRetry(() =>
      withTimeout(
        ai.interactions.create({
          model: GEMINI_MODEL,
          input: prompt,
          system_instruction: `You are Vigil's profile editor. Keep every fact accurate and give the profile a crisp, cohesive, genuinely human voice.\n${toneBlock}\n${HUMAN_VOICE_RULES}`,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                fields: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      key: { type: 'string' },
                      value: { type: 'string' },
                    },
                    required: ['key', 'value'],
                  },
                },
                extra: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      value: { type: 'string' },
                    },
                    required: ['id', 'value'],
                  },
                },
              },
              required: ['fields', 'extra'],
            },
          },
        }),
        60_000,
        'Profile rewrite'
      )
    );

    const parsed = safeParseJson<{
      fields?: Array<{ key?: string; value?: string }>;
      extra?: Array<{ id?: string; value?: string }>;
    }>(interaction.output_text?.trim() || '');

    if (!parsed) {
      throw new Error('Could not rewrite your profile cleanly. Please try again.');
    }

    const allowedKeys = new Set(Object.keys(editableFields));
    const fieldsOut: Record<string, string> = {};
    for (const row of Array.isArray(parsed.fields) ? parsed.fields : []) {
      const k = typeof row?.key === 'string' ? row.key.trim() : '';
      const v = typeof row?.value === 'string' ? row.value.trim() : '';
      if (k && v && allowedKeys.has(k)) {
        fieldsOut[k] = v;
      }
    }

    const extraById = new Map(textExtras.map((item) => [item.id, item]));
    const extraOut: RewriteProfileResult['extra'] = [];
    for (const row of Array.isArray(parsed.extra) ? parsed.extra : []) {
      const id = typeof row?.id === 'string' ? row.id.trim() : '';
      const v = typeof row?.value === 'string' ? row.value.trim() : '';
      const orig = extraById.get(id);
      if (orig && v) {
        extraOut.push({ id: orig.id, l: orig.l, v });
      }
    }

    return { fields: fieldsOut, extra: extraOut };
  } catch (err) {
    const formatted = formatGeminiError(err);
    const e = new Error(formatted.message) as Error & { statusCode?: number; code?: string };
    e.statusCode = formatted.status;
    e.code = formatted.code;
    throw e;
  }
}
