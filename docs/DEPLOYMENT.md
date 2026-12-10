# SkillWorks — Deployment

Deployment and merging into `main` require the owner's approval. This document distinguishes repository-verified settings from owner-reported production state.

## Current production status (owner-reported; not re-verified in this session)

- Production URL: `https://skillworksfortisa.vercel.app/`. The owner reports the existing Vercel project is assigned to this domain, `main` is connected to automatic production deployments, and the current deployment reports Ready.
- Google Search Console ownership verification and sitemap submission are reported successful. Preserve the existing `public/google392a2f92cee123b2.html`, `public/robots.txt`, canonical/sitemap generation and production environment settings.
- The owner reports `DNS_PROBE_FINISHED_NXDOMAIN` from more than one browser/network, alongside successful access from some external environments and a successful Google live URL test. These observations are not sufficient to identify the failing resolver or establish that the domain is currently public everywhere. No authoritative resolver/HTTP response evidence is recorded in this repository; root cause remains unconfirmed here.
- No authenticated Vercel/DNS controls were used for this local UI milestone. No hosted setting was changed. Do not create another project, change DNS, assign a different domain, or overwrite environment variables while investigating.
- Before making production changes, compare system, Google Public DNS and Cloudflare DNS responses for both the production domain and the latest deployment URL, then compare HTTPS and static-file responses. Record timestamped evidence and request owner approval for consequential hosted changes.

## Refinement Phase 1 database migration (hosted application reported)

`supabase/migrations/20261210000100_reserved_usage_and_unit_totals.sql` is additive. The owner reports it is applied
to the hosted project and local/remote migration histories match. Local functional verification has not been run:
Docker/Podman are unavailable in this environment.

To apply and verify migrations against an available local Supabase stack from the repository root:

```bash
npx supabase start
npx supabase migration up --local
npx supabase migration list --local
```

Do not use `supabase db reset` to apply migrations; it resets local database data.

```bash
npx supabase migration list --project-ref pnppdridnghzakkmebzw
```

## Refinement 02 furniture migration (prepared locally; not applied)

`supabase/migrations/20261210000200_furniture_support.sql` adds the furniture category, explicit repair-item
confirmation, workshop furniture skills/dimension limits, provider-confirmed structural suitability for recovered
wood, and type/unit-aware completed impact breakdowns. Environmental baselines are compared only for the same material
type and unit; a unit-level reduction is withheld if any material type in that unit lacks a comparable baseline.
Cross-order aggregate reductions are also withheld when any included order lacks a comparable baseline.
It backfills historical product categories and material breakdowns from existing requests and usage records where
available. It does not convert units or change demo data.

The local Supabase stack must be running to test this migration locally. Do not reset the database. After local
verification and explicit owner approval, deploy the schema first, then the updated Edge Functions:

```powershell
npx supabase link --project-ref pnppdridnghzakkmebzw
npx supabase db push --dry-run --project-ref pnppdridnghzakkmebzw
# Confirm the dry run lists only 20261210000200_furniture_support.sql.
npx supabase db push --project-ref pnppdridnghzakkmebzw
npx supabase functions deploy extract-requirements --project-ref pnppdridnghzakkmebzw
npx supabase functions deploy match-request --project-ref pnppdridnghzakkmebzw
```

These are instructions only; no hosted migration or function deployment has been run for Refinement 02. Do not
deploy the functions before the schema migration. No Gemini secret change is needed; keep the existing
`GEMINI_API_KEY`, primary model and fallback model unchanged.

## Hosted Supabase (project `pnppdridnghzakkmebzw`)
Already applied from this branch:
- Migrations `20261209000100` … `20261209000750` and `20261210000100` (the owner reports local/remote histories match).
- Edge Functions `extract-requirements` and `match-request` (`supabase functions deploy --remote --yes --use-api`).
- Existing Edge Function secrets `GEMINI_API_KEY`, `GEMINI_MODEL`; `GEMINI_FALLBACK_MODEL` is not yet configured.
- Auth: email confirmation **on**; site URL `http://localhost:5173`; redirect allow-list includes `localhost:5173` and the Devin preview URL `https://skillworks-hosted-supabase--700fr1b1.preview.devinapps.com/**`.
- Confirmed demo accounts and the demo workshop (`npm run seed:demo`, see below).

