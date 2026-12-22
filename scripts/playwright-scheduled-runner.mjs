#!/usr/bin/env node
/**
 * Vigil Scheduled Playwright Runner (Cloud GitHub Actions + Local Desktop)
 *
 * Modes:
 *   Cloud (GitHub Actions scheduled / manual dispatch):
 *     node scripts/playwright-scheduled-runner.mjs --mode=cloud
 *     Uses env: VIGIL_API_URL, VIGIL_AUTOMATION_SECRET, optional JOB_ID
 *
 *   Local headed assisted autofill (desktop):
 *     npm run autofill -- --pack=./vigil-autofill-<opportunity>.json
 *
 * Safety & reliability:
 *   - Only opens valid public HTTP/HTTPS URLs (blocks private/loopback/metadata IPs)
 *   - Never stores, reads, or injects passwords
 *   - Never bypasses logins, MFA, or CAPTCHAs (flags them clearly for your review)
 *   - Never clicks Submit automatically; captures a review screenshot + field report
 */

import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import readline from 'node:readline';

const ARTIFACT_DIR = path.resolve(process.cwd(), 'automation-artifacts');
const SAFE_JOB_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const [key, value] = token.slice(2).split('=');
      if (value !== undefined) {
        args[key] = value;
      } else if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
        args[key] = argv[i + 1];
        i += 1;
      } else {
        args[key] = 'true';
      }
    }
  }
  return args;
}

function isPrivateIp(ip) {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('::ffff:')) return isPrivateIp(lower.slice(7));
    return false;
  }
  return true;
}

async function validatePublicUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.port && parsed.port !== '80' && parsed.port !== '443') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return null;
    }
    if (net.isIP(host)) {
      if (isPrivateIp(host)) return null;
      return parsed.toString();
    }
    const records = await dns.lookup(host, { all: true, verbatim: true });
    if (!records || records.length === 0) return null;
    for (const rec of records) {
      if (isPrivateIp(rec.address)) return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function validateApiBaseUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw.trim());
    const isLocal =
      parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol !== 'https:' && !(isLocal && parsed.protocol === 'http:')) {
      return null;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function safeArtifactPath(filename) {
  if (!fs.existsSync(ARTIFACT_DIR)) {
    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  }
  const resolved = path.resolve(ARTIFACT_DIR, path.basename(filename));
  if (!resolved.startsWith(ARTIFACT_DIR + path.sep)) {
    throw new Error('Refusing to write artifact outside automation-artifacts.');
  }
  return resolved;
}

function splitName(fullName = '') {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: '', last: '' };
  if (parts.length === 1) return { first: parts[0], last: '' };
  return { first: parts[0], last: parts.slice(1).join(' ') };
}

function escapeRegexWordBoundary(raw) {
  const escaped = String(raw).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const start = /^\w/.test(raw) ? '\\b' : '';
  const end = /\w$/.test(raw) ? '\\b' : '';
  return new RegExp(`${start}${escaped}${end}`, 'i');
}

