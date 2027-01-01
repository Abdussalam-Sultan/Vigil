export interface OfficialSourceEntry {
  id: string;
  name: string;
  url: string;
  categories: string[];
  region: string;
  domains?: string[];
}

export const CURATED_OFFICIAL_SOURCES: OfficialSourceEntry[] = [
  {
    id: 'src_gsoc',
    name: 'Google Summer of Code',
    url: 'https://summerofcode.withgoogle.com/',
    categories: ['Open-source stipends', 'Internships', 'Fellowships'],
    region: 'Anywhere',
    domains: ['Software Engineering', 'AI & Data Science', 'Cloud & DevOps', 'Cybersecurity', 'Embedded & Hardware'],
  },
  {
    id: 'src_outreachy',
    name: 'Outreachy Open-Source Internships',
    url: 'https://www.outreachy.org/',
    categories: ['Open-source stipends', 'Internships'],
    region: 'Anywhere',
    domains: ['Software Engineering', 'AI & Data Science', 'Cloud & DevOps', 'Product & Design'],
  },
  {
    id: 'src_mlh',
    name: 'MLH Fellowship',
    url: 'https://fellowship.mlh.io/',
    categories: ['Fellowships', 'Internships', 'Open-source stipends'],
    region: 'Anywhere',
    domains: ['Software Engineering', 'AI & Data Science', 'Cybersecurity', 'Cloud & DevOps'],
  },
  {
    id: 'src_lfx',
    name: 'Linux Foundation LFX Mentorship',
    url: 'https://mentorship.lfx.linuxfoundation.org/',
    categories: ['Open-source stipends', 'Internships', 'Fellowships'],
    region: 'Anywhere',
    domains: ['Software Engineering', 'Cloud & DevOps', 'Cybersecurity', 'Embedded & Hardware'],
  },
  {
    id: 'src_chevening',
    name: 'Chevening Scholarships',
    url: 'https://www.chevening.org/scholarships/',
    categories: ['Scholarships', 'Fellowships'],
    region: 'UK',
  },
  {
    id: 'src_daad',
    name: 'DAAD Database',
    url: 'https://www.daad.de/en/',
    categories: ['Scholarships', 'Research opportunities', 'Fellowships'],
    region: 'Europe',
  },
  {
    id: 'src_erasmus',
    name: 'Erasmus Mundus Catalogue',
    url: 'https://erasmus-plus.ec.europa.eu/',
    categories: ['Scholarships', 'Fellowships'],
    region: 'Europe',
  },
  {
    id: 'src_commonwealth',
    name: 'Commonwealth Scholarships',
    url: 'https://cscuk.fcdo.gov.uk/scholarships/',
    categories: ['Scholarships'],
    region: 'UK',
  },
  {
    id: 'src_mastercard',
    name: 'Mastercard Foundation Scholars',
    url: 'https://mastercardfdn.org/all/scholars/',
    categories: ['Scholarships', 'Fellowships'],
    region: 'Anywhere',
  },
  {
    id: 'src_google',
    name: 'Google Build Your Future',
    url: 'https://buildyourfuture.withgoogle.com/scholarships',
    categories: ['Scholarships', 'Internships', 'Graduate programmes'],
    region: 'Anywhere',
    domains: ['Software Engineering', 'AI & Data Science', 'Cloud & DevOps', 'Cybersecurity'],
  },
  {
    id: 'src_google_careers',
    name: 'Google Student Careers',
    url: 'https://www.google.com/about/careers/applications/students/',
    categories: ['Internships', 'Graduate programmes', 'Entry-level jobs'],
    region: 'Anywhere',
    domains: ['Software Engineering', 'AI & Data Science', 'Cloud & DevOps', 'Embedded & Hardware'],
  },
  {
    id: 'src_microsoft',
    name: 'Microsoft University Careers',
    url: 'https://careers.microsoft.com/students/',
    categories: ['Internships', 'Graduate programmes', 'Entry-level jobs'],
    region: 'Anywhere',
    domains: ['Software Engineering', 'AI & Data Science', 'Cloud & DevOps', 'Cybersecurity'],
  },
  {
    id: 'src_canonical',
    name: 'Canonical Early Careers',
    url: 'https://canonical.com/careers/all',
    categories: ['Entry-level jobs', 'Graduate programmes', 'Internships'],
    region: 'Anywhere',
    domains: ['Software Engineering', 'Cloud & DevOps', 'Embedded & Hardware', 'Cybersecurity'],
  },
  {
    id: 'src_cloudflare',
    name: 'Cloudflare Internships',
    url: 'https://www.cloudflare.com/careers/jobs/',
    categories: ['Internships', 'Entry-level jobs', 'Graduate programmes'],
    region: 'Anywhere',
    domains: ['Software Engineering', 'Cloud & DevOps', 'Cybersecurity'],
  },
  {
    id: 'src_itf_siwes',
    name: 'ITF SIWES Nigeria',
    url: 'https://www.siwes.itf.gov.ng/',
    categories: ['SIWES placements', 'Internships'],
    region: 'Nigeria',
  },
  {
    id: 'src_nitda',
    name: 'NITDA Nigeria',
    url: 'https://nitda.gov.ng/',
    categories: ['Scholarships', 'Grants', 'Internships', 'SIWES placements'],
    region: 'Nigeria',
    domains: ['Software Engineering', 'AI & Data Science', 'Cybersecurity', 'Cloud & DevOps'],
  },
  {
    id: 'src_ptdf',
    name: 'PTDF Scholarships Nigeria',
    url: 'https://ptdf.gov.ng/',
    categories: ['Scholarships', 'Fellowships'],
    region: 'Nigeria',
    domains: ['Electrical & Mechanical', 'Climate & Energy', 'Software Engineering'],
  },
  {
    id: 'src_tef',
    name: 'Tony Elumelu Foundation',
    url: 'https://www.tonyelumelufoundation.org/',
    categories: ['Grants', 'Fellowships', 'Startup programs', 'Competitions'],
    region: 'Nigeria',
  },
  {
    id: 'src_cern',
    name: 'CERN Openlab & Students',
    url: 'https://careers.cern/students',
    categories: ['Internships', 'Research opportunities', 'Fellowships'],
    region: 'Europe',
    domains: ['Software Engineering', 'AI & Data Science', 'Embedded & Hardware', 'Research & Academia'],
  },
  {
    id: 'src_mitacs',
    name: 'Mitacs Globalink Research',
    url: 'https://www.mitacs.ca/our-programs/globalink-research-internship-students/',
    categories: ['Research opportunities', 'Internships'],
    region: 'USA/Canada',
    domains: ['Software Engineering', 'AI & Data Science', 'Research & Academia', 'Electrical & Mechanical'],
  },
  {
    id: 'src_rhodes',
    name: 'The Rhodes Trust',
    url: 'https://www.rhodeshouse.ox.ac.uk/scholarships/',
    categories: ['Scholarships', 'Fellowships'],
    region: 'UK',
  },
  {
    id: 'src_fulbright',
    name: 'Fulbright Foreign Student',
    url: 'https://foreign.fulbrightonline.org/',
    categories: ['Scholarships', 'Fellowships', 'Research opportunities'],
    region: 'USA/Canada',
  },
  {
    id: 'src_devpost',
    name: 'Devpost Hackathons',
    url: 'https://devpost.com/hackathons',
    categories: ['Hackathons', 'Competitions'],
    region: 'Anywhere',
    domains: ['Software Engineering', 'AI & Data Science', 'Cybersecurity', 'Product & Design'],
  },
  {
    id: 'src_imagine_cup',
    name: 'Microsoft Imagine Cup',
    url: 'https://imaginecup.microsoft.com/',
    categories: ['Competitions', 'Hackathons', 'Startup programs'],
    region: 'Anywhere',
    domains: ['Software Engineering', 'AI & Data Science', 'Cloud & DevOps'],
  },
  {
    id: 'src_eth_ssrf',
    name: 'ETH Zurich Research Fellowship',
    url: 'https://inf.ethz.ch/studies/summer-research-fellowship.html',
    categories: ['Research opportunities', 'Fellowships', 'Internships'],
    region: 'Europe',
    domains: ['Software Engineering', 'AI & Data Science', 'Research & Academia'],
  },
  {
    id: 'src_github_edu',
    name: 'GitHub Careers & Early Talent',
    url: 'https://www.github.careers/',
    categories: ['Internships', 'Entry-level jobs', 'Apprenticeships'],
    region: 'Anywhere',
    domains: ['Software Engineering', 'Cloud & DevOps', 'Cybersecurity'],
  },
  {
    id: 'src_unilever',
    name: 'Unilever Future Leaders',
    url: 'https://careers.unilever.com/students-and-graduates',
    categories: ['Graduate programmes', 'Internships', 'Entry-level jobs'],
    region: 'Anywhere',
  },
];

