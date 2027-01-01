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
 *   - Fill-and-review and local pack modes never click Submit
 *   - submit_approved clicks Submit only for a job explicitly authorized by the user
 */

import dns from 'node:dns/promises';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import readline from 'node:readline';

const ARTIFACT_DIR = path.resolve(process.cwd(), 'automation-artifacts');
const SAFE_JOB_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;
const SAFE_DOC_ID_RE = /^doc_[a-z0-9]{6,32}$/i;
const MAX_STEPS = 10;
const MAX_APPLICATION_HOPS = 8;
const SAFE_NEXT_LABEL_PATTERNS = [
  /^next(?:\s+(?:step|page|section)|\s*[:›→].{1,32})?$/i,
  /^continue(?:\s+(?:(?:to|with)\s+)?(?:the\s+)?(?:next(?:\s+(?:step|page|section))?|step|page|section|application|form)|\s+your\s+application)?$/i,
  /^save\s*(&|and)\s*continue$/i,
  /^proceed(?:\s+to\s+(?:the\s+)?(?:next(?:\s+(?:step|page|section))?|step|page|section))?$/i,
  /^go\s+to\s+(?:the\s+)?next(?:\s+(?:step|page|section))?$/i,
  /^review\s+and\s+continue$/i,
];

function isSafeNextLabel(rawText) {
  const text = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!text || text.length > 42) return false;
  if (
    /\b(submit|apply|send|confirm|finish|complete|pay|checkout|purchase|delete|remove|cancel|back|prev|previous|log\s*in|sign\s*in|register|sign\s*up)\b/i.test(
      text
    )
  ) {
    return false;
  }

  return SAFE_NEXT_LABEL_PATTERNS.some((pattern) => pattern.test(text));
}

function normalizeWorkflowText(rawText) {
  return String(rawText || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function normalizeWorkflowUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|gclid|mc_cid|mc_eid)$/i.test(key)) {
        url.searchParams.delete(key);
      }
    }
    return url.toString();
  } catch {
    return String(rawUrl || '');
  }
}

function inferMimeFromFilename(filename = '') {
  const ext = path.extname(String(filename)).toLowerCase();
  const map = {
    '.pdf': 'application/pdf',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.txt': 'text/plain',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
  };
  return map[ext] || '';
}

function scoreDocumentMatch(doc, descriptor = '', accept = '', totalFileInputs = 1) {
  const hay = String(descriptor || '').toLowerCase();
  const docKey = String(doc?.key || '').toLowerCase();
  const docLabel = String(doc?.label || '').toLowerCase();
  const docName = String(doc?.filename || '').toLowerCase();
  const ext = path.extname(docName).toLowerCase();
  const mime = (String(doc?.mimeType || '').toLowerCase() || inferMimeFromFilename(docName));

  // Respect explicit accept filter if provided (with extension-inferred MIME fallback!)
  if (accept && accept.trim()) {
    const tokens = accept
      .toLowerCase()
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const ok = tokens.some((tok) => {
      if (tok === '*/*' || tok === ext) return true;
      if (tok === '.jpeg' && ext === '.jpg') return true;
      if (tok === '.jpg' && ext === '.jpeg') return true;
      if (tok.endsWith('/*') && mime.startsWith(tok.slice(0, -1))) return true;
      return Boolean(mime && mime === tok);
    });
    if (!ok) return -1;
  }

  let score = 0;
  const groups = [
    { key: 'cv', re: /\b(cv|resume|résumé|curriculum\s*vitae)\b/i },
    { key: 'transcript', re: /\b(transcript|academic\s*record|grade\s*sheet|statement\s*of\s*result|cgpa)\b/i },
    { key: 'id', re: /\b(passport|national\s*id|government\s*id|identity|nin|driver'?s?\s*licen[cs]e)\b/i },
    { key: 'letter', re: /\b(reference\s*letter|recommendation|cover\s*letter|motivation\s*letter|intro(duction)?\s*letter|siwes\s*letter)\b/i },
    { key: 'certificate', re: /\b(certificate|degree|diploma|proof\s*of\s*enrollment|admission\s*letter)\b/i },
    { key: 'photo', re: /\b(headshot|passport\s*photo|photograph|portrait|photo)\b/i },
    { key: 'writing', re: /\b(essay|writing\s*sample|personal\s*statement|sop|proposal)\b/i },
  ];

  let inputMatchedAnyGroup = false;
  for (const g of groups) {
    const inputMatches = g.re.test(hay);
    if (inputMatches) inputMatchedAnyGroup = true;
    const docMatches = docKey === g.key || g.re.test(`${docLabel} ${docName}`);
    if (inputMatches && docMatches) score += 10;
  }

  // Fallback word overlap between doc label and input descriptor
  const labelWords = docLabel
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
  for (const word of labelWords) {
    if (hay.includes(word)) score += 3;
  }

  // Generic upload slot fallback (e.g. "Upload document", "Supporting file", "Attachment")
  if (score === 0 && !inputMatchedAnyGroup) {
    const isGeneric =
      totalFileInputs === 1 ||
      /\b(document|attachment|supporting|upload|file|submission)\b/i.test(hay);
    if (isGeneric) {
      const isCv = docKey === 'cv' || /\b(cv|resume|résumé)\b/i.test(`${docLabel} ${docName}`);
      score = isCv ? 2 : 1;
    }
  }

  return score;
}

function matchDocumentToInput(docs, descriptor, accept = '', totalFileInputs = 1) {
  if (!Array.isArray(docs) || docs.length === 0) return null;
  let bestDoc = null;
  let bestScore = 0;
  for (const doc of docs) {
    if (!doc?.localPath) continue;
    const score = scoreDocumentMatch(doc, descriptor, accept, totalFileInputs);
    if (score > bestScore) {
      bestScore = score;
      bestDoc = doc;
    }
  }
  return bestScore > 0 ? bestDoc : null;
}

async function downloadJobDocuments(apiBase, secret, jobDocs, tempDir) {
  const downloaded = [];
  if (!Array.isArray(jobDocs) || jobDocs.length === 0) return downloaded;
  fs.mkdirSync(tempDir, { recursive: true });
  const resolvedBase = path.resolve(tempDir);

  for (const doc of jobDocs) {
    if (!doc?.id || !SAFE_DOC_ID_RE.test(String(doc.id))) continue;
    try {
      const res = await fetch(
        `${apiBase}/api/automation/documents/${encodeURIComponent(String(doc.id))}`,
        { headers: { Authorization: `Bearer ${secret}` } }
      );
      if (!res.ok) {
        console.warn(`Could not download document ${doc.id}: HTTP ${res.status}`);
        continue;
      }
      const rawFilename = path.basename(String(doc.filename || `${doc.id}.pdf`));
      const safeFilename = rawFilename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 96) || `${doc.id}.pdf`;
      const dest = path.resolve(resolvedBase, `${doc.id}_${safeFilename}`);
      if (!dest.startsWith(resolvedBase + path.sep)) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength === 0 || buf.byteLength > 8 * 1024 * 1024) continue;
      fs.writeFileSync(dest, buf);
      downloaded.push({
        id: String(doc.id),
        key: String(doc.key || ''),
        label: String(doc.label || safeFilename),
        filename: safeFilename,
        mimeType: String(doc.mimeType || res.headers.get('content-type') || ''),
        localPath: dest,
      });
    } catch (err) {
      console.warn(`Document download error for ${doc.id}:`, err instanceof Error ? err.message : err);
    }
  }
  return downloaded;
}

function cleanupTempDir(dirPath) {
  try {
    if (dirPath && fs.existsSync(dirPath)) {
      fs.rmSync(dirPath, { recursive: true, force: true });
    }
  } catch {
    // Best-effort cleanup
  }
}