function buildFieldRules(payload = {}) {
  const profile = payload.profile || {};
  const fullName = profile.name || '';
  const { first, last } = splitName(fullName);
  const statement = payload.statement || '';
  const referee = (payload.referees || [])[0] || {};
  const answers = payload.answers || [];
  const extra = payload.extra || [];
  const awardsSummary = (payload.awards || [])
    .slice(0, 5)
    .map((a) => [a.title, a.issuer, a.year].filter(Boolean).join(' — '))
    .filter(Boolean)
    .join('; ');

  const extraByPattern = (pattern) =>
    extra.find((item) => item?.label && item?.value && pattern.test(String(item.label)))?.value;

  const pick = (direct, pattern) => {
    const d = typeof direct === 'string' ? direct.trim() : '';
    if (d) return d;
    const e = pattern ? extraByPattern(pattern) : '';
    return typeof e === 'string' ? e.trim() : '';
  };

  // Order matters! Specific compound fields (Referee, LinkedIn, etc.) MUST precede generic Name/Email/Country rules.
  const rules = [
    { label: 'Referee name', value: referee.name, patterns: [/\b(referee|reference|recommender).*(name)\b/i] },
    { label: 'Referee role', value: referee.role, patterns: [/\b(referee|reference|recommender).*(title|role|position|designation|occupation)\b/i] },
    { label: 'Referee email', value: referee.email, patterns: [/\b(referee|reference|recommender).*(e-?mail)\b/i] },
    { label: 'Referee relationship', value: referee.relation, patterns: [/\b(referee|reference|recommender).*(relation)/i] },
    { label: 'LinkedIn URL', value: pick(profile.linkedin, /linkedin/i), patterns: [/\blinkedin\b/i] },
    { label: 'GitHub URL', value: pick(profile.github, /github/i), patterns: [/\bgithub\b/i] },
    { label: 'Portfolio / website', value: pick(profile.portfolio, /portfolio|website|personal[\s_-]?site|blog/i), patterns: [/\b(portfolio|website|personal[\s_-]?url|homepage)\b/i] },
    { label: 'Nationality', value: pick(profile.nationality, /nationality|citizenship/i), patterns: [/\b(nationality|citizenship)\b/i] },
    { label: 'Graduation year', value: pick(profile.gradYear, /graduat|expected[\s_-]?year|completion/i), patterns: [/\b(graduation[\s_-]?year|expected[\s_-]?graduation|year[\s_-]?of[\s_-]?graduation|grad[\s_-]?year)\b/i] },
    { label: 'City / location', value: pick(profile.city, /city|location|town|state/i), patterns: [/\b(city|town|current[\s_-]?location|state\/?region)\b/i] },
    { label: 'Languages spoken', value: pick(profile.languages, /language/i), patterns: [/\b(languages?|spoken[\s_-]?languages?)\b/i] },
    { label: 'Test scores', value: pick(profile.testScores, /ielts|toefl|gre|sat|test[\s_-]?score/i), patterns: [/\b(test[\s_-]?scores?|ielts|toefl|gre|sat)\b/i] },
    { label: 'Email', value: profile.email, patterns: [/\be-?mail\b/i] },
    { label: 'Phone', value: profile.phone, patterns: [/\b(phone|mobile|telephone|tel|whatsapp|contact[\s_-]?number)\b/i] },
    { label: 'First name', value: first, patterns: [/\b(first[\s_-]?name|given[\s_-]?name|forename)\b/i] },
    { label: 'Last name', value: last, patterns: [/\b(last[\s_-]?name|surname|family[\s_-]?name)\b/i] },
    { label: 'Full name', value: fullName, patterns: [/\b(full[\s_-]?name|applicant[\s_-]?name|your[\s_-]?name|candidate[\s_-]?name)\b/i] },
    { label: 'Country', value: profile.country, patterns: [/\b(country|residence|home[\s_-]?country)\b/i] },
    { label: 'University / school', value: profile.school, patterns: [/\b(university|institution|college|school|alma[\s_-]?mater)\b/i] },
    { label: 'Course / major', value: profile.course, patterns: [/\b(course|major|degree|program(me)?|field[\s_-]?of[\s_-]?study|discipline|department)\b/i] },
    { label: 'GPA / grade', value: profile.gpa, patterns: [/\b(gpa|cgpa|grade|classification|class[\s_-]?of[\s_-]?degree)\b/i] },
    { label: 'Skills', value: pick(profile.skills, /skills/i), patterns: [/\b(key[\s_-]?skills|technical[\s_-]?skills|skills)\b/i] },
    { label: 'Interests', value: pick(profile.interests, /interests/i), patterns: [/\b(research[\s_-]?interests|career[\s_-]?interests|areas[\s_-]?of[\s_-]?interest)\b/i] },
    { label: 'Availability', value: pick(profile.availability, /availability|start[\s_-]?date/i), patterns: [/\b(availability|start[\s_-]?date|available[\s_-]?from)\b/i] },
    {
      label: 'Experience / projects',
      value: profile.experience,
      multilineOnly: true,
      patterns: [/\b(experience|projects?|leadership|extracurricular|work[\s_-]?history)\b/i],
    },
    {
      label: 'Career goals',
      value: profile.careerGoals,
      multilineOnly: true,
      patterns: [/\b(career[\s_-]?goals?|future[\s_-]?plans?|long[\s_-]?term[\s_-]?goals?)\b/i],
    },
    {
      label: 'Awards & honors',
      value: awardsSummary,
      multilineOnly: true,
      patterns: [/\b(awards?|honou?rs?|achievements?|distinctions?|prizes?)\b/i],
    },
    {
      label: 'About you',
      value: profile.bio,
      multilineOnly: true,
      patterns: [/\b(bio|about[\s_-]?you|short[\s_-]?bio|background)\b/i],
    },
    {
      label: 'Personal statement',
      value: statement,
      multilineOnly: true,
      patterns: [/\b(statement|motivation|cover[\s_-]?letter|personal[\s_-]?essay|why[\s_-]?are[\s_-]?you|why[\s_-]?do[\s_-]?you|sop)\b/i],
    },
  ];

  for (const item of extra) {
    if (item?.label && item?.value && !/pass(word|code)?|secret|token|pin|ssn|bvn/i.test(item.label)) {
      rules.push({
        label: item.label,
        value: item.value,
        patterns: [escapeRegexWordBoundary(item.label)],
      });
    }
  }

  for (const qa of answers) {
    if (qa?.q && qa?.a) {
      const keywords = String(qa.q)
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 5)
        .slice(0, 3);
      if (keywords.length >= 2) {
        rules.push({
          label: `Answer: ${String(qa.q).slice(0, 40)}`,
          value: qa.a,
          multilineOnly: true,
          patterns: [new RegExp(keywords.join('.*'), 'i')],
        });
      }
    }
  }

  return rules.filter((r) => Boolean(r.value && String(r.value).trim()));
}

