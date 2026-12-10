# SkillWorks — Devin Engineering Handover

Updated: local Refinement 03B.1 + consolidated UI work, on `feat/refinement-03b-customer-journey`.

## Product and priorities

SkillWorks is an AI-enabled circular commerce platform for IEEE CS SYP TechX Uganda 2026. It connects customers and
local Service Providers to make or repair goods using existing workshop capacity and suitable recovered materials.
The product priority is one complete, evidence-based customer-to-provider transaction, not unfinished feature breadth.
The approved visual identity is locally bundled Nunito, forest/sage/cream/timber colours, circular-leaf branding,
natural photography, concise English and mobile-first interactions. Furniture restoration and timber conservation
are the environmental lead, but production must keep furniture disabled until the backend is verified.

## Git and safe continuation

- Production branch: `main`. Current refinement branch: `feat/refinement-03b-customer-journey`.
- Branch base: `c8771e1` (`Add Google Search Console verification`), which was `origin/main` when work began.
- This feature branch is preserved as a remote review checkpoint. It has not been merged or deployed; no hosted configuration change was made.
- PR #1 and its original branch/history remain unchanged. Do not reset, rebase destructively, or replace this branch;
  inspect `git status --short --branch` and `git diff` before continuing.
- Review current `PROJECT_STATUS.md`, `docs/PRODUCT_SPEC.md`, `docs/ARCHITECTURE.md`, `docs/UI_GUIDELINES.md`,
  `docs/DEPLOYMENT.md` and `AGENTS.md` before changing architecture or release behavior.
- Do not deploy, merge to `main`, change DNS/Vercel/Supabase/Gemini settings, apply the pending furniture migration,
  or touch demo data without explicit owner approval.

## Architecture and transaction integrity

React 19 + TypeScript + Vite + Tailwind CSS v4 frontend; Supabase Postgres/Auth/Storage/Edge Functions; Gemini called
only by the authenticated server-side `extract-requirements` Edge Function; custom TypeScript matching/outcome logic;
Vitest and Playwright. The browser uses only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. RLS scopes customer
requests/orders/impact and provider workshop/inventory/quotations. Critical writes use security-definer RPCs, including
request confirmation, quotation submission/acceptance and reservation, order transitions, measured usage and completion.

The supported transaction remains: request → customer review/confirmation → preliminary matching → submitted quotes →
atomic acceptance/reservation → provider fulfilment/material usage → customer completion confirmation → recorded impact.
Preserve exact material units and separate estimates from completed outcomes. No payments, messaging or admin dashboard
are implemented. Do not bypass RLS or replace transaction RPCs with client-side writes.

## Changes in this refinement

- Added the customer dashboard in `src/pages/customer/CustomerDashboard.tsx`: Make/Repair entry points, supported
  categories, live customer-owned requests/orders/submitted quotations, clear empty states and per-customer impact
  with demonstrations separated. Furniture is informational/non-interactive while disabled.
- Reworked `src/pages/customer/NewRequest.tsx` into a compact request type/category/description/image workflow with
  AI extraction, manual continuation, MIME-specific image validation and duplicate-submit protection.
- Refined `src/pages/customer/RequestDetail.tsx` and `src/components/RequirementsForm.tsx`: advanced-field disclosure,
  editable-only-when-allowed review, draft vs. confirmed AI labels, resolved missing-information hints, accessible
  quotation jump link, compact quotation comparison and expandable technical details. Existing ranking, quote locks,
  acceptance RPC and furniture feature gate remain.
- Added `src/components/ConfirmDialog.tsx` using native modal dialog keyboard behavior for request publication,
  cancellation, quote acceptance, order transitions/completion and workshop deletions.
- Refined `src/pages/orders/OrderDetail.tsx`: material recording precedes the ready action, reserved vs. entered
  quantities are visible, unchanged usage saves are disabled, and successful usage entry collapses with feedback.
- Refined `src/pages/artisan/IncomingDetail.tsx`: a successful quotation form collapses and offers an explicit
  alternative-quotation action. `src/pages/Dashboard.tsx` adds direct provider dashboard shortcuts.
- Added unchanged-save guards for workshop profile and inventory edits, and focused unit tests in
  `tests/unit/request-review.test.ts`.
- Updated `PROJECT_STATUS.md`, `docs/UI_GUIDELINES.md` and `docs/DEPLOYMENT.md`; this handover records current state.

## Screens: current implementation and remaining review