async function extractVisibleFormFields(page, stepNumber = 1) {
  return page.evaluate((step) => {
    const isVisible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') return false;
      // Allow hidden file inputs if they have an associated label
      if (el.tagName.toLowerCase() === 'input' && (el.getAttribute('type') || '').toLowerCase() === 'file') {
        return true;
      }
      return rect.width > 0 && rect.height > 0;
    };

    const getLabel = (el) => {
      if (el.id) {
        const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (lbl?.textContent) return lbl.textContent;
      }
      const parentLabel = el.closest('label');
      if (parentLabel?.textContent) return parentLabel.textContent;
      if (el.getAttribute('aria-label')) return el.getAttribute('aria-label');
      if (el.getAttribute('placeholder')) return el.getAttribute('placeholder');
      if (el.getAttribute('name')) return el.getAttribute('name').replace(/[_-]+/g, ' ');
      return '';
    };

    const mapKey = (label, name, inputType) => {
      const hay = `${label} ${name}`.toLowerCase();
      if (/\b(referee|reference|recommender|advisor|supervisor|parent|guardian|emergency)\b/.test(hay)) {
        if (/email/.test(hay)) return 'referee_email';
        if (/phone|tel/.test(hay)) return 'referee_phone';
        if (/role|title|position/.test(hay)) return 'referee_role';
        if (/relation/.test(hay)) return 'referee_relation';
        if (/name/.test(hay)) return 'referee_name';
      }
      if (inputType === 'file') {
        if (/\b(cv|resume|résumé)\b/.test(hay)) return 'cv';
        if (/transcript|grade|result/.test(hay)) return 'transcript';
        if (/passport|national[\s_-]?id|\bid\b|identity/.test(hay)) return 'id';
        if (/letter|recommend/.test(hay)) return 'letter';
      }
      if (/\blinkedin\b/.test(hay)) return 'linkedin';
      if (/\bgithub\b/.test(hay)) return 'github';
      if (/\b(portfolio|website|homepage)\b/.test(hay)) return 'portfolio';
      if (/\be-?mail\b/.test(hay)) return 'email';
      if (/\b(phone|mobile|whatsapp|telephone|tel)\b/.test(hay)) return 'phone';
      if (/\b(first[\s_-]?name|given[\s_-]?name)\b/.test(hay)) return 'first_name';
      if (/\b(last[\s_-]?name|surname|family[\s_-]?name)\b/.test(hay)) return 'last_name';
      if (/\b(full[\s_-]?name|your[\s_-]?name|applicant[\s_-]?name)\b/.test(hay)) return 'name';
      if (/\b(nationality|citizenship)\b/.test(hay)) return 'nationality';
      if (/\b(city|town|state)\b/.test(hay)) return 'city';
      if (/\b(country|residence)\b/.test(hay)) return 'country';
      if (/\b(university|institution|school|college)\b/.test(hay)) return 'school';
      if (/\b(course|major|program|degree|department|field[\s_-]?of[\s_-]?study)\b/.test(hay)) return 'course';
      if (/\b(gpa|cgpa|grade|classification)\b/.test(hay)) return 'gpa';
      if (/\b(graduation|grad[\s_-]?year)\b/.test(hay)) return 'gradYear';
      if (/\b(language)\b/.test(hay)) return 'languages';
      if (/\b(skill)\b/.test(hay)) return 'skills';
      if (/\b(statement|motivation|cover[\s_-]?letter|essay|why)\b/.test(hay)) return 'statement';
      if (/\b(bio|about[\s_-]?you|background)\b/.test(hay)) return 'bio';
      return (label || name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 32) || 'field';
    };

    const isNonApplicationControl = (el) => {
      if (el.closest('header, nav, footer, [role="banner"], [role="navigation"], [role="contentinfo"], form[role="search"]')) {
        return true;
      }
      const form = el.closest('form');
      if (form) {
        const formMeta = `${form.id || ''} ${form.className || ''} ${form.getAttribute('action') || ''} ${form.getAttribute('aria-label') || ''}`.toLowerCase();
        if (/\b(newsletter|subscribe|subscription|mailing[\s_-]?list|mailchimp|convertkit|substack|cookie|search)\b/.test(formMeta)) {
          return true;
        }
        const formHeading = (form.querySelector('h1, h2, h3, h4, legend')?.textContent || '').toLowerCase();
        if (/\b(newsletter|subscribe|mailing\s+list|stay\s+updated|get\s+updates|email\s+updates)\b/.test(formHeading)) {
          return true;
        }
      }
      return false;
    };

    const fields = [];
    const seen = new Set();
    for (const el of Array.from(document.querySelectorAll('input, textarea, select'))) {
      if (el.disabled || !isVisible(el)) continue;
      if (isNonApplicationControl(el)) continue;
      const tag = el.tagName.toLowerCase();
      const inputType = tag === 'input' ? (el.getAttribute('type') || 'text').toLowerCase() : tag;
      const role = (el.getAttribute('role') || '').toLowerCase();
      if (['hidden', 'submit', 'button', 'reset', 'image', 'password', 'search', 'checkbox', 'radio'].includes(inputType) || role === 'searchbox') {
        continue;
      }
      const rawLabel = getLabel(el).replace(/\s+/g, ' ').trim();
      const name = el.getAttribute('name') || '';
      if (!rawLabel && !name) continue;
      if (/\b(site[\s_-]?search|search[\s_-]?query|newsletter|subscribe|mailing[\s_-]?list|cookie|csrf|honeypot|captcha|password)\b/i.test(`${rawLabel} ${name}`)) {
        continue;
      }
      const label = (rawLabel || name).replace(/\*+$/, '').trim().slice(0, 80);
      const key = mapKey(label, name, inputType);
      if (seen.has(key)) continue;
      seen.add(key);

      const required = Boolean(el.required || el.getAttribute('aria-required') === 'true' || rawLabel.includes('*'));
      const inputMode = (el.getAttribute('inputmode') || '').toLowerCase();
      const hay = `${label} ${name}`.toLowerCase();
      const currentVal = inputType === 'file' ? (el.files?.length ? 'attached' : '') : String(el.value || '').trim();
      let fieldType = 'text';
      let options;
      if (inputType === 'file') fieldType = 'file';
      else if (tag === 'textarea') fieldType = 'textarea';
      else if (tag === 'select') {
        fieldType = 'select';
        const opts = Array.from(el.options)
          .map((o) => String(o.text || '').trim())
          .filter((o) => o && !/^(select|choose|please select|--)/i.test(o))
          .slice(0, 25);
        if (opts.length > 0) options = opts;
      } else if (inputType === 'url' || inputMode === 'url') fieldType = 'url';
      else if (inputType === 'email' || inputMode === 'email') fieldType = 'email';
      else if (inputType === 'tel' || inputMode === 'tel') fieldType = 'tel';
      else if (inputType === 'number' || inputMode === 'numeric' || inputMode === 'decimal') fieldType = 'number';
      else if (inputType === 'date') fieldType = 'date';
      else if (/\b(url|link|website|portfolio|linkedin|github|homepage|cv\s*link|resume\s*link)\b/.test(hay) && !/\b(username|handle|id)\b/.test(hay)) fieldType = 'url';
      else if (/\be-?mail\b/.test(hay)) fieldType = 'email';
      else if (/\b(phone|mobile|whatsapp|telephone)\b/.test(hay)) fieldType = 'tel';

      fields.push({
        k: key,
        l: label,
        t: fieldType,
        required,
        filled: currentVal.length > 0,
        step,
        ...(options ? { options } : {}),
      });
      if (fields.length >= 25) break;
    }
    return fields;
  }, stepNumber);
}

async function uploadMatchingFiles(page, localDocs) {
  const uploaded = [];
  const unmatched = [];
  const fileInputs = page.locator('input[type="file"]');
  const count = await fileInputs.count();
  if (count === 0) return { uploaded, unmatched };

  for (let i = 0; i < count; i += 1) {
    const loc = fileInputs.nth(i);
    const meta = await loc.evaluate((el) => {
      const parts = [];
      if (el.id) {
        const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (lbl?.textContent) parts.push(lbl.textContent);
      }
      const labelledBy = el.getAttribute('aria-labelledby');
      if (labelledBy) {
        for (const id of labelledBy.split(/\s+/).filter(Boolean)) {
          const refEl = document.getElementById(id);
          if (refEl?.textContent) parts.push(refEl.textContent);
        }
      }
      const parentLabel = el.closest('label');
      if (parentLabel?.textContent) parts.push(parentLabel.textContent);
      // Walk up to 2 ancestor containers so custom styled upload dropzones still capture their label
      let anc = el.parentElement;
      for (let depth = 0; depth < 2 && anc; depth += 1) {
        const txt = (anc.textContent || '').replace(/\s+/g, ' ').trim();
        if (txt && txt.length < 260) parts.push(txt);
        anc = anc.parentElement;
      }
      if (el.getAttribute('aria-label')) parts.push(el.getAttribute('aria-label'));
      if (el.getAttribute('name')) parts.push(el.getAttribute('name'));
      if (el.id) parts.push(el.id);
      return {
        descriptor: parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 260),
        accept: el.getAttribute('accept') || '',
        disabled: Boolean(el.disabled),
        alreadyHasFile: Boolean(el.files && el.files.length > 0),
      };
    });

    if (meta.disabled || meta.alreadyHasFile) continue;
    const match = matchDocumentToInput(localDocs, meta.descriptor, meta.accept, count);
    if (!match) {
      unmatched.push(`Upload needed: ${meta.descriptor.slice(0, 60) || 'Attachment'}`);
      continue;
    }
    try {
      await loc.setInputFiles(match.localPath);
      uploaded.push(`${match.label} (${match.filename})`);
    } catch (err) {
      console.warn(`File attach failed for ${match.filename}:`, err instanceof Error ? err.message : err);
      unmatched.push(`Upload manually: ${match.label}`);
    }
  }
  return { uploaded, unmatched };
}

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

  // Order matters! Exact scanned/edited fieldAnswers first, then specific compound fields (Referee, LinkedIn, etc.), then generic Name/Email/Country rules.
  const rules = [];
  const fieldAnswers = Array.isArray(payload.fieldAnswers) ? payload.fieldAnswers : [];
  for (const fa of fieldAnswers) {
    if (!fa?.label || !fa?.value) continue;
    const rawVal = String(fa.value).trim();
    if (!rawVal) continue;
    if (/pass(word|code)?|secret|token|pin|ssn|bvn/i.test(String(fa.label))) continue;
    const patterns = [escapeRegexWordBoundary(String(fa.label))];
    if (fa.key && String(fa.key).length >= 3) {
      patterns.push(escapeRegexWordBoundary(String(fa.key).replace(/[_-]+/g, ' ')));
    }
    rules.push({
      label: String(fa.label).slice(0, 60),
      value: rawVal,
      patterns,
    });
  }

  rules.push(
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
    }
  );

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

    const captchaEls = Array.from(
      document.querySelectorAll(
        'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], .g-recaptcha, .h-captcha, .cf-turnstile'
      )
    );
    const hasAnyCaptcha = captchaEls.length > 0;
    const hasVisibleInteractiveCaptcha = captchaEls.some((el) => {
      if (!isVisible(el)) return false;
      const src = (el.getAttribute('src') || '').toLowerCase();
      const cls = String(el.className || '').toLowerCase();
      const rect = el.getBoundingClientRect();
      // Ignore tiny invisible reCAPTCHA v3 badge/scripts (e.g. size=invisible or badge corners)
      if (src.includes('size=invisible') || cls.includes('badge')) return false;
      if (el.getAttribute('data-size') === 'invisible') return false;
      if (src.includes('bframe')) return rect.width >= 150 && rect.height >= 150;
      return rect.width >= 120 && rect.height >= 45;
    });

    const isInterstitial =
      bodyText.includes('checking your browser') ||
      bodyText.includes('verifying your browser') ||
      bodyText.includes('vercel security checkpoint') ||
      bodyText.includes('attention required') ||
      bodyText.includes('just a moment...') ||
      bodyText.includes('enable javascript and cookies');
    const hasVerifyHumanText = bodyText.includes('verify you are human');
    const hasCaptcha = hasAnyCaptcha || isInterstitial || hasVerifyHumanText;
    const visibleCaptchaChallenge = isInterstitial || hasVisibleInteractiveCaptcha || hasVerifyHumanText;

    const visibleFormInputs = Array.from(
      document.querySelectorAll('input, textarea, select')
    ).filter((el) => {
      if (!isVisible(el)) return false;
      const tag = el.tagName.toLowerCase();
      if (tag === 'textarea' || tag === 'select') return true;
      const t = (el.getAttribute('type') || 'text').toLowerCase();
      return !['hidden', 'submit', 'button', 'reset', 'image', 'password', 'search', 'checkbox', 'radio'].includes(t);
    });

    const blockingCaptcha =
      isInterstitial || (visibleCaptchaChallenge && visibleFormInputs.length < 2);

    const hasExplicitLoginHeading = Array.from(document.querySelectorAll('h1, h2'))
      .filter(isVisible)
      .some((el) => /^(sign in|log in|login|sign in to continue|sign in to apply|create an account to apply)$/i.test((el.textContent || '').trim()));
    const hasRichApplicationFields =
      document.querySelectorAll('textarea, input[type="file"]').length > 0 || visibleFormInputs.length >= 3;

    const requiresLogin =
      !hasRichApplicationFields &&
      (passwordInputs.length > 0 || (hasExplicitLoginHeading && visibleFormInputs.length <= 2));

    // Never falsely report a live open form as "closed" due to FAQ text elsewhere on the page!
    const portalClosed =
      visibleFormInputs.length < 2 &&
      /\b(applications? (are |is )?(now )?closed|deadline has passed|no longer accepting|this position has been filled)\b/i.test(
        bodyText
      );

    return {
      requiresLogin,
      hasCaptcha,
      visibleCaptchaChallenge,
      blockingCaptcha,
      pageTitle: (document.title || '').trim(),
      portalClosed,
    };
  });
}

