# Development Guide

## Prerequisites

- **Node.js**: `>=20.11.0`
- **npm**: `>=10.0.0` (bundled with Node.js)
- **Supabase CLI** (optional for local PostgreSQL/Edge Function emulation)

## Initial Setup

1. Install workspace dependencies from the repository root:
   ```bash
   npm install
   ```
2. Create local environment configuration:
   ```bash
   cp .env.example .env
   ```
   On Windows PowerShell:
   ```powershell
   Copy-Item .env.example .env
   ```
3. Update `.env` with your Supabase project URL/keys when ready to test database features.

## Workspace Scripts

Run from the repository root:

- **Build shared packages:** `npm run build:packages`
- **Build all packages & apps:** `npm run build`
- **Typecheck all workspaces:** `npm run typecheck`
- **Lint all files:** `npm run lint`
- **Check formatting:** `npm run format:check`
- **Format files:** `npm run format`

## Running Applications

### Frontend (`apps/web`)

`npm run dev:web` builds the required shared packages (`@opportunity-agent/shared` and `@opportunity-agent/validation`) first and then starts the Vite development server at `http://localhost:5173`.

### Backend API (`apps/api`)

```bash
npm run dev:api
```

The API listens on `http://localhost:4000` (configurable via `API_PORT`).

- `GET /health` reports service status and whether Supabase/Gemini environment variables are configured.
- Feature routes (`/api/v1/opportunities`, `/api/v1/applications`, `/api/v1/profile`) validate requests with Zod and currently return `501 NOT_IMPLEMENTED` until Milestone 2.

### Local Agent (`apps/local-agent`)

Install the local Chromium browser once:

```powershell
npx playwright install chromium
```

Provide a task JSON containing the application record, approved draft, and opportunity URL, then
run the local browser workflow from the repository root:

```powershell
npm run run --workspace=@opportunity-agent/local-agent -- prepare .\task.json
```

Preparation opens a visible browser, follows clearly named application links and next-step
buttons, fills matching answers from `draft.fieldResponses`, `draft.statementOfPurpose`, and
standard fields in the optional applicant `profile`, and keeps the browser open for review. An
optional `documentPaths` object maps portal upload labels to local file paths. It does not submit.
Required fields or uploads without supplied values, CAPTCHA checks, loops, and navigation limits
are reported as stop reasons rather than guessed.

To submit after reviewing the form, provide a task containing a matching `approval`, set
`application.submissionAuthorizedAt`, and run:

```powershell
npm run run --workspace=@opportunity-agent/local-agent -- submit .\authorized-task.json
```

The approval must refer to the same application and draft and use the `local_playwright`
execution channel. The runner reports a submission as complete only when the portal presents a
recognizable confirmation; otherwise it reports that the result needs verification.

The task's `application`, `profile`, and `draft` objects use the field shapes in
`packages/shared/src/types.ts`. `approval` uses the `SubmissionApproval` shape in that file.
`profile` and `documentPaths` are optional.

The runner can also be used programmatically from `apps/local-agent/src/runner.ts` through
`PlaywrightWorkflowRunner`.

For development:

```bash
npm run dev:local-agent
```

## Deployment Targets

- **Frontend:** Cloudflare Pages
  - Build command: `npm run build:web`
  - Output directory: `apps/web/dist`
  - SPA routing fallback is provided via `apps/web/public/_redirects`.
- **Daily Automation:** GitHub Actions (`.github/workflows/daily-discovery.yml`) and Supabase Edge Functions (`supabase/functions/daily-discovery-trigger`).
