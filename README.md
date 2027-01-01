# Opportunity Agent

Opportunity Agent is an intelligent personal opportunity discovery and application management platform for scholarships, internships, SIWES placements, fellowships, grants, competitions, graduate programmes, and jobs.

> **Current Status:** The monorepo foundation is in place, and the local Playwright runner can navigate application portals, fill approved draft answers, and submit only with matching explicit authorization. The broader API, persistence, discovery, and AI integrations remain scaffolds and require configuration and subsequent implementation.

## Monorepo Layout

- `apps/web` — React + Vite + TypeScript + Tailwind CSS frontend (Cloudflare Pages target)
- `apps/api` — Node.js + TypeScript + Express API server
- `apps/local-agent` — Local Playwright browser workflow runner for preparing and explicitly authorized submissions
- `packages/shared` — Shared domain types, constants, structured logger, and error classes
- `packages/validation` — Shared Zod schemas for environment variables, profiles, queries, and approvals
- `packages/database` — Supabase client helpers and typed schema definitions
- `packages/ai` — Google Gemini AI provider contract and stub (to be implemented later)
- `packages/opportunity-engine` — Core discovery, eligibility, and draft preparation orchestration boundaries
- `workers/discovery` — Daily opportunity discovery worker scaffold
- `workers/eligibility` — Eligibility assessment worker scaffold
- `workers/preparation` — Application draft preparation worker scaffold
- `workers/maintenance` — Deadline expiry and maintenance worker scaffold
- `supabase/migrations` — Initial PostgreSQL schema and Row-Level Security policies
- `supabase/functions` — Supabase Edge Function scaffold
- `docs/` — Architecture, development guide, and implementation status

## Core Principles

1. **Human-in-the-loop control:** Application drafts must be reviewed and approved by the user, and final submission requires explicit user authorisation.
2. **Strict type safety:** Shared strict TypeScript configuration across apps, packages, and workers.
3. **Honest integration boundaries:** Missing credentials or unimplemented integrations fail explicitly with structured errors rather than returning fabricated data.

## Quick Start

1. Install Node.js `>=20.11.0` and `npm >=10.0.0`.
2. Copy `.env.example` to `.env` and populate required environment variables.
3. Install dependencies:
   ```bash
   npm install
   ```
4. Build shared workspace packages and apps:
   ```bash
   npm run build
   ```
5. Start the frontend and backend in separate terminals:
   ```bash
   npm run dev:web
   npm run dev:api
   ```

See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for full details.