async function findApplyTrigger(page) {
  return page.evaluate(() => {
    const isVisible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
    };

    const candidates = Array.from(document.querySelectorAll('a[href], button, [role="button"]')).filter(isVisible);
    let best = null;
    let bestScore = 0;

    for (const el of candidates) {
      const tag = el.tagName.toLowerCase();
      const text = (
        el.innerText ||
        el.getAttribute('aria-label') ||
        el.getAttribute('title') ||
        ''
      )
        .replace(/\s+/g, ' ')
        .trim();
      if (!text || text.length > 90) continue;

      let href = '';
      if (tag === 'a') {
        const rawHref = el.getAttribute('href') || '';
        if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:') || rawHref.startsWith('javascript:')) {
          continue;
        }
        try {
          href = new URL(rawHref, window.location.href).toString();
        } catch {
          continue;
        }
        if (href === window.location.href) continue;
      }

      let score = 0;
      if (/^apply(\s+now|\s+here|\s+online|\s+today)?$/i.test(text)) score = 10;
      else if (
        /\b(start|begin|open|go to|continue to)\b.{0,30}\b(application|apply)\b/i.test(text)
      ) score = 10;
      else if (/\bapplication\s+form\b/i.test(text)) score = 8;
      else if (/\bhow\s+to\s+apply\b/i.test(text)) score = 7;
      else if (
        /\bapply\b/i.test(text) &&
        /\b(for|to|now|here|online|today|this|your)\b/i.test(text)
      ) score = 9;
      else if (
        tag === 'a' &&
        /\b(submit|complete|begin|start)\b.{0,35}\b(application|form)\b/i.test(text)
      ) score = 8;
      else if (
        tag === 'a' &&
        /\b(application|apply)\b/i.test(text) &&
        /\/(apply|application|form|register|portal)/i.test(href)
      ) score = 8;
      else if (
        tag === 'a' &&
        /\b(portal|official site|visit website|learn more|read more|more information)\b/i.test(text) &&
        /\/(apply|application|form|register|portal|admission)/i.test(href)
      ) score = 5;

      if (score > bestScore) {
        bestScore = score;
        best = {
          kind: tag === 'a' ? 'link' : 'button',
          href: href || undefined,
          text,
        };
      }
    }

    return best;
  });
}

async function clickApplyButton(page, text) {
  const wanted = normalizeWorkflowText(text);
  const candidates = page.locator('button, [role="button"]');
  const count = await candidates.count();
  for (let index = 0; index < count; index += 1) {
    const candidate = candidates.nth(index);
    try {
      if (!(await candidate.isVisible()) || (await candidate.isDisabled())) continue;
      const actual = await candidate.evaluate((el) => {
        const label =
          el.innerText ||
          el.value ||
          el.getAttribute('aria-label') ||
          el.getAttribute('title') ||
          '';
        return label.replace(/\s+/g, ' ').trim();
      });
      const normalizedActual = normalizeWorkflowText(actual);
      if (
        normalizedActual === wanted ||
        (wanted.length >= 5 && normalizedActual.includes(wanted))
      ) {
        await candidate.click({ timeout: 5000 });
        return true;
      }
    } catch {
      continue;
    }
  }
  return false;
}

async function captureWorkflowState(scope, page) {
  let title = '';
  let bodyText = '';
  let scopeUrl = '';
  try {
    title = await scope.title();
    scopeUrl = scope.url();
    bodyText = await scope.locator('body').innerText({ timeout: 2500 });
  } catch {
    // The form frame may be transitioning; its URL and page state still help detect progress.
    scopeUrl = page.url();
  }
  const fields = await extractVisibleFormFields(scope, 1).catch(() => []);
  const text = normalizeWorkflowText(bodyText);
  return JSON.stringify({
    pageUrl: page.url(),
    scopeUrl,
    title,
    fields: fields.map((field) => `${field.k}:${field.filled ? 'filled' : 'empty'}`),
    content: `${text.slice(0, 1000)}|${text.slice(-500)}`,
  });
}

async function waitForWorkflowAdvance(page, scope, previousState, timeoutMs = 7000) {
  await Promise.race([
    page.waitForLoadState('domcontentloaded', { timeout: 3000 }).catch(() => null),
    sleep(500),
  ]);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const nextState = await captureWorkflowState(scope, page);
    if (nextState !== previousState) return nextState;
    await sleep(250);
  }
  return captureWorkflowState(scope, page);
}

async function findEmbeddedFormUrl(page) {
  return page.evaluate(() => {
    const knownHosts = [
      'docs.google.com/forms',
      'typeform.com',
      'tally.so',
      'jotform.com',
      'forms.office.com',
      'forms.cloud.microsoft',
      'airtable.com/embed',
      'airtable.com/shr',
      'surveymonkey.com',
      'qualtrics.com',
      'greenhouse.io',
      'lever.co',
      'workable.com',
      'submittable.com',
      'formstack.com',
      'cognitoforms.com',
      'wufoo.com',
    ];
    const iframes = Array.from(document.querySelectorAll('iframe[src]'));
    for (const frame of iframes) {
      const raw = (frame.getAttribute('src') || '').trim();
      if (!raw) continue;
      let abs = '';
      try {
        abs = new URL(raw, window.location.href).toString();
      } catch {
        continue;
      }
      const lower = abs.toLowerCase();
      if (lower.includes('recaptcha') || lower.includes('hcaptcha') || lower.includes('turnstile')) continue;
      if (knownHosts.some((host) => lower.includes(host))) {
        return abs;
      }
    }
    return null;
  });
}

