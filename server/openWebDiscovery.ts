import { extractHostname } from './sources.ts';

export interface LiveWebCandidate {
  title: string;
  provider: string;
  url: string;
  summary: string;
  amount: string;
  deadlineHint: string;
  categoryHint: string;
  sourceName: string;
  isAggregator: boolean;
}

export interface OpenWebQuery {
  kinds: string[];
  level: string;
  dest: string[];
  q: string;
  profile: {
    country?: string;
    course?: string;
    skills?: string;
    interests?: string;
  };
  existingUrls: string[];
  existingTitles: string[];
}

const RSS_SOURCES: Array<{
  name: string;
  url: string;
  categoryHint: string;
  matchKinds: string[];
}> = [
  {
    name: 'Opportunities For Africans',
    url: 'https://www.opportunitiesforafricans.com/feed/',
    categoryHint: 'Scholarships',
    matchKinds: ['Scholarships', 'Fellowships', 'Grants', 'Competitions', 'Internships', 'Research opportunities'],
  },
  {
    name: 'Opportunity Desk',
    url: 'https://opportunitydesk.org/feed/',
    categoryHint: 'Fellowships',
    matchKinds: ['Scholarships', 'Fellowships', 'Grants', 'Competitions', 'Internships', 'Graduate programmes', 'Research opportunities'],
  },
  {
    name: 'Scholars4Dev',
    url: 'https://www.scholars4dev.com/feed/',
    categoryHint: 'Scholarships',
    matchKinds: ['Scholarships', 'Fellowships', 'Research opportunities'],
  },
  {
    name: 'fundsforNGOs',
    url: 'https://www2.fundsforngos.org/feed/',
    categoryHint: 'Grants',
    matchKinds: ['Grants', 'Fellowships'],
  },
];

function decodeEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&ndash;|&mdash;/g, '–')
    .replace(/&rsquo;|&lsquo;/g, "'")
    .replace(/&rdquo;|&ldquo;/g, '"');
}

