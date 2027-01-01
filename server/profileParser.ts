import {
  GEMINI_FALLBACK_MODEL,
  GEMINI_MODEL,
  formatGeminiError,
  getGeminiClient,
  safeParseJson,
  withRetry,
  withTimeout,
} from './gemini.ts';

const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'text/plain',
  'text/markdown',
]);

const EXTRACTABLE_FIELD_KEYS = [
  'name',
  'email',
  'phone',
  'country',
  'city',
  'nationality',
  'languages',
  'school',
  'course',
  'gpa',
  'gradYear',
  'testScores',
  'linkedin',
  'github',
  'portfolio',
  'skills',
  'interests',
  'experience',
  'careerGoals',
  'availability',
  'bio',
] as const;

export type ExtractableProfileKey = (typeof EXTRACTABLE_FIELD_KEYS)[number];

export interface ParsedAwardItem {
  title: string;
  issuer: string;
  year: string;
  note: string;
}

export interface ParsedProfileDocumentResult {
  documentType: 'cv' | 'transcript' | 'certificate' | 'other';
  summary: string;
  fields: Partial<Record<ExtractableProfileKey, string>>;
  awards: ParsedAwardItem[];
}

export interface ParseProfileDocumentInput {
  filename: string;
  mimeType: string;
  contentBase64?: string;
  textContent?: string;
}

function normalizeMimeType(filename: string, rawMime: string): string {
  const mime = (rawMime || '').toLowerCase().split(';')[0].trim();
  if (mime === 'image/jpg') return 'image/jpeg';
  if (ALLOWED_MIME_TYPES.has(mime)) return mime;

  const lower = (filename || '').toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.txt') || lower.endsWith('.md')) return 'text/plain';
  return mime;
}

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    documentType: {
      type: 'string',
      description: 'One of: cv, transcript, certificate, other',
    },
    summary: {
      type: 'string',
      description: 'One short plain-English sentence summarizing what was extracted.',
    },
    fields: {
      type: 'array',
      description: 'Only fields explicitly present in the document. Omit anything missing or uncertain.',
      items: {
        type: 'object',
        properties: {
          key: {
            type: 'string',
            description:
              'One of: name, email, phone, country, city, nationality, languages, school, course, gpa, gradYear, testScores, linkedin, github, portfolio, skills, interests, experience, careerGoals, availability, bio',
          },
          value: { type: 'string' },
        },
        required: ['key', 'value'],
      },
    },
    awards: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          issuer: { type: 'string' },
          year: { type: 'string' },
          note: { type: 'string' },
        },
        required: ['title'],
      },
    },
  },
  required: ['documentType', 'summary', 'fields', 'awards'],
};

const SYSTEM_INSTRUCTION = `You extract structured applicant profile details from uploaded CVs, resumes, academic transcripts, and certificates.
Rules:
- Extract ONLY facts explicitly written in the document. Never guess, fabricate, or pad missing details.
- Skip passwords, bank numbers, national ID numbers, SSNs, or private tokens entirely.
- Keep "skills" concise and comma-separated.
- Keep "experience" as a clean, readable plain-text summary (1–2 lines per role/project, no markdown tables).
- For "gpa" on a transcript, record the exact cumulative GPA/CGPA and scale if shown (e.g., "4.42 / 5.0" or "First Class Honours").
- For "course", include degree & major (and current level if stated).
- Include full URLs for linkedin, github, or portfolio when written (prefix https:// if a bare domain like github.com/user is shown).
- Output strictly valid JSON matching the requested schema.`;