async function findSafeNextButton(page) {
  const buttons = page.locator('button, input[type="button"], [role="button"], a[role="button"]');
  const count = await buttons.count();
  for (let i = 0; i < count; i += 1) {
    const loc = buttons.nth(i);
    try {
      if (!(await loc.isVisible())) continue;
      if (await loc.isDisabled()) continue;
      const text = await loc.evaluate((el) =>
        (el.innerText || el.value || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim()
      );
      if (isSafeNextLabel(text)) {
        return { locator: loc, label: text };
      }
    } catch {
      continue;
    }
  }
  return null;
}

function isSafeSubmitLabel(rawText) {
  const text = String(rawText || '')
    .replace(/[→›»►✓✔]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text || text.length > 52) return false;
  if (
    /\b(save|draft|cancel|back|prev|previous|reset|clear|delete|remove|next|continue|search|filter|log ?in|sign ?in|register|subscribe|cookie|accept|close|skip)\b/i.test(
      text
    )
  ) {
    return false;
  }
  return /^(submit|submit now|submit application|submit my application|submit form|send application|send my application|complete application|complete & submit|finish application|finish & submit|apply now|apply|confirm & submit|send)$/i.test(
    text
  );
}

async function findSafeSubmitButton(page) {
  const inspectLocatorGroup = async (locator, requireForm) => {
    const count = await locator.count();
    let fallbackBtn = null;
    for (let i = 0; i < count; i += 1) {
      const loc = locator.nth(i);
      try {
        if (!(await loc.isVisible())) continue;
        if (await loc.isDisabled()) continue;
        const meta = await loc.evaluate((el) => {
          const inNonAppZone = Boolean(
            el.closest('header, nav, footer, [role="banner"], [role="navigation"], [role="contentinfo"], form[role="search"]')
          );
          const form = el.closest('form');
          const formMeta = form
            ? `${form.id || ''} ${form.className || ''} ${form.getAttribute('action') || ''} ${form.getAttribute('aria-label') || ''}`.toLowerCase()
            : '';
          const isNewsletterForm =
            /\b(newsletter|subscribe|subscription|mailing[\s_-]?list|mailchimp|convertkit|substack|cookie|search)\b/.test(formMeta);
          return {
            text: (el.innerText || el.value || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim(),
            type: (el.getAttribute('type') || '').toLowerCase(),
            inForm: Boolean(form),
            excluded: inNonAppZone || isNewsletterForm,
          };
        });
        if (meta.excluded) continue;
        if (meta.text && isSafeSubmitLabel(meta.text)) {
          if (meta.type === 'submit' || meta.inForm || !requireForm) {
            return { locator: loc, label: meta.text };
          }
          if (!fallbackBtn) fallbackBtn = { locator: loc, label: meta.text };
        } else if (
          meta.type === 'submit' &&
          meta.inForm &&
          !/\b(search|filter|login|sign in|subscribe|cancel|reset|next|continue|back|save)\b/i.test(meta.text)
        ) {
          if (!fallbackBtn) fallbackBtn = { locator: loc, label: meta.text || 'Submit' };
        }
      } catch {
        continue;
      }
    }
    return fallbackBtn;
  };

  // First prefer the exact form that Vigil filled!
  const activeForm = page.locator('form[data-vigil-active-form="1"]');
  if ((await activeForm.count()) > 0) {
    const scoped = await inspectLocatorGroup(
      activeForm.locator('button[type="submit"], input[type="submit"], button, [role="button"]'),
      true
    );
    if (scoped) return scoped;
  }

  return inspectLocatorGroup(
    page.locator('form button[type="submit"], form input[type="submit"], button[type="submit"], input[type="submit"], form button, [role="button"]'),
    false
  );
}

async function fillVisibleFields(page, rules) {
  return page.evaluate(
    (serializedRules) => {
      const filled = [];
      const filledDetails = [];
      const skipped = [];
      const formCounts = new Map();
      for (const oldForm of Array.from(document.querySelectorAll('form[data-vigil-active-form]'))) {
        oldForm.removeAttribute('data-vigil-active-form');
      }

      const prepared = serializedRules.map((r) => ({
        ...r,
        regexes: r.patterns.map((p) => new RegExp(p.source, p.flags)),
      }));

      const isNonApplicationControl = (el) => {
        if (el.closest('header, nav, footer, [role="banner"], [role="navigation"], [role="contentinfo"], form[role="search"]')) {
          return true;
        }
        const form = el.closest('form');
        if (form) {
          const formMeta = `${form.id || ''} ${form.className || ''} ${form.getAttribute('action') || ''} ${form.getAttribute('aria-label') || ''}`.toLowerCase();
          if (/\b(newsletter|subscribe|subscription|mailing[\s_-]?list|mailchimp|convertkit|substack|cookie|search)\b/.test(formMeta)) {
            return true;
          }
          const formHeading = (form.querySelector('h1, h2, h3, h4, legend')?.textContent || '').toLowerCase();
          if (/\b(newsletter|subscribe|mailing\s+list|stay\s+updated|get\s+updates|email\s+updates)\b/.test(formHeading)) {
            return true;
          }
        }
        return false;
      };

      const getShortLabel = (el, fallback) => {
        if (el.id) {
          const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
          const txt = (lbl?.textContent || '').replace(/\s+/g, ' ').replace(/\*/g, '').trim();
          if (txt && txt.length <= 64) return txt;
        }
        const parentLabel = el.closest('label');
        if (parentLabel?.textContent) {
          const txt = parentLabel.textContent.replace(/\s+/g, ' ').replace(/\*/g, '').trim();
          if (txt && txt.length <= 64) return txt;
        }
        const aria = (el.getAttribute('aria-label') || '').trim();
        if (aria && aria.length <= 64) return aria;
        return fallback;
      };

      const getDescriptor = (el) => {
        const parts = [];
        if (el.id) {
          const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
          if (lbl?.textContent) parts.push(lbl.textContent);
        }
        const labelledBy = el.getAttribute('aria-labelledby');
        if (labelledBy) {
          for (const id of labelledBy.split(/\s+/).filter(Boolean)) {
            const refEl = document.getElementById(id);
            if (refEl?.textContent) parts.push(refEl.textContent);
          }
        }
        const parentLabel = el.closest('label');
        if (parentLabel?.textContent) parts.push(parentLabel.textContent);
        if (el.previousElementSibling && /^(label|span|p|div)$/i.test(el.previousElementSibling.tagName)) {
          const sibText = (el.previousElementSibling.textContent || '').trim();
          if (sibText && sibText.length <= 80) parts.push(sibText);
        }
        if (el.getAttribute('aria-label')) parts.push(el.getAttribute('aria-label'));
        if (el.getAttribute('placeholder')) parts.push(el.getAttribute('placeholder'));
        if (el.getAttribute('name')) parts.push(el.getAttribute('name'));
        if (el.id) parts.push(el.id);
        return parts.join(' ').replace(/\s+/g, ' ').replace(/\*/g, ' ').trim();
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

      const recordFill = (el, ruleLabel, rawValue) => {
        const displayLabel = getShortLabel(el, ruleLabel).slice(0, 80);
        const safeValue = String(rawValue || '').replace(/\s+/g, ' ').trim().slice(0, 180);
        filled.push(`${ruleLabel}`);
        if (safeValue) {
          filledDetails.push({ label: displayLabel || ruleLabel, value: safeValue });
        }
        const form = el.closest('form');
        if (form) {
          formCounts.set(form, (formCounts.get(form) || 0) + 1);
        }
      };

      const controls = Array.from(document.querySelectorAll('input, textarea, select'));
      for (const el of controls) {
        if (!isVisible(el) || el.disabled || el.readOnly) continue;
        if (isNonApplicationControl(el)) continue;
        const tag = el.tagName.toLowerCase();
        const type = (el.getAttribute('type') || '').toLowerCase();
        const role = (el.getAttribute('role') || '').toLowerCase();

        // Skip non-fillable controls (file inputs are handled separately via setInputFiles)
        if (['password', 'hidden', 'submit', 'button', 'reset', 'checkbox', 'radio', 'file', 'search'].includes(type) || role === 'searchbox') {
          continue;
        }
        if ((el.value || '').trim().length > 0) continue;

        const desc = getDescriptor(el);
        if (!desc) continue;
        if (/\b(site[\s_-]?search|search[\s_-]?box|search[\s_-]?query|newsletter|subscribe|mailing[\s_-]?list)\b/i.test(desc)) {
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
          const opts = Array.from(el.options).filter((o) => o.value !== '');
          const option =
            opts.find((o) => o.value.trim().toLowerCase() === needle) ||
            opts.find((o) => o.text.trim().toLowerCase() === needle) ||
            opts.find((o) => o.text.trim().length > 0 && o.text.toLowerCase().includes(needle)) ||
            opts.find((o) => o.text.trim().length >= 3 && needle.includes(o.text.trim().toLowerCase()));
          if (option) {
            el.value = option.value;
            triggerEvents(el);
            el.style.outline = '2px solid #0d6969';
            recordFill(el, rule.label, option.text || option.value);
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
          recordFill(el, rule.label, rule.value);
        }
      }

      // Mark the form that received the most fills so Submit scoping stays locked to it
      let bestForm = null;
      let bestCount = 0;
      for (const [form, count] of formCounts.entries()) {
        if (count > bestCount) {
          bestCount = count;
          bestForm = form;
        }
      }
      if (bestForm) bestForm.setAttribute('data-vigil-active-form', '1');

      return { filled, filledDetails, skipped };
    },
    rules.map((r) => ({
      label: r.label,
      value: r.value,
      multilineOnly: Boolean(r.multilineOnly),
      patterns: r.patterns.map((rx) => ({ source: rx.source, flags: rx.flags })),
    }))
  );
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function gotoWithRetry(page, url, debugNotes, label = 'portal') {
  const strategies = [
    { waitUntil: 'domcontentloaded', timeout: 25000, waitAfter: 2000 },
    { waitUntil: 'load', timeout: 30000, waitAfter: 2400 },
  ];
  let lastErr = null;
  for (let i = 0; i < strategies.length; i += 1) {
    const s = strategies[i];
    try {
      await page.goto(url, { waitUntil: s.waitUntil, timeout: s.timeout });
      await page.waitForTimeout(s.waitAfter);
      if (i > 0) debugNotes.push(`Recovered ${label} load on retry (${s.waitUntil}).`);
      return;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message.slice(0, 120) : String(err);
      debugNotes.push(`Load attempt ${i + 1} (${s.waitUntil}) failed for ${label}: ${msg}`);
      if (i < strategies.length - 1) await sleep(1500);
    }
  }
  throw lastErr || new Error(`Could not load ${label}.`);
}

async function findActiveFormFrame(page) {
  const frames = page.frames();
  let bestFrame = page;
  let bestScore = 0;
  for (const frame of frames) {
    if (frame === page.mainFrame()) continue;
    const fUrl = (frame.url() || '').toLowerCase();
    if (!fUrl || fUrl === 'about:blank' || /recaptcha|hcaptcha|turnstile|doubleclick|googletagmanager/.test(fUrl)) {
      continue;
    }
    try {
      const score = await frame.evaluate(() => {
        const inputs = Array.from(document.querySelectorAll('input, textarea, select')).filter((el) => {
          const r = el.getBoundingClientRect();
          const t = (el.getAttribute('type') || 'text').toLowerCase();
          return r.width > 0 && r.height > 0 && !['hidden', 'submit', 'button', 'reset', 'password'].includes(t);
        });
        return inputs.length;
      });
      if (score >= 2 && score > bestScore) {
        bestScore = score;
        bestFrame = frame;
      }
    } catch {
      // Cross-origin frame detached or blocked; ignore
    }
  }
  return { scope: bestFrame, isIframe: bestFrame !== page, fieldCount: bestScore };
}

async function extractValidationErrors(scope) {
  try {
    return await scope.evaluate(() => {
      const messages = [];
      const seen = new Set();
      const pushMsg = (text) => {
        const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 160);
        if (!clean || clean.length < 3 || seen.has(clean.toLowerCase())) return;
        seen.add(clean.toLowerCase());
        messages.push(clean);
      };

      const invalidControls = document.querySelectorAll('input, select, textarea');
      for (const el of invalidControls) {
        if (el.disabled || el.type === 'hidden') continue;
        const rect = el.getBoundingClientRect();
        if (el.type !== 'file' && (rect.width === 0 || rect.height === 0)) continue;
        const ariaInvalid = el.getAttribute('aria-invalid') === 'true';
        const nativeInvalid = typeof el.checkValidity === 'function' && !el.checkValidity();
        if (!ariaInvalid && !nativeInvalid) continue;
        let label = '';
        if (el.id) {
          const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
          if (l?.textContent) label = l.textContent;
        }
        if (!label) label = el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('name') || 'Required field';
        const cleanLabel = label.replace(/\s+/g, ' ').replace(/\*/g, '').trim().slice(0, 60);
        const reason = el.validationMessage ? ` (${el.validationMessage.slice(0, 60)})` : '';
        pushMsg(`${cleanLabel}${reason}`);
      }

      const alertEls = document.querySelectorAll(
        '[role="alert"], .error-message, .invalid-feedback, .field-error, [data-error="true"], .form-error'
      );
      for (const el of alertEls) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const txt = (el.textContent || '').trim();
        if (txt && txt.length <= 160) pushMsg(txt);
      }

      return messages.slice(0, 8);
    });
  } catch {
    return [];
  }
}

function redactConsoleLine(raw) {
  return String(raw || '')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/(pass(word|code)?|token|secret)\s*[:=]\s*\S+/gi, '$1=[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}

async function postStepSnapshot(apiBase, secret, jobId, page, step, title, note, consoleLogs) {
  try {
    let imageBase64 = '';
    try {
      const buf = await page.screenshot({
        type: 'jpeg',
        quality: 68,
        fullPage: false,
        timeout: 10_000,
      });
      if (buf && buf.byteLength > 0 && buf.byteLength <= 2.8 * 1024 * 1024) {
        imageBase64 = buf.toString('base64');
      }
    } catch {
      // Screenshot optional if page is transitioning
    }
    const pageUrl = (() => {
      try {
        const u = page.url();
        return /^https:\/\//i.test(u) ? u : undefined;
      } catch {
        return undefined;
      }
    })();
    await fetch(`${apiBase}/api/automation/step`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jobId,
        step,
        title,
        note: note ? String(note).slice(0, 200) : undefined,
        url: pageUrl,
        ...(imageBase64 ? { imageBase64, mimeType: 'image/jpeg' } : {}),
        ...(Array.isArray(consoleLogs) && consoleLogs.length > 0
          ? { consoleLogs: consoleLogs.slice(-60) }
          : {}),
      }),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    // Non-blocking step snapshot upload
  }
}

async function postCallback(apiBase, secret, jobId, status, report, consoleLogs) {
  const delays = [0, 1200, 3000];
  for (let attempt = 0; attempt < delays.length; attempt += 1) {
    if (delays[attempt] > 0) await sleep(delays[attempt]);
    try {
      const res = await fetch(`${apiBase}/api/automation/callback`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jobId,
          status,
          report,
          ...(Array.isArray(consoleLogs) && consoleLogs.length > 0
            ? { consoleLogs: consoleLogs.slice(-60) }
            : {}),
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) return true;
      console.warn(
        `Callback attempt ${attempt + 1} failed for ${jobId}: HTTP ${res.status}`
      );
      if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        return false;
      }
    } catch (err) {
      console.warn(
        `Callback attempt ${attempt + 1} error for ${jobId}:`,
        err instanceof Error ? err.message : err
      );
    }
  }
  return false;
}

async function postProgress(apiBase, secret, jobId, stage, stepIndex, detail) {
  try {
    await fetch(`${apiBase}/api/automation/callback`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jobId,
        status: 'running',
        progress: { stage, stepIndex, totalSteps: 5, detail },
      }),
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    // Non-blocking live progress update
  }
}

const GLOBAL_PLAYWRIGHT_CANDIDATES = [
  process.env.PLAYWRIGHT_MODULE_PATH,
  '/usr/local/share/bun-global/node_modules/playwright',
  '/usr/local/lib/node_modules/playwright',
  '/usr/lib/node_modules/playwright',
].filter(Boolean);

function resolveChromiumExecutablePath() {
  const explicit = (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '').trim();
  if (explicit && fs.existsSync(explicit)) return explicit;

  const browsersDir = (process.env.PLAYWRIGHT_BROWSERS_PATH || '/ms-playwright').trim();
  if (!browsersDir || !fs.existsSync(browsersDir)) return undefined;

  const directCandidates = [
    path.join(browsersDir, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
    path.join(browsersDir, 'chrome-linux', 'chrome'),
  ];
  for (const candidate of directCandidates) {
    if (fs.existsSync(candidate)) return candidate;
  }

  try {
    const entries = fs.readdirSync(browsersDir).sort().reverse();
    for (const entry of entries) {
      if (entry.startsWith('chromium_headless_shell-')) {
        const p = path.join(browsersDir, entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
        if (fs.existsSync(p)) return p;
      }
      if (entry.startsWith('chromium-')) {
        const p1 = path.join(browsersDir, entry, 'chrome-linux', 'chrome');
        const p2 = path.join(browsersDir, entry, 'chrome-linux64', 'chrome');
        if (fs.existsSync(p1)) return p1;
        if (fs.existsSync(p2)) return p2;
      }
    }
  } catch {
    // Ignore unreadable browser cache directory
  }
  return undefined;
}

async function resolvePlaywright() {
  try {
    const mod = await import('playwright');
    if (mod?.chromium) return mod;
  } catch {
    // Try global pre-installed module locations below
  }

  const req = createRequire(import.meta.url);
  for (const candidate of GLOBAL_PLAYWRIGHT_CANDIDATES) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const mod = req(candidate);
      if (mod?.chromium) return mod;
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function getPlaywrightLaunchOptions(headless = true) {
  const executablePath = resolveChromiumExecutablePath();
  return {
    headless,
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  };
}

async function loadPlaywright() {
  const mod = await resolvePlaywright();
  if (mod) return mod;
  console.error('\nPlaywright is not installed yet.');
  console.error('Install it with:');
  console.error('  npm install -D playwright');
  console.error('  npx playwright install chromium\n');
  process.exit(1);
}

function mergeDiscoveredFields(existing, nextFields) {
  const map = new Map(existing.map((f) => [f.k, f]));
  for (const field of nextFields) {
    map.set(field.k, {
      k: field.k,
      l: field.l,
      t: field.t,
      required: Boolean(field.required),
      step: field.step || 1,
      ...(field.options ? { options: field.options } : {}),
    });
  }
  return Array.from(map.values()).slice(0, 30);
}

async function executeJobWithBrowser(browser, job, hooks = {}) {
  const {
    runUrl,
    resolveDocuments,
    onProgress = async () => {},
    onStepSnapshot = async () => {},
    onComplete = async () => {},
  } = hooks;

  const safeId = SAFE_JOB_ID_RE.test(job.id) ? job.id : 'unknown_job';
  const targetUrl = await validatePublicUrl(job.url);
  if (!targetUrl) {
    await onComplete('error', {
      filledCount: 0,
      filledFields: [],
      uploadedFiles: [],
      manualItems: [],
      discoveredFields: [],
      missingRequiredFields: [],
      formScanComplete: false,
      stepsVisited: 0,
      requiresLogin: false,
      hasCaptcha: false,
      portalOpen: false,
      summary: 'Skipped because the portal link is not a valid public HTTP/HTTPS address.',
      error: 'Invalid or non-public portal URL.',
      artifactRunUrl: runUrl,
    }, []);
    return;
  }

  const tempDocsDir = safeArtifactPath(`tmp_${safeId}`);
  console.log(`Running job ${safeId} (${job.mode}): ${job.title} -> ${targetUrl}`);
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    userAgent:
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  });
  // tsx/esbuild injects __name() inside functions serialized via page.evaluate(); provide a safe no-op in browser contexts
  await context.addInitScript(
    'if (typeof globalThis.__name === "undefined") { globalThis.__name = function(fn) { return fn; }; }'
  );
  let page = await context.newPage();
  const consoleLogs = [];
  const pushConsole = (rawLevel, rawText) => {
    const text = redactConsoleLine(rawText);
    if (!text) return;
    const level =
      rawLevel === 'error' || rawLevel === 'warning' || rawLevel === 'warn'
        ? rawLevel === 'warning' ? 'warn' : rawLevel
        : rawLevel === 'info'
          ? 'info'
          : 'log';
    consoleLogs.push({ at: new Date().toISOString(), level, text });
    if (consoleLogs.length > 60) consoleLogs.shift();
  };
  const attachPageDiagnostics = (targetPage) => {
    targetPage.on('console', (msg) => {
      pushConsole(msg.type(), msg.text());
    });
    targetPage.on('pageerror', (err) => {
      pushConsole('error', err instanceof Error ? err.message : String(err));
    });
  };
  attachPageDiagnostics(page);

  const emitSnapshot = async (step, title, note) => {
    try {
      let imageBase64 = '';
      try {
        const buf = await page.screenshot({
          type: 'jpeg',
          quality: 68,
          fullPage: false,
          timeout: 10_000,
        });
        if (buf && buf.byteLength > 0 && buf.byteLength <= 2.8 * 1024 * 1024) {
          imageBase64 = buf.toString('base64');
        }
      } catch {
        // Screenshot optional if page is transitioning
      }
      const pageUrl = (() => {
        try {
          const u = page.url();
          return /^https:\/\//i.test(u) ? u : undefined;
        } catch {
          return undefined;
        }
      })();
      await onStepSnapshot({
        step,
        title,
        note: note ? String(note).slice(0, 200) : undefined,
        url: pageUrl,
        ...(imageBase64 ? { imageBase64, mimeType: 'image/jpeg' } : {}),
        consoleLogs: consoleLogs.slice(-60),
      });
    } catch {
      // Non-blocking snapshot hook
    }
  };

  try {
    const debugNotes = [];
    let attempts = 1;
    let submitStrategy = '';
    let fallbackUsed = '';
    let validationErrors = [];
    const needsDocs =
      job.mode === 'fill_and_review' ||
      job.mode === 'submit_approved' ||
      job.mode === 'scan_fields';
    await onProgress(
      'browser',
      2,
      needsDocs && (job.payload?.documents || []).length > 0
        ? 'Browser started — preparing your attached files…'
        : 'Browser started — opening the portal…'
    );

    const localDocs = needsDocs && typeof resolveDocuments === 'function'
      ? await resolveDocuments(job.payload?.documents || [], tempDocsDir)
      : [];

    try {
      await gotoWithRetry(page, targetUrl, debugNotes, 'portal');
    } catch (navErr) {
      attempts = 2;
      debugNotes.push(`Retrying initial navigation in a fresh load: ${navErr instanceof Error ? navErr.message.slice(0, 120) : navErr}`);
      await sleep(1800);
      await gotoWithRetry(page, targetUrl, debugNotes, 'portal retry');
    }

    await onProgress(
      'scan',
      3,
      'Checking portal status and looking for the application form…'
    );

    let gates = await detectPortalGates(page);
    await emitSnapshot('open', 'Portal opened', gates.pageTitle || targetUrl);

    let formScope = page;
    let filled = [];
    let filledDetails = [];
    let uploadedFiles = [];
    let skipped = [];
    let discoveredFields = [];
    let missingRequiredFields = [];
    let followedApplyLink = false;
    let stepsVisited = 1;
    let formScanComplete = false;
    let reachedEndOfForm = false;
    const visitedUrls = new Set([normalizeWorkflowUrl(page.url())]);
    const suppliedApplyLinks = Array.isArray(job.payload?.applyLinks)
      ? job.payload.applyLinks.filter((link) => typeof link === 'string').slice(0, 6)
      : [];
    let suppliedApplyIndex = 0;
    let applicationNavigationLimitReached = false;
    let formStepLimitReached = false;

    if (!gates.blockingCaptcha && !gates.requiresLogin && !gates.portalClosed) {
      // Follow application paths through informational pages until a live form or a clear blocker appears.
      for (let hop = 0; hop <= MAX_APPLICATION_HOPS; hop += 1) {
        const currentFields = await extractVisibleFormFields(page, 1);
        if (
          currentFields.length >= 2 ||
          (currentFields.length === 1 && (await findSafeSubmitButton(page)))
        ) {
          break;
        }
        if (hop === MAX_APPLICATION_HOPS) {
          applicationNavigationLimitReached = true;
          break;
        }

        const embeddedUrl = await findEmbeddedFormUrl(page);
        const normalizedEmbeddedUrl = normalizeWorkflowUrl(embeddedUrl);
        if (embeddedUrl && !visitedUrls.has(normalizedEmbeddedUrl)) {
          const safeEmbedUrl = await validatePublicUrl(embeddedUrl);
          const normalizedSafeEmbedUrl = normalizeWorkflowUrl(safeEmbedUrl);
          if (safeEmbedUrl && !visitedUrls.has(normalizedSafeEmbedUrl)) {
            visitedUrls.add(normalizedSafeEmbedUrl);
            console.log(`Opening embedded form iframe: ${safeEmbedUrl}`);
            await onProgress(
              'scan',
              3,
              'Found an embedded application form — opening it directly…'
            );
            try {
              await page.goto(safeEmbedUrl, { waitUntil: 'domcontentloaded', timeout: 22000 });
              await page.waitForLoadState('domcontentloaded', { timeout: 5000 }).catch(() => null);
              await page.waitForTimeout(500);
              followedApplyLink = true;
              gates = await detectPortalGates(page);
              if (gates.blockingCaptcha || gates.requiresLogin || gates.portalClosed) break;
              continue;
            } catch (embedErr) {
              console.warn('Could not open embedded form:', embedErr instanceof Error ? embedErr.message : embedErr);
            }
          }
        }

        let followedKnownApplyUrl = false;
        while (suppliedApplyIndex < suppliedApplyLinks.length) {
          const rawApplyUrl = suppliedApplyLinks[suppliedApplyIndex];
          suppliedApplyIndex += 1;
          const safeApplyUrl = await validatePublicUrl(rawApplyUrl);
          const normalizedApplyUrl = normalizeWorkflowUrl(safeApplyUrl);
          if (!safeApplyUrl || visitedUrls.has(normalizedApplyUrl)) continue;

          await onProgress(
            'scan',
            3,
            'Opening an application link found during portal discovery…'
          );
          try {
            await gotoWithRetry(page, safeApplyUrl, debugNotes, 'discovered application link');
            visitedUrls.add(normalizedApplyUrl);
            followedApplyLink = true;
            followedKnownApplyUrl = true;
            gates = await detectPortalGates(page);
            break;
          } catch (applyErr) {
            debugNotes.push(
              `Could not open discovered application link: ${applyErr instanceof Error ? applyErr.message.slice(0, 120) : applyErr}`
            );
          }
        }
        if (followedKnownApplyUrl) {
          if (gates.blockingCaptcha || gates.requiresLogin || gates.portalClosed) break;
          continue;
        }

        const trigger = await findApplyTrigger(page);
        if (!trigger) break;

        if (trigger.kind === 'link' && trigger.href) {
          const safeApplyUrl = await validatePublicUrl(trigger.href);
          const normalizedApplyUrl = normalizeWorkflowUrl(safeApplyUrl);
          if (!safeApplyUrl || visitedUrls.has(normalizedApplyUrl)) break;
          visitedUrls.add(normalizedApplyUrl);
          console.log(`Following Apply link: ${safeApplyUrl}`);
          await onProgress(
            'scan',
            3,
            `Opening the application link (${trigger.text || 'Apply'})…`
          );
          try {
            await gotoWithRetry(page, safeApplyUrl, debugNotes, 'application link');
            followedApplyLink = true;
          } catch (navErr) {
            console.warn('Could not open Apply link:', navErr instanceof Error ? navErr.message : navErr);
            break;
          }
        } else {
          console.log(`Clicking Apply button: ${trigger.text}`);
          await onProgress(
            'scan',
            3,
            `Clicking "${trigger.text}" to reach the form…`
          );
          const previousState = await captureWorkflowState(page, page);
          const popupPromise = page.waitForEvent('popup', { timeout: 1000 }).catch(() => null);
          const clicked = await clickApplyButton(page, trigger.text);
          if (!clicked) break;
          const popup = await popupPromise;
          if (popup) {
            await popup
              .waitForURL((url) => url.protocol === 'http:' || url.protocol === 'https:', { timeout: 8000 })
              .catch(() => null);
            const popupUrl = await validatePublicUrl(popup.url());
            if (!popupUrl) {
              debugNotes.push('Ignored an application popup because its URL was not a validated public HTTP/HTTPS address.');
              await popup.close().catch(() => null);
              break;
            }
            page = popup;
            formScope = popup;
            attachPageDiagnostics(popup);
            visitedUrls.add(normalizeWorkflowUrl(popupUrl));
            await popup.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => null);
          } else {
            await waitForWorkflowAdvance(page, page, previousState);
          }
          followedApplyLink = true;
        }

        gates = await detectPortalGates(page);
        if (gates.blockingCaptcha || gates.requiresLogin || gates.portalClosed) break;
      }
      // Fallback: if the top-level page still has < 2 fields, inspect embedded child iframes in place
      const topFieldsNow = await extractVisibleFormFields(page, 1).catch(() => []);
      if (topFieldsNow.length < 2) {
        const iframeCheck = await findActiveFormFrame(page);
        if (iframeCheck.isIframe) {
          formScope = iframeCheck.scope;
          fallbackUsed = 'embedded_iframe';
          debugNotes.push(`Switched into embedded iframe (${iframeCheck.fieldCount} fields detected).`);
        }
      }
      if (followedApplyLink || fallbackUsed === 'embedded_iframe') {
        await emitSnapshot(
          'form',
          'Form reached',
          fallbackUsed === 'embedded_iframe' ? 'Embedded form detected' : gates.pageTitle || page.url()
        );
      }
    }

    if (
      ['scan_fields', 'fill_and_review', 'submit_approved'].includes(job.mode) &&
      !gates.blockingCaptcha &&
      !gates.requiresLogin &&
      !gates.portalClosed
    ) {
      const rules = buildFieldRules(job.payload || {});

      for (let step = 1; step <= MAX_STEPS; step += 1) {
        stepsVisited = step;
        await onProgress(
          'fill',
          4,
          job.mode === 'scan_fields'
            ? `Scanning and autofilling step ${step}…`
            : step === 1
              ? 'Filling matching answers on the form…'
              : `Filling step ${step} of the application form…`
        );
        const textRes = await fillVisibleFields(formScope, rules);
        filled = Array.from(new Set([...filled, ...textRes.filled]));
        const detailMap = new Map(filledDetails.map((d) => [d.label.toLowerCase(), d]));
        for (const d of textRes.filledDetails || []) {
          detailMap.set(d.label.toLowerCase(), d);
        }
        filledDetails = Array.from(detailMap.values()).slice(0, 40);
        skipped = Array.from(new Set([...skipped, ...textRes.skipped]));

        const fileRes = await uploadMatchingFiles(formScope, localDocs);
        uploadedFiles = Array.from(new Set([...uploadedFiles, ...fileRes.uploaded]));
        skipped = Array.from(new Set([...skipped, ...fileRes.unmatched]));

        if (step <= 3 && (textRes.filled.length > 0 || fileRes.uploaded.length > 0)) {
          await emitSnapshot(
            `fill_${step}`,
            step === 1 ? 'Fields filled' : `Step ${step} filled`,
            `${textRes.filled.length} field${textRes.filled.length === 1 ? '' : 's'}${fileRes.uploaded.length > 0 ? `, ${fileRes.uploaded.length} file${fileRes.uploaded.length === 1 ? '' : 's'}` : ''}`
          );
        }

        const snapshotFields = await extractVisibleFormFields(formScope, step);
        discoveredFields = mergeDiscoveredFields(discoveredFields, snapshotFields);

        const stepMissing = snapshotFields
          .filter((f) => f.required && !f.filled)
          .map(({ k, l, t, required, options, step: s }) => ({
            k,
            l,
            t,
            required,
            step: s,
            ...(options ? { options } : {}),
          }));
        missingRequiredFields = mergeDiscoveredFields(missingRequiredFields, stepMissing);

        if (stepMissing.length > 0 || snapshotFields.length === 0) break;

        const nextBtn = await findSafeNextButton(formScope);
        if (!nextBtn) {
          reachedEndOfForm = true;
          break;
        }
        if (step === MAX_STEPS) {
          formStepLimitReached = true;
          break;
        }

        console.log(`Advancing safely via "${nextBtn.label}" (step ${step} -> ${step + 1})`);
        debugNotes.push(`Advanced step ${step} -> ${step + 1} via "${nextBtn.label}".`);
        await onProgress(
          'fill',
          4,
          `Filled ${filled.length} field${filled.length === 1 ? '' : 's'} — moving to step ${step + 1}…`
        );
        const previousState = await captureWorkflowState(formScope, page);
        try {
          await nextBtn.locator.scrollIntoViewIfNeeded().catch(() => null);
          await nextBtn.locator.click({ timeout: 5000 });
          const nextState = await waitForWorkflowAdvance(page, formScope, previousState);
          gates = await detectPortalGates(page);
          if (gates.blockingCaptcha || gates.requiresLogin || gates.portalClosed) break;
          if (nextState === previousState) {
            debugNotes.push(`Step ${step} did not advance after clicking "${nextBtn.label}".`);
            break;
          }
        } catch (stepErr) {
          debugNotes.push(`Could not click Next button: ${stepErr instanceof Error ? stepErr.message.slice(0, 100) : stepErr}`);
          break;
        }
      }
      if (stepsVisited >= MAX_STEPS && (await findSafeNextButton(formScope))) {
        formStepLimitReached = true;
        debugNotes.push(`Reached the ${MAX_STEPS}-step form navigation limit.`);
      }
      formScanComplete =
        reachedEndOfForm &&
        discoveredFields.length > 0 &&
        missingRequiredFields.length === 0 &&
        !formStepLimitReached &&
        !applicationNavigationLimitReached &&
        !gates.blockingCaptcha &&
        !gates.requiresLogin &&
        !gates.portalClosed;
    }

    let submitted = false;
    let confirmationText = '';
    let submitErrorReason = '';
    const finalSafeUrl = (await validatePublicUrl(page.url())) || targetUrl;
    let finalHost = 'this page';
    try {
      finalHost = new URL(finalSafeUrl).hostname.replace(/^www\./, '');
    } catch {
      // keep fallback
    }
    const hasSubmitOnPage = Boolean(await findSafeSubmitButton(formScope));
    const formDetected =
      discoveredFields.length >= 2 ||
      uploadedFiles.length > 0 ||
      (job.mode === 'scan_fields' && discoveredFields.length > 0) ||
      (discoveredFields.length === 1 && filled.length > 0 && hasSubmitOnPage);
    const noFormMessage = applicationNavigationLimitReached
      ? `Followed ${MAX_APPLICATION_HOPS} application links on ${finalHost}, but did not reach a form. Add the direct application URL and retry.`
      : `Opened "${gates.pageTitle || finalHost}" (${finalHost}) — this looks like an info page, not the application form (no form fields found). Open the direct application link and try again.`;

    // Strictly gated user-approved submission path with multi-strategy fallbacks
    if (job.mode === 'submit_approved' && !gates.blockingCaptcha && !gates.requiresLogin && !gates.portalClosed) {
      if (!formDetected) {
        submitErrorReason = noFormMessage;
      } else if (formStepLimitReached) {
        submitErrorReason = `Stopped before Submit after reaching the ${MAX_STEPS}-step form limit. Review the remaining form steps in the browser.`;
      } else if (
        job.payload?.formScanComplete !== true ||
        job.payload?.submissionReady !== true
      ) {
        submitErrorReason =
          'Scan the full application form and complete its required fields before approving submission.';
      } else if (!formScanComplete) {
        submitErrorReason =
          'Stopped before Submit because the live form is incomplete or has an unfilled required field.';
      } else if (gates.visibleCaptchaChallenge) {
        submitErrorReason =
          'Stopped before Submit because the form has a visible verification check (reCAPTCHA). Vigil never bypasses CAPTCHAs — finish and submit on your device.';
      } else if (missingRequiredFields.length > 0) {
        submitErrorReason = `Stopped before Submit because ${missingRequiredFields.length} required field${missingRequiredFields.length === 1 ? ' is' : 's are'} still empty: ${missingRequiredFields.map((f) => f.l).slice(0, 4).join(', ')}.`;
      } else if (filled.length === 0 && uploadedFiles.length === 0) {
        submitErrorReason = 'Stopped before Submit because no matching form fields were filled.';
      } else {
        validationErrors = await extractValidationErrors(formScope);

        if (validationErrors.length > 0) {
          submitErrorReason = `Stopped before Submit — invalid or incomplete fields: ${validationErrors.slice(0, 4).join(', ')}.`;
          debugNotes.push(`Blocked pre-submit due to ${validationErrors.length} validation error(s).`);
        } else {
          const submitBtn = await findSafeSubmitButton(formScope);
          const preUrl = page.url();
          const preFormCount = await formScope
            .locator('form input:visible, form textarea:visible, form select:visible')
            .count()
            .catch(() => 0);

          let clickSucceeded = false;

          if (submitBtn) {
            submitStrategy = 'scoped_submit_button';
            await onProgress(
              'review',
              5,
              `Clicking "${submitBtn.label}" and waiting for confirmation…`
            );
            try {
              await submitBtn.locator.scrollIntoViewIfNeeded().catch(() => null);
              await Promise.all([
                page.waitForLoadState('domcontentloaded', { timeout: 8000 }).catch(() => null),
                submitBtn.locator.click({ timeout: 6000 }),
              ]);
              await page.waitForTimeout(3000);
              clickSucceeded = true;
            } catch (clickErr) {
              debugNotes.push(
                `Primary click on "${submitBtn.label}" failed: ${clickErr instanceof Error ? clickErr.message.slice(0, 120) : clickErr}`
              );
              // Fallback 1: DOM click inside evaluate (handles sticky overlays or slight scroll intercept)
              try {
                await submitBtn.locator.evaluate((el) => el.click());
                await page.waitForTimeout(3000);
                submitStrategy = 'dom_click_fallback';
                fallbackUsed = fallbackUsed ? `${fallbackUsed}+dom_click` : 'dom_click';
                debugNotes.push(`Fallback DOM click succeeded on "${submitBtn.label}".`);
                clickSucceeded = true;
              } catch (domErr) {
                debugNotes.push(
                  `DOM click fallback failed: ${domErr instanceof Error ? domErr.message.slice(0, 120) : domErr}`
                );
              }
            }
          }

          // Fallback 2: form.requestSubmit() on the active filled form if no button or click failed
          if (!clickSucceeded) {
            try {
              const requested = await formScope.evaluate(() => {
                const activeForm =
                  document.querySelector('form[data-vigil-active-form="1"]') ||
                  document.querySelector('form');
                if (activeForm && typeof activeForm.requestSubmit === 'function') {
                  activeForm.requestSubmit();
                  return true;
                }
                return false;
              });
              if (requested) {
                await page.waitForTimeout(3200);
                submitStrategy = 'form_request_submit';
                fallbackUsed = fallbackUsed ? `${fallbackUsed}+request_submit` : 'request_submit';
                debugNotes.push('Submitted via form.requestSubmit() fallback.');
                clickSucceeded = true;
              }
            } catch (reqErr) {
              debugNotes.push(
                `form.requestSubmit() fallback failed: ${reqErr instanceof Error ? reqErr.message.slice(0, 120) : reqErr}`
              );
            }
          }

          if (!clickSucceeded) {
            submitErrorReason = submitBtn
              ? 'Could not trigger the Submit button cleanly (may be blocked by an overlay or script). Open the portal to submit manually.'
              : 'Filled your details, but could not find a clear Submit button to click safely. Review the screenshot and submit manually.';
          } else {
            const readConfirmState = async (scope) =>
              scope.evaluate(() => {
                const bodyText = (document.body?.innerText || '').replace(/\s+/g, ' ').trim();
                const lower = bodyText.toLowerCase();
                const confirmMatch = bodyText.match(
                  /([^.!?\n]{0,60}(?:thank you|thanks for applying|application (?:has been )?(?:received|submitted|complete)|successfully submitted|submitted successfully|we(?:'ve| have) received your|been sent|submission confirmed|confirmation (?:number|id|code))[^.!?\n]{0,110})/i
                );
                const hitCaptchaOnSubmit =
                  /(?:complete|verify|solve|failed).{0,30}(?:captcha|recaptcha|human)/i.test(lower);
                const hasValidationError =
                  /please (?:fill|enter|complete|provide|fix|check).{0,40}(?:required|valid|field|error)/i.test(lower) ||
                  document.querySelectorAll('[aria-invalid="true"], .error-message:not(:empty), .invalid-feedback:not(:empty)').length > 0;
                const visibleFields = Array.from(
                  document.querySelectorAll('form input, form textarea, form select')
                ).filter((el) => {
                  const r = el.getBoundingClientRect();
                  return r.width > 0 && r.height > 0 && el.type !== 'hidden';
                }).length;
                return {
                  confirmSnippet: confirmMatch ? confirmMatch[1].trim().slice(0, 220) : '',
                  hitCaptchaOnSubmit,
                  hasValidationError,
                  visibleFields,
                  title: document.title || '',
                };
              });

            let postCheck;
            try {
              postCheck = await readConfirmState(formScope);
            } catch {
              // If submitting navigated/detached an embedded iframe, inspect the top-level page instead
              postCheck = await readConfirmState(page);
            }
            const postUrl = page.url();
            const urlLooksConfirmed = /thank|confirm|success|submitted|complete|received/i.test(postUrl);
            const formCleared = preFormCount >= 2 && postCheck.visibleFields === 0;

            if (postCheck.confirmSnippet) {
              submitted = true;
              confirmationText = postCheck.confirmSnippet;
            } else if (postCheck.hitCaptchaOnSubmit) {
              submitErrorReason = 'The portal requested a verification check (CAPTCHA) on Submit. Vigil never bypasses CAPTCHAs — finish manually on your device.';
            } else if (!postCheck.hasValidationError && (urlLooksConfirmed || (postUrl !== preUrl && formCleared) || formCleared)) {
              submitted = true;
              confirmationText = postCheck.title
                ? `Redirected to confirmation page: ${postCheck.title}`
                : 'Form submitted — check your email for the receipt.';
            } else if (postCheck.hasValidationError) {
              validationErrors = await extractValidationErrors(formScope);
              submitErrorReason = validationErrors.length > 0
                ? `Portal validation errors after Submit: ${validationErrors.slice(0, 4).join(', ')}.`
                : 'The portal reported validation errors after clicking Submit. Open the screenshot to see which field needs fixing.';
            } else {
              submitErrorReason = 'Clicked Submit, but could not confirm a receipt message. Open the screenshot and check your email before retrying so you do not submit twice.';
            }
          }
        }
      }
    }

    await onProgress(
      'review',
      5,
      submitted
        ? 'Submitted! Saving confirmation screenshot…'
        : 'Capturing screenshot and sending your report…'
    );

    const checklist = (job.payload?.checklist || []).map((c) => `Attach: ${c}`);
    const captchaReminder =
      gates.visibleCaptchaChallenge && !gates.blockingCaptcha && !submitted
        ? ['Complete the verification check (reCAPTCHA) yourself before clicking Submit.']
        : [];
    const manualItems = [
      ...(submitErrorReason ? [submitErrorReason] : []),
      ...(formStepLimitReached && !submitErrorReason
        ? [`Review remaining form steps after the ${MAX_STEPS}-step navigation limit.`]
        : []),
      ...captchaReminder,
      ...skipped,
      ...(uploadedFiles.length > 0 ? [] : checklist),
    ];
    const screenshotPath = safeArtifactPath(`${safeId}.png`);
    try {
      await page.screenshot({ path: screenshotPath, fullPage: true, timeout: 15_000 });
    } catch (shotErr) {
      console.warn('Screenshot skipped:', shotErr instanceof Error ? shotErr.message : shotErr);
    }

    const needsUserAction =
      !submitted &&
      (gates.requiresLogin ||
        gates.blockingCaptcha ||
        gates.portalClosed ||
        !formDetected ||
        (['scan_fields', 'fill_and_review', 'submit_approved'].includes(job.mode) &&
          !formScanComplete) ||
        missingRequiredFields.length > 0 ||
        Boolean(submitErrorReason) ||
        formStepLimitReached ||
        ((job.mode === 'fill_and_review' || job.mode === 'submit_approved') &&
          filled.length === 0 &&
          uploadedFiles.length === 0));

    await emitSnapshot(
      submitted ? 'submitted' : 'final',
      submitted ? 'Submitted' : needsUserAction ? 'Needs review' : 'Ready to review',
      submitted ? (confirmationText || 'Confirmation captured') : (submitErrorReason || `${filled.length} filled`)
    );

    let summary = '';
    if (submitted) {
      summary = confirmationText
        ? `Submitted in browser — "${confirmationText}"`
        : `Submitted ${filled.length} field${filled.length === 1 ? '' : 's'} in the browser. Check your email for confirmation.`;
    } else if (gates.portalClosed) {
      summary = 'Portal appears closed or no longer accepting applications.';
    } else if (gates.blockingCaptcha) {
      summary = 'Browser security check / CAPTCHA blocked automatic reading. Open the official link on your device to continue.';
    } else if (gates.requiresLogin) {
      summary = followedApplyLink
        ? 'Followed the Apply link and reached a sign-in page. Log in on your device to finish and submit.'
        : 'Portal requires account sign-in first. Open the link on your phone/laptop to log in and finish.';
    } else if (submitErrorReason) {
      summary = submitErrorReason;
    } else if (formStepLimitReached) {
      summary = `Filled ${filled.length} fields across ${MAX_STEPS} steps. Review the remaining form steps before submitting.`;
    } else if (job.mode === 'preflight_check') {
      summary = gates.hasCaptcha
        ? 'Portal is open (includes an in-form verification check you will complete on Submit).'
        : 'Pre-flight check passed: portal is live and open for applications.';
    } else if (!formDetected && job.mode !== 'preflight_check') {
      summary = noFormMessage;
    } else if (job.mode === 'scan_fields') {
      summary = formScanComplete
        ? `Scanned the full form across ${stepsVisited} step${stepsVisited === 1 ? '' : 's'} and autofilled ${filled.length} field${filled.length === 1 ? '' : 's'}. Review your answers in Vigil.`
        : discoveredFields.length > 0
          ? `Scanned ${discoveredFields.length} field${discoveredFields.length === 1 ? '' : 's'} across ${stepsVisited} step${stepsVisited === 1 ? '' : 's'}, but could not verify the full form. Complete required fields or sign-in checks, then scan again.`
          : noFormMessage;
    } else if (filled.length > 0 || uploadedFiles.length > 0) {
      const uploadNote =
        uploadedFiles.length > 0
          ? ` and attached ${uploadedFiles.length} file${uploadedFiles.length === 1 ? '' : 's'}`
          : '';
      const stepNote = stepsVisited > 1 ? ` across ${stepsVisited} steps` : '';
      const missingNote =
        missingRequiredFields.length > 0
          ? ` ${missingRequiredFields.length} required field${missingRequiredFields.length === 1 ? '' : 's'} still need your answer.`
          : '';
      summary = `Filled ${filled.length} field${filled.length === 1 ? '' : 's'}${uploadNote}${stepNote}. Paused before Submit.${missingNote}`;
    } else {
      summary = 'Portal is open, though no empty matching fields appeared on the first step.';
    }

    const report = {
      finalUrl: finalSafeUrl,
      pageTitle: gates.pageTitle,
      followedApplyLink,
      stepsVisited,
      filledCount: filled.length,
      filledFields: filled,
      filledFieldDetails: filledDetails,
      formDetected,
      formScanComplete,
      uploadedFiles,
      manualItems,
      discoveredFields,
      missingRequiredFields,
      requiresLogin: gates.requiresLogin,
      hasCaptcha: gates.hasCaptcha,
      portalOpen: !gates.portalClosed,
      submitted,
      ...(confirmationText ? { confirmationText } : {}),
      summary,
      artifactRunUrl: runUrl,
      attempts,
      ...(submitStrategy ? { submitStrategy } : {}),
      ...(fallbackUsed ? { fallbackUsed } : {}),
      ...(validationErrors.length > 0 ? { validationErrors } : {}),
      ...(skipped.length > 0 ? { skippedFields: skipped.slice(0, 25) } : {}),
      ...(debugNotes.length > 0 ? { debugNotes: debugNotes.slice(0, 20) } : {}),
    };

    const reportPath = safeArtifactPath(`${safeId}.json`);
    fs.writeFileSync(reportPath, JSON.stringify({ jobId: safeId, title: job.title, ...report, consoleLogs }, null, 2));

    await onComplete(
      submitted ? 'completed' : needsUserAction ? 'action_needed' : 'ready_for_review',
      report,
      consoleLogs
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unexpected Playwright error.';
    pushConsole('error', msg);
    console.error(`Job ${safeId} failed:`, msg);
    await emitSnapshot('error', 'Run failed', msg.slice(0, 140));
    await onComplete(
      'error',
      {
        filledCount: 0,
        filledFields: [],
        filledFieldDetails: [],
        formDetected: false,
        formScanComplete: false,
        uploadedFiles: [],
        manualItems: [],
        discoveredFields: [],
        missingRequiredFields: [],
        stepsVisited: 0,
        requiresLogin: false,
        hasCaptcha: false,
        portalOpen: false,
        summary: 'Could not open the portal during the automated run.',
        error: msg.slice(0, 260),
        artifactRunUrl: runUrl,
      },
      consoleLogs
    );
  } finally {
    cleanupTempDir(tempDocsDir);
    await context.close();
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

  const browser = await playwright.chromium.launch(getPlaywrightLaunchOptions(true));

  try {
    for (const job of jobs) {
      await executeJobWithBrowser(browser, job, {
        runUrl,
        resolveDocuments: (docs, tempDocsDir) =>
          downloadJobDocuments(apiBase, secret, docs, tempDocsDir),
        onProgress: (stage, stepIndex, detail) =>
          postProgress(apiBase, secret, job.id, stage, stepIndex, detail),
        onStepSnapshot: async (artifact) => {
          try {
            await fetch(`${apiBase}/api/automation/step`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${secret}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ jobId: job.id, ...artifact }),
              signal: AbortSignal.timeout(12_000),
            });
          } catch {
            // Non-blocking step snapshot upload
          }
        },
        onComplete: (status, report, consoleLogs) =>
          postCallback(apiBase, secret, job.id, status, report, consoleLogs),
      });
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
  const localDocs = (pack.documents || []).filter((d) => d?.localPath && fs.existsSync(d.localPath));

  console.log(`\nOpening official page: ${targetUrl}`);
  console.log(`Opportunity: ${pack.title || 'Application'}`);
  console.log(`Loaded ${rules.length} reusable field rules and ${localDocs.length} local file(s).\n`);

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
      const { uploaded, unmatched } = await uploadMatchingFiles(page, localDocs);
      console.log(`\nFilled ${filled.length} field(s) (highlighted in teal):`);
      for (const f of filled) console.log(`  + ${f}`);
      if (uploaded.length > 0) {
        console.log(`\nAttached ${uploaded.length} file(s):`);
        for (const u of uploaded) console.log(`  + ${u}`);
      }
      if (skipped.length > 0 || unmatched.length > 0 || (pack.checklist || []).length > 0) {
        console.log('\nManual items to double-check / attach yourself:');
        for (const s of [...skipped, ...unmatched]) console.log(`  - ${s}`);
        for (const c of pack.checklist || []) console.log(`  - Attachment: ${c}`);
      }
      console.log('\nReview everything carefully. Vigil never clicks Submit automatically.');
    }
  } finally {
    rl.close();
    await browser.close();
  }
}

export {
  buildFieldRules,
  detectPortalGates,
  executeJobWithBrowser,
  extractVisibleFormFields,
  fillVisibleFields,
  findApplyTrigger,
  findEmbeddedFormUrl,
  findSafeSubmitButton,
  getPlaywrightLaunchOptions,
  isSafeNextLabel,
  isSafeSubmitLabel,
  matchDocumentToInput,
  resolveChromiumExecutablePath,
  resolvePlaywright,
  scoreDocumentMatch,
  uploadMatchingFiles,
};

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

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]).endsWith('playwright-scheduled-runner.mjs');

if (isDirectRun) {
  main().catch((err) => {
    console.error('Playwright runner error:', err);
    process.exit(1);
  });
}