async function detectPortalGates(page) {
  return page.evaluate(() => {
    const isVisible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
    };

    const passwordInputs = Array.from(document.querySelectorAll('input[type="password"]')).filter(isVisible);
    const bodyText = (document.body?.innerText || '').toLowerCase();
    const captchaEl = document.querySelector(
      'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], .g-recaptcha, .h-captcha, .cf-turnstile'
    );
    const hasCaptchaText =
      bodyText.includes('verify you are human') ||
      bodyText.includes('checking your browser') ||
      bodyText.includes('attention required');

    const hasExplicitLoginHeading = Array.from(document.querySelectorAll('h1, h2, form button'))
      .filter(isVisible)
      .some((el) => /^(sign in|log in|login|sign in to continue|sign in to apply)$/i.test((el.textContent || '').trim()));
    const visibleTextInputs = Array.from(
      document.querySelectorAll('input[type="email"], input[type="text"], input:not([type])')
    ).filter((el) => isVisible(el) && el.getAttribute('type') !== 'search');

    const requiresLogin =
      passwordInputs.length > 0 || (hasExplicitLoginHeading && visibleTextInputs.length <= 2);

    return {
      requiresLogin,
      hasCaptcha: Boolean(captchaEl) || hasCaptchaText,
      pageTitle: (document.title || '').trim(),
      portalClosed:
        /\b(applications? (are |is )?(now )?closed|deadline has passed|no longer accepting|this position has been filled)\b/i.test(
          bodyText
        ),
    };
  });
}

async function findApplyLink(page) {
  return page.evaluate(() => {
    const isVisible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
    };

    const candidates = Array.from(document.querySelectorAll('a[href]')).filter(isVisible);
    let best = null;
    let bestScore = 0;

    for (const a of candidates) {
      const rawHref = a.getAttribute('href') || '';
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:') || rawHref.startsWith('javascript:')) {
        continue;
      }
      let href = '';
      try {
        href = new URL(rawHref, window.location.href).toString();
      } catch {
        continue;
      }
      if (href === window.location.href) continue;

      const text = (a.innerText || a.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
      if (!text || text.length > 60) continue;

      let score = 0;
      if (/^apply(\s+now|\s+here|\s+online|\s+today)?$/i.test(text)) score = 10;
      else if (/\b(start|begin|submit|open|go to)\s+(your\s+)?application\b/i.test(text)) score = 9;
      else if (/\bapplication\s+form\b/i.test(text)) score = 8;
      else if (/\bapply\s+now\b/i.test(text)) score = 8;
      else if (/\bapply\b/i.test(text) && /\/(apply|application|form|register)/i.test(href)) score = 7;

      if (score > bestScore) {
        bestScore = score;
        best = href;
      }
    }

    return best;
  });
}