function stripTags(raw: string): string {
  return decodeEntities(raw)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLikelyOpportunityTitle(title: string): boolean {
  const clean = title.trim();
  if (clean.length < 10) return false;
  // Filter out editorial guides, listicles, and blog tutorials
  if (/^(how to\b|how [a-z]+\s+can\b|tips for\b|guide to\b|\d+\s+(ways|tips|reasons|steps)\b|why you should\b)/i.test(clean)) {
    return false;
  }
  return true;
}

function safePublicUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function normalizeDeadlineFromText(raw: string): string {
  const direct = raw.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (direct) return direct[1];
  const monthMatch = raw.match(
    /\b(?:deadline|closes?|due|until|ends?)\s*(?:is|on|:|-)?\s*([A-Z][a-z]{2,8}\s+\d{1,2},?\s+20\d{2}|\d{1,2}\s+[A-Z][a-z]{2,8}\s+20\d{2})/i
  );
  if (monthMatch) {
    const ts = Date.parse(monthMatch[1]);
    if (!Number.isNaN(ts)) {
      const d = new Date(ts);
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
        d.getUTCDate()
      ).padStart(2, '0')}`;
    }
  }
  return '';
}

function extractAmountHint(text: string): string {
  const m = text.match(
    /(?:\$|USD|EUR|€|GBP|£|₦|NGN)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|K|million|billion))?|\d[\d,]*\s?(?:USD|EUR|GBP|NGN)/
  );
  if (m) return m[0].trim();
  if (/\bfully[\s-]funded\b/i.test(text)) return 'Fully funded';
  if (/\bpaid\b/i.test(text) && /\bintern/i.test(text)) return 'Paid internship';
  return 'See site';
}

function inferProviderFromTitle(title: string, fallback: string): string {
  const parts = title.split(/\s+[–—-]\s+|\s+by\s+|\s+at\s+/i);
  if (parts.length >= 2 && parts[0].length >= 3 && parts[0].length <= 60) {
    return parts[0].trim();
  }
  return fallback;
}

function tokenizeKeywords(query: OpenWebQuery): string[] {
  const raw = [query.q, query.profile.course, query.profile.skills, query.profile.interests]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return Array.from(
    new Set(
      raw
        .split(/[^a-z0-9+#]+/)
        .filter((t) => t.length >= 3 && !['and', 'the', 'for', 'with', 'from', 'into', 'any'].includes(t))
    )
  ).slice(0, 12);
}

function scoreCandidate(c: LiveWebCandidate, keywords: string[], query: OpenWebQuery): number {
  const hay = `${c.title} ${c.provider} ${c.summary} ${c.categoryHint}`.toLowerCase();
  let score = 0;
  for (const kw of keywords) {
    if (hay.includes(kw)) score += 3;
  }
  const country = (query.profile.country || '').toLowerCase();
  if (country && hay.includes(country)) score += 4;
  if (query.dest.some((d) => d !== 'Anywhere' && hay.includes(d.toLowerCase()))) score += 3;
  if (/\b(nigeria|africa|african|international|global|developing)\b/.test(hay)) score += 2;
  if (query.level && hay.includes(query.level.toLowerCase())) score += 2;
  if (/\b(intern|internship|graduate|entry|junior|trainee|siwes|fellow|scholarship|grant|hackathon)\b/.test(hay)) {
    score += 2;
  }
  if (c.deadlineHint) score += 2;
  if (c.amount && c.amount !== 'See site') score += 1;
  return score;
}

async function fetchRssCandidates(
  source: (typeof RSS_SOURCES)[number]
): Promise<LiveWebCandidate[]> {
  const res = await fetch(source.url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VigilBot/1.0)' },
    signal: AbortSignal.timeout(5500),
  });
  if (!res.ok) return [];
  const xml = await res.text();
  const blocks = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
  const out: LiveWebCandidate[] = [];

  for (const block of blocks.slice(0, 15)) {
    const rawTitle = block.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i)?.[1] || '';
    const rawLink = block.match(/<link>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i)?.[1] || '';
    const rawDesc =
      block.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i)?.[1] || '';
    const title = stripTags(rawTitle);
    const url = safePublicUrl(stripTags(rawLink));
    if (!url || !isLikelyOpportunityTitle(title)) continue;

    const summary = stripTags(rawDesc).slice(0, 320);
    const combined = `${title} ${summary}`;
    const host = extractHostname(url);

    let categoryHint = source.categoryHint;
    if (/\bintern(ship)?\b/i.test(combined)) categoryHint = 'Internships';
    else if (/\bsiwes\b/i.test(combined)) categoryHint = 'SIWES placements';
    else if (/\bhackathon\b/i.test(combined)) categoryHint = 'Hackathons';
    else if (/\b(prize|competition|challenge|award|contest)\b/i.test(combined)) categoryHint = 'Competitions';
    else if (/\bgrant\b/i.test(combined)) categoryHint = 'Grants';
    else if (/\bfellowship\b/i.test(combined)) categoryHint = 'Fellowships';
    else if (/\bscholarship|bursary|tuition\b/i.test(combined)) categoryHint = 'Scholarships';
    else if (/\bresearch|phd|postdoc\b/i.test(combined)) categoryHint = 'Research opportunities';
    else if (/\bgraduate\s+(program|programme|scheme|trainee)\b/i.test(combined)) {
      categoryHint = 'Graduate programmes';
    }

    out.push({
      title: title.slice(0, 140),
      provider: inferProviderFromTitle(title, source.name),
      url,
      summary,
      amount: extractAmountHint(combined),
      deadlineHint: normalizeDeadlineFromText(combined),
      categoryHint,
      sourceName: `${source.name} (${host})`,
      isAggregator: true,
    });
  }

  return out;
}

async function fetchDevpostHackathons(): Promise<LiveWebCandidate[]> {
  const res = await fetch('https://devpost.com/api/hackathons?status[]=open&per_page=15', {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VigilBot/1.0)' },
    signal: AbortSignal.timeout(5500),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    hackathons?: Array<{
      title?: string;
      url?: string;
      organization_name?: string;
      prize_amount?: string;
      submission_period_dates?: string;
      themes?: Array<{ name?: string }>;
      open_state?: string;
    }>;
  };
  const list = Array.isArray(data.hackathons) ? data.hackathons : [];
  const out: LiveWebCandidate[] = [];

  for (const h of list) {
    const title = String(h.title || '').trim();
    const url = safePublicUrl(String(h.url || ''));
    if (!title || !url) continue;
    const prize = stripTags(String(h.prize_amount || '')) || 'See site';
    const dates = String(h.submission_period_dates || '').trim();
    const endDatePart = dates.split(/\s*-\s*/).pop() || '';
    const deadlineHint = endDatePart
      ? (() => {
          const ts = Date.parse(endDatePart);
          if (Number.isNaN(ts)) return '';
          const d = new Date(ts);
          return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
            d.getUTCDate()
          ).padStart(2, '0')}`;
        })()
      : '';
    const themes = (h.themes || [])
      .map((t) => t.name)
      .filter(Boolean)
      .slice(0, 4)
      .join(', ');

    out.push({
      title: title.slice(0, 140),
      provider: String(h.organization_name || 'Devpost').slice(0, 100),
      url,
      summary: [dates ? `Submission window: ${dates}` : '', themes ? `Themes: ${themes}` : '']
        .filter(Boolean)
        .join('. '),
      amount: prize,
      deadlineHint,
      categoryHint: 'Hackathons',
      sourceName: 'Devpost Open Hackathons',
      isAggregator: false,
    });
  }

  return out;
}

