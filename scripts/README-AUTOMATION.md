# Vigil Scheduled Playwright Automation (Mobile-First)

Vigil connects directly to **GitHub Actions + Playwright** so you can schedule scholarship checks and assisted form fills right from your phone—with zero terminal commands required after a one-time setup.

## How it works

1. Prepare an application in Vigil (on mobile or desktop).
2. Inside the application sheet, pick a quick preset (**In 1 hour**, **Tomorrow 9 AM**, **48h before deadline**, **1 week before**) or choose an exact date and time.
3. Choose a run mode:
   - **Fill & pause** — opens the official portal at your set time, follows application URLs found during discovery plus clear Apply links, fills matching empty fields across up to 10 form steps, outlines them in teal, takes a full-page review screenshot, and **pauses before Submit** (if a login or CAPTCHA appears, Vigil flags it cleanly for you).
   - **Submit** — clicks the final Submit control only when you explicitly choose **Approve & submit** or opt into **Auto-submit**. Vigil still stops for missing required answers, login, CAPTCHA, or validation errors.
   - **Pre-flight check** — verifies the portal is still open and flags any sign-in or verification checks.
4. GitHub Actions checks Vigil every 30 minutes (`vigil-apply-scheduler.yml`), runs any due jobs, uploads the screenshot report as a workflow artifact (kept for 14 days), and posts the status straight back to Vigil's **Inbox** and **Profile → Scheduled automation** queue.

## One-time setup

### 1. Add GitHub Actions secrets

In your GitHub repository, open **Settings → Secrets and variables → Actions → New repository secret**:

- `VIGIL_API_URL` — your deployed HTTPS Vigil URL (e.g. `https://your-vigil-app.example.com`)
- `VIGIL_AUTOMATION_SECRET` — a long random string (generate one with `openssl rand -hex 24`)

### 2. Add server environment variables

Set these in your Vigil server environment (never in frontend code):

- `VIGIL_AUTOMATION_SECRET` — the exact same secret you added to GitHub Actions
- *(Optional, for instant one-tap **Run now** from mobile)*:
  - `GITHUB_TOKEN` — fine-grained GitHub personal access token with **Actions: Read and write** permission on your repo
  - `GITHUB_REPO` — `owner/repo` (e.g. `yourname/vigil`)
  - `GITHUB_WORKFLOW_FILE` — `vigil-apply-scheduler.yml` (default)

## Workflows included

- `.github/workflows/vigil-apply-scheduler.yml` — runs due Playwright jobs every 30 minutes or immediately on `workflow_dispatch`
- `.github/workflows/vigil-discovery.yml` — runs daily opportunity discovery at `08:00 UTC`

Run the local portal-simulation regression test after installing Playwright and Chromium:

```bash
node --test scripts/playwright-scheduled-runner.test.mjs
```

## Optional: Local desktop assisted autofill

If you want to review and fill fields live on a laptop with a visible browser:

```bash
npm install -D playwright
npx playwright install chromium
npm run autofill -- --pack=./vigil-autofill-<opportunity>.json
```

## Safety guarantees

- Never stores, reads, or injects portal passwords.
- Never bypasses logins, MFA, or CAPTCHAs.
- Never clicks Submit in **Fill & pause** or local autofill mode; **Submit** mode requires an explicit user choice.
- Only navigates to validated public `http://` and `https://` links.
