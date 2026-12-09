# SkillWorks — Project Status

Branch: `feat/skillworks-mvp` · PR: [#1](https://github.com/SamuelNgabonziza/skillworks/pull/1) (not merged; Vercel not deployed — both await owner approval).
Legend: ✅ automated test passed · 👁 manually verified · ⏳ not started · 🚧 in progress · ⛔ blocked.

## Milestones
| Milestone | Scope | Status |
| --- | --- | --- |
| A. Foundation | App scaffold, design system, schema + RLS + storage, auth with roles, test tooling | ✅ local + hosted |
| B. Core transaction | Workshop/capabilities/inventory, requests, quotations, atomic acceptance + reservation, order lifecycle, measured usage, completion + impact; all UI | ✅ local + hosted |
| C. AI + circular intelligence | Gemini `extract-requirements`, deterministic `match-request` engine, outcome calculations | ✅ local + hosted |
| D. Quality + deployment readiness | E2E full transaction (desktop + mobile), code splitting, Vercel config, demo accounts, docs | ✅ (deployment itself pending approval) |

## Latest verification (2026-12-10)
| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run lint` | ✅ clean |
| `npm test` (unit: matching, extraction, outcomes, formatting) | ✅ 26 passed |
| `npm run test:integration` (RLS, privacy, privileged columns, transaction RPCs, concurrency, Edge Functions incl. live Gemini, inventory guards, expired quotations, cancellation, repairs, re-matching) | ✅ 31 passed (+2 live-Gemini tests skipped in the last targeted run; passed earlier) |
| `npm run test:e2e` (auth, full circular transaction, AI-failure fallback, role guard × desktop + Pixel 7) | ✅ 12 passed |
| `npm run build` | ✅ largest chunk 258 kB (react), 219 kB (supabase), app 41 kB + lazy routes |
| `npm run smoke:hosted` against `pnppdridnghzakkmebzw` | ✅ sign-in, live Gemini (`gemini-3.5-flash`), confirm, matching (2 eligible routes), quotation, names-only privacy |
| `npm run verify:live` against `pnppdridnghzakkmebzw` (isolated temporary accounts + demo-flagged workshop, removed afterwards) | ✅ full transaction to completion: matching 2 eligible routes, UGX 240,000 vs 280,000 quotes, atomic reservation 3 kg recovered + 1 kg new, measured usage, completion → savings UGX 40,000, commission UGX 12,000, artisan proceeds UGX 228,000, 75% less new material (1 kg vs 4 kg baseline), inventory 3→0 kg recovered / 20→19 kg new |

## Delivered
- **Migrations** (`supabase/migrations`, all applied locally and to the hosted project):
  `…0100` schema · `…0200` auth/RLS/storage · `…0300` review hardening · `…0400` names-only profile privacy ·
  `…0500` transaction RPCs (`confirm_request`, `submit_quotation`, `accept_quotation` with row lock + atomic reservation,
  order transitions, `record_material_usage`, `confirm_order_completion` → `impact_records`) ·
  `…0600` explicit `service_role` grants (hosted projects no longer grant them by default; Edge Functions needed them) ·
  `…0700–0730` review fixes: quoted/reserved stock cannot be deleted or re-identified, accepted orders cancellable before
  work starts, material-free repairs can be marked ready, editing an open request discards stale matches ·
  `…0740–0750` expired quotations stop locking stock; repairs that reserved stock must record usage.
- **Edge Functions**: `extract-requirements` (Gemini, server-only key, Zod-validated output, untrusted-input prompt,
  rate limit 20/h counted atomically per attempt, manual fallback) and `match-request` (hard constraints + 0.35/0.35/0.20/0.10 ranking, explicit neutral
  scores for missing data, persisted explanations and exclusions).
- **UI**: customer request creation (private photo, AI or manual), requirement confirmation, preliminary matches,
  quotation comparison/recommendation/acceptance; artisan workshop, capabilities, inventory, incoming matches, quotations;
  shared order page with lifecycle, measured usage, completion and impact panel; dashboards with per-unit totals.
- **Demo**: `npm run seed:demo` created confirmed hosted accounts `demo.customer@skillworks.example` and
  `demo.artisan@skillworks.example` plus “Nakawa Circular Stitch (demo)” (3 kg recovered + 20 kg new canvas). Passwords
  were generated randomly and shared privately with the owner; they are not in the repository.
- **Deployment prep**: `vercel.json`, `docs/DEPLOYMENT.md`, `docs/DEMO_SCRIPT.md`.

## Decisions
- Email confirmation stays on; demo accounts are pre-confirmed by the service role.
- Counterparties see names only (`get_display_names`); phone numbers are owner/admin only.
- Gemini model `gemini-3.5-flash` (`gemini-2.5-flash` is unavailable to new API users); configurable via `GEMINI_MODEL`.
- Impact is computed only at completion from measured usage; no baseline → no reduction claimed; no carbon claims.

## Pending / needs approval
- Vercel deployment, then add its URL to Supabase Auth site URL/redirects (steps in `docs/DEPLOYMENT.md`).
- Merge of PR #1 into `main`.
- Decision needed: if an artisan records more inventory use than was reserved, should that be capped at the reservation
  or reserve the extra stock? (Currently allowed; completion fails only if another order takes the extra stock first.)
- Not tested: real confirmation-email delivery.

## Remaining limitations
- Impact for an order that mixes units (e.g. kg + pieces) is reported for one comparison unit only; all measured use is kept in `material_usage`.
- Usage recorded above the reserved quantity is not reserved (see decision above).
- No payments, messaging or admin UI (out of MVP scope).

## Deployment readiness
Ready for Vercel once approved: production build passes, `vercel.json` is in place, the hosted Supabase project has all
migrations (`…0100`–`…0750`) and both Edge Functions deployed, and the complete transaction is verified live.
Remaining steps: create the Vercel project with `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`, then add the Vercel URL to
Supabase Auth site URL and redirect allow-list (`docs/DEPLOYMENT.md`). Run `npm run seed:demo` before a live demo.
