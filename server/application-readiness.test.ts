import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { INITIAL_STATE } from '../src/constants/vigil.ts';
import type { Opportunity } from '../src/types/vigil.ts';
import { missingRequirements } from '../src/utils/vigil.ts';
import {
  isRoleFocusedJobSearch,
  matchesRoleFocusedJobTitle,
} from './relevance.ts';

const testDataDir = mkdtempSync(path.join(tmpdir(), 'vigil-discovery-test-'));
process.env.DATA_DIR = testDataDir;
process.env.GEMINI_API_KEY = 'test-key-not-used';
const { runDiscoveryScan, sanitizeRequirements } = await import('./discovery.ts');

after(() => {
  rmSync(testDataDir, { recursive: true, force: true });
});

test('optional discovered fields remain optional', () => {
  const fields = sanitizeRequirements([
    { k: 'portfolio', l: 'Portfolio', t: 'url', required: false },
    { k: 'email', l: 'Email', t: 'email', required: true },
  ]);

  assert.equal(fields[0].required, false);
  assert.equal(fields[1].required, true);
});

test('missing requirements ignores optional fields', () => {
  const item: Opportunity = {
    id: 'readiness-test',
    st: 'new',
    title: 'Test role',
    provider: 'Test provider',
    amount: '',
    deadline: '',
    url: 'https://example.test/apply',
    tier: 'good',
    match: 80,
    fit: [],
    watch: '',
    minutes: 10,
    req: [
      { k: 'portfolio', l: 'Portfolio', t: 'url', required: false },
      { k: 'email', l: 'Email', t: 'email', required: true },
    ],
    ans: {},
  };

  assert.deepEqual(
    missingRequirements({ ...INITIAL_STATE, p: {} }, item).map((field) => field.k),
    ['email'],
  );
});

test('role-focused searches include backend and developer queries', () => {
  assert.equal(isRoleFocusedJobSearch('backend developer'), true);
  assert.equal(isRoleFocusedJobSearch('software engineering internship'), true);
  assert.equal(isRoleFocusedJobSearch('scholarship for students'), false);
  assert.equal(matchesRoleFocusedJobTitle('backend developer', 'Backend Engineer'), true);
  assert.equal(matchesRoleFocusedJobTitle('backend developer', 'Office Assistant'), false);
  assert.equal(
    matchesRoleFocusedJobTitle('backend developer', 'Developer Relations Engineer'),
    false,
  );
});

test('a live scan with no matching sources is a successful empty result', async () => {
  const result = await runDiscoveryScan({
    kinds: ['No matching source category'],
    domains: [],
    level: 'Undergraduate',
    dest: ['Anywhere'],
    q: '',
    minMatch: 70,
    profile: {},
    sources: [],
    existingUrls: [],
    existingTitles: [],
  });

  assert.deepEqual(result.items, []);
  assert.equal(result.run.status, 'ok');
  assert.equal(result.run.foundCount, 0);
  assert.equal(result.run.newCount, 0);
});