async function fetchRemotiveJobs(keywords: string[]): Promise<LiveWebCandidate[]> {
  const res = await fetch('https://remotive.com/api/remote-jobs?limit=35', {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VigilBot/1.0)' },
    signal: AbortSignal.timeout(5500),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    jobs?: Array<{
      title?: string;
      company_name?: string;
      url?: string;
      category?: string;
      job_type?: string;
      salary?: string;
      candidate_required_location?: string;
      description?: string;
    }>;
  };
  const jobs = Array.isArray(data.jobs) ? data.jobs : [];
  const out: LiveWebCandidate[] = [];

  for (const job of jobs) {
    const title = String(job.title || '').trim();
    const company = String(job.company_name || '').trim();
    const url = safePublicUrl(String(job.url || ''));
    if (!title || !company || !url) continue;

    // Prefer junior, intern, graduate, associate, entry-level, or keyword-matching remote roles
    const hay = `${title} ${job.category || ''} ${job.job_type || ''}`.toLowerCase();
    const isEarlyCareer = /\b(intern|junior|entry|graduate|trainee|associate|apprentice)\b/.test(hay);
    const matchesKeyword = keywords.some((kw) => hay.includes(kw));
    if (!isEarlyCareer && !matchesKeyword) continue;

    const cleanDesc = stripTags(String(job.description || '')).slice(0, 280);
    out.push({
      title: title.slice(0, 140),
      provider: company.slice(0, 100),
      url,
      summary: [
        job.candidate_required_location ? `Location: ${job.candidate_required_location}` : 'Remote',
        job.job_type ? `Type: ${job.job_type}` : '',
        cleanDesc,
      ]
        .filter(Boolean)
        .join('. ')
        .slice(0, 320),
      amount: String(job.salary || '').trim() || 'See site',
      deadlineHint: '',
      categoryHint: /\bintern/i.test(title) ? 'Internships' : 'Entry-level jobs',
      sourceName: 'Remotive Remote Jobs',
      isAggregator: false,
    });
  }

  return out.slice(0, 15);
}

async function fetchArbeitnowJobs(keywords: string[]): Promise<LiveWebCandidate[]> {
  const res = await fetch('https://www.arbeitnow.com/api/job-board-api', {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VigilBot/1.0)' },
    signal: AbortSignal.timeout(5500),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    data?: Array<{
      title?: string;
      company_name?: string;
      url?: string;
      location?: string;
      remote?: boolean;
      tags?: string[];
      description?: string;
    }>;
  };
  const jobs = Array.isArray(data.data) ? data.data : [];
  const out: LiveWebCandidate[] = [];

  for (const job of jobs) {
    const title = String(job.title || '').trim();
    const company = String(job.company_name || '').trim();
    const url = safePublicUrl(String(job.url || ''));
    if (!title || !company || !url) continue;

    const hay = `${title} ${(job.tags || []).join(' ')}`.toLowerCase();
    const isEarlyCareer = /\b(intern|working student|werkstudent|graduate|junior|entry|trainee|apprentice)\b/.test(
      hay
    );
    const matchesKeyword = keywords.some((kw) => hay.includes(kw));
    if (!isEarlyCareer && !(job.remote && matchesKeyword)) continue;

    out.push({
      title: title.slice(0, 140),
      provider: company.slice(0, 100),
      url,
      summary: [
        job.remote ? 'Remote' : job.location ? `Location: ${job.location}` : '',
        (job.tags || []).slice(0, 3).join(', '),
        stripTags(String(job.description || '')).slice(0, 240),
      ]
        .filter(Boolean)
        .join('. ')
        .slice(0, 320),
      amount: 'See site',
      deadlineHint: '',
      categoryHint: /\bintern|werkstudent|working student\b/i.test(title)
        ? 'Internships'
        : /\bgraduate|trainee\b/i.test(title)
          ? 'Graduate programmes'
          : 'Entry-level jobs',
      sourceName: 'Arbeitnow Job Board',
      isAggregator: false,
    });
  }

  return out.slice(0, 12);
}