async function fillVisibleFields(page, rules) {
  return page.evaluate(
    (serializedRules) => {
      const filled = [];
      const skipped = [];
      const prepared = serializedRules.map((r) => ({
        ...r,
        regexes: r.patterns.map((p) => new RegExp(p.source, p.flags)),
      }));

      const getDescriptor = (el) => {
        const parts = [];
        if (el.id) {
          const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
          if (lbl?.textContent) parts.push(lbl.textContent);
        }
        const parentLabel = el.closest('label');
        if (parentLabel?.textContent) parts.push(parentLabel.textContent);
        if (el.getAttribute('aria-label')) parts.push(el.getAttribute('aria-label'));
        if (el.getAttribute('placeholder')) parts.push(el.getAttribute('placeholder'));
        if (el.getAttribute('name')) parts.push(el.getAttribute('name'));
        if (el.id) parts.push(el.id);
        return parts.join(' ').replace(/\s+/g, ' ').trim();
      };

      const isVisible = (el) => {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
      };

      const triggerEvents = (el) => {
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.dispatchEvent(new Event('blur', { bubbles: true }));
      };

      const controls = Array.from(document.querySelectorAll('input, textarea, select'));
      for (const el of controls) {
        if (!isVisible(el) || el.disabled || el.readOnly) continue;
        const tag = el.tagName.toLowerCase();
        const type = (el.getAttribute('type') || '').toLowerCase();
        const role = (el.getAttribute('role') || '').toLowerCase();

        // Never touch passwords, hidden controls, checkboxes, radios, file uploads, search bars, or submit buttons
        if (['password', 'hidden', 'submit', 'button', 'reset', 'checkbox', 'radio', 'file', 'search'].includes(type) || role === 'searchbox') {
          if (type === 'file') {
            skipped.push(`File upload: ${getDescriptor(el) || 'Attachment'}`);
          }
          continue;
        }
        if ((el.value || '').trim().length > 0) continue;

        const desc = getDescriptor(el);
        if (!desc) continue;
        // Skip site-wide search boxes
        if (/\b(site[\s_-]?search|search[\s_-]?box|search[\s_-]?query)\b/i.test(desc) || el.closest('form[role="search"]')) {
          continue;
        }
        // Never fill sensitive identifier fields automatically
        if (/\b(pass(word|code)?|secret|token|pin|ssn|bvn|nin|passport[\s_-]?number|card[\s_-]?number|cvv|routing|iban)\b/i.test(desc)) {
          skipped.push(`Sensitive field left blank: ${desc.slice(0, 60)}`);
          continue;
        }

        const isThirdPartyField =
          /\b(referee|reference|recommender|advisor|supervisor|parent|guardian|emergency[\s_-]?contact|next[\s_-]?of[\s_-]?kin)\b/i.test(
            desc
          );
        const rule = prepared.find((r) => {
          if (r.multilineOnly && tag !== 'textarea') return false;
          if (isThirdPartyField && !/^Referee\b/.test(r.label)) return false;
          return r.regexes.some((rx) => rx.test(desc));
        });
        if (!rule) {
          if (isThirdPartyField) {
            skipped.push(`Third-party contact left blank: ${desc.slice(0, 60)}`);
          }
          continue;
        }

        if (tag === 'select') {
          const needle = String(rule.value).trim().toLowerCase();
          if (!needle) continue;
          const option =
            Array.from(el.options).find((o) => o.value.trim().toLowerCase() === needle) ||
            Array.from(el.options).find((o) => o.text.trim().toLowerCase() === needle) ||
            Array.from(el.options).find((o) => o.text.trim().length > 0 && o.text.toLowerCase().includes(needle));
          if (option && option.value !== '') {
            el.value = option.value;
            triggerEvents(el);
            el.style.outline = '2px solid #0d6969';
            filled.push(`${rule.label}`);
          }
        } else {
          const setter =
            tag === 'textarea'
              ? Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
              : Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
          if (setter) setter.call(el, String(rule.value));
          else el.value = String(rule.value);
          triggerEvents(el);
          el.style.outline = '2px solid #0d6969';
          filled.push(`${rule.label}`);
        }
      }

      return { filled, skipped };
    },
    rules.map((r) => ({
      label: r.label,
      value: r.value,
      multilineOnly: Boolean(r.multilineOnly),
      patterns: r.patterns.map((rx) => ({ source: rx.source, flags: rx.flags })),
    }))
  );
}

async function postCallback(apiBase, secret, jobId, status, report) {
  const res = await fetch(`${apiBase}/api/automation/callback`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ jobId, status, report }),
  });
  if (!res.ok) {
    console.warn(`Callback failed for ${jobId}: HTTP ${res.status}`);
  }
}

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    console.error('\nPlaywright is not installed yet.');
    console.error('Install it with:');
    console.error('  npm install -D playwright');
    console.error('  npx playwright install chromium\n');
    process.exit(1);
  }
}

