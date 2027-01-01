import {
  evaluateCandidateRelevance,
  isRoleFocusedJobSearch,
  isTechFocusedDomains,
  normalizeQueryKeywords,
  resolveTargetDomains,
  type FundingPref,
  type RelevanceTasteSignals,
  type WorkModePref,
} from './relevance.ts';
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
  locationHint?: string;
  isAggregator: boolean;
  tags?: string[];
  jobLevel?: string;
  relevanceScore?: number;
  relevanceReasons?: string[];
  watchHint?: string;
  matchedDomains?: string[];
}

export interface OpenWebQuery {
  kinds: string[];
  domains?: string[];
  level: string;
  dest: string[];
  workMode?: WorkModePref;
  fundingPref?: FundingPref;
  q: string;
  excludeKeywords?: string;
  strictMatch?: boolean;
  officialOnly?: boolean;
  taste?: RelevanceTasteSignals;
  profile: {
    country?: string;
    languages?: string;
    course?: string;
    skills?: string;
    interests?: string;
    careerGoals?: string;
    experience?: string;
    bio?: string;
  };
  existingUrls: string[];
  existingTitles: string[];
}

const RSS_SOURCES: Array<{
  name: string;
  url: string;
  categoryHint: string;
  matchKinds: string[];
  isAggregator: boolean;
  techFriendly?: boolean;
}> = [
  {
    name: 'Opportunities For Africans',
    url: 'https://www.opportunitiesforafricans.com/feed/',
    categoryHint: 'Scholarships',
    matchKinds: [
      'Scholarships',
      'Fellowships',
      'Grants',
      'Competitions',
      'Internships',
      'SIWES placements',
      'Graduate programmes',
      'Research opportunities',
      'Startup programs',
    ],
    isAggregator: true,
  },
  {
    name: 'Opportunity Desk',
    url: 'https://opportunitydesk.org/feed/',
    categoryHint: 'Fellowships',
    matchKinds: [
      'Scholarships',
      'Fellowships',
      'Grants',
      'Competitions',
      'Internships',
      'Graduate programmes',
      'Research opportunities',
      'Startup programs',
    ],
    isAggregator: true,
  },
  {
    name: 'Scholars4Dev',
    url: 'https://www.scholars4dev.com/feed/',
    categoryHint: 'Scholarships',
    matchKinds: ['Scholarships', 'Fellowships', 'Research opportunities'],
    isAggregator: true,
  },
  {
    name: 'Google Open Source Blog',
    url: 'https://opensource.googleblog.com/feeds/posts/default',
    categoryHint: 'Open-source stipends',
    matchKinds: ['Open-source stipends', 'Internships', 'Fellowships', 'Grants', 'Competitions'],
    isAggregator: false,
    techFriendly: true,
  },
  {
    name: 'fundsforNGOs',
    url: 'https://www2.fundsforngos.org/feed/',
    categoryHint: 'Grants',
    matchKinds: ['Grants'],
    isAggregator: true,
  },
];

// Official direct ATS job boards (Greenhouse & Ashby) returning real application forms
const GREENHOUSE_TECH_BOARDS: Array<{ slug: string; company: string }> = [
  { slug: 'canonical', company: 'Canonical' },
  { slug: 'gitlab', company: 'GitLab' },
  { slug: 'cloudflare', company: 'Cloudflare' },
  { slug: 'mongodb', company: 'MongoDB' },
  { slug: 'stripe', company: 'Stripe' },
  { slug: 'databricks', company: 'Databricks' },
  { slug: 'coinbase', company: 'Coinbase' },
  { slug: 'figma', company: 'Figma' },
  { slug: 'duolingo', company: 'Duolingo' },
  { slug: 'anthropic', company: 'Anthropic' },
];

