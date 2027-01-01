export type WorkModePref = 'any' | 'remote' | 'hybrid' | 'onsite';
export type FundingPref = 'any' | 'paid' | 'fully_funded' | 'stipend';

export interface DomainDefinition {
  id: string;
  label: string;
  profileRegex: RegExp;
  candidateRegex: RegExp;
  /** Narrow unambiguous mismatch regex used when this domain is NOT selected */
  exclusiveMismatchRegex: RegExp;
}

export const DOMAIN_DEFINITIONS: DomainDefinition[] = [
  {
    id: 'software',
    label: 'Software Engineering',
    profileRegex:
      /\b(computer\s*(science|engineering|sys|systems)|software|web\s*dev|full[\s-]?stack|front[\s-]?end|back[\s-]?end|mobile\s*dev|android|ios|programming|coding|react|next\.?js|typescript|javascript|python|java|golang|\bgo\b|rust|c\+\+|c#|node\.?js|sql|api|informatics|information\s*tech|it\b|ict)\b/i,
    candidateRegex:
      /\b(software|developer|engineer(ing)?|full[\s-]?stack|front[\s-]?end|back[\s-]?end|web\s*dev|mobile\s*dev|android|ios|python|typescript|javascript|java|golang|rust|c\+\+|node\.?js|react|linux|open[\s-]?source|api|database|distributed\s*systems|coding|programming|hackathon|agentic|tech(nology)?|stem|computing|computer\s*science|computer\s*engineering|it\b|ict|digital|qa\s*engineer|sre|solutions\s*engineer|support\s*engineer|technical\s*services|forward\s*deployed)\b/i,
    exclusiveMismatchRegex:
      /\b(software\s+engineer|front[\s-]?end\s+engineer|back[\s-]?end\s+engineer|full[\s-]?stack\s+engineer|linux\s+kernel|ios\s+developer|android\s+developer)\b/i,
  },
  {
    id: 'ai_data',
    label: 'AI & Data Science',
    profileRegex:
      /\b(ai\b|artificial\s*intelligence|machine\s*learning|ml\b|deep\s*learning|data\s*(science|engineering|analytics|analyst)|nlp|llm|computer\s*vision|robotics|statistics|analytics|computer\s*engineering|computer\s*science)\b/i,
    candidateRegex:
      /\b(ai\b|artificial\s*intelligence|machine\s*learning|\bml\b|deep\s*learning|data\s*(scien|engineer|analy)|nlp|llm|agentic|voice\s*ai|computer\s*vision|analytics|neural|applied\s*scientist|mlops|genai|generative\s*ai|databases|bi\s*analyst)\b/i,
    exclusiveMismatchRegex:
      /\b(machine\s*learning\s+engineer|data\s+scientist|ai\s+research|mlops|deep\s*learning)\b/i,
  },
  {
    id: 'cybersecurity',
    label: 'Cybersecurity',
    profileRegex:
      /\b(cyber\s*security|infosec|information\s*security|network\s*security|penetration|pentest|soc\s*analyst|cryptograph|security\s*engineer|computer\s*engineering|computer\s*science)\b/i,
    candidateRegex:
      /\b(cyber\s*security|security\s*engineer|infosec|information\s*security|network\s*security|appsec|devsecops|pentest|threat|vulnerability|cryptograph|soc\s*analyst|zero\s*trust)\b/i,
    exclusiveMismatchRegex:
      /\b(cyber\s*security\s+(intern|engineer|analyst)|security\s+engineer\s+intern|pentest)\b/i,
  },
  {
    id: 'cloud_devops',
    label: 'Cloud & DevOps',
    profileRegex:
      /\b(cloud|devops|sre|site\s*reliability|kubernetes|docker|terraform|aws|azure|gcp|linux|sysadmin|infrastructure|network\s*engineer|computer\s*engineering)\b/i,
    candidateRegex:
      /\b(cloud|devops|sre|site\s*reliability|kubernetes|docker|terraform|aws|azure|gcp|linux|ubuntu|infrastructure|platform\s*engineer|network\s*engineer|systems\s*engineer|observability|ci\/cd)\b/i,
    exclusiveMismatchRegex:
      /\b(devops\s+engineer|cloud\s+engineer|site\s+reliability|kubernetes\s+engineer|linux\s+kernel)\b/i,
  },
  {
    id: 'embedded_hardware',
    label: 'Embedded & Hardware',
    profileRegex:
      /\b(computer\s*engineering|embedded|firmware|hardware|microcontroller|arduino|esp32|stm32|fpga|verilog|vhdl|pcb|iot|internet\s*of\s*things|robotics|semiconductor|vlsi|electronics|signal\s*processing)\b/i,
    candidateRegex:
      /\b(embedded|firmware|hardware|microcontroller|fpga|verilog|vhdl|pcb|iot|robotics|semiconductor|vlsi|chip|silicon|electronics|kernel|drivers|control\s*systems|edge\s*computing)\b/i,
    exclusiveMismatchRegex:
      /\b(embedded\s+engineer|firmware\s+engineer|fpga|verilog|pcb\s+design|hardware\s+engineer)\b/i,
  },
  {
    id: 'mech_elec',
    label: 'Electrical & Mechanical',
    profileRegex:
      /\b(electrical|electronic|mechanical|mechatronics|civil|chemical|petroleum|industrial|aerospace|structural|power\s*systems|energy\s*engineering|telecommunications)\b/i,
    candidateRegex:
      /\b(electrical|electronic|mechanical|mechatronics|civil|chemical|petroleum|industrial|aerospace|structural|power\s*systems|energy|oil\s*(?:and|&)\s*gas|grid|automotive|manufacturing|engineering\s*(intern|trainee|graduate|programme|program)|stem)\b/i,
    exclusiveMismatchRegex:
      /\b(mechanical\s+engineer|civil\s+engineer|petroleum\s+engineer|electrical\s+engineer|hvac)\b/i,
  },
  {
    id: 'product_design',
    label: 'Product & Design',
    profileRegex:
      /\b(ui\/?ux|product\s*design|ux\s*design|graphic\s*design|product\s*manage|figma|human[\s-]computer|interaction\s*design|industrial\s*design)\b/i,
    candidateRegex:
      /\b(ui\/?ux|product\s*design|ux\s*design|ux\s*research|product\s*manage|figma|design\s*systems|interaction\s*design|graphic\s*design|creative\s*design|brand\s*design)\b/i,
    exclusiveMismatchRegex:
      /\b(product\s+designer|ux\s+designer|ui\/ux|graphic\s+designer|brand\s+designer)\b/i,
  },
  {
    id: 'research',
    label: 'Research & Academia',
    profileRegex:
      /\b(research|academia|thesis|publication|lab|scientist|postgrad|masters|phd|m\.?sc|b\.?sc\s*hons|fellowship)\b/i,
    candidateRegex:
      /\b(research|openlab|globalink|mitacs|cern|eth\s*zurich|summer\s*research|fellowship|scholarship|academic|scientist|lab\s*intern|university)\b/i,
    exclusiveMismatchRegex: /\b(postdoc|postdoctoral|research\s+chair)\b/i,
  },
  {
    id: 'finance_business',
    label: 'Finance & Business',
    profileRegex:
      /\b(finance|accounting|economics|business\s*admin|banking|audit|investment|fintech|mba|marketing|management|commerce|insurance|actuarial|supply\s*chain)\b/i,
    candidateRegex:
      /\b(finance|accounting|accountant|audit|auditing|tax|treasury|banking|eltp\s*retail|investment|equity|actuarial|mba|business\s*development|procurement|supply\s*chain|sales|account\s*executive|commercial|billing|payroll|revenue\s*operations)\b/i,
    exclusiveMismatchRegex:
      /\b(finance\s*intern|accounting|accountant|audit(or|ing)?|bookkeep|tax\s*(intern|associate|analyst)|payroll|banking|eltp\s*retail|retail\s*bank|treasury|investment\s*bank|inside\s*sales|sales\s*(rep|representative|intern|associate|contractor|development)|account\s*executive|business\s*development\s*rep|sdr\b|bdr\b|insurance\s*underwrit|actuarial|commercial\s*associate)\b/i,
  },
  {
    id: 'health_biotech',
    label: 'Health & Biotech',
    profileRegex:
      /\b(medicine|medical|nursing|pharmacy|pharmacist|public\s*health|biology|biotech|biomedical|microbiology|anatomy|dentistry|veterinary|epidemiology|clinical|healthcare|physiotherapy)\b/i,
    candidateRegex:
      /\b(medicine|medical|nursing|nurse|midwif|pharmacy|pharmacist|public\s*health|phem\b|pheprr|epidemiology|clinical|hospital|patient|biotech|biomedical|microbiology|dentist|veterinary|health\s*emergency|mental\s*health|nutrition|vaccine|health\s*worker|healthcare)\b/i,
    exclusiveMismatchRegex:
      /\b(nursing|nurse|midwif|pharmacy|pharmacist|dentist|dental|veterinary|clinical\s*(intern|trial|research|fellow)|public\s*health|phem\b|pheprr|epidemiology|hospital\s*(partner|admin|intern)|medical\s*(student|intern|officer|fellow)|health\s*emergency|physiotherap|biomedical\s*lab)\b/i,
  },
  {
    id: 'law_policy',
    label: 'Law & Policy',
    profileRegex:
      /\b(law\b|legal|llb|llm|juris|attorney|barrister|solicitor|paralegal|human\s*rights|public\s*policy|international\s*relations|diplomacy|governance|advocacy|criminology|political\s*science)\b/i,
    candidateRegex:
      /\b(law\b|legal|llb|llm|attorney|barrister|solicitor|paralegal|counsel|litigation|court|human\s*rights|public\s*policy|international\s*relations|diplomacy|governance|advocacy|policy\s*fellow|legislation|regulatory\s*affairs|compliance\s*officer)\b/i,
    exclusiveMismatchRegex:
      /\b(law\s*(intern|student|clerk|fellow|scholarship|firm)|legal\s*(intern|fellow|counsel|assistant|associate|analyst|ops|operations)|paralegal|barrister|solicitor|attorney|litigation|human\s*rights\s*(essay|fellow|contest|intern|advoca)|policy\s*(intern|fellow)|diplomacy|parliament|moot\s*court|courtroom|juris|ll\.?b|ll\.?m)\b/i,
  },
  {
    id: 'media_journalism',
    label: 'Media & Journalism',
    profileRegex:
      /\b(journalism|media\s*studies|mass\s*comm|communication|broadcast|storytelling|film|cinema|photography|public\s*relations|copywriting|editorial|publishing)\b/i,
    candidateRegex:
      /\b(journalism|journalist|storytelling|investigative\s*story|newsroom|reporter|broadcast|media\s*awards|film\s*festival|documentary|editorial|copywrit|communications?\s*(specialist|intern|manager)|public\s*relations|\bpr\s+intern|podcast|publishing|bipoc\s*mentorship.*media)\b/i,
    exclusiveMismatchRegex:
      /\b(journalism|journalist|storytelling|investigative\s*story|newsroom|reporter|broadcast|media\s*awards|film\s*festival|documentary|editorial\s*(intern|fellow)|copywriter|communications?\s*(specialist|manager|intern|associate)|public\s*relations|social\s*media\s*manager|content\s*marketing|press\s*officer)\b/i,
  },
  {
    id: 'education',
    label: 'Education',
    profileRegex:
      /\b(education|teaching|teacher|pedagogy|curriculum|k-?12|early\s*childhood|tutoring|edtech|school\s*admin)\b/i,
    candidateRegex:
      /\b(k-?12|formative\s*education|primary\s*school|secondary\s*school|early\s*childhood|classroom|teacher\s*(training|grant|fellow)|pedagogy|curriculum|literacy|school\s*principal|special\s*education)\b/i,
    exclusiveMismatchRegex:
      /\b(k-?12|early\s*childhood|primary\s*school\s*teacher|classroom\s*teacher|formative\s*education|teacher\s*training|special\s*education|school\s*counselor)\b/i,
  },
  {
    id: 'climate_energy',
    label: 'Climate & Energy',
    profileRegex:
      /\b(climate|sustainability|renewable|solar|wind|clean\s*energy|environmental|carbon|green\s*tech|esg|agriculture|agritech|water\s*resource)\b/i,
    candidateRegex:
      /\b(climate|sustainability|renewable|solar|clean\s*energy|environmental|carbon|green\s*tech|esg|energy\s*(transition|intern|fellow)|hydro|battery|ev\b|net\s*zero|conservation|agriculture|agritech)\b/i,
    exclusiveMismatchRegex:
      /\b(forestry|livestock|crop\s*science|agronomy|horticulture|fisheries|wildlife\s*ranger)\b/i,
  },
  {
    id: 'arts_humanities',
    label: 'Arts & Humanities',
    profileRegex:
      /\b(fine\s*arts|music|theatre|theater|literature|history|philosophy|linguistics|archaeology|fashion|architecture|creative\s*writing|theology|cultural\s*studies)\b/i,
    candidateRegex:
      /\b(fine\s*arts|painting|sculpture|residency.*art|music|orchestra|theatre|theater|poetry|novel|fiction|literature|history\s*fellow|philosophy|archaeology|fashion\s*design|theology|essay\s*competition|creative\s*writing|curatorial|museum\s*fellow)\b/i,
    exclusiveMismatchRegex:
      /\b(painting|sculpture|orchestra|opera|ballet|choreograph|poetry|fiction\s*prize|fashion\s*design|theology|museum\s*curator|art\s*residency|theatre\s*fellow|essay\s*competition)\b/i,
  },
];

export const DOMAIN_LABELS = DOMAIN_DEFINITIONS.map((d) => d.label);

const DOMAIN_BY_LABEL = new Map<string, DomainDefinition>(
  DOMAIN_DEFINITIONS.map((d) => [d.label.toLowerCase(), d])
);
const DOMAIN_BY_ID = new Map<string, DomainDefinition>(
  DOMAIN_DEFINITIONS.map((d) => [d.id, d])
);

const TECH_DOMAIN_IDS = new Set([
  'software',
  'ai_data',
  'cybersecurity',
  'cloud_devops',
  'embedded_hardware',
]);

// Generic non-technical / administrative roles that should NOT leak into STEM/tech discovery
const GENERIC_NON_TECH_ROLE_RE =
  /\b(office\s+assistant|executive\s+assistant|administrative\s+assistant|receptionist|customer\s+(service|support)\s+rep|call\s+center|human\s+resources|\bhr\s+(intern|assistant|coordinator|specialist|generalist)\b|recruiter|talent\s+(acquisition|operations|partner)|people\s+(ops|operations|partner)|marketing\s+(intern|associate|specialist|manager|coordinator)|growth\s+marketing|regional\s+marketing|brand\s+manager|event\s+(coordinator|planner)|facility|facilities|driver|warehouse|cashier|barista|chef|culinary|hospitality|hotel|housekeep|security\s+guard|retail\s+associate|store\s+manager|flight\s+attendant|real\s+estate\s+agent|mortgage|collections\s+specialist|data\s+entry\s+clerk|community\s+health\s+worker|social\s+worker|chaplain|ngo\s+fundrais|media\s+organization|associate\s+project\s+manager|project\s+manager)\b/i;

// Roles strictly above student/entry/graduate level
const SENIOR_ROLE_RE =
  /\b(senior|sr\.?\b|staff\s+engineer|principal\b|distinguished\b|director\b|lead\b|manager\b|vice\s+president|\bvp\b|\bsvp\b|\bhead\s+of\b|\bchief\b|\bcto\b|\bcio\b|\bceo\b|\bcfo\b|solutions\s+architect|enterprise\s+architect|data\s+architect|mid[\s-]senior|founding\s+enterprise|mid[\s-]career|experienced\s+professionals?|[5-9]\+\s*years|1\d\+\s*years)\b/i;

// Clearly early-career markers that override false positives in titles like "Junior Manager Trainee"
const EARLY_CAREER_MARKER_RE =
  /\b(intern|internship|co-?op|siwes|student|undergraduate|new\s+grad|graduate\s+(engineer|program|programme|scheme|trainee|software)|junior|entry[\s-]level|early\s+career|apprentice|apprenticeship|trainee|hackathon|fellowship|scholarship|bursary|grant|competition|challenge|open[\s-]?source\s+stipend|gsoc|outreachy)\b/i;

// Location tokens clearly locked outside Nigeria / global remote
const LOCKED_REGION_RULES: Array<{ region: string; destAliases: string[]; re: RegExp }> = [
  {
    region: 'USA',
    destAliases: ['usa/canada', 'usa', 'us', 'north america'],
    re: /\b(us\s+only|usa\s+only|united\s+states\s+only|remote[\s,-]+us\b|remote\s*\(us\s*only\)|remote[\s,-]+usa\b|americas\s+only|amer\s+only|must\s+reside\s+in\s+the\s+us|u\.s\.\s+citizens?\s+only)\b/i,
  },
  {
    region: 'UK',
    destAliases: ['uk', 'united kingdom'],
    re: /\b(uk\s+only|remote[\s,-]+united\s+kingdom|remote[\s,-]+uk\b|remote\s*\(uk\s*only\)|must\s+have\s+right\s+to\s+work\s+in\s+the\s+uk)\b/i,
  },
  {
    region: 'LATAM',
    destAliases: ['latam', 'brazil', 'south america'],
    re: /\b(remote[\s,-]+brazil|sao\s+paulo|latam\s+only|mexico\s+city|argentina\s+only|colombia\s+only)\b/i,
  },
  {
    region: 'APAC',
    destAliases: ['asia', 'apac', 'australia', 'japan', 'singapore'],
    re: /\b(apac\s+only|australia\s+only|sydney,\s*australia|tokyo,\s*japan|singapore\s+only|india\s+only|japan\s+only)\b/i,
  },
  {
    region: 'Germany/EU',
    destAliases: ['europe', 'germany', 'eu'],
    re: /\b(eu\s+only|germany\s+only|remote[\s,-]+eu\b|berlin,\s*germany|munich,\s*germany|zurich|dublin,\s*ireland|paris,\s*france|amsterdam,\s*netherlands|barcelona,\s*spain|london,\s*uk)\b/i,
  },
];

// Clearly non-English job postings (German/French/Spanish/Dutch) when user didn't list that language
const NON_ENGLISH_TITLE_RE =
  /\b(werkstudent|praktikum|praktikant|ausbildung|sachbearbeiter|mitarbeiter|kaufmann|kauffrau|entwickler|berater|ingenieur|buchhalter|vertrieb|für\s+|und\s+des|im\s+bereich|\(m\/w\/d\)|\(w\/m\/d\)|\(d\/m\/w\)|stage\s+de|alternance|développeur|ingénieur|comptable|prácticas|becario)\b/i;

export interface RelevanceTasteSignals {
  mutedProviders?: string[];
  mutedCategories?: string[];
  mutedKeywords?: string[];
  likedCategories?: string[];
  likedProviders?: string[];
}

export interface RelevanceContext {
  kinds: string[];
  domains?: string[];
  level: string;
  dest: string[];
  q?: string;
  excludeKeywords?: string;
  workMode?: WorkModePref;
  fundingPref?: FundingPref;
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
}

export interface RelevanceCandidate {
  title: string;
  provider?: string;
  url?: string;
  summary?: string;
  amount?: string;
  deadlineHint?: string;
  categoryHint?: string;
  locationHint?: string;
  isAggregator?: boolean;
  tags?: string[];
  jobLevel?: string;
}

export interface RelevanceVerdict {
  allowed: boolean;
  score: number;
  reasons: string[];
  watch: string;
  matchedDomains: string[];
  rejectReason?: string;
}

const COMMON_TYPO_FIXES = new Map<string, string>([
  ['mocrosoft', 'microsoft'],
  ['microsft', 'microsoft'],
  ['gogle', 'google'],
  ['gooogle', 'google'],
  ['amazn', 'amazon'],
  ['scholaship', 'scholarship'],
  ['schlarship', 'scholarship'],
  ['scolarship', 'scholarship'],
  ['intrenship', 'internship'],
  ['internshp', 'internship'],
  ['intership', 'internship'],
  ['enginnering', 'engineering'],
  ['enginering', 'engineering'],
  ['compter', 'computer'],
  ['cybersecurty', 'cybersecurity'],
  ['hakathon', 'hackathon'],
  ['hackaton', 'hackathon'],
  ['fellowshp', 'fellowship'],
  ['programe', 'programme'],
]);

export function normalizeQueryKeywords(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  const tokens = raw
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .map((t) => COMMON_TYPO_FIXES.get(t) || t)
    .filter(
      (t) =>
        t.length >= 2 &&
        ![
          'and',
          'the',
          'for',
          'with',
          'from',
          'into',
          'any',
          'not',
          'all',
          'new',
          'open',
          'free',
          'only',
          'level',
          'year',
        ].includes(t)
    );
  return Array.from(new Set(tokens)).slice(0, 16);
}

export function isRoleFocusedJobSearch(query: string): boolean {
  return /\b(back[\s-]?end|front[\s-]?end|full[\s-]?stack|software|developer|dev\b|programmer|engineer|devops|cloud|data\s+(analyst|scientist|engineer)|machine\s+learning|cybersecurity|quality\s+assurance|qa\s+engineer)\b/i.test(
    query
  );
}

export function matchesRoleFocusedJobTitle(query: string, title: string): boolean {
  const q = query.toLowerCase();
  const t = title.toLowerCase();
  if (/\b(back[\s-]?end|server[\s-]?side)\b/.test(q)) {
    return /\b(back[\s-]?end|server[\s-]?side|api|database|data platform)\b/.test(t);
  }
  if (/\bfront[\s-]?end\b/.test(q)) {
    return /\bfront[\s-]?end|web[\s-]?developer|ui[\s-]?developer\b/.test(t);
  }
  if (/\bfull[\s-]?stack\b/.test(q)) {
    return /\bfull[\s-]?stack|web[\s-]?developer\b/.test(t);
  }
  if (/\bdata\s+(analyst|scientist|engineer)\b/.test(q)) {
    return /\bdata|analytics|machine learning\b/.test(t);
  }
  if (/\b(devops|cloud|site reliability)\b/.test(q)) {
    return /\b(devops|cloud|platform|site reliability|sre)\b/.test(t);
  }
  if (/\b(cybersecurity|cyber\s+security)\b/.test(q)) {
    return /\b(security|cybersecurity|cyber\s+security)\b/.test(t);
  }
  if (/\b(quality assurance|qa engineer)\b/.test(q)) {
    return /\b(quality assurance|qa|test automation|software tester)\b/.test(t);
  }
  return /\b(engineer|developer|programmer|software|data|devops|cloud|analyst|tester)\b/.test(t);
}

export function parseExcludeKeywords(raw?: string): string[] {
  if (!raw || !raw.trim()) return [];
  return Array.from(
    new Set(
      raw
        .toLowerCase()
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2)
    )
  ).slice(0, 40);
}