export async function parseProfileDocument(
  input: ParseProfileDocumentInput
): Promise<ParsedProfileDocumentResult> {
  const filename = (input.filename || 'document').trim().slice(0, 160);
  const mimeType = normalizeMimeType(filename, input.mimeType);

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    const err = new Error(
      'Upload a PDF, PNG, JPG, WEBP, or TXT/MD file to auto-fill your profile.'
    ) as Error & { statusCode?: number };
    err.statusCode = 400;
    throw err;
  }

  const promptText = `Read this uploaded file ("${filename}") and extract every verified profile detail and award/honor you can find so the student can review and import it into Vigil.`;

  const contentBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'document'; mime_type: string; data: string }
  > = [];

  if (mimeType === 'text/plain' || mimeType === 'text/markdown') {
    const decoded =
      input.textContent?.trim() ||
      (input.contentBase64
        ? Buffer.from(input.contentBase64, 'base64').toString('utf-8').trim()
        : '');
    if (!decoded) {
      const err = new Error('That text file appears to be empty.') as Error & {
        statusCode?: number;
      };
      err.statusCode = 400;
      throw err;
    }
    if (Buffer.byteLength(decoded, 'utf-8') > MAX_BYTES) {
      const err = new Error('File exceeds the 8 MB limit.') as Error & {
        statusCode?: number;
      };
      err.statusCode = 400;
      throw err;
    }
    contentBlocks.push({
      type: 'text',
      text: `${promptText}\n\nDocument text:\n${decoded.slice(0, 40_000)}`,
    });
  } else {
    const cleanBase64 = (input.contentBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
    if (!cleanBase64) {
      const err = new Error('No file data was received.') as Error & {
        statusCode?: number;
      };
      err.statusCode = 400;
      throw err;
    }
    const approxBytes = Math.floor((cleanBase64.length * 3) / 4);
    if (approxBytes > MAX_BYTES) {
      const err = new Error('File is larger than the 8 MB limit.') as Error & {
        statusCode?: number;
      };
      err.statusCode = 400;
      throw err;
    }

    if (mimeType === 'application/pdf') {
      contentBlocks.push({
        type: 'document',
        mime_type: 'application/pdf',
        data: cleanBase64,
      });
    } else {
      contentBlocks.push({
        type: 'image',
        mime_type: mimeType,
        data: cleanBase64,
      });
    }
    contentBlocks.push({ type: 'text', text: promptText });
  }

  const ai = getGeminiClient();

  const runModel = async (modelName: string) =>
    withRetry(() =>
      withTimeout(
        ai.interactions.create({
          model: modelName,
          // Cast keeps SDK compatibility across minor type definitions for document blocks
          input: contentBlocks as unknown as string,
          system_instruction: SYSTEM_INSTRUCTION,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: RESPONSE_SCHEMA,
          },
        }),
        60_000,
        'Document parser'
      )
    );

  try {
    let rawOutput = '';
    try {
      const first = await runModel(GEMINI_MODEL);
      rawOutput = (first.output_text || '').trim();
    } catch (firstErr) {
      // Fall back to gemini-helium once on transient model/parse failure
      const primaryModel: string = GEMINI_MODEL;
      const fallbackModel: string = GEMINI_FALLBACK_MODEL;
      if (fallbackModel && fallbackModel !== primaryModel) {
        const second = await runModel(GEMINI_FALLBACK_MODEL);
        rawOutput = (second.output_text || '').trim();
      } else {
        throw firstErr;
      }
    }

    const parsed = safeParseJson<{
      documentType?: string;
      summary?: string;
      fields?: Array<{ key?: string; value?: string }>;
      awards?: Array<{ title?: string; issuer?: string; year?: string; note?: string }>;
    }>(rawOutput);

    if (!parsed) {
      throw new Error('Could not read structured details from that file. Try a clearer scan or PDF.');
    }

    const allowedKeySet = new Set<string>(EXTRACTABLE_FIELD_KEYS);
    const fields: Partial<Record<ExtractableProfileKey, string>> = {};
    for (const row of Array.isArray(parsed.fields) ? parsed.fields : []) {
      const key = typeof row?.key === 'string' ? row.key.trim() : '';
      let value = typeof row?.value === 'string' ? row.value.trim() : '';
      if (!allowedKeySet.has(key) || !value) continue;
      if ((key === 'linkedin' || key === 'github' || key === 'portfolio') && !/^https?:\/\//i.test(value)) {
        if (/\./.test(value)) value = `https://${value}`;
      }
      fields[key as ExtractableProfileKey] = value.slice(0, key === 'experience' || key === 'bio' ? 1600 : 400);
    }

    const awards: ParsedAwardItem[] = [];
    for (const row of Array.isArray(parsed.awards) ? parsed.awards : []) {
      const title = typeof row?.title === 'string' ? row.title.trim().slice(0, 140) : '';
      if (!title) continue;
      awards.push({
        title,
        issuer: typeof row?.issuer === 'string' ? row.issuer.trim().slice(0, 120) : '',
        year: typeof row?.year === 'string' ? row.year.trim().slice(0, 20) : '',
        note: typeof row?.note === 'string' ? row.note.trim().slice(0, 240) : '',
      });
      if (awards.length >= 12) break;
    }

    const docType =
      parsed.documentType === 'cv' ||
      parsed.documentType === 'transcript' ||
      parsed.documentType === 'certificate'
        ? parsed.documentType
        : 'other';

    const extractedCount = Object.keys(fields).length;
    const defaultSummary =
      extractedCount > 0 || awards.length > 0
        ? `Found ${extractedCount} profile field${extractedCount === 1 ? '' : 's'}${awards.length > 0 ? ` and ${awards.length} award${awards.length === 1 ? '' : 's'}` : ''}.`
        : 'No matching profile details were clearly visible in that document.';

    return {
      documentType: docType,
      summary: typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim().slice(0, 220)
        : defaultSummary,
      fields,
      awards,
    };
  } catch (err) {
    const formatted = formatGeminiError(err);
    const e = new Error(formatted.message) as Error & { statusCode?: number; code?: string };
    e.statusCode = formatted.status;
    e.code = formatted.code;
    throw e;
  }
}