const ASHBY_TECH_BOARDS: Array<{ slug: string; company: string }> = [
  { slug: 'ramp', company: 'Ramp' },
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
  if (
    /^(how to\b|how [a-z]+\s+can\b|tips for\b|guide to\b|\d+\s+(ways|tips|reasons|steps)\b|why you should\b)/i.test(
      clean
    )
  ) {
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
  if (/\bstipend\b/i.test(text)) return 'Stipend provided';
  return 'See site';
}

function inferProviderFromTitle(title: string, fallback: string): string {
  const parts = title.split(/\s+[–—-]\s+|\s+by\s+|\s+at\s+/i);
  if (parts.length >= 2 && parts[0].length >= 3 && parts[0].length <= 60) {
    return parts[0].trim();
  }
  return fallback;
}

function inferCategoryFromText(combined: string, fallback: string): string {
  if (/\b(summer\s+of\s+code|gsoc|outreachy|lfx\s+mentorship|open[\s-]?source\s+(stipend|internship|mentorship))\b/i.test(combined)) {
    return 'Open-source stipends';
  }
  if (/\bapprentice(ship)?\b/i.test(combined)) return 'Apprenticeships';
  if (/\bsiwes\b/i.test(combined)) return 'SIWES placements';
  if (/\bhackathon|buildathon\b/i.test(combined)) return 'Hackathons';
  if (/\b(startup|accelerator|incubator|founder\s+program)\b/i.test(combined)) return 'Startup programs';
  if (/\bintern(ship)?|co-?op|working\s+student\b/i.test(combined)) return 'Internships';
  if (/\b(prize|competition|challenge|contest)\b/i.test(combined)) return 'Competitions';
  if (/\bgrant\b/i.test(combined)) return 'Grants';
  if (/\bfellowship\b/i.test(combined)) return 'Fellowships';
  if (/\bscholarship|bursary|tuition\b/i.test(combined)) return 'Scholarships';
  if (/\bresearch\s+(intern|fellow|program|opportunity|summer)|openlab|globalink\b/i.test(combined)) {
    return 'Research opportunities';
  }
  if (/\bgraduate\s+(program|programme|scheme|trainee|engineer|software)|new\s+grad\b/i.test(combined)) {
    return 'Graduate programmes';
  }
  if (/\b(junior|entry[\s-]level|associate)\b/i.test(combined)) return 'Entry-level jobs';
  return fallback;
}

const EARLY_CAREER_TITLE_RE =
  /\b(intern|internship|co-?op|siwes|new\s+grad|graduate|junior|entry[\s-]level|early\s+career|student|apprentice|apprenticeship|trainee|associate|fellow|fellowship)\b/i;
const ROLE_MATCHABLE_TITLE_RE =
  /\b(engineer|developer|programmer|software|backend|front[\s-]?end|full[\s-]?stack|devops|cloud|data|machine\s+learning|cybersecurity|quality\s+assurance|tester|analyst)\b/i;
const SENIOR_ROLE_TITLE_RE =
  /\b(senior|staff|principal|lead|director|manager|executive|vice[\s-]?president|vp|head)\b/i;

function isEligibleJobTitle(title: string, query: string): boolean {
  if (EARLY_CAREER_TITLE_RE.test(title)) return true;
  return (
    isRoleFocusedJobSearch(query) &&
    ROLE_MATCHABLE_TITLE_RE.test(title) &&
    !SENIOR_ROLE_TITLE_RE.test(title)
  );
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
  // Support both RSS <item> and Atom <entry> (Google Open Source Blog uses Atom)
  const blocks = xml.match(/<(?:item|entry)[\s\S]*?<\/(?:item|entry)>/gi) || [];
  const out: LiveWebCandidate[] = [];

  for (const block of blocks.slice(0, 20)) {
    const rawTitle =
      block.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i)?.[1] || '';
    const rawLink =
      block.match(/<link[^>]*href=["']([^"']+)["'][^>]*rel=["']alternate["']/i)?.[1] ||
      block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i)?.[1] ||
      block.match(/<link[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i)?.[1] ||
      '';
    const rawDesc =
      block.match(/<(?:description|summary|content)[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/(?:description|summary|content)>/i)?.[1] ||
      '';

    const title = stripTags(rawTitle);
    const url = safePublicUrl(stripTags(rawLink));
    if (!url || !isLikelyOpportunityTitle(title)) continue;

    const summary = stripTags(rawDesc).slice(0, 360);
    const combined = `${title} ${summary}`;

    // Skip blog announcement recaps on Google Open Source Blog unless tied to an actual program/applications
    if (
      source.name === 'Google Open Source Blog' &&
      !/\b(apply|applications?|mentorship|stipend|summer\s+of\s+code|fellowship|internship|scholarship|competition|grant|hackathon|open\s+for)\b/i.test(
        combined
      )
    ) {
      continue;
    }

    const host = extractHostname(url);
    const categoryHint = inferCategoryFromText(combined, source.categoryHint);

    out.push({
      title: title.slice(0, 140),
      provider: inferProviderFromTitle(title, source.name),
      url,
      summary,
      amount: extractAmountHint(combined),
      deadlineHint: normalizeDeadlineFromText(combined),
      categoryHint,
      sourceName: source.isAggregator ? `${source.name} (${host})` : source.name,
      isAggregator: source.isAggregator,
    });
  }

  return out;
}

async function fetchDevpostHackathons(keywords: string[]): Promise<LiveWebCandidate[]> {
  const urls = ['https://devpost.com/api/hackathons?status[]=open&order_by=prize-amount&per_page=18'];
  if (keywords.length > 0) {
    const searchKw = keywords.find((k) => k.length >= 3 && !/microsoft|google|nigeria/.test(k));
    if (searchKw) {
      urls.push(
        `https://devpost.com/api/hackathons?status[]=open&search=${encodeURIComponent(searchKw)}&per_page=10`
      );
    }
  }

  const responses = await Promise.allSettled(
    urls.map((u) =>
      fetch(u, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VigilBot/1.0)' },
        signal: AbortSignal.timeout(5500),
      }).then((r) => (r.ok ? r.json() : null))
    )
  );

  const out: LiveWebCandidate[] = [];
  const seen = new Set<string>();

  for (const res of responses) {
    if (res.status !== 'fulfilled' || !res.value) continue;
    const data = res.value as {
      hackathons?: Array<{
        title?: string;
        url?: string;
        organization_name?: string;
        prize_amount?: string;
        submission_period_dates?: string;
        displayed_location?: { location?: string };
        themes?: Array<{ name?: string }>;
        open_state?: string;
      }>;
    };
    const list = Array.isArray(data.hackathons) ? data.hackathons : [];
    for (const h of list) {
      const title = String(h.title || '').trim();
      const url = safePublicUrl(String(h.url || ''));
      if (!title || !url || seen.has(url.toLowerCase())) continue;
      seen.add(url.toLowerCase());

      const prize = stripTags(String(h.prize_amount || '')) || 'See site';
      const loc = String(h.displayed_location?.location || 'Online').trim();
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
        .map((t) => String(t.name || '').trim())
        .filter(Boolean)
        .slice(0, 5);

      out.push({
        title: title.slice(0, 140),
        provider: String(h.organization_name || 'Devpost').slice(0, 100),
        url,
        summary: [
          `Location: ${loc}`,
          dates ? `Window: ${dates}` : '',
          themes.length ? `Themes: ${themes.join(', ')}` : '',
        ]
          .filter(Boolean)
          .join('. '),
        amount: prize,
        deadlineHint,
        categoryHint: 'Hackathons',
        locationHint: loc,
        sourceName: 'Devpost Open Hackathons',
        isAggregator: false,
        tags: themes,
      });
    }
  }

  return out;
}

async function fetchGreenhouseBoard(board: {
  slug: string;
  company: string;
}, query: string): Promise<LiveWebCandidate[]> {
  const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${board.slug}/jobs`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VigilBot/1.0)' },
    signal: AbortSignal.timeout(4800),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    jobs?: Array<{
      title?: string;
      absolute_url?: string;
      location?: { name?: string };
      departments?: Array<{ name?: string }>;
      updated_at?: string;
    }>;
  };
  const jobs = Array.isArray(data.jobs) ? data.jobs : [];
  const out: LiveWebCandidate[] = [];

  for (const job of jobs) {
    const title = String(job.title || '').trim();
    const url = safePublicUrl(String(job.absolute_url || ''));
    if (!title || !url) continue;
    // STRICT word-boundary early-career check (never matches "Internal" or "International")
    if (!isEligibleJobTitle(title, query)) continue;

    const loc = String(job.location?.name || '').trim();
    const depts = (job.departments || []).map((d) => String(d.name || '').trim()).filter(Boolean);
    const categoryHint = /\b(intern|internship|co-?op)\b/i.test(title)
      ? 'Internships'
      : /\b(graduate|new\s+grad|trainee|rotational)\b/i.test(title)
        ? 'Graduate programmes'
        : /\bapprentice/i.test(title)
          ? 'Apprenticeships'
          : /\bfellow/i.test(title)
            ? 'Fellowships'
            : 'Entry-level jobs';

    out.push({
      title: title.slice(0, 140),
      provider: board.company,
      url,
      summary: [
        loc ? `Location: ${loc}` : '',
        depts.length ? `Team: ${depts.join(', ')}` : '',
        'Direct official application form.',
      ]
        .filter(Boolean)
        .join('. '),
      amount: categoryHint === 'Internships' ? 'Paid internship' : 'See site',
      deadlineHint: '',
      categoryHint,
      locationHint: loc,
      sourceName: `${board.company} Careers`,
      isAggregator: false,
      tags: depts,
    });
  }

  return out;
}

async function fetchAshbyBoard(board: {
  slug: string;
  company: string;
}, query: string): Promise<LiveWebCandidate[]> {
  const res = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${board.slug}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VigilBot/1.0)' },
    signal: AbortSignal.timeout(4800),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    jobs?: Array<{
      title?: string;
      jobUrl?: string;
      location?: string;
      department?: string;
      isRemote?: boolean;
      employmentType?: string;
    }>;
  };
  const jobs = Array.isArray(data.jobs) ? data.jobs : [];
  const out: LiveWebCandidate[] = [];

  for (const job of jobs) {
    const title = String(job.title || '').trim();
    const url = safePublicUrl(String(job.jobUrl || ''));
    if (!title || !url || !isEligibleJobTitle(title, query)) continue;

    const loc = [job.location, job.isRemote ? 'Remote' : ''].filter(Boolean).join(', ');
    const categoryHint = /\bintern/i.test(title)
      ? 'Internships'
      : /\bnew\s+grad|graduate/i.test(title)
        ? 'Graduate programmes'
        : 'Entry-level jobs';

    out.push({
      title: title.slice(0, 140),
      provider: board.company,
      url,
      summary: [
        loc ? `Location: ${loc}` : '',
        job.department ? `Team: ${job.department}` : '',
        'Direct official application form.',
      ]
        .filter(Boolean)
        .join('. '),
      amount: categoryHint === 'Internships' ? 'Paid internship' : 'See site',
      deadlineHint: '',
      categoryHint,
      locationHint: loc,
      sourceName: `${board.company} Careers`,
      isAggregator: false,
      tags: job.department ? [job.department] : [],
    });
  }

  return out;
}

async function fetchJobicyJobs(isTech: boolean): Promise<LiveWebCandidate[]> {
  const url = isTech
    ? 'https://jobicy.com/api/v2/remote-jobs?count=35&tag=dev'
    : 'https://jobicy.com/api/v2/remote-jobs?count=30';
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VigilBot/1.0)' },
    signal: AbortSignal.timeout(5500),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    jobs?: Array<{
      jobTitle?: string;
      companyName?: string;
      url?: string;
      jobGeo?: string;
      jobLevel?: string;
      jobType?: string[];
      jobIndustry?: string[];
      annualSalaryMin?: number | string;
      annualSalaryMax?: number | string;
      salaryCurrency?: string;
      jobExcerpt?: string;
    }>;
  };
  const jobs = Array.isArray(data.jobs) ? data.jobs : [];
  const out: LiveWebCandidate[] = [];

  for (const job of jobs) {
    const title = String(job.jobTitle || '').trim();
    const company = String(job.companyName || '').trim();
    const link = safePublicUrl(String(job.url || ''));
    if (!title || !company || !link) continue;

    const salMin = Number(job.annualSalaryMin) || 0;
    const salMax = Number(job.annualSalaryMax) || 0;
    const curr = job.salaryCurrency || 'USD';
    const amount =
      salMin > 0 && salMax > 0
        ? `${curr} ${salMin.toLocaleString()}–${salMax.toLocaleString()}`
        : salMin > 0
          ? `${curr} ${salMin.toLocaleString()}+`
          : 'See site';

    const loc = job.jobGeo ? `Remote (${job.jobGeo})` : 'Remote';
    const categoryHint = /\bintern/i.test(title)
      ? 'Internships'
      : /\bgraduate|trainee|new\s+grad/i.test(title)
        ? 'Graduate programmes'
        : 'Entry-level jobs';

    out.push({
      title: title.slice(0, 140),
      provider: company.slice(0, 100),
      url: link,
      summary: [loc, job.jobLevel ? `Level: ${job.jobLevel}` : '', stripTags(String(job.jobExcerpt || '')).slice(0, 220)]
        .filter(Boolean)
        .join('. '),
      amount,
      deadlineHint: '',
      categoryHint,
      locationHint: loc,
      sourceName: 'Jobicy Remote Jobs',
      isAggregator: false,
      tags: (job.jobIndustry || []).slice(0, 4),
      jobLevel: job.jobLevel,
    });
  }

  return out;
}

async function fetchRemotiveJobs(isTech: boolean): Promise<LiveWebCandidate[]> {
  const url = isTech
    ? 'https://remotive.com/api/remote-jobs?category=software-dev&limit=35'
    : 'https://remotive.com/api/remote-jobs?limit=35';
  const res = await fetch(url, {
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
      tags?: string[];
      candidate_required_location?: string;
      description?: string;
    }>;
  };
  const jobs = Array.isArray(data.jobs) ? data.jobs : [];
  const out: LiveWebCandidate[] = [];

  for (const job of jobs) {
    const title = String(job.title || '').trim();
    const company = String(job.company_name || '').trim();
    const link = safePublicUrl(String(job.url || ''));
    if (!title || !company || !link) continue;

    const loc = job.candidate_required_location
      ? `Remote (${job.candidate_required_location})`
      : 'Remote';
    const cleanDesc = stripTags(String(job.description || '')).slice(0, 240);
    out.push({
      title: title.slice(0, 140),
      provider: company.slice(0, 100),
      url: link,
      summary: [loc, job.job_type ? `Type: ${job.job_type}` : '', cleanDesc]
        .filter(Boolean)
        .join('. ')
        .slice(0, 320),
      amount: String(job.salary || '').trim() || 'See site',
      deadlineHint: '',
      categoryHint: /\bintern/i.test(title) ? 'Internships' : 'Entry-level jobs',
      locationHint: loc,
      sourceName: 'Remotive Remote Jobs',
      isAggregator: false,
      tags: Array.isArray(job.tags) ? job.tags.slice(0, 6) : [],
    });
  }

  return out;
}

async function fetchRemoteOkJobs(isTech: boolean): Promise<LiveWebCandidate[]> {
  const url = isTech ? 'https://remoteok.com/api?tag=dev' : 'https://remoteok.com/api';
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VigilBot/1.0)' },
    signal: AbortSignal.timeout(5500),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as Array<{
    position?: string;
    company?: string;
    url?: string;
    location?: string;
    tags?: string[];
    salary_min?: number;
    salary_max?: number;
    description?: string;
  }>;
  if (!Array.isArray(data)) return [];
  const out: LiveWebCandidate[] = [];

  for (const job of data.slice(1, 35)) {
    const title = String(job.position || '').trim();
    const company = String(job.company || '').trim();
    const link = safePublicUrl(String(job.url || ''));
    if (!title || !company || !link) continue;

    const loc = job.location ? `Remote (${job.location})` : 'Remote (Worldwide)';
    const salMin = Number(job.salary_min) || 0;
    const salMax = Number(job.salary_max) || 0;
    const amount =
      salMin > 0 && salMax > 0
        ? `$${salMin.toLocaleString()}–$${salMax.toLocaleString()}`
        : 'See site';

    out.push({
      title: title.slice(0, 140),
      provider: company.slice(0, 100),
      url: link,
      summary: [loc, stripTags(String(job.description || '')).slice(0, 220)]
        .filter(Boolean)
        .join('. '),
      amount,
      deadlineHint: '',
      categoryHint: /\bintern/i.test(title) ? 'Internships' : 'Entry-level jobs',
      locationHint: loc,
      sourceName: 'RemoteOK',
      isAggregator: false,
      tags: Array.isArray(job.tags) ? job.tags.slice(0, 6) : [],
    });
  }

  return out;
}

async function fetchArbeitnowJobs(query: string): Promise<LiveWebCandidate[]> {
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
    if (!isEligibleJobTitle(title, query)) continue;

    const loc = job.remote ? `Remote (${job.location || 'Europe'})` : job.location || '';
    out.push({
      title: title.slice(0, 140),
      provider: company.slice(0, 100),
      url,
      summary: [
        loc ? `Location: ${loc}` : '',
        (job.tags || []).slice(0, 4).join(', '),
        stripTags(String(job.description || '')).slice(0, 220),
      ]
        .filter(Boolean)
        .join('. ')
        .slice(0, 320),
      amount: 'See site',
      deadlineHint: '',
      categoryHint: /\bintern|co-?op|working student\b/i.test(title)
        ? 'Internships'
        : /\bgraduate|trainee\b/i.test(title)
          ? 'Graduate programmes'
          : 'Entry-level jobs',
      locationHint: loc,
      sourceName: 'Arbeitnow Job Board',
      isAggregator: false,
      tags: Array.isArray(job.tags) ? job.tags.slice(0, 5) : [],
    });
  }

  return out;
}

export async function discoverFromOpenWeb(
  query: OpenWebQuery
): Promise<{
  candidates: LiveWebCandidate[];
  feedsChecked: string[];
  totalFetched: number;
  filteredOut: number;
  resolvedDomains: string[];
}> {
  const kindsLower = (query.kinds || []).map((k) => k.toLowerCase());
  const wantsAll = kindsLower.length === 0;
  const roleFocusedSearch = isRoleFocusedJobSearch(query.q || '');
  const wantsHackathonOrComp =
    wantsAll || kindsLower.some((k) => /hackathon|competition|contest|startup/.test(k));
  const wantsJobsOrInternships =
    wantsAll ||
    roleFocusedSearch ||
    kindsLower.some((k) => /intern|siwes|graduate|entry|job|apprentice|fellow|open-source|research/.test(k));
  const wantsScholarshipsOrGrants =
    wantsAll || kindsLower.some((k) => /scholarship|fellowship|grant|research|startup|competition/.test(k));

  const targetDomains = resolveTargetDomains(query.profile, query.domains, query.q);
  const isTech = isTechFocusedDomains(targetDomains.ids);
  const keywords = normalizeQueryKeywords(query.q || '');

  const tasks: Array<Promise<LiveWebCandidate[]>> = [];
  const feedsChecked: string[] = [];

  // 1. Curated RSS feeds (skip fundsforNGOs for tech-focused profiles unless Grants explicitly asked without tech-only)
  const rssBatch = RSS_SOURCES.filter((src) => {
    if (query.officialOnly && src.isAggregator) return false;
    if (src.name === 'fundsforNGOs' && (isTech || !kindsLower.some((k) => k.includes('grant')))) {
      return false;
    }
    if (src.techFriendly && targetDomains.ids.length > 0 && !isTech) {
      return false;
    }
    if (wantsAll) return true;
    return src.matchKinds.some((mk) =>
      kindsLower.some((k) => k.includes(mk.toLowerCase().split(/[\s-]+/)[0]))
    );
  });
  for (const src of rssBatch) {
    feedsChecked.push(src.name);
    tasks.push(fetchRssCandidates(src));
  }

  // 2. Devpost live open hackathons
  if (wantsHackathonOrComp && (targetDomains.ids.length === 0 || isTech || targetDomains.ids.includes('product_design') || targetDomains.ids.includes('climate_energy'))) {
    feedsChecked.push('Devpost Open Hackathons');
    tasks.push(fetchDevpostHackathons(keywords));
  }

  // 3. Direct official ATS boards (Greenhouse & Ashby) — real application forms!
  if (wantsJobsOrInternships && (isTech || targetDomains.ids.length === 0)) {
    for (const board of GREENHOUSE_TECH_BOARDS) {
      feedsChecked.push(`${board.company} Careers`);
      tasks.push(fetchGreenhouseBoard(board, query.q || ''));
    }
    for (const board of ASHBY_TECH_BOARDS) {
      feedsChecked.push(`${board.company} Careers`);
      tasks.push(fetchAshbyBoard(board, query.q || ''));
    }
  }

  // 4. Structured remote job APIs (strictly filtered below!)
  if (wantsJobsOrInternships) {
    feedsChecked.push('Jobicy Remote Jobs', 'Remotive Remote Jobs', 'RemoteOK', 'Arbeitnow Job Board');
    tasks.push(
      fetchJobicyJobs(isTech),
      fetchRemotiveJobs(isTech),
      fetchRemoteOkJobs(isTech),
      fetchArbeitnowJobs(query.q || '')
    );
  }

  // Avoid unused var lint warning if wantsScholarshipsOrGrants is inspected later
  void wantsScholarshipsOrGrants;

  const settled = await Promise.allSettled(tasks);
  if (tasks.length > 0 && settled.every((result) => result.status === 'rejected')) {
    throw new Error(
      'All live opportunity sources were temporarily unavailable. Check the server connection and retry.'
    );
  }
  const existingUrls = new Set(query.existingUrls.map((u) => u.trim().toLowerCase()));
  const existingTitles = new Set(query.existingTitles.map((t) => t.trim().toLowerCase()));
  const seenUrls = new Set<string>();
  const accepted: LiveWebCandidate[] = [];
  let totalFetched = 0;
  let filteredOut = 0;

  const relevanceCtx = {
    kinds: query.kinds || [],
    domains: query.domains,
    level: query.level,
    dest: query.dest || [],
    q: query.q,
    excludeKeywords: query.excludeKeywords,
    workMode: query.workMode || 'any',
    fundingPref: query.fundingPref || 'any',
    strictMatch: query.strictMatch !== false,
    officialOnly: Boolean(query.officialOnly),
    taste: query.taste,
    profile: query.profile,
  };

  for (const res of settled) {
    if (res.status !== 'fulfilled') continue;
    for (const c of res.value) {
      totalFetched += 1;
      const urlKey = c.url.toLowerCase();
      const titleKey = c.title.toLowerCase();
      if (existingUrls.has(urlKey) || existingTitles.has(titleKey) || seenUrls.has(urlKey)) {
        continue;
      }

      const verdict = evaluateCandidateRelevance(c, relevanceCtx);
      if (!verdict.allowed) {
        filteredOut += 1;
        continue;
      }

      seenUrls.add(urlKey);
      accepted.push({
        ...c,
        relevanceScore: verdict.score,
        relevanceReasons: verdict.reasons,
        watchHint: verdict.watch,
        matchedDomains: verdict.matchedDomains,
      });
    }
  }

  // Sort strictly by grounded relevance score (direct official sources tie-break ahead of blog aggregators)
  accepted.sort((a, b) => {
    const scoreDiff = (b.relevanceScore || 0) - (a.relevanceScore || 0);
    if (scoreDiff !== 0) return scoreDiff;
    if (a.isAggregator !== b.isAggregator) return a.isAggregator ? 1 : -1;
    return 0;
  });

  // Interleave sources (max 3 per source) so results stay high-signal AND diverse
  const bySource = new Map<string, LiveWebCandidate[]>();
  for (const c of accepted) {
    const list = bySource.get(c.sourceName) || [];
    if (list.length < 4) {
      list.push(c);
      bySource.set(c.sourceName, list);
    }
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

  return {
    candidates: diverse,
    feedsChecked,
    totalFetched,
    filteredOut,
    resolvedDomains: targetDomains.labels,
  };
}