/**
 * Resolves the user's target domain IDs.
 * Uses explicit `domains` if selected; otherwise accurately infers from the user's
 * course, skills, interests, careerGoals, experience, and bio.
 */
export function resolveTargetDomains(
  profile: RelevanceContext['profile'],
  explicitDomains?: string[],
  extraQuery?: string
): { ids: string[]; labels: string[]; inferred: boolean } {
  const explicitIds: string[] = [];
  for (const raw of explicitDomains || []) {
    const clean = String(raw || '').trim().toLowerCase();
    if (!clean) continue;
    const def = DOMAIN_BY_LABEL.get(clean) || DOMAIN_BY_ID.get(clean);
    if (def && !explicitIds.includes(def.id)) {
      explicitIds.push(def.id);
    }
  }
  if (explicitIds.length > 0) {
    return {
      ids: explicitIds,
      labels: explicitIds.map((id) => DOMAIN_BY_ID.get(id)!.label),
      inferred: false,
    };
  }

  const profileHay = [
    profile.course,
    profile.skills,
    profile.interests,
    profile.careerGoals,
    profile.experience,
    profile.bio,
  ]
    .filter(Boolean)
    .join(' ');
  const combined = `${profileHay} ${extraQuery || ''}`.trim();
  if (!combined) return { ids: [], labels: [], inferred: true };

  const inferredIds: string[] = [];
  for (const def of DOMAIN_DEFINITIONS) {
    if (def.profileRegex.test(combined)) {
      inferredIds.push(def.id);
    }
  }

  // If the student is clearly Computer Engineering / CS / Software, include sibling tech tracks automatically
  if (/\b(computer\s*(engineering|science)|software\s*engineering|information\s*tech)\b/i.test(profileHay)) {
    for (const sibling of ['software', 'ai_data', 'cloud_devops', 'cybersecurity', 'embedded_hardware']) {
      if (!inferredIds.includes(sibling)) inferredIds.push(sibling);
    }
  }

  return {
    ids: inferredIds,
    labels: inferredIds.map((id) => DOMAIN_BY_ID.get(id)!.label),
    inferred: true,
  };
}

