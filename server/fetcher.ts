import dns from 'node:dns/promises';
import net from 'node:net';

const USER_AGENT = 'VigilOpportunityAgent/1.0 (+respectful-discovery; respects-robots-txt)';
const MAX_BYTES = 1_500_000;
const FETCH_TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 3;
const DOMAIN_COOLDOWN_MS = 1_500;
const ROBOTS_TTL_MS = 60 * 60 * 1_000; // 1 hour

interface RobotsEntry {
  fetchedAt: number;
  disallow: string[];
}

const robotsCache = new Map<string, RobotsEntry>();
const lastDomainFetch = new Map<string, number>();

function isPrivateIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateIp(lower.slice(7));
    }
    return false;
  }
  return true;
}

export async function validateSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only HTTP and HTTPS links are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs containing credentials are not allowed.');
  }
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new Error('Non-standard ports are not allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Local or internal addresses are not allowed.');
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error('Private IP addresses are not allowed.');
    }
    return parsed;
  }

  // Resolve DNS and verify every address is public
  const records = await dns.lookup(host, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error('Could not resolve hostname.');
  }
  for (const rec of records) {
    if (isPrivateIp(rec.address)) {
      throw new Error('Resolved address is not publicly routable.');
    }
  }

  return parsed;
}

async function waitForDomainSlot(origin: string): Promise<void> {
  const prev = lastDomainFetch.get(origin) ?? 0;
  const elapsed = Date.now() - prev;
  if (elapsed < DOMAIN_COOLDOWN_MS) {
    await new Promise((r) => setTimeout(r, DOMAIN_COOLDOWN_MS - elapsed));
  }
  lastDomainFetch.set(origin, Date.now());
}

function parseRobotsTxt(text: string): string[] {
  const lines = text.split(/\r?\n/);
  const disallow: string[] = [];
  let applies = false;

  for (const rawLine of lines) {
    const line = rawLine.replace(/#.*/, '').trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const directive = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (directive === 'user-agent') {
      const ua = value.toLowerCase();
      applies = ua === '*' || ua.includes('vigil');
    } else if (applies && directive === 'disallow' && value) {
      disallow.push(value);
    }
  }
  return disallow;
}

export async function isAllowedByRobots(target: URL): Promise<boolean> {
  const origin = target.origin;
  let entry = robotsCache.get(origin);
  if (!entry || Date.now() - entry.fetchedAt > ROBOTS_TTL_MS) {
    try {
      const robotsUrl = `${origin}/robots.txt`;
      await validateSafePublicUrl(robotsUrl);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3_500);
      const resp = await fetch(robotsUrl, {
        headers: { 'User-Agent': USER_AGENT },
        redirect: 'manual',
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (resp.ok) {
        const text = (await resp.text()).slice(0, 64_000);
        entry = { fetchedAt: Date.now(), disallow: parseRobotsTxt(text) };
      } else {
        entry = { fetchedAt: Date.now(), disallow: [] };
      }
    } catch {
      // If robots.txt cannot be reached, default conservatively to allowing only non-restricted public pages
      entry = { fetchedAt: Date.now(), disallow: [] };
    }
    robotsCache.set(origin, entry);
  }

  const pathname = target.pathname || '/';
  return !entry.disallow.some((rule) => rule === '/' || (rule.startsWith('/') && pathname.startsWith(rule)));
}

export interface FetchPageResult {
  ok: boolean;
  finalUrl: string;
  title?: string;
  text: string;
  reason?: string;
}

function htmlToPlainText(html: string): { title?: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch?.[1]
    ?.replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<(br|p|div|li|h[1-6]|tr)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
    .slice(0, 18_000);

  return { title, text };
}

export async function fetchPublicPageRespectful(rawUrl: string): Promise<FetchPageResult> {
  let currentUrl = await validateSafePublicUrl(rawUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const allowed = await isAllowedByRobots(currentUrl);
    if (!allowed) {
      return {
        ok: false,
        finalUrl: currentUrl.toString(),
        text: '',
        reason: 'Site robots.txt restricts automated access to this page.',
      };
    }

    await waitForDomainSlot(currentUrl.origin);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const resp = await fetch(currentUrl.toString(), {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
        },
        redirect: 'manual',
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      // Safe manual redirect following
      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        if (!loc) {
          return {
            ok: false,
            finalUrl: currentUrl.toString(),
            text: '',
            reason: 'Redirect without destination.',
          };
        }
        const nextUrl = new URL(loc, currentUrl);
        currentUrl = await validateSafePublicUrl(nextUrl.toString());
        continue;
      }

      if (resp.status === 401 || resp.status === 403 || resp.status === 429) {
        return {
          ok: false,
          finalUrl: currentUrl.toString(),
          text: '',
          reason: `Website returned HTTP ${resp.status} (access restricted or rate limited).`,
        };
      }

      if (!resp.ok) {
        return {
          ok: false,
          finalUrl: currentUrl.toString(),
          text: '',
          reason: `Website returned HTTP ${resp.status}.`,
        };
      }

      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('text/html') && !contentType.includes('text/plain') && !contentType.includes('xml')) {
        return {
          ok: false,
          finalUrl: currentUrl.toString(),
          text: '',
          reason: 'Page is not a readable HTML or text announcement.',
        };
      }

      const buf = await resp.arrayBuffer();
      const slice = buf.byteLength > MAX_BYTES ? buf.slice(0, MAX_BYTES) : buf;
      const html = new TextDecoder('utf-8', { fatal: false }).decode(slice);
      const { title, text } = htmlToPlainText(html);

      return {
        ok: text.length >= 80,
        finalUrl: currentUrl.toString(),
        title,
        text,
        reason: text.length < 80 ? 'Page content appears JavaScript-rendered or too short.' : undefined,
      };
    } catch (err) {
      return {
        ok: false,
        finalUrl: currentUrl.toString(),
        text: '',
        reason: err instanceof Error ? err.message : 'Network fetch failed.',
      };
    }
  }

  return {
    ok: false,
    finalUrl: currentUrl.toString(),
    text: '',
    reason: 'Too many redirects.',
  };
}
