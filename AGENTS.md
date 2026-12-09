# AGENTS.md — working rules for AI agents and contributors

Authoritative specification: `docs/DEVIN_INSTRUCTIONS.md` (master engineering instructions, verbatim).
Product, architecture and UI rules: `docs/PRODUCT_SPEC.md`, `docs/ARCHITECTURE.md`, `docs/UI_GUIDELINES.md`.
Status and milestone log: `PROJECT_STATUS.md` (update after each milestone).

## Stack (do not change without approval)
React 19 + TypeScript + Vite, Tailwind CSS v4, Supabase (Postgres, Auth, Storage, Edge Functions),
Gemini API (server-side only), Vitest, Playwright, Lucide icons, Vercel hosting.

## Commands
| Purpose | Command |
| --- | --- |
| Install | `npm ci` |
| Dev server | `npm run dev` (needs `.env.local`, see `.env.example`) |
| Type check | `npm run typecheck` |
| Lint | `npm run lint` |
| Unit tests | `npm test` |
| Local backend | `supabase start` then `supabase db reset` (applies `supabase/migrations`) |
| Integration tests (RLS, RPCs) | `npm run test:integration` (requires local stack) |
| E2E tests | `npm run test:e2e` (requires local stack + `.env.local`) |
| Production build | `npm run build` |

## Non-negotiable rules
- Never commit secrets. Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` may be exposed to the browser.
  `GEMINI_API_KEY` and service-role keys live only in Supabase Edge Function secrets.
- Migrations are additive and idempotent; never drop or rewrite existing project data.
- Every public table has RLS enabled and explicit grants. Critical writes (quotations, orders,
  transitions, material usage, impact) go through security-definer RPCs that validate ownership and state.
- Never fabricate AI output, users, prices, materials or environmental claims. Show missing evidence as unavailable.
- Impact metrics are counted only from customer-confirmed completed orders.
- Do not deploy to Vercel or merge to `main` without human approval.