export function isTechFocusedDomains(domainIds: string[]): boolean {
  return domainIds.length > 0 && domainIds.some((id) => TECH_DOMAIN_IDS.has(id));
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesKindAlias(candidateCat: string, requestedKinds: string[]): boolean {
  if (!requestedKinds || requestedKinds.length === 0) return true;
  const cat = (candidateCat || '').toLowerCase();
  if (!cat) return true;

  const aliases: Record<string, string[]> = {
    scholarships: ['scholarship', 'bursary', 'tuition'],
    internships: ['intern', 'internship', 'siwes', 'placement', 'working student', 'co-op'],
    'siwes placements': ['siwes', 'intern', 'internship', 'placement', 'industrial training'],
    fellowships: ['fellow', 'fellowship'],
    grants: ['grant', 'funding', 'seed fund', 'stipend'],
    competitions: ['competition', 'contest', 'challenge', 'prize', 'award', 'hackathon'],
    hackathons: ['hackathon', 'hack ', 'buildathon', 'code challenge', 'challenge'],
    'graduate programmes': ['graduate', 'new grad', 'trainee', 'early career', 'rotational'],
    'entry-level jobs': ['entry', 'junior', 'associate', 'graduate', 'early career', 'job'],
    'research opportunities': ['research', 'openlab', 'globalink', 'lab ', 'summer research'],
    'open-source stipends': ['open source', 'open-source', 'gsoc', 'outreachy', 'lfx', 'stipend', 'summer of code'],
    apprenticeships: ['apprentice', 'apprenticeship', 'trainee'],
    'startup programs': ['startup', 'accelerator', 'incubator', 'founder', 'seed'],
  };

  for (const kind of requestedKinds) {
    const kl = kind.toLowerCase().trim();
    const firstWord = kl.split(/[\s-]+/)[0];
    if (cat.includes(firstWord) || firstWord.includes(cat.split(/[\s-]+/)[0])) {
      return true;
    }
    const list = aliases[kl] || [];
    if (list.some((tok) => cat.includes(tok))) {
      return true;
    }
  }
  return false;
}

export function evaluateCandidateRelevance(
  candidate: RelevanceCandidate,
  context: RelevanceContext
): RelevanceVerdict {
  const strict = context.strictMatch !== false;
  const title = String(candidate.title || '').trim();
  const provider = String(candidate.provider || '').trim();
  const summary = String(candidate.summary || '').trim();
  const tagsText = (candidate.tags || []).join(' ');
  const locationText = String(candidate.locationHint || '').trim();
  const catText = String(candidate.categoryHint || '').trim();
  const titleAndTags = `${title} ${tagsText} ${provider}`.toLowerCase();
  const fullHay = `${title} ${provider} ${summary} ${tagsText} ${locationText} ${catText}`.toLowerCase();

  if (
    isRoleFocusedJobSearch(context.q || '') &&
    !matchesRoleFocusedJobTitle(context.q || '', title)
  ) {
    return {
      allowed: false,
      score: 0,
      reasons: [],
      watch: '',
      matchedDomains: [],
      rejectReason: 'Does not match the requested job role.',
    };
  }

  // 1. Official-only check
  if (context.officialOnly && candidate.isAggregator) {
    return {
      allowed: false,
      score: 0,
      reasons: [],
      watch: '',
      matchedDomains: [],
      rejectReason: 'Aggregator blog excluded (official portals only).',
    };
  }

  // 2. Editorial / roundup / blog recap rejection
  if (
    /^(how to\b|how [a-z]+\s+can\b|tips for\b|guide to\b|\d+\s+(ways|tips|reasons|steps|best)\b|top\s+\d+\s+|why you should\b|what is\b|new scholarships in\b|list of\b)/i.test(
      title
    ) ||
    /\b(mentor\s+summit|summit\s+recap|recap:|meet\s+the\s+(winners|mentors|fellows)|announcing\s+the\s+winners|wrap[\s-]?up|retrospective|thank\s+you\s+to\s+our)\b/i.test(
      title
    )
  ) {
    return {
      allowed: false,
      score: 0,
      reasons: [],
      watch: '',
      matchedDomains: [],
      rejectReason: 'Generic article, recap, or roundup post.',
    };
  }

  // 3. Explicit user excludeKeywords & learned muted taste preferences
  const excludes = parseExcludeKeywords(context.excludeKeywords);
  for (const term of excludes) {
    const rx = term.includes(' ')
      ? new RegExp(escapeRegex(term), 'i')
      : new RegExp(`\\b${escapeRegex(term)}\\b`, 'i');
    if (rx.test(fullHay)) {
      return {
        allowed: false,
        score: 0,
        reasons: [],
        watch: '',
        matchedDomains: [],
        rejectReason: `Excluded keyword: "${term}".`,
      };
    }
  }

  const taste = context.taste;
  if (taste) {
    const provLower = provider.toLowerCase();
    const catLower = catText.toLowerCase();
    for (const mp of taste.mutedProviders || []) {
      const clean = mp.trim().toLowerCase();
      if (clean && (provLower === clean || provLower.includes(clean))) {
        return {
          allowed: false,
          score: 0,
          reasons: [],
          watch: '',
          matchedDomains: [],
          rejectReason: `Muted provider: "${mp}".`,
        };
      }
    }
    for (const mc of taste.mutedCategories || []) {
      const clean = mc.trim().toLowerCase();
      if (clean && catLower && (catLower === clean || catLower.includes(clean))) {
        return {
          allowed: false,
          score: 0,
          reasons: [],
          watch: '',
          matchedDomains: [],
          rejectReason: `Muted category: "${mc}".`,
        };
      }
    }
    for (const mk of taste.mutedKeywords || []) {
      const clean = mk.trim().toLowerCase();
      if (clean.length >= 2) {
        const rx = clean.includes(' ')
          ? new RegExp(escapeRegex(clean), 'i')
          : new RegExp(`\\b${escapeRegex(clean)}\\b`, 'i');
        if (rx.test(fullHay)) {
          return {
            allowed: false,
            score: 0,
            reasons: [],
            watch: '',
            matchedDomains: [],
            rejectReason: `Muted keyword: "${mk}".`,
          };
        }
      }
    }
  }

  // 4. Language mismatch (skip German/French/Spanish postings unless user speaks them)
  const langsLower = (context.profile.languages || 'english').toLowerCase();
  const speaksGerman = /german|deutsch/.test(langsLower);
  const speaksFrench = /french|français|francais/.test(langsLower);
  const speaksSpanish = /spanish|español|espanol/.test(langsLower);
  if (NON_ENGLISH_TITLE_RE.test(title)) {
    const isDe = /\b(werkstudent|praktikum|praktikant|ausbildung|sachbearbeiter|mitarbeiter|kaufmann|kauffrau|entwickler|berater|ingenieur|buchhalter|vertrieb|für\s+|m\/w\/d|w\/m\/d|d\/m\/w)\b/i.test(title);
    const isFr = /\b(stage\s+de|alternance|développeur|ingénieur|comptable)\b/i.test(title);
    const isEs = /\b(prácticas|becario)\b/i.test(title);
    if ((isDe && !speaksGerman) || (isFr && !speaksFrench) || (isEs && !speaksSpanish)) {
      return {
        allowed: false,
        score: 0,
        reasons: [],
        watch: '',
        matchedDomains: [],
        rejectReason: 'Non-English posting outside listed languages.',
      };
    }
  }

  // 5. Seniority guard for students / early-career levels
  const levelLower = (context.level || 'Undergraduate').toLowerCase();
  const isStudentOrEarly =
    levelLower === 'undergraduate' ||
    levelLower === 'masters' ||
    /\b(level|student|undergrad|intern|fresh|graduate)\b/i.test(context.profile.course || '');
  const jobLevelLower = (candidate.jobLevel || '').toLowerCase();
  const isSeniorJobLevel = /\b(director|senior|lead|principal|executive|vp|head)\b/.test(jobLevelLower);
  if (
    isStudentOrEarly &&
    (isSeniorJobLevel || (SENIOR_ROLE_RE.test(title) && !/\b(junior|associate|intern|student)\b/i.test(title)))
  ) {
    return {
      allowed: false,
      score: 0,
      reasons: [],
      watch: '',
      matchedDomains: [],
      rejectReason: 'Senior / leadership role above target level.',
    };
  }
  if (
    levelLower === 'undergraduate' &&
    /\b(mid[\s-]career\s+(professional|public|health)|post[\s-]?doc(toral)?|for\s+senior\s+leaders|experienced\s+executives?)\b/i.test(
      `${title} ${summary}`
    )
  ) {
    return {
      allowed: false,
      score: 0,
      reasons: [],
      watch: '',
      matchedDomains: [],
      rejectReason: 'Requires mid-career or postdoc experience.',
    };
  }

  // 6. Study-level guard
  if (levelLower === 'undergraduate') {
    const normalizedTitle = title.replace(/[\u2018\u2019]/g, "'");
    const normalizedHay = `${normalizedTitle} ${summary.replace(/[\u2018\u2019]/g, "'")}`;
    if (
      /\b(phd|ph\.d\.?|doctoral|postdoc(toral)?)\b/i.test(normalizedTitle) ||
      /\b(master's[\s-]+only|for\s+postgraduate\s+study|postgraduate\s+study\s+in\s+the\s+united\s+kingdom|master's\s+machine\s+learning\s+engineer|master's\/phd\s+new\s+grad|m\.?sc\.?\s+only)\b/i.test(
        normalizedHay
      ) ||
      /\bhigh\s+school\s+(internship|students?\s+only)\b/i.test(normalizedTitle)
    ) {
      if (strict) {
        return {
          allowed: false,
          score: 0,
          reasons: [],
          watch: '',
          matchedDomains: [],
          rejectReason: 'Degree level does not match Undergraduate.',
        };
      }
    }
  } else if (levelLower === 'masters') {
    if (/\b(high\s+school\s+internship|for\s+high\s+school|undergraduate\s+only|postdoc(toral)?)\b/i.test(title)) {
      if (strict) {
        return {
          allowed: false,
          score: 0,
          reasons: [],
          watch: '',
          matchedDomains: [],
          rejectReason: 'Degree level does not match Masters.',
        };
      }
    }
  }

  // 7. Strict domain / discipline matching
  const targetDomains = resolveTargetDomains(context.profile, context.domains, context.q);
  const targetIdSet = new Set(targetDomains.ids);
  const matchedDomains: string[] = [];
  const mismatchedDomains: string[] = [];

  for (const def of DOMAIN_DEFINITIONS) {
    if (targetIdSet.has(def.id)) {
      if (def.candidateRegex.test(`${title} ${tagsText} ${summary}`)) {
        matchedDomains.push(def.label);
      }
    } else if (targetIdSet.size > 0) {
      if (def.exclusiveMismatchRegex.test(`${title} ${summary}`)) {
        mismatchedDomains.push(def.label);
      }
    }
  }

  const isTechUser = isTechFocusedDomains(targetDomains.ids);
  const hasTechSignalInTitle =
    /\b(software|engineer(ing)?|developer|programmer|coding|data\s*scien|machine\s*learning|\bai\b|\bml\b|cyber\s*security|security\s*engineer|devops|cloud|linux|ubuntu|backend|frontend|full[\s-]?stack|embedded|firmware|hardware|robotics|iot|hackathon|agentic|databases|api|python|react|node|rust|golang|open[\s-]?source|computer\s*(science|engineering)|stem|tech(nology)?|technical\s*services|support\s*engineer|forward\s*deployed)\b/i.test(
      `${title} ${tagsText}`
    );

  // Hard block non-tech roles (e.g., Legal Intern, Public Health, Journalism, Retail Banking, Office Assistant) for tech/engineering profiles
  if (targetIdSet.size > 0) {
    // Reject immediately if it strongly signals an unselected domain AND doesn't strongly match a target domain in the title
    const strongTitleTargetHit = DOMAIN_DEFINITIONS.some(
      (def) => targetIdSet.has(def.id) && def.candidateRegex.test(title)
    );
    if (mismatchedDomains.length > 0 && (!strongTitleTargetHit || (isTechUser && !hasTechSignalInTitle))) {
      return {
        allowed: false,
        score: 0,
        reasons: [],
        watch: '',
        matchedDomains,
        rejectReason: `Off-domain (${mismatchedDomains[0]}).`,
      };
    }

    if (isTechUser && GENERIC_NON_TECH_ROLE_RE.test(title) && !hasTechSignalInTitle) {
      return {
        allowed: false,
        score: 0,
        reasons: [],
        watch: '',
        matchedDomains,
        rejectReason: 'Non-technical role filtered out for your profile.',
      };
    }

    // If it's a job/internship/hackathon/fellowship and strict mode is on, require at least one domain signal
    // unless it's clearly a general all-discipline scholarship/grant/hackathon
    const isGeneralScholarship =
      /\b(scholarship|bursary|tuition)\b/i.test(`${title} ${catText}`) &&
      /\b(all\s+disciplines|any\s+field|all\s+subjects|all\s+fields|stem|students?)\b/i.test(summary);
    if (strict && matchedDomains.length === 0 && !isGeneralScholarship) {
      const hasAnyCategoryOpenness =
        catText.toLowerCase() === 'hackathons' && /\b(ai|web|data|cloud|code|build|developer|agent|voice|blockchain|game|mobile|hardware|iot|open)\b/i.test(fullHay);
      if (!hasAnyCategoryOpenness) {
        return {
          allowed: false,
          score: 0,
          reasons: [],
          watch: '',
          matchedDomains: [],
          rejectReason: `Does not match your target field${targetDomains.labels.length > 1 ? 's' : ''} (${targetDomains.labels.slice(0, 2).join(', ')}).`,
        };
      }
    }
  }

  // 8. Category alignment
  if (strict && context.kinds.length > 0 && catText && !matchesKindAlias(catText, context.kinds)) {
    return {
      allowed: false,
      score: 0,
      reasons: [],
      watch: '',
      matchedDomains,
      rejectReason: `Category "${catText}" is not in your selected types.`,
    };
  }

  // 9. Work mode filter
  const isRemote =
    /\b(remote|home[\s-]?based|work\s*from\s*home|online|virtual|worldwide|anywhere|distributed)\b/i.test(
      `${locationText} ${title} ${summary}`
    );
  const isOnsiteOnly =
    /\b(in[\s-]?office|on[\s-]?site|onsite\s+only|in[\s-]?person\s+only)\b/i.test(
      `${locationText} ${title} ${summary}`
    ) && !isRemote;
  const isHybrid = /\bhybrid\b/i.test(`${locationText} ${title} ${summary}`);

  if (context.workMode === 'remote' && !isRemote) {
    if (strict || isOnsiteOnly) {
      return {
        allowed: false,
        score: 0,
        reasons: [],
        watch: '',
        matchedDomains,
        rejectReason: 'Not listed as remote / online.',
      };
    }
  } else if (context.workMode === 'onsite' && isRemote && !isOnsiteOnly && !isHybrid) {
    if (strict) {
      return {
        allowed: false,
        score: 0,
        reasons: [],
        watch: '',
        matchedDomains,
        rejectReason: 'Remote-only (you selected On-site).',
      };
    }
  } else if (context.workMode === 'hybrid' && !isHybrid && strict) {
    return {
      allowed: false,
      score: 0,
      reasons: [],
      watch: '',
      matchedDomains,
      rejectReason: 'Not listed as hybrid.',
    };
  }

  // 10. Funding / pay preference
  const amountLower = (candidate.amount || '').toLowerCase();
  const isUnpaid = /\b(unpaid|no\s+pay|volunteer\s+only|no\s+stipend)\b/i.test(`${amountLower} ${summary}`);
  const isFullyFunded = /\b(fully[\s-]funded|full\s+tuition|full\s+scholarship|all\s+expenses\s+paid)\b/i.test(
    `${amountLower} ${title} ${summary}`
  );
  const hasMoneyAmount = /[$€£₦]|\busd\b|\beur\b|\bgbp\b|\bngn\b|\bpaid\b|\bstipend\b|\bsalary\b|\bprize\b/i.test(
    `${amountLower} ${summary}`
  );

  if (context.fundingPref === 'paid' && isUnpaid) {
    return {
      allowed: false,
      score: 0,
      reasons: [],
      watch: '',
      matchedDomains,
      rejectReason: 'Listed as unpaid.',
    };
  }
  if (context.fundingPref === 'fully_funded' && strict && !isFullyFunded && !/\$|\bpaid\b|\bstipend\b|\bprize\b/i.test(amountLower)) {
    return {
      allowed: false,
      score: 0,
      reasons: [],
      watch: '',
      matchedDomains,
      rejectReason: 'Not confirmed as fully funded.',
    };
  }
  if (context.fundingPref === 'stipend' && isUnpaid) {
    return {
      allowed: false,
      score: 0,
      reasons: [],
      watch: '',
      matchedDomains,
      rejectReason: 'No stipend / unpaid.',
    };
  }

  // 11. Compute grounded relevance score & watch note
  let score = 50;
  const reasons: string[] = [];
  let watch = '';

  if (matchedDomains.length > 0) {
    score += Math.min(20, matchedDomains.length * 10);
    reasons.push(`Matches ${matchedDomains.slice(0, 2).join(' & ')}`);
  } else {
    score += 4;
  }

  const queryKeywords = normalizeQueryKeywords(context.q || '');
  let kwHits = 0;
  for (const kw of queryKeywords) {
    if (fullHay.includes(kw)) {
      kwHits += 1;
      score += 5;
    }
  }
  if (kwHits > 0) {
    reasons.push(`Matches search focus`);
  }

  if (EARLY_CAREER_MARKER_RE.test(title)) {
    score += 8;
    reasons.push('Student / early-career friendly');
  }

  // Location / destination scoring & hard gate for locked regions
  const destLower = (context.dest || []).map((d) => d.toLowerCase());
  const wantsAnywhere = destLower.length === 0 || destLower.includes('anywhere');
  const countryLower = (context.profile.country || '').toLowerCase();
  const isGlobalOrOnline =
    /\b(worldwide|anywhere|global|online|virtual|all\s+countries|international|emea|africa)\b/i.test(
      `${locationText} ${summary}`
    );

  if (countryLower && fullHay.includes(countryLower)) {
    score += 10;
    reasons.push(`Open to ${context.profile.country}`);
  } else if (isGlobalOrOnline) {
    score += 8;
    reasons.push(/\bonline|virtual\b/i.test(`${locationText} ${summary}`) ? 'Online / global' : 'Open globally / EMEA');
  } else if (destLower.some((d) => d !== 'anywhere' && fullHay.includes(d))) {
    score += 7;
    reasons.push('Matches preferred location');
  }

  // Check if explicitly locked to a country/region outside user's selections
  for (const lock of LOCKED_REGION_RULES) {
    if (lock.re.test(`${locationText} ${title}`)) {
      const userAllows =
        (countryLower && lock.destAliases.some((a) => countryLower.includes(a))) ||
        destLower.some((d) => lock.destAliases.includes(d));
      if (!userAllows) {
        if (strict && !wantsAnywhere) {
          return {
            allowed: false,
            score: 0,
            reasons: [],
            watch: '',
            matchedDomains,
            rejectReason: `Location-locked to ${lock.region}.`,
          };
        }
        score -= 14;
        watch = `Location may be limited to ${lock.region} — check eligibility.`;
      }
      break;
    }
  }

  // Bonus for direct official ATS/portal (not blog aggregator)
  if (!candidate.isAggregator) {
    score += 6;
    reasons.push('Direct official application');
  } else {
    score -= 4;
  }

  // Bonus for clear funding/prize and deadline
  if (isFullyFunded) {
    score += 6;
    reasons.push('Fully funded');
  } else if (hasMoneyAmount) {
    score += 3;
  }
  if (candidate.deadlineHint) {
    score += 2;
  }

  // Small boost if focus keywords in title
  if (queryKeywords.some((kw) => titleAndTags.includes(kw))) {
    score += 4;
  }

  // Gentle learned taste boosts from past Prepare / positive actions
  if (taste) {
    const provLower = provider.toLowerCase();
    const catLower = catText.toLowerCase();
    if (provLower && (taste.likedProviders || []).some((p) => p.trim() && provLower.includes(p.trim().toLowerCase()))) {
      score += 6;
      reasons.push('From a provider you liked');
    } else if (catLower && (taste.likedCategories || []).some((c) => c.trim() && catLower.includes(c.trim().toLowerCase()))) {
      score += 4;
    }
  }

  // Clamp honestly
  const clamped = Math.max(0, Math.min(96, Math.round(score)));
  return {
    allowed: true,
    score: clamped,
    reasons: reasons.slice(0, 3),
    watch,
    matchedDomains,
  };
}