async function runCloudMode() {
  const apiBase = validateApiBaseUrl(process.env.VIGIL_API_URL);
  const secret = (process.env.VIGIL_AUTOMATION_SECRET || '').trim();
  const specificJobId = (process.env.JOB_ID || '').trim();

  if (!apiBase || !secret) {
    console.log('VIGIL_API_URL or VIGIL_AUTOMATION_SECRET not configured. Skipping cloud run.');
    return;
  }

  const query =
    specificJobId && SAFE_JOB_ID_RE.test(specificJobId)
      ? `?job_id=${encodeURIComponent(specificJobId)}`
      : '';

  const dueRes = await fetch(`${apiBase}/api/automation/due${query}`, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  if (!dueRes.ok) {
    throw new Error(`Failed to fetch due jobs (HTTP ${dueRes.status}).`);
  }

  const { jobs = [] } = await dueRes.json();
  if (jobs.length === 0) {
    console.log('No scheduled Playwright runs are due right now.');
    return;
  }

  const playwright = await loadPlaywright();
  const runUrl =
    process.env.GITHUB_SERVER_URL &&
    process.env.GITHUB_REPOSITORY &&
    process.env.GITHUB_RUN_ID
      ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
      : undefined;

  const browser = await playwright.chromium.launch({ headless: true });

  try {
    for (const job of jobs) {
      const safeId = SAFE_JOB_ID_RE.test(job.id) ? job.id : 'unknown_job';
      const targetUrl = await validatePublicUrl(job.url);
      if (!targetUrl) {
        await postCallback(apiBase, secret, job.id, 'error', {
          filledCount: 0,
          filledFields: [],
          manualItems: [],
          requiresLogin: false,
          hasCaptcha: false,
          portalOpen: false,
          summary: 'Skipped because the portal link is not a valid public HTTP/HTTPS address.',
          error: 'Invalid or non-public portal URL.',
          artifactRunUrl: runUrl,
        });
        continue;
      }

      console.log(`Running job ${safeId}: ${job.title} -> ${targetUrl}`);
      const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        userAgent:
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      });
      const page = await context.newPage();

      try {
        await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
        await page.waitForTimeout(1800);

        let gates = await detectPortalGates(page);
        let filled = [];
        let skipped = [];
        let followedApplyLink = false;

        if (job.mode === 'fill_and_review' && !gates.hasCaptcha && !gates.requiresLogin && !gates.portalClosed) {
          const rules = buildFieldRules(job.payload || {});
          const result = await fillVisibleFields(page, rules);
          filled = result.filled;
          skipped = result.skipped;

          // If the landing page is just an overview with no empty inputs, follow one obvious Apply link
          if (filled.length === 0) {
            const candidateApplyUrl = await findApplyLink(page);
            const safeApplyUrl = candidateApplyUrl ? await validatePublicUrl(candidateApplyUrl) : null;
            if (safeApplyUrl && safeApplyUrl !== page.url()) {
              console.log(`Following Apply link: ${safeApplyUrl}`);
              try {
                await page.goto(safeApplyUrl, { waitUntil: 'domcontentloaded', timeout: 22000 });
                await page.waitForTimeout(1600);
                followedApplyLink = true;
                gates = await detectPortalGates(page);
                if (!gates.hasCaptcha && !gates.requiresLogin && !gates.portalClosed) {
                  const secondPass = await fillVisibleFields(page, rules);
                  filled = secondPass.filled;
                  skipped = Array.from(new Set([...skipped, ...secondPass.skipped]));
                }
              } catch (navErr) {
                console.warn('Could not open secondary Apply link:', navErr instanceof Error ? navErr.message : navErr);
              }
            }
          }
        }

        const checklist = (job.payload?.checklist || []).map((c) => `Attach: ${c}`);
        const manualItems = [...skipped, ...checklist];
        const screenshotPath = safeArtifactPath(`${safeId}.png`);
        await page.screenshot({ path: screenshotPath, fullPage: true });

        const needsUserAction =
          gates.requiresLogin || gates.hasCaptcha || gates.portalClosed || (job.mode === 'fill_and_review' && filled.length === 0);

        let summary = '';
        if (gates.portalClosed) {
          summary = 'Portal appears closed or no longer accepting applications.';
        } else if (gates.hasCaptcha) {
          summary = 'Verification check (CAPTCHA) detected. Open the official link to continue manually.';
        } else if (gates.requiresLogin) {
          summary = followedApplyLink
            ? 'Followed the Apply link and reached a sign-in page. Log in on your device to finish and submit.'
            : 'Portal requires account sign-in first. Open the link on your phone/laptop to log in and finish.';
        } else if (job.mode === 'preflight_check') {
          summary = 'Pre-flight check passed: portal is live and open for applications.';
        } else if (filled.length > 0) {
          summary = `${
            followedApplyLink ? 'Opened the application form, f' : 'F'
          }illed ${filled.length} matching field${filled.length === 1 ? '' : 's'} and saved a review screenshot. Paused before Submit.`;
        } else {
          summary = 'Portal is open, though no empty matching fields appeared on the landing step.';
        }

        const report = {
          finalUrl: (await validatePublicUrl(page.url())) || targetUrl,
          pageTitle: gates.pageTitle,
          followedApplyLink,
          filledCount: filled.length,
          filledFields: filled,
          manualItems,
          requiresLogin: gates.requiresLogin,
          hasCaptcha: gates.hasCaptcha,
          portalOpen: !gates.portalClosed,
          summary,
          artifactRunUrl: runUrl,
        };

        const reportPath = safeArtifactPath(`${safeId}.json`);
        fs.writeFileSync(reportPath, JSON.stringify({ jobId: safeId, title: job.title, ...report }, null, 2));

        await postCallback(
          apiBase,
          secret,
          job.id,
          needsUserAction ? 'action_needed' : 'ready_for_review',
          report
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unexpected Playwright error.';
        console.error(`Job ${safeId} failed:`, msg);
        await postCallback(apiBase, secret, job.id, 'error', {
          filledCount: 0,
          filledFields: [],
          manualItems: [],
          requiresLogin: false,
          hasCaptcha: false,
          portalOpen: false,
          summary: 'Could not open the portal during the scheduled check.',
          error: msg.slice(0, 260),
          artifactRunUrl: runUrl,
        });
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}

function ask(rl, prompt) {
  return new Promise((resolve) => rl.question(prompt, resolve));
}

async function runLocalPackMode(packArg) {
  const packPath = path.resolve(packArg);
  if (!fs.existsSync(packPath)) {
    console.error(`Autofill pack not found: ${packPath}`);
    process.exit(1);
  }
  const pack = JSON.parse(fs.readFileSync(packPath, 'utf-8'));
  const targetUrl = await validatePublicUrl(pack.url);
  if (!targetUrl) {
    console.error('Autofill pack does not contain a valid public HTTP/HTTPS URL.');
    process.exit(1);
  }

  const playwright = await loadPlaywright();
  const rules = buildFieldRules(pack);

  console.log(`\nOpening official page: ${targetUrl}`);
  console.log(`Opportunity: ${pack.title || 'Application'}`);
  console.log(`Loaded ${rules.length} reusable field rules.\n`);

  const browser = await playwright.chromium.launch({ headless: false });
  const context = await browser.newContext({ viewport: null });
  const page = await context.newPage();
  await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    while (true) {
      const answer = (
        await ask(
          rl,
          '\nSign in or pass any checks, then press [Enter] to autofill this page (or [q] to close): '
        )
      )
        .trim()
        .toLowerCase();
      if (answer === 'q' || answer === 'quit' || answer === 'exit') break;

      const { filled, skipped } = await fillVisibleFields(page, rules);
      console.log(`\nFilled ${filled.length} field(s) (highlighted in teal):`);
      for (const f of filled) console.log(`  + ${f}`);
      if (skipped.length > 0 || (pack.checklist || []).length > 0) {
        console.log('\nManual items to double-check / attach yourself:');
        for (const s of skipped) console.log(`  - ${s}`);
        for (const c of pack.checklist || []) console.log(`  - Attachment: ${c}`);
      }
      console.log('\nReview everything carefully. Vigil never clicks Submit automatically.');
    }
  } finally {
    rl.close();
    await browser.close();
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.mode === 'cloud' || (!args.pack && process.env.CI === 'true')) {
    await runCloudMode();
    return;
  }
  if (args.pack) {
    await runLocalPackMode(args.pack);
    return;
  }
  console.error('Usage:');
  console.error('  Cloud: node scripts/playwright-scheduled-runner.mjs --mode=cloud');
  console.error('  Local: npm run autofill -- --pack=./vigil-autofill-<opportunity>.json');
  process.exit(1);
}

main().catch((err) => {
  console.error('Playwright runner error:', err);
  process.exit(1);
});
