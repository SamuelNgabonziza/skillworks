# SkillWorks

**Empowering People. Preserving Resources.** — AI-powered circular commerce for bags, textiles, furniture and repairs.
Customers and entrepreneurs reach local artisans, existing workshop capacity and suitable recovered materials to
repair instead of replace and produce with fewer new resources. Built for IEEE CS SYP TechX Uganda 2026 (AI for Sustainability).

## Stack
React + TypeScript + Vite · Tailwind CSS · Supabase (Postgres, Auth, Storage, Edge Functions) · Gemini API ·
Vitest · Playwright · Lucide · Vercel.

## Quick start (local)
Requirements: Node 22.12+, Docker, [Supabase CLI](https://supabase.com/docs/guides/cli).
```bash
npm ci
supabase start            # local Postgres/Auth/Storage
supabase db reset         # apply migrations
cp .env.example .env.local  # set VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY from `supabase status`
npm run dev
```

## Scripts
`npm run typecheck` · `npm run lint` · `npm test` (unit) · `npm run test:integration` (RLS/RPC against local stack) ·
`npm run test:e2e` (Playwright desktop + mobile, full transaction) · `npm run build` ·
`npm run seed:demo` / `npm run smoke:hosted` (demo accounts and pre-demo check, see [Deployment](docs/DEPLOYMENT.md)).

Edge Functions locally: put `GEMINI_API_KEY` (and optionally `GEMINI_MODEL` or `GEMINI_FALLBACK_MODEL`) in
`supabase/functions/.env` (git-ignored), then `supabase functions serve`. The defaults are
`gemini-3.5-flash-lite` primary and `gemini-3.6-flash` fallback.

## Documentation
- [Product spec](docs/PRODUCT_SPEC.md) · [Architecture](docs/ARCHITECTURE.md) · [UI guidelines](docs/UI_GUIDELINES.md)
- [Master instructions](docs/DEVIN_INSTRUCTIONS.md) · [Acceptance tests](docs/ACCEPTANCE_TESTS.md) · [Demo script](docs/DEMO_SCRIPT.md) · [Deployment](docs/DEPLOYMENT.md)
- [Project status](PROJECT_STATUS.md) · [Agent rules](AGENTS.md)

Security: only the Supabase URL and anon key are exposed to the browser. Gemini and service-role keys are Edge
Function secrets. Never commit `.env` files.
