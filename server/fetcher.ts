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

export interface ExtractedFormField {
  k: string;
  l: string;
  t: 'text' | 'url' | 'email' | 'tel' | 'number' | 'date' | 'textarea' | 'file' | 'select';
  required?: boolean;
  options?: string[];
  name?: string;
}

export interface FetchPageResult {
  ok: boolean;
  finalUrl: string;
  title?: string;
  text: string;
  formFields?: ExtractedFormField[];
  applyLinks?: string[];
  isJsChallenge?: boolean;
  reason?: string;
}

function decodeHtmlAttr(raw: string): string {
  return raw
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function getAttr(tagHtml: string, name: string): string {
  const rx = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tagHtml.match(rx);
  return decodeHtmlAttr(m?.[1] ?? m?.[2] ?? m?.[3] ?? '');
}

function mapLabelToCanonicalKey(label: string, name: string, type: string): string {
  const hay = `${label} ${name}`.toLowerCase();
  if (/\b(referee|reference|recommender|advisor|supervisor|parent|guardian|emergency)\b/.test(hay)) {
    if (/email/.test(hay)) return 'referee_email';
    if (/phone|tel/.test(hay)) return 'referee_phone';
    if (/role|title|position/.test(hay)) return 'referee_role';
    if (/relation/.test(hay)) return 'referee_relation';
    if (/name/.test(hay)) return 'referee_name';
  }
  if (type === 'file') {
    if (/\b(cv|resume|résumé)\b/.test(hay)) return 'cv';
    if (/transcript|grade|result/.test(hay)) return 'transcript';
    if (/passport|national[\s_-]?id|\bid\b|identity/.test(hay)) return 'id';
    if (/letter|recommend/.test(hay)) return 'letter';
  }
  if (/\blinkedin\b/.test(hay)) return 'linkedin';
  if (/\bgithub\b/.test(hay)) return 'github';
  if (/\b(portfolio|website|homepage)\b/.test(hay)) return 'portfolio';
  if (/\b(e-?mail)\b/.test(hay)) return 'email';
  if (/\b(phone|mobile|whatsapp|telephone|tel)\b/.test(hay)) return 'phone';
  if (/\b(full[\s_-]?name|your[\s_-]?name|applicant[\s_-]?name)\b/.test(hay)) return 'name';
  if (/\b(first[\s_-]?name|given[\s_-]?name)\b/.test(hay)) return 'first_name';
  if (/\b(last[\s_-]?name|surname|family[\s_-]?name)\b/.test(hay)) return 'last_name';
  if (/\b(nationality|citizenship)\b/.test(hay)) return 'nationality';
  if (/\b(city|town|state)\b/.test(hay)) return 'city';
  if (/\b(country|residence)\b/.test(hay)) return 'country';
  if (/\b(university|institution|school|college)\b/.test(hay)) return 'school';
  if (/\b(course|major|program|degree|department|field[\s_-]?of[\s_-]?study)\b/.test(hay)) return 'course';
  if (/\b(gpa|cgpa|grade|classification)\b/.test(hay)) return 'gpa';
  if (/\b(graduation|grad[\s_-]?year)\b/.test(hay)) return 'gradYear';
  if (/\b(language)\b/.test(hay)) return 'languages';
  if (/\b(ielts|toefl|gre|sat|test[\s_-]?score)\b/.test(hay)) return 'testScores';
  if (/\b(skill)\b/.test(hay)) return 'skills';
  if (/\b(statement|motivation|cover[\s_-]?letter|essay|why)\b/.test(hay)) return 'statement';
  if (/\b(bio|about[\s_-]?you|background)\b/.test(hay)) return 'bio';

  const clean = (label || name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return clean || 'field';
}

function isJsChallengeHtml(title: string | undefined, html: string): boolean {
  const hay = `${title || ''} ${html.slice(0, 8000)}`.toLowerCase();
  return (
    hay.includes('vercel security checkpoint') ||
    hay.includes('just a moment...') ||
    hay.includes('cf-browser-verification') ||
    hay.includes('verify you are human') ||
    hay.includes('checking your browser before accessing') ||
    (hay.includes('enable javascript to continue') && html.length < 35_000)
  );
}

function extractFormStructure(
  html: string,
  baseUrl: string
): { formFields: ExtractedFormField[]; applyLinks: string[] } {
  // Build map of <label for="id"> text AND wrapping <label>text <input></label> text
  const labelsByFor = new Map<string, string>();
  const labelsByName = new Map<string, string>();
  for (const m of html.matchAll(/<label\b([^>]*)>([\s\S]*?)<\/label>/gi)) {
    const forAttr = getAttr(m[1], 'for');
    const body = m[2];
    const txt = decodeHtmlAttr(
      body
        .replace(/<(input|textarea|select)\b[^>]*>([\s\S]*?<\/\1>)?/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
    )
      .replace(/[:*]+$/, '')
      .trim()
      .slice(0, 90);
    if (!txt) continue;
    if (forAttr) labelsByFor.set(forAttr, txt);
    for (const cm of body.matchAll(/<(input|textarea|select)\b([^>]*)>/gi)) {
      const cName = getAttr(cm[2], 'name');
      const cId = getAttr(cm[2], 'id');
      if (cName && !labelsByName.has(cName)) labelsByName.set(cName, txt);
      if (cId && !labelsByFor.has(cId)) labelsByFor.set(cId, txt);
    }
  }

  const formFields: ExtractedFormField[] = [];
  const seenKeys = new Set<string>();

  // Scan input, textarea, select from main content only (skip header, nav, footer chrome)
  const formHtml = html
    .replace(/<(header|nav|footer|aside)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  for (const m of formHtml.matchAll(/<(input|textarea|select)\b([^>]*)>([\s\S]*?<\/\1>)?/gi)) {
    const tag = m[1].toLowerCase();
    const attrs = m[2];
    const inner = m[3] || '';
    const inputType = tag === 'input' ? (getAttr(attrs, 'type') || 'text').toLowerCase() : tag;
    if (['hidden', 'submit', 'button', 'reset', 'image', 'password', 'search', 'checkbox', 'radio'].includes(inputType)) {
      continue;
    }

    const name = getAttr(attrs, 'name');
    const id = getAttr(attrs, 'id');
    const ariaLabel = getAttr(attrs, 'aria-label');
    const placeholder = getAttr(attrs, 'placeholder');
    const rawLabel =
      (id ? labelsByFor.get(id) : '') ||
      (name ? labelsByName.get(name) : '') ||
      ariaLabel ||
      placeholder ||
      name.replace(/[_-]+/g, ' ').trim();

    if (!rawLabel) continue;
    // Skip site search, language switchers, newsletter, cookie, or honeypot fields
    if (
      /\b(site[\s_-]?search|search|keyword|newsletter|subscribe|cookie|honeypot|csrf|token|captcha|language|locale|currency|sort[\s_-]?by|filter[\s_-]?by)\b/i.test(
        `${rawLabel} ${name} ${id}`
      )
    ) {
      continue;
    }
    if (tag === 'select') {
      const quickOpts = Array.from(inner.matchAll(/<option\b[^>]*>([\s\S]*?)<\/option>/gi))
        .map((om) => decodeHtmlAttr(om[1].replace(/<[^>]+>/g, ' ')).trim())
        .filter(Boolean);
      if (quickOpts.length > 0 && quickOpts.length <= 12 && quickOpts.every((o) => /^[A-Z]{2}(-[A-Z]{2})?$/.test(o))) {
        continue;
      }
    }

    const cleanLabel = rawLabel.replace(/\*+$/, '').trim().slice(0, 80);
    const key = mapLabelToCanonicalKey(cleanLabel, name, inputType);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const required = /\brequired\b/i.test(attrs) || /\baria-required\s*=\s*["']true["']/i.test(attrs) || rawLabel.includes('*');
    const inputMode = getAttr(attrs, 'inputmode').toLowerCase();
    const hay = `${cleanLabel} ${name}`.toLowerCase();
    let fieldType: ExtractedFormField['t'] = 'text';
    let options: string[] | undefined;

    if (inputType === 'file') {
      fieldType = 'file';
    } else if (tag === 'textarea') {
      fieldType = 'textarea';
    } else if (tag === 'select') {
      fieldType = 'select';
      const opts = Array.from(inner.matchAll(/<option\b[^>]*>([\s\S]*?)<\/option>/gi))
        .map((om) => decodeHtmlAttr(om[1].replace(/<[^>]+>/g, ' ')))
        .filter((o) => o && !/^(select|choose|please select|--)/i.test(o))
        .slice(0, 25);
      if (opts.length > 0) options = opts;
    } else if (inputType === 'url' || inputMode === 'url') {
      fieldType = 'url';
    } else if (inputType === 'email' || inputMode === 'email') {
      fieldType = 'email';
    } else if (inputType === 'tel' || inputMode === 'tel') {
      fieldType = 'tel';
    } else if (inputType === 'number' || inputMode === 'numeric' || inputMode === 'decimal') {
      fieldType = 'number';
    } else if (inputType === 'date') {
      fieldType = 'date';
    } else if (
      /\b(url|link|website|portfolio|linkedin|github|homepage|handle|profile\s*link|cv\s*link|resume\s*link)\b/.test(hay) &&
      !/\b(username|handle|id)\b/.test(hay)
    ) {
      fieldType = 'url';
    } else if (/\be-?mail\b/.test(hay)) {
      fieldType = 'email';
    } else if (/\b(phone|mobile|whatsapp|telephone)\b/.test(hay)) {
      fieldType = 'tel';
    }

    formFields.push({
      k: key,
      l: cleanLabel,
      t: fieldType,
      required,
      ...(options ? { options } : {}),
      ...(name ? { name: name.slice(0, 60) } : {}),
    });

    if (formFields.length >= 20) break;
  }

  // Extract obvious Apply / External Form links
  const applyLinks: string[] = [];
  const seenLinks = new Set<string>();
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = getAttr(m[1], 'href');
    const text = decodeHtmlAttr(m[2].replace(/<[^>]+>/g, ' '));
    if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href)) continue;

    let absUrl = '';
    try {
      absUrl = new URL(href, baseUrl).toString();
    } catch {
      continue;
    }
    if (absUrl === baseUrl || seenLinks.has(absUrl)) continue;

    const isFormHost = /(docs\.google\.com\/forms|forms\.gle|typeform\.com|tally\.so|jotform\.com|airtable\.com|forms\.office\.com|greenhouse\.io|lever\.co|ashbyhq\.com|workdayjobs\.com|apply\.)/i.test(absUrl);
    const isApplyText = /\b(apply(\s+now|\s+here|\s+online)?|application\s+form|start\s+(your\s+)?application|submit\s+application|register\s+now)\b/i.test(text);
    const isApplyPath = /\/(apply|application|register|enroll|submit)\b/i.test(absUrl);

    if (isFormHost || (isApplyText && text.length <= 60) || (isApplyPath && text.length <= 45)) {
      seenLinks.add(absUrl);
      applyLinks.push(absUrl);
      if (applyLinks.length >= 6) break;
    }
  }

  return { formFields, applyLinks };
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
        // Peek body briefly to identify Vercel/Cloudflare browser security checkpoints honestly
        let challengeDetected = false;
        let challengeTitle: string | undefined;
        try {
          const sample = (await resp.text()).slice(0, 12_000);
          challengeTitle = sample.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim();
          challengeDetected = isJsChallengeHtml(challengeTitle, sample);
        } catch {
          // Ignore body peek failure
        }
        return {
          ok: false,
          finalUrl: currentUrl.toString(),
          title: challengeTitle,
          text: '',
          isJsChallenge: challengeDetected,
          reason: challengeDetected
            ? `${challengeTitle || 'Browser security checkpoint'} blocked direct HTTP reading. Use Playwright browser scan or open it directly.`
            : `Website returned HTTP ${resp.status} (access restricted or rate limited).`,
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
      const challenge = isJsChallengeHtml(title, html);
      const { formFields, applyLinks } = challenge
        ? { formFields: [], applyLinks: [] }
        : extractFormStructure(html, currentUrl.toString());

      return {
        ok: !challenge && text.length >= 80,
        finalUrl: currentUrl.toString(),
        title,
        text: challenge ? '' : text,
        formFields,
        applyLinks,
        isJsChallenge: challenge,
        reason: challenge
          ? `${title || 'Browser verification check'} requires a real browser to load this form.`
          : text.length < 80
            ? 'Page content appears JavaScript-rendered or too short.'
            : undefined,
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