### Gemini extraction retries and fallback

The function retries Gemini HTTP 503 responses twice (three attempts per model total) with exponential backoff and jitter. If the primary still returns 503, it tries the configured fallback, also with at most three attempts. Other HTTP statuses are not retried or routed to the fallback. The customer receives a safe manual-entry message; provider error details remain in Edge Function logs.

The default primary is [`gemini-3.5-flash-lite`](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite); the default fallback is [`gemini-3.6-flash`](https://ai.google.dev/gemini-api/docs/models/gemini-3.6-flash), configurable with `GEMINI_FALLBACK_MODEL`. Google documents both as stable, supporting image input and structured outputs, and lists standard input/output as free of charge on the Gemini API Free Tier. Quotas and tier access depend on the AI Studio project. Free-tier content may be used to improve Google's products; verify the project's tier, current limits, and terms in AI Studio before deployment. Model selection does not change billing configuration.

After human approval, update only the two model settings and deploy this function (no database migration is needed):

```bash
supabase login
supabase link --project-ref pnppdridnghzakkmebzw
supabase secrets set GEMINI_MODEL=gemini-3.5-flash-lite GEMINI_FALLBACK_MODEL=gemini-3.6-flash
supabase functions deploy extract-requirements --use-api
```

Keep the existing `GEMINI_API_KEY` secret unchanged. Do not put it in Vercel, the frontend environment, or command history. The `supabase secrets set` command above writes only the model identifiers; deploy only after approval.

## Early Vercel release preparation (historical)

The original stable release branch is `release/skillworks-early-public`, based on the original PR #1 head (`135db7a`).
PR #1 remains open and unchanged. This historical release note is superseded by the owner-reported production
deployment above. The current UI refinement branch is `feat/refinement-03b-customer-journey`, based on `main` at
`c8771e1`; the refinement branch is preserved for remote review and has not been deployed. Production deployment
remains connected to `main`. Never add `.env.local` or any other local environment file.

### Release boundary

- The public landing page and the existing, verified request and transaction workflows remain in scope. Bags,
  clothing, accessories, home textiles and existing repair flows stay available.
- Furniture UI and migration-dependent writes are disabled unless `VITE_FURNITURE_FEATURE_ENABLED=true` is explicitly
  set. Leave it `false` in every Vercel environment until migration `20261210000200_furniture_support.sql`, the
  updated Edge Functions and the furniture workflows have been locally verified and approved for deployment.
- The pending furniture migration and Edge Functions are not required for this early release and must not be applied
  or deployed as part of the Vercel build.
- The production URL is owner-provided as `https://skillworksfortisa.vercel.app/`. Do not replace it or invent a new domain or verification token.

### Vercel project settings

After the owner approves a reviewed GitHub release:

1. Use the existing Vercel project connected to `SamuelNgabonziza/skillworks`; do not import a new project. Verify
   the repository root (`./` / default), **Vite** framework preset, `npm ci` install command, `npm run build` build
   command and `dist` output directory against `vercel.json` without changing working settings unnecessarily.
2. Set these environment variables for Production and Preview:

   | Name | Value | Browser-visible |
   | --- | --- | --- |
   | `VITE_SUPABASE_URL` | `https://pnppdridnghzakkmebzw.supabase.co` | Yes |
   | `VITE_SUPABASE_ANON_KEY` | Project anon/publishable key from Supabase → Project Settings → API Keys | Yes |
   | `VITE_FURNITURE_FEATURE_ENABLED` | `false` | Yes; feature gate only |

   The anon/publishable key is intended for browser use and is protected by the existing RLS policies. Never add
   `GEMINI_API_KEY`, a service-role key or the database password to Vercel or any `VITE_` variable.
3. Use `main` as Vercel's Production Branch only after the owner has reviewed and merged the approved release PR.
   Keep feature-branch deployments as Previews; do not make an unreviewed feature branch the production branch.
4. Inspect the existing `PUBLIC_SITE_URL` value before changing it. It should be the owner-confirmed HTTPS origin
   `https://skillworksfortisa.vercel.app` (no path, query or fragment) so the build emits the canonical homepage,
   absolute Open Graph image and homepage-only `sitemap.xml`, and adds the sitemap URL to `robots.txt`. Do not
   overwrite existing Vercel settings without approval.
5. Supabase Auth URLs were not re-verified in this session. Earlier repository notes list `http://localhost:5173`
   and a Devin preview URL, but those may be historical. Inspect the current Auth Site URL and Redirect URLs before
   changing them. Preserve the production URL `https://skillworksfortisa.vercel.app/**` if already configured; add
   only owner-approved exact Preview origins.

### Routing, indexing and Google verification

- `vercel.json` rewrites only `/app`, `/app/*`, `/signin` and `/register` to `index.html`. Public files such as
  `/robots.txt`, `/favicon.svg`, `/images/*`, generated `/sitemap.xml`, and an owner-provided Search Console HTML
  verification file are not caught by an application-wide rewrite.
- `/app` routes, sign-in and registration return `X-Robots-Tag: noindex, nofollow`; the client also applies a
  route-aware `noindex` meta tag. The authenticated route guard remains in place. `robots.txt` allows crawling so
  crawlers can observe those noindex headers; private paths are never included in the sitemap.
- The existing Google verification file is `public/google392a2f92cee123b2.html`; preserve its exact contents and
  root path. Never replace it with an invented token.
- Verify the public homepage, `/signin`, `/register`, a direct `/app` URL, image/font files, `robots.txt`, the
  sitemap (only when the real URL is configured), and the owner-provided verification file after deployment.
  Confirm private URLs redirect to sign-in when logged out and retain the noindex response header.

### Approval-gated GitHub and release sequence

1. The owner has authorized a GitHub checkpoint on `release/skillworks-early-public`. Keep the original PR #1
   branch/head untouched. This checkpoint does not merge to `main`, apply migrations, deploy Edge Functions or deploy
   to Vercel.
2. When separately approved for review, open a new PR targeting `main`; include the verified core workflow and 03A.1
   release preparation, and do not apply or deploy the pending furniture migration/functions as part of this release.
3. Require the repository checks to pass (`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`) before
   merging. Vercel should create a Preview from the PR; verify it without assigning the production domain.
4. After the owner approves the merge and production release, Vercel builds `main` with the production Supabase
   variables and furniture flag set to `false`. Assign only the owner-confirmed domain, then configure `PUBLIC_SITE_URL`
   and Supabase Auth URLs as above.
5. Run the hosted smoke test below and manually verify both customer and Service Provider sign-in. Do not run
   demo-seeding or transaction scripts unless separately approved.

## Demo accounts and pre-demo checks
Run from a trusted machine; the service-role key must never be committed or exposed to the browser.
```bash
export SUPABASE_URL=https://pnppdridnghzakkmebzw.supabase.co
export SUPABASE_ANON_KEY=...            # anon key
export SUPABASE_SERVICE_ROLE_KEY=...    # service-role key (Supabase dashboard → API keys)
export DEMO_CUSTOMER_EMAIL=... DEMO_CUSTOMER_PASSWORD=...
export DEMO_ARTISAN_EMAIL=... DEMO_ARTISAN_PASSWORD=...
npm run seed:demo      # creates/refreshes confirmed accounts and restores demo inventory (if no live orders)
npm run smoke:hosted   # sign-in, live Gemini extraction, matching, quotation, privacy; cleans up after itself
npm run verify:live    # one complete transaction to completion with temporary accounts; checks outcomes, then cleans up
```
Demo account identifiers and passwords are shared privately by the project owner, not published here. The seeded
workshop is flagged as demo data; all demo rows use the `is_demo` marker and are labelled “(demo)”. Re-run `seed:demo`
before each live demonstration to reset the demo passwords and inventory.