const AGGREGATOR_HOST_HINTS = [
  'opportunitiesforafricans.com',
  'scholarshipregion.com',
  'afterschoolafrica.com',
  'scholars4dev.com',
  'opportunitydesk.org',
  'globalscholarships.com',
  'myschoolgist.com',
  'hotnigerianjobs.com',
  'jobberman.com',
  'indeed.com',
  'linkedin.com/posts',
  'facebook.com',
  'twitter.com',
  'x.com',
  'medium.com',
  'blogspot.com',
  'wordpress.com',
];

export function extractHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function isOfficialSourceUrl(rawUrl: string, providerName = ''): boolean {
  const host = extractHostname(rawUrl);
  if (!host) return false;
  if (
    AGGREGATOR_HOST_HINTS.some(
      (hint) => host.includes(hint) || rawUrl.toLowerCase().includes(hint)
    )
  ) {
    return false;
  }

  if (
    CURATED_OFFICIAL_SOURCES.some((src) => {
      const srcHost = extractHostname(src.url);
      return srcHost && (host === srcHost || host.endsWith('.' + srcHost));
    })
  ) {
    return true;
  }

  if (
    /\.(gov|edu|int)(\.[a-z]{2})?$/.test(host) ||
    /\.ac\.[a-z]{2}$/.test(host) ||
    host.endsWith('.eu')
  ) {
    return true;
  }

  const providerTokens = providerName
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(
      (t) =>
        t.length >= 4 &&
        ![
          'foundation',
          'university',
          'institute',
          'program',
          'programme',
          'scholarship',
          'global',
          'international',
          'official',
        ].includes(t)
    );

  if (providerTokens.some((tok) => host.includes(tok))) {
    return true;
  }

  if (
    host.endsWith('.org') &&
    !host.includes('scholarships') &&
    !host.includes('opportunities')
  ) {
    return true;
  }

  return false;
}

