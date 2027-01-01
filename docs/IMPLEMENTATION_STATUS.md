# Implementation Status

Last updated: Local browser workflow implementation

## Completed in Milestone 1

- **Monorepo & Tooling:** `npm` workspaces in root `package.json`, strict `tsconfig.base.json`, ESLint v9 flat config (`eslint.config.mjs`), Prettier (`.prettierrc`), `.gitignore`, `.env.example`.
- **Shared Packages:**
  - `@opportunity-agent/shared`: domain types, constants, routes, `AppError` hierarchy, structured logger.
  - `@opportunity-agent/validation`: Zod schemas for env config, applicant profile, opportunity queries, draft approval, and submission authorisation.
  - `@opportunity-agent/database`: Supabase client factories and table type definitions.
  - `@opportunity-agent/ai`: `AiProvider` interface and `GeminiAiProvider` unimplemented stub.
  - `@opportunity-agent/opportunity-engine`: pipeline contracts and `OpportunityEngine` stub.
- **Backend & Workers:**
  - `apps/api`: Express server with `GET /health`, Zod-validated placeholder endpoints, and unified error middleware.
  - `apps/local-agent`: Playwright runner that follows application links and form steps, fills matching approved-draft answers, reports blockers, and enforces explicit final-submission authorisation.
  - `workers/discovery`, `workers/eligibility`, `workers/preparation`, `workers/maintenance`: runnable scaffolds.
- **Supabase & CI:**
  - `supabase/migrations/0001_initial_schema.sql`: complete initial schema with RLS policies.
  - `supabase/functions/daily-discovery-trigger/index.ts`: Deno Edge Function stub.
  - `.github/workflows/ci.yml` and `.github/workflows/daily-discovery.yml`.
- **Frontend (`apps/web`):**
  - Responsive `AppShell`, `Sidebar`, `MobileNav`, `Header`.
  - Reusable UI primitives: `Button`, `Card`, `Badge`, `Dialog`, `Table`, `FormField`/`Input`/`Textarea`/`Select`/`Checkbox`, `ToastProvider`/`useToast`, `Spinner`/`LoadingState`/`EmptyState`/`ErrorState`, `ErrorBoundary`.
  - Placeholder routes for Overview, Opportunities, Eligibility, Applications, Local Agent, Profile (with React Hook Form + Zod validation), and Settings (with live `/health` query).

## Remaining / Upcoming Milestones

- **Dependency Installation & Verification:** Run `npm install`, `npm run typecheck`, `npm run lint`, and `npm run build` in an online environment.
- **Supabase Setup:** Provision Supabase project, apply `0001_initial_schema.sql`, configure auth and RLS testing.
- **Google Gemini Integration:** Implement `GeminiAiProvider` in `packages/ai` and wire structured prompts.
- **Opportunity Discovery & Eligibility:** Implement source adapters and scoring logic in `packages/opportunity-engine` and `workers/*`.
- **Application Preparation & Persistence:** Connect `apps/api` and `apps/web` to Supabase for real profile, application, draft approval, and submission authorisation workflows.
- **Local Agent Integration:** Connect the working local runner to persisted applications and a user-triggered workflow in the web/API. The runner currently accepts a task JSON file from the command line.
- **Deployment:** Configure Cloudflare Pages project and GitHub Actions repository secrets.