export async function discoverFromOpenWeb(
  query: OpenWebQuery
): Promise<{ candidates: LiveWebCandidate[]; feedsChecked: string[] }> {
  const kindsLower = (query.kinds || []).map((k) => k.toLowerCase());
  const wantsAll = kindsLower.length === 0;
  const wantsHackathonOrComp =
    wantsAll || kindsLower.some((k) => /hackathon|competition|contest/.test(k));
  const wantsJobsOrInternships =
    wantsAll || kindsLower.some((k) => /intern|siwes|graduate|entry|job/.test(k));

  const rssBatch = wantsAll
    ? RSS_SOURCES
    : RSS_SOURCES.filter((src) =>
        src.matchKinds.some((mk) =>
          kindsLower.some((k) => k.includes(mk.toLowerCase().split(' ')[0]))
        )
      );
  const finalRss = rssBatch.length > 0 ? rssBatch : RSS_SOURCES.slice(0, 3);
  const keywords = tokenizeKeywords(query);

  const tasks: Array<Promise<LiveWebCandidate[]>> = [];
  const feedsChecked: string[] = [];

  for (const src of finalRss) {
    feedsChecked.push(src.name);
    tasks.push(fetchRssCandidates(src));
  }
  if (wantsHackathonOrComp) {
    feedsChecked.push('Devpost Open Hackathons');
    tasks.push(fetchDevpostHackathons());
  }
  if (wantsJobsOrInternships) {
    feedsChecked.push('Remotive Remote Jobs', 'Arbeitnow Job Board');
    tasks.push(fetchRemotiveJobs(keywords), fetchArbeitnowJobs(keywords));
  }

  const settled = await Promise.allSettled(tasks);
  const existingUrls = new Set(query.existingUrls.map((u) => u.trim().toLowerCase()));
  const existingTitles = new Set(query.existingTitles.map((t) => t.trim().toLowerCase()));
  const seenUrls = new Set<string>();
  const allCandidates: LiveWebCandidate[] = [];

  for (const res of settled) {
    if (res.status !== 'fulfilled') continue;
    for (const c of res.value) {
      const urlKey = c.url.toLowerCase();
      const titleKey = c.title.toLowerCase();
      if (existingUrls.has(urlKey) || existingTitles.has(titleKey) || seenUrls.has(urlKey)) {
        continue;
      }
      seenUrls.add(urlKey);
      allCandidates.push(c);
    }
  }

  // Sort by profile relevance while preserving diversity across providers/sources
  allCandidates.sort((a, b) => scoreCandidate(b, keywords, query) - scoreCandidate(a, keywords, query));

  // Interleave sources so one feed never hogs all candidate slots
  const bySource = new Map<string, LiveWebCandidate[]>();
  for (const c of allCandidates) {
    const list = bySource.get(c.sourceName) || [];
    list.push(c);
    bySource.set(c.sourceName, list);
  }
  const diverse: LiveWebCandidate[] = [];
  let added = true;
  let round = 0;
  while (added && diverse.length < 24) {
    added = false;
    for (const list of bySource.values()) {
      if (list[round]) {
        diverse.push(list[round]);
        added = true;
        if (diverse.length >= 24) break;
      }
    }
    round += 1;
  }

  return { candidates: diverse, feedsChecked };
}
