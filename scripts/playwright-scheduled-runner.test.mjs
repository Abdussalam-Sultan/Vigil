import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { executeJobWithBrowser, isSafeNextLabel } from './playwright-scheduled-runner.mjs';

const TEST_HOST = 'example.com';
const TEST_URL = `http://${TEST_HOST}/`;
const TEST_JOB_IDS = [
  'test-nav-01',
  'test-nav-02',
  'test-nav-03',
  'test-nav-04',
  'test-nav-05',
  'test-nav-06',
  'test-nav-07',
];
const artifactDirectory = path.resolve(process.cwd(), 'automation-artifacts');
let server;
let browser;
let proxyPort;

function applicationPage(prefilled = false) {
  const nameValue = prefilled ? ' value="Ada Example"' : '';
  const emailValue = prefilled ? ' value="ada@example.test"' : '';
  return `<!doctype html>
    <html><head><title>Scholarship application</title></head>
    <body>
      <form id="step-one">
        <h1>Applicant details</h1>
        <label for="full-name">Full name</label>
        <input id="full-name" name="name"${nameValue} required>
        <label for="email">Email address</label>
        <input id="email" name="email" type="email"${emailValue} required>
        <button id="continue" type="button" onclick="
          document.querySelector('#step-one').hidden = true;
          document.querySelector('#step-two').hidden = false;
        ">Continue</button>
      </form>
      <form id="step-two" action="/submitted" method="post" hidden>
        <label for="statement">Personal statement</label>
        <textarea id="statement" name="statement" required></textarea>
        <button type="submit">Submit application</button>
      </form>
    </body></html>`;
}

function handleRequest(req, res) {
  const url = new URL(req.url || '/', TEST_URL);
  const pages = {
    '/': '<title>Opportunity details</title><h1>Scholarship details</h1><a href="/overview">Apply for this scholarship</a>',
    '/overview':
      '<title>Application overview</title><h1>Application requirements</h1><a href="/instructions">How to apply</a>',
    '/instructions':
      '<title>How to apply</title><h1>Application instructions</h1><a href="/portal">Start your application</a>',
    '/portal': '<title>Application portal</title><a href="/form">Open application form</a>',
    '/popup':
      '<title>Application details</title><h1>Application details</h1><button type="button" onclick="window.open(\'/form\', \'_blank\')">Start your application</button>',
    '/form': applicationPage(),
    '/prepopulated': applicationPage(true),
  };
  if (url.pathname === '/submitted') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(
      '<title>Submission received</title><h1>Thank you for applying</h1><p>Your application has been received.</p>',
    );
    return;
  }
  const body = pages[url.pathname];
  if (!body) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(`<!doctype html><html><body>${body}</body></html>`);
}

before(async () => {
  server = http.createServer(handleRequest);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  proxyPort = server.address().port;
  browser = await chromium.launch({
    headless: true,
    args: [`--proxy-server=http://127.0.0.1:${proxyPort};direct://`],
  });
});

after(async () => {
  await browser?.close();
  await new Promise((resolve) => server?.close(resolve));
  for (const id of TEST_JOB_IDS) {
    for (const extension of ['.png', '.json']) {
      const artifact = path.join(artifactDirectory, `${id}${extension}`);
      if (fs.existsSync(artifact)) fs.unlinkSync(artifact);
    }
  }
  if (fs.existsSync(artifactDirectory) && fs.readdirSync(artifactDirectory).length === 0) {
    fs.rmdirSync(artifactDirectory);
  }
});

test('follows application links and popups, fills multi-step forms, and only submits in approved mode', async () => {
  assert.equal(isSafeNextLabel('Continue to the next step'), true);
  assert.equal(isSafeNextLabel('Next: Education history'), true);
  assert.equal(isSafeNextLabel('Continue to submit'), false);

  const run = async (id, mode, applyLinks = [], url = TEST_URL, payloadOverrides = {}) => {
    let result;
    await executeJobWithBrowser(
      browser,
      {
        id,
        mode,
        title: 'Test scholarship',
        url,
        payload: {
          profile: { name: 'Ada Example', email: 'ada@example.test' },
          statement: 'I am applying for this scholarship.',
          answers: [],
          extra: [],
          documents: [],
          checklist: [],
          applyLinks,
          formScanComplete: true,
          submissionReady: true,
          ...payloadOverrides,
        },
      },
      {
        onComplete: async (status, report) => {
          result = { status, report };
        },
      },
    );
    assert.ok(result, 'workflow should report a result');
    return result;
  };

  const prepared = await run(TEST_JOB_IDS[0], 'fill_and_review');
  assert.equal(prepared.status, 'ready_for_review');
  assert.equal(prepared.report.formDetected, true);
  assert.equal(prepared.report.followedApplyLink, true);
  assert.ok(prepared.report.stepsVisited >= 2, 'workflow should advance through both form steps');
  assert.deepEqual(
    new Set(prepared.report.filledFields),
    new Set(['Full name', 'Email', 'Personal statement']),
  );
  assert.equal(prepared.report.submitted, false, 'fill-and-review must not submit');
  assert.match(prepared.report.finalUrl, /\/form$/);

  const submitted = await run(TEST_JOB_IDS[1], 'submit_approved', [`${TEST_URL}form`]);
  assert.equal(submitted.status, 'completed');
  assert.equal(submitted.report.submitted, true);
  assert.match(submitted.report.confirmationText || '', /thank you for applying/i);

  const scanned = await run(TEST_JOB_IDS[4], 'scan_fields');
  assert.equal(scanned.status, 'ready_for_review');
  assert.equal(scanned.report.formScanComplete, true);
  assert.ok(scanned.report.stepsVisited >= 2, 'scan should traverse every form step');
  assert.deepEqual(
    new Set(scanned.report.filledFields),
    new Set(['Full name', 'Email', 'Personal statement']),
  );
  assert.equal(scanned.report.submitted, false, 'a form scan must never submit');

  const incompleteScan = await run(TEST_JOB_IDS[6], 'scan_fields', [], TEST_URL, {
    statement: '',
  });
  assert.equal(incompleteScan.status, 'action_needed');
  assert.equal(incompleteScan.report.formScanComplete, false);
  assert.deepEqual(
    incompleteScan.report.missingRequiredFields.map((field) => field.l),
    ['Personal statement'],
  );

  const blockedSubmit = await run(TEST_JOB_IDS[5], 'submit_approved', [], TEST_URL, {
    formScanComplete: false,
    submissionReady: false,
  });
  assert.equal(blockedSubmit.status, 'action_needed');
  assert.equal(blockedSubmit.report.submitted, false);
  assert.match(blockedSubmit.report.summary, /scan the full application form/i);

  const prepopulated = await run(TEST_JOB_IDS[2], 'fill_and_review', [`${TEST_URL}prepopulated`]);
  assert.equal(prepopulated.status, 'ready_for_review');
  assert.ok(prepopulated.report.stepsVisited >= 2, 'workflow should continue past prefilled steps');
  assert.deepEqual(prepopulated.report.filledFields, ['Personal statement']);

  const popup = await run(TEST_JOB_IDS[3], 'fill_and_review', [], `${TEST_URL}popup`);
  assert.equal(popup.status, 'ready_for_review');
  assert.equal(popup.report.formDetected, true);
  assert.equal(popup.report.followedApplyLink, true);
  assert.match(popup.report.finalUrl, /\/form$/);
  assert.deepEqual(
    new Set(popup.report.filledFields),
    new Set(['Full name', 'Email', 'Personal statement']),
  );
  assert.equal(popup.report.submitted, false, 'fill-and-review must not submit');
});
