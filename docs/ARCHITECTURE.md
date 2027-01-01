# Architecture Overview

## System Boundaries

Opportunity Agent separates user-facing application management, cloud automation, and local browser execution into distinct workspace layers:

```
┌───────────────────────────┐      HTTPS/JSON      ┌────────────────────────────┐
│  apps/web (Cloudflare)    │ ───────────────────▶ │  apps/api (Node + TS)      │
│  React + Vite + Tailwind  │                      │  Validation & Auth Gates   │
└───────────────────────────┘                      └─────────────┬──────────────┘
                                                                 │
                                                                 ▼
┌───────────────────────────┐                      ┌────────────────────────────┐
│  apps/local-agent         │ ◀── Authorised ────  │  Supabase + PostgreSQL     │
│  Local Playwright Runner  │     Tasks Only       │  RLS + Migrations + Edge   │
└───────────────────────────┘                      └─────────────▲──────────────┘
                                                                 │
┌────────────────────────────────────────────────────────────────┴──────────────┐
│  workers/ (discovery, eligibility, preparation, maintenance)                  │
│  Powered by packages/opportunity-engine + packages/ai (Google Gemini, later)  │
└───────────────────────────────────────────────────────────────────────────────┘
```

## Workspace Packages

### Applications (`apps/`)
- **`apps/web`**: Responsive React SPA built with Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, and Zod. Configured with `public/_redirects` for Cloudflare Pages SPA fallback.
- **`apps/api`**: Express-based REST API exposing `/health` and versioned `/api/v1/*` endpoints. Uses Zod schemas from `@opportunity-agent/validation` and centralised error handling via `@opportunity-agent/shared`.
- **`apps/local-agent`**: Local desktop execution boundary for Playwright browser workflows. Enforces invariant checks verifying `draft.userApproved` and an explicit `SubmissionApproval` record before execution.

### Shared Libraries (`packages/`)
- **`packages/shared`**: Centralised constants (`OPPORTUNITY_CATEGORIES`, `APPLICATION_STATUSES`, `ELIGIBILITY_VERDICTS`, `APP_ROUTES`, `ERROR_CODES`), domain interfaces, `AppError` hierarchy, and structured JSON logger.
- **`packages/validation`**: Zod schemas for API/local-agent environment variables, applicant profiles, opportunity queries, draft approvals, and submission authorisations.
- **`packages/database`**: Typed Supabase client factories (`createSupabaseServiceClient`, `createSupabaseAnonClient`) and schema mappings matching `supabase/migrations/0001_initial_schema.sql`.
- **`packages/ai`**: `AiProvider` interface and `GeminiAiProvider` stub ready for Google Gemini API integration.
- **`packages/opportunity-engine`**: `OpportunityEngine` orchestration class and adapter contracts (`DiscoverySourceAdapter`, `EligibilityEvaluator`, `ApplicationPreparer`).

### Cloud Workers (`workers/`)
- **`workers/discovery`**: Scheduled daily ingestion of opportunities from configured sources.
- **`workers/eligibility`**: Evaluates applicant eligibility and computes match criteria.
- **`workers/preparation`**: Drafts tailored statements and form answers for user approval.
- **`workers/maintenance`**: Expires closed opportunities, cleans stale runs, and schedules reminders.

## Database & Security Model

Defined in `supabase/migrations/0001_initial_schema.sql`:
- `profiles`: Applicant academic, regional, and category preferences (user-scoped RLS).
- `opportunities`: Canonical catalog of discovered opportunities (read-only for authenticated users; written by trusted workers).
- `eligibility_assessments`: Per-profile eligibility verdict, fit score, matched/missing criteria, and rationale.
- `applications`: Application lifecycle state machine (`discovered` → `drafting` → `awaiting_draft_approval` → `draft_approved` → `awaiting_submission_auth` → `submitted`).
- `application_drafts`: Versioned draft payloads requiring explicit `user_approved = true`.
- `submission_approvals`: Immutable audit trail recording explicit user submission authorisation.
- `automation_runs` & `notifications`: Worker run logs and user notification inbox.