Implemented or refined: customer home, new request, requirement review/matching/quotation comparison, provider
dashboard shortcuts, workshop profile/capabilities/inventory interaction feedback, provider quotation submission
collapse, and order progress/material use/completion confirmations.

Existing business screens were preserved rather than rewritten: provider incoming-request details, quote eligibility,
capability and inventory constraints, service-provider order actions, customer order history, impact panels, landing
page, auth, SEO and public static files. They still need a focused visual/accessibility/browser review on desktop and
mobile. No authenticated customer/provider browser session or production transaction was used for this refinement.
Furniture is not active and must not be presented as production-ready.

## Gemini and migrations

- Existing Edge Functions: `extract-requirements` and `match-request`.
- Gemini key is a Supabase Edge Function secret only. Never copy it into Vercel, `VITE_*`, source, logs or this file.
- Code default primary model: `gemini-3.5-flash-lite`; code default fallback: `gemini-3.6-flash` via
  `GEMINI_FALLBACK_MODEL`. Earlier deployment notes say the fallback secret was not configured at that time; verify
  current hosted values only with owner approval. The API key/settings and hosted functions were not changed here.
- Applied migrations through `20261210000100_reserved_usage_and_unit_totals.sql` are reported by the owner as present
  in the hosted database. Do not reset or rewrite data.
- `20261210000200_furniture_support.sql` is pending local/integration verification and hosted approval. Keep
  `VITE_FURNITURE_FEATURE_ENABLED=false` in all current production/preview builds. Only consider activation after the
  migration and updated functions are locally verified, isolated furniture integration tests pass, and the owner
  approves schema/function deployment.

## Production, DNS, Vercel and Google

- The owner reports production at `https://skillworksfortisa.vercel.app/`, existing Vercel project/domain assignment,
  automatic `main` deployments, a Ready deployment, successful Google Search Console verification and sitemap
  submission. These hosted states were not re-verified by this local branch.
- Reported DNS evidence conflicts: `DNS_PROBE_FINISHED_NXDOMAIN` on multiple browsers and Wi-Fi/mobile data, some
  external access succeeds, and Google's live URL test succeeds. No resolver-by-resolver DNS, deployment URL, HTTPS
  response or Vercel protection evidence is present in this session. Root cause remains **unconfirmed**; do not claim
  a fix. Use the existing domain and request owner approval before any DNS or hosted change.
- Preserve `public/google392a2f92cee123b2.html`, `public/robots.txt`, canonical/sitemap generation, `vercel.json`,
  Vercel's existing project and production environment. Never replace the Google token or create a new project.
- Existing project build settings from repository configuration: Vite, `npm ci`, `npm run build`, output `dist`.
  Production build variables should include `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`,
  `VITE_FURNITURE_FEATURE_ENABLED=false`; `PUBLIC_SITE_URL` should be the origin
  `https://skillworksfortisa.vercel.app` after inspecting (not overwriting) the current setting. Never expose
  `GEMINI_API_KEY`, service-role credentials or database passwords. Inspect current Supabase Auth URLs before changing;
  older repository notes are historical.

## Verification and next actions

Final local verification: `npm test` ✅ 54 tests / 9 files; `npm run typecheck` ✅; `npm run lint` ✅;
`npm run build` ✅ with furniture disabled and the owner-provided `PUBLIC_SITE_URL`; `git diff --check` ✅.
The locally served production preview returned HTTP 200 for the homepage, robots, sitemap and existing Google
verification file; logged-out `/app` correctly redirected to sign-in. Public landing was checked at 1440×900 and
390×844 (no horizontal overflow, seven images loaded, mobile menu opened) and desktop/mobile screenshots were
captured in-session. Authenticated flows, integration tests and full E2E were not run: no approved authenticated test
session or local Supabase stack was available. Do not infer integration or production success from the unit tests or
build. Real confirmation email delivery and the reported public DNS issue remain unverified.

Continue in this order:

1. Review the remote feature-branch diff and this handover. The recorded unit tests, typecheck, lint and production
   build passed; authenticated browser, integration and full E2E tests remain outstanding.
2. With an approved isolated local stack, run RLS/RPC and transaction integration tests; do not run against live data.
3. Ask the owner to review the branch and screenshots before any merge or deployment. Do not alter cloud settings or
   activate furniture without explicit approval.
4. Diagnose production DNS with timestamped system, Google DNS and Cloudflare DNS responses for both the permanent
   domain and latest Vercel deployment URL; compare HTTPS/static-file reachability and protection behavior. Report
   evidence and request approval before changing hosted configuration.
