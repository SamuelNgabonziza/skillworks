# SkillWorks — Acceptance Tests

Status key: ✅ automated (passing) · 👁 manually verified · ⏳ untested. Local = local Supabase stack; hosted = project
`pnppdridnghzakkmebzw` via `npm run smoke:hosted`.

| # | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| 1 | Customer registration and authentication | `e2e/auth.spec.ts`, `integration/auth-security.test.ts` | ✅ local |
| 2 | Artisan registration and authentication | same | ✅ local |
| 3 | Workshop capabilities and materials persist | `e2e/transaction.spec.ts` (created in UI, used after reload) | ✅ local |
| 4 | Customer can create and edit a request | `e2e/transaction.spec.ts`; edit guard in `integration/privileged-columns.test.ts` | ✅ local |
| 5 | Gemini processes a real request | `integration/edge-functions.test.ts` (live call); `smoke:hosted` | ✅ local + hosted |
| 6 | AI failure allows manual entry | `e2e/transaction.spec.ts` (503 fallback); `unit/extraction.test.ts` (malformed/invalid output) | ✅ |
| 7 | Matching excludes unsuitable resources | `unit/matching.test.ts` (material, category, grade, inventory, capacity, deadline, closed); `integration/edge-functions.test.ts` | ✅ |
| 8 | Artisans submit database-backed quotations | `integration/transaction.test.ts`, `e2e/transaction.spec.ts`, `smoke:hosted` | ✅ local + hosted |
| 9 | Customers compare and accept quotations | `e2e/transaction.spec.ts` (recommendation, savings, acceptance) | ✅ local |
| 10 | Artisans accept and fulfil orders | `integration/transaction.test.ts`, `e2e/transaction.spec.ts` | ✅ prior baseline; ⏳ reverify after migration |
| 11 | Customers confirm completed orders | same | ✅ prior baseline; ⏳ reverify after migration |
| 12 | Sustainability metrics from recorded transactions | `unit/outcomes.test.ts`; completion RPC integration + E2E (3 kg recovered, 75%) | ✅ unit; ⏳ database reverify after migration |
| 12a | Inventory use cannot exceed the order's reservation | `unit/material-usage.test.ts`; `integration/transaction.test.ts` (aggregated duplicate lines and over-reservation) | ✅ unit; ⏳ local DB verification unavailable (Docker/Podman absent); `20261210000100` reported applied hosted |
| 12b | Mixed units remain separate; no implicit conversions | `integration/transaction.test.ts` and `unit/outcomes.test.ts` | ✅ unit; ⏳ local DB verification unavailable; `20261210000100` reported applied hosted |
| 13 | Financial calculations correct | `unit/outcomes.test.ts`, `integration/transaction.test.ts` (240,000 / 280,000 / 40,000 / 12,000 / 228,000) | ✅ unit; ⏳ database reverify after migration |
| 14 | Data persists after refresh and sign-out | `e2e/auth.spec.ts` (session), `e2e/transaction.spec.ts` (impact after reload, both roles) | ✅ local |
| 15 | Unauthorised access blocked | RLS/RPC integration tests (outsiders, wrong role, phone privacy); E2E role guard; `smoke:hosted` privacy | ✅ local + hosted |
| 16 | Concurrent acceptance does not duplicate orders | `integration/transaction.test.ts` (parallel accept) | ✅ local |
| 17 | Invalid state transitions rejected | `integration/transaction.test.ts` | ✅ local |
| 18 | Key unit tests pass | `npm test` (43) | ✅ Refinement 02 |
| 19 | End-to-end transaction tests pass | `npm run test:e2e` (12: desktop + Pixel 7) | ✅ prior baseline; ⏳ rerun after refinement |
| 20 | Production build and type checking pass | `npm run typecheck`, `npm run build` (no chunk > 500 kB) | ✅ Refinement 02 |
| 21 | Mobile and desktop layouts tested | Playwright `desktop` and `mobile` (Pixel 7) projects run the full flow | ✅ (automated); 👁 visual review pending |
| 22 | Git commits and evidence available | branch `feat/skillworks-mvp`, [PR #1](https://github.com/SamuelNgabonziza/skillworks/pull/1) | ✅ |
| 23 | Furniture request extraction preserves dimensions/materials and repair-item uncertainty | `unit/extraction.test.ts` | ✅ unit |
| 24 | Furniture matching enforces workshop dimensions, required skills, compatible stock and provider-confirmed recovered-wood suitability | `unit/matching.test.ts` | ✅ unit |
| 25 | Repairs are not matched until the customer confirms the existing item is available | `unit/matching.test.ts`; `integration/transaction.test.ts` | ✅ unit; ⏳ local DB |
| 26 | Completed impact separates timber/upholstery type and unit and counts completed furniture repairs | `unit/outcomes.test.ts`; `integration/transaction.test.ts` | ✅ unit; ⏳ local DB |
| 27 | Material baselines compare only matching types/units; unit and cross-order totals with any unmatched type/order show no reduction | `integration/transaction.test.ts` (mixed-type baseline case); `unit/outcomes.test.ts` (partial comparable coverage) | ✅ unit; ⏳ local DB verification unavailable |

Not tested: real email delivery for sign-up confirmation (demo accounts are pre-confirmed); a deployed Vercel build
(deployment not yet approved); local database integration tests for the applied reservation migration or new furniture
migration (Docker/Podman are unavailable).
