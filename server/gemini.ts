import { GoogleGenAI } from '@google/genai';

// Fast, high-rate-limit, high-token Gemini Flash Lite model
export const GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_FALLBACK_MODEL = 'gemini-helium';

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable live opportunity discovery.'
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 503;
    err.code = 'MISSING_API_KEY';
    throw err;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: apiKey.trim(),
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

export interface GroundedCitation {
  url: string;
  title?: string;
}

export function extractTextAndCitations(interaction: {
  output_text?: string;
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      text?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }>;
}): { text: string; citations: GroundedCitation[] } {
  const citationsByUrl = new Map<string, GroundedCitation>();
  let combined = '';

  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          if (block.text) combined += block.text;
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url) {
              if (!citationsByUrl.has(ann.url)) {
                citationsByUrl.set(ann.url, { url: ann.url, title: ann.title });
              }
            }
          }
        }
      }
    }
  }

  const text = interaction.output_text?.trim() || combined.trim();
  return { text, citations: Array.from(citationsByUrl.values()) };
}

export function safeParseJson<T>(raw: string): T | null {
  if (!raw) return null;
  const trimmed = raw.trim();

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // Fall through
  }

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch?.[1]) {
    try {
      return JSON.parse(fenceMatch[1].trim()) as T;
    } catch {
      // Fall through
    }
  }

  const firstArr = trimmed.indexOf('[');
  const firstObj = trimmed.indexOf('{');
  let start = -1;
  let end = -1;

  if (firstArr !== -1 && (firstObj === -1 || firstArr < firstObj)) {
    start = firstArr;
    end = trimmed.lastIndexOf(']');
  } else if (firstObj !== -1) {
    start = firstObj;
    end = trimmed.lastIndexOf('}');
  }

  if (start !== -1 && end > start) {
    const slice = trimmed.slice(start, end + 1);
    try {
      return JSON.parse(slice) as T;
    } catch {
      const cleaned = slice.replace(/,\s*([}\]])/g, '$1');
      try {
        return JSON.parse(cleaned) as T;
      } catch {
        return null;
      }
    }
  }

  return null;
}

export async function withTimeout<T>(promise: Promise<T>, ms: number, label = 'Request'): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => {
          const err = new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`) as Error & {
            statusCode?: number;
            code?: string;
          };
          err.statusCode = 504;
          err.code = 'TIMEOUT';
          reject(err);
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 1,
  baseDelayMs = 600
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const status =
        (err as { status?: number; statusCode?: number })?.status ??
        (err as { statusCode?: number })?.statusCode;
      // Never retry auth, bad request, rate limit/quota (429), or timeout errors
      if (
        status === 400 ||
        status === 401 ||
        status === 403 ||
        status === 404 ||
        status === 429 ||
        status === 504
      ) {
        throw err;
      }
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, baseDelayMs * Math.pow(2, attempt)));
      }
    }
  }
  throw lastError;
}

export function formatGeminiError(err: unknown): { status: number; message: string; code?: string } {
  const e = err as { status?: number; statusCode?: number; message?: string; code?: string };
  const status = e?.statusCode || e?.status || 502;
  if (e?.code === 'MISSING_API_KEY') {
    return {
      status: 503,
      message: e.message || 'GEMINI_API_KEY is not configured.',
      code: 'MISSING_API_KEY',
    };
  }
  if (status === 403 || status === 401) {
    return {
      status,
      message: 'API key was rejected. Check your GEMINI_API_KEY in Settings > Secrets.',
      code: 'AUTH_ERROR',
    };
  }
  if (status === 429) {
    return {
      status: 429,
      message: 'Rate limit reached momentarily. Please wait a few seconds and try again.',
      code: 'RATE_LIMIT',
    };
  }
  if (status === 504) {
    return {
      status: 504,
      message: e?.message || 'Search took too long and timed out. Please try again.',
      code: 'TIMEOUT',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 502,
    message: e?.message || 'Upstream discovery service error.',
    code: e?.code || 'UPSTREAM_ERROR',
  };
}
