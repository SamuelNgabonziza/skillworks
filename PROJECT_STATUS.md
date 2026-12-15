# SkillWorks — Project Status

Production: `main` at `e2dc286` (PRs #6–#15, 2026-12-15) · https://skillworksfortisa.vercel.app/
Legend: ✅ automated test passed · 👁 manually verified · ⏳ not started · 🚧 in progress · ⛔ blocked.

## Milestones
| Milestone | Scope | Status |
| --- | --- | --- |
| A. Foundation | App scaffold, design system, schema + RLS + storage, auth with roles, test tooling | ✅ local + hosted |
| B. Core transaction | Workshop/capabilities/inventory, requests, quotations, atomic acceptance + reservation, order lifecycle, measured usage, completion + impact; all UI | ✅ local + hosted |
| C. AI + circular intelligence | Gemini `extract-requirements`, deterministic `match-request` engine, outcome calculations | ✅ local + hosted |
| D. Quality + deployment readiness | E2E full transaction (desktop + mobile), code splitting, Vercel config, demo accounts, docs | ✅ (deployment itself pending approval) |
| E. Refinement 03A | Global Nunito design system, Service Provider terminology, brand mark and responsive landing page | ✅ local; deployment pending approval |
| E.1 Refinement 03A.1 | Compact homepage, category entry points, safe furniture isolation and Vercel release preparation | ✅ release candidate; deployment pending |
| F. Refinement 03B.1 + consolidated handover | Customer dashboard, request review, quotation comparison and transaction interaction refinement | ✅ implemented locally; checks and owner handover documented below |
| G. Final engineering verification | Local DB + furniture verification, defect fixes, bag + furniture browser E2E, Gemini/Vercel review | ✅ local; hosted changes await owner approval |
| H. Final visual enhancement | Brighter natural palette, reusable UI styling, refreshed landing and consistent customer/provider shell | ✅ verified 2026-12-13 (see Release verification below); merged via reviewed PR #6 |
| I. Reference texture refinement | Layered organic horizon, richer supported-category accents, detailed leaf decoration and forest-green hero action | ✅ merged via PR #13 and deployed |
| J. Compact landing hero | Reduce header-to-hero whitespace, raise the textured horizon behind the workshop image and surface category cards sooner | ✅ implemented and verified locally on `feature/compact-hero-layout` |

## Reference texture follow-up (2026-12-14)
- Refined the existing landing page with a layered green/terracotta horizon and subtle timber grain, more detailed leaf
  accents, a hand-drawn headline stroke, a forest-green primary action, and differentiated overlays for existing
  category photography.
- Kept the five current categories, their existing routes, the furniture feature gate, licensed workshop photos,
  sustainability wording and all business logic unchanged. The landscape and leaf art are decorative, not impact claims.
- Verification: 63 unit tests, typecheck, lint, production build with furniture enabled, and desktop/mobile landing E2E
  passed. Local visual checks at 390, 1280, 1360 and 1440px found no horizontal overflow; all five categories and
  local images rendered, Nunito loaded, and the leaf decoration stays clear of the main heading.
- Merged via PR #13 (merge commit `23f59ec`) and deployed to the official production site.

## Compact hero follow-up (2026-12-14)
- Reduces top/bottom hero padding so the main content starts closer to navigation and the supported-category section
  enters the first viewport sooner. The layered horizon is taller and rises behind the workshop photo.
- Responsive layout verified at 1440×900 and 390×900: no horizontal overflow; the category heading is visible at both
  viewport sizes, with the horizon overlapping the photo by 35px on desktop and 30px on mobile.
- Existing categories, routes, furniture gating, images and business logic remain unchanged.
- Verification: 63 unit tests, lint, typecheck, production build with furniture enabled, and desktop/mobile landing E2E
  passed. The updated layout was also visually inspected at desktop and mobile sizes.
- Pushed to `feature/compact-hero-layout` as `db9f42e`; production remains unchanged. A PR has not been opened because
  the available GitHub browser session is signed out.

## Auth email: Gmail SMTP and branded templates (2026-12-15, owner-approved)
- Hosted Auth now sends through the owner's dedicated Gmail account (`smtp.gmail.com:465`, sender `SkillWorks`).
  The app password is stored only in Supabase and Devin secrets. Emails-per-hour limit raised from 2 to 20
  (under Gmail's ~500/day). Email confirmation stays off; `site_url` and redirect allow-list unchanged.
- PR #15 templates applied to hosted Auth: recovery, confirmation, magic link, email change, invite.
- Live password recovery on https://skillworksfortisa.vercel.app with temporary accounts ✅ 14/14 checks:
  Customer (desktop) and Service Provider (Pixel 7) each received the email in the Gmail inbox within 4 s, from
  “SkillWorks”, subject “Reset your SkillWorks password”. The link goes through hosted Auth (`type=recovery`) to
  `/reset-password`; the new password saved, the old one was rejected, the new one signed in, and reusing the link
  returned `otp_expired`.
- Link expiry is 3600 s, matching “expires in 1 hour”. A link opened after 61 minutes was refused (`otp_expired`).
- The delivered email renders correctly at 1200px and 375px widths.
- Temporary accounts removed; production counts and quotation/order/material fingerprints unchanged.
- Maintenance without Devin: `docs/DEPLOYMENT.md` → “Auth email (SMTP and templates)”.

## Production hardening release (2026-12-13, owner-approved)
- Merged: #8 password show/hide (`5fa0c18`), #9 automatic re-matching (`e32e092`), #10 Gemini time budget and
  fallback (`eb12b16`), #11 live self-registration E2E (`38edc07`). Vercel production build of `38edc07` succeeded.
- Hosted Edge Functions deployed: `rematch-workshop` v2 (new), `match-request` v7, `extract-requirements` v9.
  `GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite` set after checking it with the existing API key (3 sample requests,
  correct category, quantity, budget, deadline, dimensions and material preference). It also returned occasional 503,
  429 and one 15 s timeout, so manual entry remains the safety net.
- Combined branch before merge: unit ✅ 63, integration ✅ 45 (live Gemini), E2E ✅ 16, typecheck/lint/build ✅.
- Production after deploy: live Playwright ✅ 16/16. That covered registration, sign-out and sign-in for both roles,
  the password toggle, bag and furniture transactions to verified impact (desktop + Pixel 7), live Gemini extraction
  and the AI-failure fallback. `verify-live-transaction` ✅ 19 steps. A hosted re-matching check ✅ 10 steps:
  a late workshop sees an existing open request, a rerun adds no duplicates, no real request was touched, pausing
  withdraws eligibility and anonymous calls get 401. All temporary accounts were removed; production counts and
  quotation/order/material fingerprints were identical before and after.
- Demo accounts kept; their passwords were rotated to random values that were never stored, and their sessions were
  revoked. No demo credentials are in the repository.
- Gemini: some models accept a call and never answer. Each attempt is now capped at 15 s and all attempts at 30 s.
  A hang moves to the fallback model, and the customer otherwise sees "temporarily unavailable" with manual entry.
- Security advisors: all public tables have RLS. Expected warnings remain for security-definer RPCs. One platform
  event-trigger function, `rls_auto_enable`, is not from this repo. Leaked-password protection requires a paid plan.
- Email: Gmail SMTP connected on 2026-12-15 (see Auth email below).

## PR #6 release verification (2026-12-13)
- Code review: the 21 changed files are presentation-only (palette, shared primitives, layout classes, decorative
  `BrandLeaves`); no query, RPC, route, auth, Gemini, matching, impact or furniture-gate logic changed. New colour pairs
  meet WCAG AA for text (white on action 4.7:1, slate-500 on cream 4.7:1, forest on mint 8.6:1).
- Local stack: `npm test` ✅ 56; typecheck/lint/build ✅; `supabase db reset` + `npm run test:integration` ✅ 40/41
  (the live-Gemini extraction test timed out on Gemini 503s from this machine; the hosted function passed below);
  `npm run test:e2e` ✅ 14 passed, 2 live-Gemini skipped (desktop, Pixel 7, furniture desktop + mobile).
- Password recovery (local stack + Mailpit): Customer (Pixel 7) and Service Provider (desktop + Pixel 7) registered,
  requested a reset, followed the emailed link to `/reset-password`, set a new password; the old password was
  rejected and the new one signed in.
- Hosted backend with a production build of this branch (furniture on), temporary admin-confirmed accounts: 12/12
  Playwright tests passed — bag transaction to verified impact (desktop + Pixel 7), furniture reclaimed-timber
  transaction (desktop + Pixel 7), live Gemini extraction (desktop + Pixel 7), AI-failure fallback, role guard.
  The 14 temporary accounts were removed with `scripts/cleanup-live-e2e.ts`; production counts were unchanged
  (6 users, 5 requests, 2 workshops, 1 order, 1 impact record, 0 reserved stock).
- Email confirmation is intentionally off on hosted Auth (owner decision), so new accounts sign in immediately.
  No custom SMTP is configured, so hosted password-reset emails reach only Supabase team addresses (about 2/hour);
  connecting an owner-provided SMTP sender makes recovery work for all users. Also: the landscape mobile menu now
  scrolls so Sign out stays reachable (review finding, verified at 740×320 for both roles).
- Matching: open requests reach only workshops with an eligible match. The hidden clothing-repair request has no
  workshop offering `clothing/repair` (configuration, not an engine defect). Matching runs when a request is
  confirmed or reopened, and (since #9) whenever a provider saves its workshop, skills or stock.

## Final visual enhancement (2026-12-11)
- Started from the current `main` commit on a separate local branch; no production branch, domain, deployment, backend,
  authentication, AI integration, database or sustainability calculation was changed.
- Updated the shared palette and reusable UI primitives with brighter forest/leaf greens, warm orange actions, cream
  surfaces, restrained organic gradients, leaf decoration and softer card/input treatment. Customer and Service
  Provider screens inherit the shared styling.
- Refreshed the public landing page with responsive local East African workshop photography, photo-led cards for the
  existing supported categories, clearer actions, a compact three-step explanation and evidence-conscious impact copy.
  Furniture remains subject to its existing feature gate.
- Verification: `npm test` ✅ 56 tests / 10 files; `npm run typecheck` ✅; `npm run lint` ✅; production
  `npm run build` ✅ with furniture enabled and the existing production URL configured; `git diff --check` ✅.
- Local desktop/mobile browser review ✅: no horizontal overflow at 1440px or 390px, Nunito loaded, five existing
  categories rendered, furniture remained gated by its existing setting, and the mobile menu opened. All local photos
  loaded. Authenticated customer/provider transactions were not exercised during this visual pass.
- The visual changes are committed and pushed as `e5bf9fd` on `feature/final-ui-enhancement`; PR #6 is open. No merge or
  production deployment has occurred.

## All-screen visual extension (2026-12-11)
- Extends the approved visual system across authentication, customer request creation/review/matching/quotations,
  Service Provider dashboards/workshop/inventory/incoming requests/quotations, order tracking/material recording,
  impact reports, dialogs, status badges and alerts. Existing routes, transaction behavior, data rules and feature
  gates remain unchanged.
- No standalone settings or notifications route exists in the current app; their existing account controls, status
  badges and notification alerts inherit the shared styling. No new functionality was introduced.
- Verification: `npm test` ✅ 56 tests / 10 files; `npm run typecheck` ✅; `npm run lint` ✅; production
  `npm run build` ✅; `git diff --check` ✅. Targeted Playwright landing-page checks passed on desktop and mobile.
- Public and authentication routes were manually reviewed at desktop and mobile sizes; Nunito loaded and no horizontal
  overflow was observed. PR #6's Vercel Preview deployment reports Ready, but Vercel SSO prevented preview inspection.
  Approved demo-account credentials were unavailable in the configured environment, so authenticated customer/provider
  flows and integration tests remain unverified. No production records were changed.
- GitHub Actions has no configured workflows; the Vercel Preview check passed, and local unit/type/lint/build checks
  passed. The release is intentionally held before merge until preview access and approved-account validation are
  available. Production has not been changed.

## Production release — backend (2026-12-11, owner-approved)
1. **Backup:** full roles/schema/data dump of `pnppdridnghzakkmebzw` taken before any change and kept outside the
   repository. Row counts in the dump match the live tables. It restores into a local database, where both furniture
   migrations then applied cleanly to the copy of production data.
2. **Migrations:** `20261210000200_furniture_support.sql` and `20261211000100_furniture_structural_quotes.sql`
   applied. Local and remote histories match through `20261211000100`. Existing data was preserved (2 users, 1 request,
   1 order, 1 impact record, 2 materials); the existing bag request and impact record were backfilled with category
   and material breakdown.
3. **Edge Functions:** `extract-requirements` v7 and `match-request` v5 deployed (JWT verification on). Gemini secrets
   unchanged.
4. **Live verification:**
   - `npm run verify:live` (bag transaction, temporary accounts): all 19 steps passed and were cleaned up.
   - The furniture browser test ran against the hosted backend with a production build and the flag on, on desktop
     and Pixel 7. Both passed, and the temporary accounts were removed (`scripts/cleanup-live-e2e.ts`).

## Final engineering verification — Devin (2026-12-11)
All checks ran against an isolated local Supabase stack (`supabase db reset` with every migration, including
`20261210000200` and the new `20261211000100`). No hosted database, Edge Function, Vercel or Auth setting was changed.

| Check | Result |
| --- | --- |
| `npm test` (unit) | ✅ 54 passed |
| `npm run test:integration` (RLS, privacy, transaction RPCs, concurrency, reserved-usage cap, mixed units, repairs, expiry, furniture, live Gemini via local Edge Function) | ✅ 41 passed |
| `npm run test:e2e` bag transaction, auth, AI-failure fallback, role guard × desktop + Pixel 7 | ✅ 12 passed |
| Furniture E2E (`--project=furniture` desktop + `--project=furniture-mobile` Pixel 7, flag on) | ✅ 2 passed |
| Live Gemini browser E2E (`E2E_LIVE_GEMINI=1`, desktop) | ✅ 1 passed |
| `npm run typecheck`, `npm run lint` | ✅ clean |
| `npm run build` (`VITE_FURNITURE_FEATURE_ENABLED=false`, `PUBLIC_SITE_URL=https://skillworksfortisa.vercel.app`) | ✅ canonical, robots and sitemap generated |

Browser journeys verified end to end:
- **Bag:** request → AI extraction (live Gemini) or manual entry → review/confirm → matching → two quotations →
  acceptance with reservation → provider accept/start → measured usage → ready → customer completion → impact
  (UGX 40,000 saved, UGX 12,000 commission estimate, UGX 228,000 provider proceeds, 3 kg recovered, 75% less new kg).
- **Furniture (flag on):** timber workshop with dimension limits and Carpentry skill, provider-confirmed structural
  reclaimed timber → 180 × 90 × 75 cm dining table request → match → quotation (20 kg baseline) → acceptance reserves
  20 kg → UI blocks 21 kg (“exceeds the 20 kg reserved”) → 18 kg recorded → completion → impact 18 kg recovered,
  UGX 45,000 commission estimate; stock 30 → 12 kg.

Defects found and fixed:
- `20261210000200` failed on a clean database (`unit_totals` CTE referenced `order_id` without selecting it). Fixed
  before any hosted application.
- Recovered wood not marked structurally suitable could be quoted for furniture directly through `submit_quotation`.
  New migration `20261211000100_furniture_structural_quotes.sql` adds a trigger that enforces the matching rule.
- After the furniture migration, bag/textile repairs could not be confirmed or matched while furniture is hidden (the
  UI omits the new item-availability field). The confirmation requirement now applies to furniture repairs only, in
  the migration, matching engine, extraction and UI; existing bag/textile repair behaviour is unchanged.
- Confirmation dialogs stayed open after publishing a request and hid errors behind the modal; all dialogs now close
  when the action finishes.
- The provider could not save material use on first entry (prefilled reserved quantities counted as “unchanged”).
- Customer impact copy read “3 kg recovered kg”.

Gemini: the deployed `extract-requirements` (v6) already contains the 503 retry/backoff and fallback-model logic, and
`GEMINI_MODEL`/`GEMINI_FALLBACK_MODEL` secrets exist. No Gemini deployment is required for retries. The deployed
functions do not contain furniture-aware extraction/matching; deploy both functions only with the furniture migration.

## Baseline verification before Refinement Phase 1 (2026-12-10)
| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run lint` | ✅ clean |
| `npm test` (unit: matching, extraction, outcomes, formatting) | ✅ 26 passed |
| `npm run test:integration` (RLS, privacy, privileged columns, transaction RPCs, concurrency, Edge Functions incl. live Gemini, inventory guards, expired quotations, cancellation, repairs, re-matching) | ✅ 31 passed (+2 live-Gemini tests skipped in the last targeted run; passed earlier) |
| `npm run test:e2e` (auth, full circular transaction, AI-failure fallback, role guard × desktop + Pixel 7) | ✅ 12 passed |
| `npm run build` | ✅ largest chunk 258 kB (react), 219 kB (supabase), app 41 kB + lazy routes |
| `npm run smoke:hosted` against `pnppdridnghzakkmebzw` | ✅ sign-in, live Gemini (`gemini-3.5-flash`), confirm, matching (2 eligible routes), quotation, names-only privacy |
| `npm run verify:live` against `pnppdridnghzakkmebzw` (isolated temporary accounts + demo-flagged workshop, removed afterwards) | ✅ full transaction to completion: matching 2 eligible routes, UGX 240,000 vs 280,000 quotes, atomic reservation 3 kg recovered + 1 kg new, measured usage, completion → savings UGX 40,000, commission UGX 12,000, artisan proceeds UGX 228,000, 75% less new material (1 kg vs 4 kg baseline), inventory 3→0 kg recovered / 20→19 kg new |

## Local connectivity verification (2026-12-10)
- The local `.env.local` used the example Supabase URL (`your-project-ref.supabase.co`), which failed DNS resolution, and the example anon-key placeholder. This explains the reported authentication `NetworkError`.
- Updated only the local URL to `https://pnppdridnghzakkmebzw.supabase.co`; the anon key remains a placeholder because its real value is not available here. The intended host resolved and responded to an unauthenticated Auth health request (HTTP 401); this verifies network reachability, not authentication.
- Vite was not running at the initial browser check. After starting it, `/signin` showed “Backend not configured” and the sign-in action was disabled while the placeholder key remains.
- Added placeholder-aware configuration detection and disabled auth submissions until both public settings are configured. Focused config tests, typecheck and lint pass. No cloud settings, database, migrations or demo records were changed.
- To finish local sign-in, replace the anon-key placeholder in the ignored `.env.local` with the project anon/publishable key from Supabase Dashboard → project `pnppdridnghzakkmebzw` → Project Settings → API Keys. Never use a `service_role` or secret key in this frontend file; restart Vite after editing.

## AI extraction failure investigation (2026-12-10)
- The customer page calls `supabase.functions.invoke('extract-requirements', { body: { request_id } })`. Supabase JS adds the signed-in user's `Authorization: Bearer` token; the Edge Function validates it and checks request ownership. The user's report that sign-in and request creation work is consistent with this flow.
- Current local browser config points at the intended hosted project and contains a non-placeholder anon key (value not read or printed). The local `supabase/functions/.env` is absent, but it is not used by the browser's hosted-function invocation.
- Hosted logs confirm `extract-requirements` returned HTTP 502 at `2026-12-10 01:31:22` and `01:37:38 +03:00`. The earlier invocation explicitly logged `Gemini error 503`, confirming an upstream Gemini 503 for that attempt; the second event's internal cause was not provided. A separate unauthenticated probe returned the expected HTTP 401 `Sign in required`.
- Google documents the primary `gemini-3.5-flash-lite` and fallback `gemini-3.6-flash` as stable, with image input and structured-output support; standard input/output is free on the Gemini API Free Tier ([primary](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite), [fallback](https://ai.google.dev/gemini-api/docs/models/gemini-3.6-flash)). Project tier and quotas vary, and free-tier prompts may be used to improve Google's products. Verify the project's current tier, limits and terms in AI Studio before deployment; model selection does not change billing configuration.
- Implemented bounded 503-only retries (initial request plus two exponential-backoff retries per model), then a configurable fallback (`GEMINI_FALLBACK_MODEL`, default `gemini-3.6-flash`). The function records the model that actually succeeded, preserves auth, hourly attempt limits, request ownership, image handling and schema validation, and returns generic manual-entry-safe errors.
- Deployment instructions are in `docs/DEPLOYMENT.md`. Nothing has been deployed and no live secrets/settings or database state were changed. The owner must update `GEMINI_MODEL`/`GEMINI_FALLBACK_MODEL` and deploy the Edge Function after approval.
- Validation: focused retry tests and extraction schema tests pass; typecheck and lint pass. No live Gemini calls were made.

## Refinement Phase 1 — sustainability integrity (2026-12-10)
- Prepared `20261210000100_reserved_usage_and_unit_totals.sql`. The `record_material_usage` RPC aggregates repeated
  lines per inventory material and rejects any total above that order's reservation. It retains order ownership,
  accepted/in-progress state checks, positive-quantity validation, and replacement semantics for repeat submissions.
- The same migration adds `impact_records.material_totals`, backfills historical records without unit conversion,
  and updates completion reporting to calculate baseline reductions only when baseline and usage units match.
- Order UI restricts inventory selection to materials reserved for that order and shows a clear over-limit error;
  unreserved, externally purchased materials can still be entered separately. Usage and lifecycle controls have
  synchronous duplicate-submit guards, and quotation submission has its own in-flight guard. Repeated usage saves
  replace the order's usage rows; database row locks, route replacement rules, state validation, and unique
  constraints protect quotations, order transitions, and completion against duplicate effects.
- Dashboards and the impact panel show kilograms, metres, pieces, etc. in separate unit groups. Demo outcomes are
  labeled illustrative and separated from non-demo customer-confirmed data; customer confirmation is not described
  as independent verification. Money is labeled as estimates, with explicit notices that payments and commissions
  are not processed.
- Updated the demo and acceptance documentation. Deployment instructions for applying the migration locally and,
  only after owner approval, to the hosted project are in `docs/DEPLOYMENT.md`.
- The owner reports this migration is applied to the hosted project and local/remote migration histories match.
  No hosted database changes were made by this work. Local functional verification remains unavailable because
  Docker and Podman are absent; unit-level reservation and mixed-unit tests are the available isolated checks.
- Phase 1 baseline checks before this milestone: `npm test` ✅ 37 passed; typecheck, lint and `git diff --check` ✅.
  Reservation-boundary and mixed-unit database integration cases still need a local Supabase stack to execute.

## Refinement 02 — furniture and natural resource conservation (2026-12-10)
- Added the extensible category registry entry `furniture` while preserving bags, clothing, accessories and home
  textiles. The shared request, matching, quotation, order and impact workflow remains unchanged.
- Furniture requirements support furniture type, quantity, dimensions, materials, budget, deadline, use, damage/
  special requirements and required skills. Gemini structured extraction and image support are retained; its model
  defaults, API key, retry/fallback behavior, authentication and rate limit are unchanged. Manual entry remains.
- Repair matching now requires customer confirmation that an existing item is available. Furniture matches require
  explicit length × width × height dimensions with units, provider-declared maximum dimensions and requested skills.
  Recovered wood is eligible for structural use only after provider confirmation of suitability. Insufficient stock,
  incompatible stock, unknown dimensions and unsupported mixed material-family allocations are excluded.
- Existing 35/35/20/10 matching weights remain. No physical material units are converted. Completed impacts now
  retain product category and per-material-type new/recovered quantities by unit; completed furniture repairs are
  counted from completion records only. Baselines require matching material type and unit. Unit-level and cross-order
  aggregate reductions are withheld when any included type/order is not comparable.
- Prepared additive migration `20261210000200_furniture_support.sql`, including historical impact backfill where
  source records exist. It has not been applied locally or remotely. No demo records, hosted database, deployment,
  secrets or Gemini settings were changed.
- Added an illustrative automated furniture fixture (20 kg new-timber baseline vs. 15 kg reclaimed + 5 kg new;
  75% comparable reduction). It is explicitly test-only, not a carpentry estimate or real-world achievement; bag demo
  records are unchanged.
- Reviewed all supplied design references. Recorded the approved future redesign requirements in `docs/UI_GUIDELINES.md`;
  the redesign itself has not started.
- Product direction reaffirmed: furniture restoration, extended furniture life and reclaimed timber are the primary
  environmental focus; bags, textiles and other supported categories remain intact. Environmental claims must rely
  on recorded material quantities/provenance, comparable same-type/unit baselines or completed repair records.
  No tree-saving statistics or inferred forest outcomes. All seven supplied images were reviewed as inspiration only;
  no UI redesign or production-image adoption began.
- Local database verification of the already-hosted Phase 1 migration and the new furniture migration is blocked:
  Supabase CLI is available through `npx`, but Docker/Podman and a local Supabase database are not. No remote tests
  or changes were performed. See `docs/DEPLOYMENT.md` for owner-approved migration/function deployment commands.
- Final validation: `npm test` ✅ 43 passed; `npm run typecheck` ✅; `npm run lint` ✅;
  `npm run build` ✅ (largest chunk 258 kB); `git diff --check` ✅. `npx supabase status` confirms the project is
  linked but local database inspection is blocked because Docker and Podman are unavailable. Database integration
  tests were not run; no hosted database tests or changes were performed.

## Refinement 03A — global design system and landing page (2026-12-10)
- Added locally bundled Nunito Variable using the Latin and Latin Extended WOFF2 subsets. The package's SIL OFL 1.1
  license is included at `public/fonts/Nunito-OFL.txt`; the production build emits only those two font subsets.
- Replaced the global theme with the approved forest, leaf, sage, timber and warm-cream palette; refined shared button,
  card and input styling, strengthened muted text/placeholder contrast, and added a custom circular-leaf SkillWorks mark.
- Replaced visible “Artisan” wording with “Service Provider” while retaining the internal `artisan` role value,
  routes, API contracts and database fields.
- Rebuilt only the public landing page: responsive natural-product photography, furniture restoration and reclaimed
  timber as the lead focus, existing bags/textiles/other categories, Make/Repair entry points, concise process and
  evidence-based sustainability copy, Service Provider entry, and sign-in/registration links. The page explicitly
  states furniture support is being prepared for rollout; it does not present that backend as production-ready.
- Added local optimized Unsplash WebP imagery (`public/images/table-interior.webp`,
  `public/images/furniture-chair.webp`). The image IDs and license are documented in `docs/UI_GUIDELINES.md`.
  These are illustrative stock photos, not SkillWorks inventory or impact evidence.
- Internal dashboard layouts, quotation and order screens were not redesigned. No business logic, database, hosted
  infrastructure, Gemini configuration or deployment settings were changed.
- Browser verification: landing page HTTP 200; Nunito loaded; all photos loaded after page traversal; no horizontal
  overflow at 1440×1100 and 390×844; mobile menu opens by keyboard; primary actions are 48 px tall; no fresh console
  or page errors. Desktop and mobile viewport screenshots were captured during review.
- Validation: `npm test` ✅ 43 passed (7 files); `npm run typecheck` ✅; `npm run lint` ✅; `npm run build` ✅;
  `git diff --check` ✅. No hosted deployment was performed.

## Refinement 03A.1 — compact homepage and early release preparation (2026-12-10)
- Read the current project instructions and documentation; inspected all 11 images in `docs/design-references/`.
- Reworked only the public landing page: exact headline “Give things a longer life.”, shorter hero and section spacing,
  category cards immediately after the hero, visible customer and Service Provider actions, and a concise three-step
  explanation. The furniture card is marked as in preparation; bags, clothing, accessories and home textiles link to
  the existing request flow. Repair and production links carry their request type and selected category through
  sign-in/registration using same-origin `/app` return-path validation.
- Replaced the generic interior hero image with locally optimized, licensed Unsplash WebP photos for a furniture
  workshop, table, woven bag and sewing. The page labels them as illustrative; no photo is presented as a SkillWorks
  listing or completed outcome. Source pages and license are recorded in `docs/UI_GUIDELINES.md`.
- Added default-off `VITE_FURNITURE_FEATURE_ENABLED`. Until the pending migration and updated Edge Functions are
  verified and deployed, the customer/provider forms hide furniture features, omit migration-only request/workshop/
  material writes, and block furniture requests from being saved. Existing repair requests continue without requiring
  the migration's new item-confirmation column. The migration and Edge Functions remain unchanged and undeployed.
- Added a direct SPA rewrite allow-list for `/app`, `/signin` and `/register`; public assets and owner-provided
  Search Console HTML files are not caught by a catch-all. Authenticated and auth pages receive noindex headers and
  route-aware client metadata; the auth guard remains. `robots.txt` allows crawling so noindex headers can be read.
- Updated title, description, Open Graph/Twitter metadata and favicon. Canonical and `sitemap.xml` generation are
  conditional on a validated, explicitly configured HTTPS `PUBLIC_SITE_URL`; no Vercel domain or verification token
  was assumed. The generated sitemap contains only the public homepage.
- Updated `docs/DEPLOYMENT.md` with the release boundary, production environment variables, approved GitHub/Vercel
  sequence, Supabase Auth URL follow-up and static verification-file instructions. During Refinement 03A.1 itself,
  no commit, push, merge, Vercel deploy, hosted database change, migration or Edge Function deployment was performed.
- Targeted unit suite: ✅ 52 passed across 8 files, including feature-gate payload compatibility, safe post-auth
  navigation, public sitemap generation and Vercel rewrite/noindex configuration. Typecheck and lint: ✅.
- `npm test`: ✅ 52 passed across 8 files; `npm run typecheck`: ✅; `npm run lint`: ✅; `npm run build`: ✅ with
  `VITE_FURNITURE_FEATURE_ENABLED=false` and `PUBLIC_SITE_URL` unset; `git diff --check`: ✅.
- The production preview was checked at 1440×900 and 390×844: no horizontal overflow, all displayed images loaded,
  four active category links were present, and the mobile menu opened. A direct unauthenticated `/app` visit redirected
  to `/signin?next=%2Fapp`; the sign-in form rendered without exposing private data. Sign-in and registration apply
  `noindex, nofollow`; the homepage has no noindex or canonical tag. Desktop and mobile screenshots were captured.
  The build contains `robots.txt`, favicon, local photos and Nunito fonts; with no confirmed site URL, it correctly
  emits no canonical URL or sitemap.
- Google verification-file behavior was confirmed from the narrow Vercel rewrite rules, but no real verification token
  or deployment was available to test. No push, merge, Vercel deployment, migration or hosted-setting change occurred.

## Refinement 03B.1 + consolidated UI handover (feature branch)
- Based `feat/refinement-03b-customer-journey` on the latest `main` commit `c8771e1`. No existing main/Devin work was reset or overwritten. The branch is preserved for remote review; it was not merged or deployed.
- Added a customer home screen with Make/Repair actions, supported category links, database-backed customer request/order/quotation activity, per-customer RLS-filtered impact, separate demonstration data, and a disabled furniture tile while the feature flag is off.
- Reworked request creation into a compact Make/Repair, category, description, optional image and manual/AI extraction flow. Added a synchronous duplicate-submit guard and MIME-specific image extension validation while preserving Supabase Storage, AI Edge Function auth and the manual fallback.
- Simplified requirement review: advanced fields collapse by default; AI output is labeled as an unconfirmed draft until customer confirmation; recognized missing-information notices clear as fields are populated; confirmed requests collapse with an Edit action only while transaction rules permit it. Existing quote locking, validation, match algorithm and feature gate remain.
- Added an immediate quotation jump link, compact quotation comparison with expected dates, route, district, unit-specific composition bar, comparative savings/material disclosure, and expandable assumptions/methods. Preliminary matches remain distinct from submitted quotations.
- Added keyboard-native confirmation dialogs for publishing a request, accepting a quotation, cancelling a request, order transitions/completion, and removing workshop materials/capabilities. Material recording now precedes the Service Provider's ready action, shows reserved vs. entered inventory quantities, disables unchanged saves and collapses with success feedback after save. Successful quotation submission collapses its form and offers a separate Add alternative quotation action.
- Added focused unit tests for clearing stale requirement warnings. Added quick provider dashboard destinations and disabled unchanged workshop profile/material save buttons.
- Verification: `npm test` ✅ 54 tests / 9 files; `npm run typecheck` ✅; `npm run lint` ✅; `npm run build` ✅ with `VITE_FURNITURE_FEATURE_ENABLED=false` and the owner-provided production `PUBLIC_SITE_URL`; `git diff --check` ✅.
- Browser preview: production bundle served locally; homepage, `/robots.txt`, `/sitemap.xml` and the existing Google verification file returned HTTP 200. Direct logged-out `/app` correctly redirected to `/signin?next=%2Fapp`; no browser page errors were observed. At 1440×900 and 390×844, public landing had no horizontal overflow; seven images loaded and mobile navigation opened. Desktop/mobile screenshots of the public landing were captured in the session.
- Authenticated customer/provider dashboards and request/order flows were not browser-driven because no approved authenticated test account/session or local Supabase stack was available. Local Supabase auth health on `127.0.0.1:54321` was unavailable. Integration and full E2E suites were not run; no live transactions or production data were used.
- Known scope limitations for the next engineer: no payments, messaging or admin tools; customer dashboard cannot be validated against live personal records here without an approved test session; furniture remains disabled and its migration pending; the owner-reported production DNS issue has not been re-diagnosed or changed by this local UI work.

## Early public release checkpoint (2026-12-10)
- Created a separate `release/skillworks-early-public` branch from the original PR #1 head (`135db7a`). PR #1 and its
  `feat/skillworks-mvp` head remain open and unchanged. This release branch is not merged into `main`.
- Removed demo account identifiers from public docs and hard-coded defaults in the seed/smoke scripts; provide
  `DEMO_CUSTOMER_EMAIL`, `DEMO_CUSTOMER_PASSWORD`, `DEMO_ARTISAN_EMAIL` and `DEMO_ARTISAN_PASSWORD` privately.
  Smoke-test sign-in errors do not echo account identifiers. E2E and integration test accounts now use
  runtime-generated passwords. No API keys, access tokens, database passwords or `.env.local` are included.
- Confirmed `.env.local` remains ignored, all 11 design references are preserved, and Gemini model defaults remain
  `gemini-3.5-flash-lite` / `gemini-3.6-flash`.
- Furniture remains disabled unless `VITE_FURNITURE_FEATURE_ENABLED=true`; Vercel must explicitly set it to `false`.
  The pending furniture migration was neither applied nor deployed. Database integration tests were not run because
  an isolated local database is unavailable.
- Release checks: `npm test` ✅ 52 passed; typecheck ✅; lint ✅; production build ✅ with furniture disabled and no
  site URL; focused Playwright landing checks ✅ desktop and mobile. No Vercel deployment or hosted setting change.

## Delivered
- **Previously applied migrations** (`supabase/migrations`, verified through `20261209000750` locally and hosted):
  `…0100` schema · `…0200` auth/RLS/storage · `…0300` review hardening · `…0400` names-only profile privacy ·
  `…0500` transaction RPCs (`confirm_request`, `submit_quotation`, `accept_quotation` with row lock + atomic reservation,
  order transitions, `record_material_usage`, `confirm_order_completion` → `impact_records`) ·
  `…0600` explicit `service_role` grants (hosted projects no longer grant them by default; Edge Functions needed them) ·
  `…0700–0730` review fixes: quoted/reserved stock cannot be deleted or re-identified, accepted orders cancellable before
  work starts, material-free repairs can be marked ready, editing an open request discards stale matches ·
  `…0740–0750` expired quotations stop locking stock; repairs that reserved stock must record usage.
  `20261210000100_reserved_usage_and_unit_totals.sql` is reported applied to hosted Supabase by the owner; local
  database functional verification remains unavailable. `20261210000200_furniture_support.sql` is prepared locally
  and awaits local verification and explicit approval before hosted application.
- **Edge Functions**: `extract-requirements` (Gemini, server-only key, Zod-validated output, untrusted-input prompt,
  rate limit 20/h counted atomically per attempt, manual fallback) and `match-request` (hard constraints + 0.35/0.35/0.20/0.10 ranking, explicit neutral
  scores for missing data, persisted explanations and exclusions).
- **UI**: customer request creation (private photo, AI or manual), requirement confirmation, preliminary matches,
  quotation comparison/recommendation/acceptance; artisan workshop, capabilities, inventory, incoming matches, quotations;
  shared order page with lifecycle, measured usage, completion and impact panel; dashboards with per-unit totals.
- **Demo**: `npm run seed:demo` created two confirmed hosted demo accounts plus “Nakawa Circular Stitch (demo)”
  (3 kg recovered + 20 kg new canvas). Account identifiers and passwords are shared privately with the owner and are
  not published here or stored in the repository.
- **Deployment prep**: `vercel.json`, `docs/DEPLOYMENT.md`, `docs/DEMO_SCRIPT.md`.

## Decisions
- Email confirmation stays on; demo accounts are pre-confirmed by the service role.
- Counterparties see names only (`get_display_names`); phone numbers are owner/admin only.
- Gemini primary default is `gemini-3.5-flash-lite`; the verified fallback is `gemini-3.6-flash`, configurable through `GEMINI_FALLBACK_MODEL`. Both are documented as supporting structured output and free standard input/output on the Gemini API Free Tier; project-specific access, quotas and terms must be verified in AI Studio.
- Impact is computed only at completion from measured usage; no baseline → no reduction claimed; no carbon claims.
- Customer-confirmed material records are not independently audited; demonstration figures remain illustrative.

## Production release — frontend (2026-12-11)
- PR #3 was merged into `main` (merge commit `f316036`). Vercel deployed the new production bundle to
  `https://skillworksfortisa.vercel.app/`, connected to the hosted Supabase project.
- These all return HTTP 200: `/`, `/signin`, `/register`, `/app`, `robots.txt`, `sitemap.xml` and the Google
  verification file. The canonical link is unchanged.
- Browser tests against the production site with temporary confirmed accounts (desktop + Pixel 7) pass 12 of 16:
  - Passed (8 per device): landing, full bag transaction to verified impact, AI-failure fallback, role guard, and
    real Gemini extraction followed by confirmation.
  - Not runnable against production (4): the self-registration tests use `@example.test` addresses, which hosted Auth
    rejects as invalid; email confirmation stays on. They pass locally.
- Temporary accounts were removed; production again holds only the 2 demo accounts and their data.

## Production furniture activation (2026-12-11)
- The owner set `VITE_FURNITURE_FEATURE_ENABLED=true` for Production in Vercel and redeployed.
- Browser tests against `https://skillworksfortisa.vercel.app/` with temporary confirmed accounts (desktop + Pixel 7):
  12 of 12 pass.
  - **Furniture:** a reclaimed-timber dining table, from request through matching (Recovered materials route),
    quotations, acceptance and reservation, to measured use. Recording 21 kg against the 20 kg reserved is rejected;
    18 kg is recorded. The customer then confirms completion and sees the impact report.
  - **Bag:** the full transaction to verified impact.
  - **Also passing:** real Gemini extraction followed by confirmation, the AI-failure fallback, the role guard and the
    landing page.
- **Textile (clothing) backend check:** the `verify:live` flow run with category `clothing` passed all 19 steps
  (matching, quotations, reservation, measured usage, completion, impact).
- All temporary accounts and records were removed; production again holds only the 2 demo accounts and their data.
- **Preview default:** furniture is enabled only when the value is exactly `"true"` (`src/config/features.ts`, unit
  test `release-preparation.test.ts`). Preview builds without the variable keep furniture hidden.

## Vercel consolidation (2026-12-11, owner-approved)
- The redundant Vercel project `skillworks` (`prj_wH87diyJLCLRQ0c2qh1gfIktoWZa`, `skillworks-xi.vercel.app`) was
  deleted after confirming it held nothing unique: no custom domains, stores, crons or integrations. Its only unique
  data was Vercel Web Analytics for that duplicate URL.
- Remaining hosting project: `skillworksfortisa` (`prj_gaqi1c2YqvhCNWcimhpaV764A0HY`), linked to
  `SamuelNgabonziza/skillworks` with production branch `main`; it serves `https://skillworksfortisa.vercel.app/`.
- After deletion, the production pages, robots.txt, sitemap, Google verification file and canonical link all
  respond, and `skillworks-xi.vercel.app` returns 404. Live browser tests (bag on desktop, furniture on Pixel 7) pass.

## Visual localisation (2026-12-11)
- Replaced public-facing stock photos with licensed Wikimedia Commons photos of Ugandan and East African carpenters,
  tailors and a bag maker (hero, furniture, bags, clothing and home-textile cards on the landing page, customer
  dashboard and new-request form). Attribution is in `docs/UI_GUIDELINES.md`. No routes, logic, data or configuration
  changed.

## Public authentication review (2026-12-11)
- Inspected the existing Supabase registration, sign-in, role-trigger and RLS implementation. No provider allow-list or
  demo-only authentication gate exists in registration.
- Added password-reset and password-update routes, resend-confirmation handling, provider-neutral email guidance,
  clear authentication errors and role-aware post-login routing. Existing secure role assignment and RLS were not changed.
- Production confirmation-email delivery and both-role login testing require approved test accounts and owner-side SMTP
  or Supabase sender verification; exact owner steps are in `docs/DEPLOYMENT.md`.

## Mandatory production release (2026-12-11)
- Owner-approved visual and public-authentication work was fast-forward merged into `main` and pushed as commit
  `4bb1043`. Vercel is connected to `main` and serves the new bundle at `https://skillworksfortisa.vercel.app/`.
- Production browser checks passed on desktop and mobile for the homepage, furniture-enabled category, registration,
  sign-in and forgot-password routes. Both Customer and Service Provider role choices are visible, the canonical URL
  remains production, and all public imagery loads without horizontal overflow.
- Independent confirmation-email delivery and account sign-in for both roles remain outstanding because no approved
  test inbox credentials or SMTP credentials are available in this session. No hosted Supabase Auth setting or sender
  was changed; the exact owner-side URL/SMTP steps remain in `docs/DEPLOYMENT.md`.

## Remaining limitations
- No payments, messaging or admin UI (out of MVP scope).
- Real confirmation-email delivery is untested; demo accounts are pre-confirmed.
- Some Android users on carrier DNS get `DNS_PROBE_FINISHED_NXDOMAIN`; the carrier resolver is at fault
  (`docs/DEPLOYMENT.md`).
- Historical scalar impact columns remain for backward compatibility; JSON unit totals and type/unit material breakdowns
  are authoritative.
- Material records are provider-entered and customer-confirmed, not independently audited.

## Deployment readiness
Ready for owner approval. `https://skillworksfortisa.vercel.app` returns HTTP 200 over HTTPS from Google, Cloudflare and
Quad9 DNS (2026-12-11), with robots, sitemap, canonical and the Google verification file. Supabase Auth site URL is
the production origin, its redirect list includes it, and email confirmation stays on. Keep
`VITE_FURNITURE_FEATURE_ENABLED=false` until the furniture migration and functions are applied. See
`docs/DEPLOYMENT.md`.
