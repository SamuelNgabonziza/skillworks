# SkillWorks — Project Status

Branch: `feat/skillworks-mvp`. Legend: ✅ automated test passed · 👁 manually verified · ⏳ not started · 🚧 in progress · ⛔ blocked.

## Implementation plan
| Milestone | Scope | Status |
| --- | --- | --- |
| A. Foundation | Vite/React/TS/Tailwind app, design system, schema + RLS + storage migrations, Supabase Auth with roles, test tooling | ✅ local (remote apply pending credentials) |
| B. Core transaction | Workshop profile, capabilities, inventory; requests; quotations + materials; accept-quotation / order transition RPCs; order fulfilment UI | ⏳ |
| C. AI + circular intelligence | `extract-requirements` (Gemini) and `match-request` edge functions, deterministic ranking engine, impact calculations, demo dataset | ⏳ |
| D. Quality | Full unit/integration/E2E suite, responsive review, Vercel config, final report + PR | ⏳ |

## Milestone A — Foundation (2026-12-09)
Delivered:
- App scaffold: React 19, TypeScript, Vite 8, Tailwind v4, React Router 7, supabase-js 2, Lucide, zod.
- Design system (`src/components/ui.tsx`), responsive shell (desktop sidebar / mobile menu, offline banner), landing page,
  registration (customer/artisan) and sign-in, role-guarded routes.
- Migrations: `20261209000100_foundation_schema.sql` (all 12 entities + settings + AI log, constraints, indexes),
  `20261209000200_auth_security.sql` (sign-up profile trigger, privilege guard, helpers, RLS, grants, private storage bucket).

Verification (local Supabase stack via Docker):
- ✅ `npm run typecheck`, `npm run lint`, `npm run build`.
- ✅ Unit: 4 tests (`tests/unit`).
- ✅ Integration: 10 tests — profile creation for both roles, admin self-assignment blocked, role change blocked,
  sign-out/sign-in persistence, anonymous reads blocked, profile/inventory/request isolation, workshop ownership.
- ✅ E2E (Playwright, desktop + Pixel 7): landing, register → refresh → sign out → sign in for both roles (6 tests).

Blockers / pending:
- Remote Supabase project `pnppdridnghzakkmebzw` not yet linked: awaiting session secrets
  `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `GEMINI_API_KEY`.
- Bundle-size warning (>500 kB) — route-level code splitting planned in Milestone D.