export function sourceAuthorityScore(rawUrl: string, providerName = ''): number {
  const host = extractHostname(rawUrl);
  if (!host) return 0;
  if (isOfficialSourceUrl(rawUrl, providerName)) {
    if (/\.(gov|edu|int)(\.[a-z]{2})?$/.test(host) || /\.ac\.[a-z]{2}$/.test(host)) {
      return 100;
    }
    return 85;
  }
  if (AGGREGATOR_HOST_HINTS.some((h) => host.includes(h))) return 30;
  return 55;
}

/**
 * Selects a fast, high-signal rotating batch of 6 official URLs matching the user's
 * categories, destinations, and custom enabled sources so every manual search is
 * fast (~5-9s) and surfaces fresh unique opportunities.
 */
export function selectSourceBatch(options: {
  categories: string[];
  destinations: string[];
  domains?: string[];
  level?: string;
  customSources: Array<{ name: string; url: string; enabled: boolean }>;
  runIndex: number;
  batchSize?: number;
}): Array<{ name: string; url: string }> {
  const batchSize = options.batchSize ?? 6;
  const catTokens = options.categories.map((c) => c.toLowerCase().split(' ')[0]);
  const destTokens = options.destinations.map((d) => d.toLowerCase());
  const domainTokens = (options.domains || []).map((d) => d.toLowerCase().trim()).filter(Boolean);
  const isUndergrad = (options.level || '').toLowerCase() === 'undergraduate';
  const MASTERS_ONLY_NAMES = /\b(chevening|erasmus\s*mundus|rhodes|fulbright|commonwealth\s*scholarships)\b/i;

  const disabledUrls = new Set(
    options.customSources
      .filter((s) => !s.enabled && /^https?:\/\//i.test(s.url))
      .map((s) => {
        try {
          return extractHostname(s.url) + new URL(s.url).pathname.replace(/\/+$/, '');
        } catch {
          return s.url.toLowerCase();
        }
      })
  );

  const normalizeKey = (rawUrl: string) => {
    try {
      return extractHostname(rawUrl) + new URL(rawUrl).pathname.replace(/\/+$/, '');
    } catch {
      return rawUrl.toLowerCase();
    }
  };

  const catMatchesSource = (src: OfficialSourceEntry) =>
    options.categories.length === 0 ||
    src.categories.some((c) => {
      const cl = c.toLowerCase();
      return catTokens.some((tok) => tok.length >= 3 && cl.includes(tok));
    });

  const destMatchesSource = (src: OfficialSourceEntry) => {
    const regionLower = src.region.toLowerCase();
    return (
      destTokens.length === 0 ||
      destTokens.includes('anywhere') ||
      regionLower === 'anywhere' ||
      destTokens.some((d) => regionLower.includes(d) || d.includes(regionLower))
    );
  };

  const domainMatchesSource = (src: OfficialSourceEntry) => {
    if (domainTokens.length === 0) return true;
    if (!src.domains || src.domains.length === 0) return false;
    return src.domains.some((sd) => {
      const sdl = sd.toLowerCase();
      return domainTokens.some((dt) => sdl === dt || sdl.includes(dt) || dt.includes(sdl));
    });
  };

  const scoredCurated = CURATED_OFFICIAL_SOURCES.filter(
    (src) => !disabledUrls.has(normalizeKey(src.url))
  )
    .map((src) => {
      const catMatch = catMatchesSource(src);
      const destMatch = destMatchesSource(src);
      const domainMatch = domainMatchesSource(src);
      const isMastersOnly = isUndergrad && MASTERS_ONLY_NAMES.test(src.name);
      let score = 0;
      if (catMatch) score += 4;
      if (destMatch) score += 2;
      if (catMatch && destMatch) score += 2;
      if (domainTokens.length > 0 && domainMatch) score += 5;
      if (isMastersOnly) score -= 6;
      return { src, score, catMatch, destMatch, domainMatch, isMastersOnly };
    })
    .filter((x) => (x.catMatch || x.destMatch) && !x.isMastersOnly)
    .sort((a, b) => b.score - a.score);

  const strictCurated = scoredCurated
    .filter((x) => x.catMatch && x.destMatch && (domainTokens.length === 0 || x.domainMatch || !x.src.domains?.length))
    .map((x) => ({ name: x.src.name, url: x.src.url }));

  const fallbackCurated = scoredCurated.map((x) => ({
    name: x.src.name,
    url: x.src.url,
  }));

  const enabledCustom = options.customSources
    .filter((s) => s.enabled && /^https?:\/\//i.test(s.url))
    .map((s) => ({ name: s.name || extractHostname(s.url), url: s.url }));

  const poolMap = new Map<string, { name: string; url: string }>();
  const ordered =
    strictCurated.length >= 3
      ? [...enabledCustom, ...strictCurated]
      : [...enabledCustom, ...strictCurated, ...fallbackCurated];

  for (const s of ordered) {
    const key = normalizeKey(s.url);
    if (!disabledUrls.has(key) && !poolMap.has(key)) poolMap.set(key, s);
  }

  const pool = Array.from(poolMap.values());
  if (pool.length === 0) {
    return CURATED_OFFICIAL_SOURCES.filter(
      (c) => !(isUndergrad && MASTERS_ONLY_NAMES.test(c.name))
    )
      .slice(0, batchSize)
      .map((c) => ({
        name: c.name,
        url: c.url,
      }));
  }
  if (pool.length <= batchSize) return pool;

  const offset = (options.runIndex * batchSize) % pool.length;
  const batch: Array<{ name: string; url: string }> = [];
  for (let i = 0; i < batchSize; i += 1) {
    batch.push(pool[(offset + i) % pool.length]);
  }
  return batch;
}
