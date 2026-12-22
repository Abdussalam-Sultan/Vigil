export interface OfficialSourceEntry {
  id: string;
  name: string;
  url: string;
  categories: string[];
  region: string;
}

export const CURATED_OFFICIAL_SOURCES: OfficialSourceEntry[] = [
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
  },
  {
    id: 'src_google_careers',
    name: 'Google Student Careers',
    url: 'https://www.google.com/about/careers/applications/students/',
    categories: ['Internships', 'Graduate programmes', 'Entry-level jobs'],
    region: 'Anywhere',
  },
  {
    id: 'src_microsoft',
    name: 'Microsoft University Careers',
    url: 'https://careers.microsoft.com/students/',
    categories: ['Internships', 'Graduate programmes', 'Entry-level jobs'],
    region: 'Anywhere',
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
  },
  {
    id: 'src_ptdf',
    name: 'PTDF Scholarships Nigeria',
    url: 'https://ptdf.gov.ng/',
    categories: ['Scholarships', 'Fellowships'],
    region: 'Nigeria',
  },
  {
    id: 'src_tef',
    name: 'Tony Elumelu Foundation',
    url: 'https://www.tonyelumelufoundation.org/',
    categories: ['Grants', 'Fellowships', 'Competitions'],
    region: 'Nigeria',
  },
  {
    id: 'src_cern',
    name: 'CERN Openlab & Students',
    url: 'https://careers.cern/students',
    categories: ['Internships', 'Research opportunities', 'Fellowships'],
    region: 'Europe',
  },
  {
    id: 'src_mitacs',
    name: 'Mitacs Globalink Research',
    url: 'https://www.mitacs.ca/our-programs/globalink-research-internship-students/',
    categories: ['Research opportunities', 'Internships'],
    region: 'USA/Canada',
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
  },
  {
    id: 'src_imagine_cup',
    name: 'Microsoft Imagine Cup',
    url: 'https://imaginecup.microsoft.com/',
    categories: ['Competitions', 'Hackathons'],
    region: 'Anywhere',
  },
  {
    id: 'src_eth_ssrf',
    name: 'ETH Zurich Research Fellowship',
    url: 'https://inf.ethz.ch/studies/summer-research-fellowship.html',
    categories: ['Research opportunities', 'Fellowships', 'Internships'],
    region: 'Europe',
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
  customSources: Array<{ name: string; url: string; enabled: boolean }>;
  runIndex: number;
  batchSize?: number;
}): Array<{ name: string; url: string }> {
  const batchSize = options.batchSize ?? 6;
  const catTokens = options.categories.map((c) => c.toLowerCase().split(' ')[0]);
  const destTokens = options.destinations.map((d) => d.toLowerCase());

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

  const scoredCurated = CURATED_OFFICIAL_SOURCES.filter(
    (src) => !disabledUrls.has(normalizeKey(src.url))
  )
    .map((src) => {
      const catMatch = catMatchesSource(src);
      const destMatch = destMatchesSource(src);
      let score = 0;
      if (catMatch) score += 4;
      if (destMatch) score += 2;
      if (catMatch && destMatch) score += 2;
      return { src, score, catMatch, destMatch };
    })
    .filter((x) => x.catMatch || x.destMatch)
    .sort((a, b) => b.score - a.score);

  const strictCurated = scoredCurated
    .filter((x) => x.catMatch && x.destMatch)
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
    return CURATED_OFFICIAL_SOURCES.slice(0, batchSize).map((c) => ({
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
