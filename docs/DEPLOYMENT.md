# SkillWorks — Deployment

Nothing in this document has been executed against Vercel. Deployment and merging into `main` require the owner's approval.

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

## Early Vercel release preparation (not deployed)

No Vercel project or deployment has been created. The stable release branch is `release/skillworks-early-public`,
based on the original PR #1 head (`135db7a`). PR #1 remains open and unchanged; the release branch is separate and is
not merged into `main`. Stage only the reviewed release files. Never add `.env.local` or any other local environment
file.

### Release boundary

- The public landing page and the existing, verified request and transaction workflows remain in scope. Bags,
  clothing, accessories, home textiles and existing repair flows stay available.
- Furniture UI and migration-dependent writes are disabled unless `VITE_FURNITURE_FEATURE_ENABLED=true` is explicitly
  set. Leave it `false` in every Vercel environment until migration `20261210000200_furniture_support.sql`, the
  updated Edge Functions and the furniture workflows have been locally verified and approved for deployment.
- The pending furniture migration and Edge Functions are not required for this early release and must not be applied
  or deployed as part of the Vercel build.
- No production URL has been confirmed. Do not invent a Vercel domain or a Search Console verification token.

### Vercel project settings

After the owner approves a reviewed GitHub release:

1. Import `SamuelNgabonziza/skillworks` in Vercel. Use the repository root (`./` / default), **Vite** framework preset,
   `npm ci` install command, `npm run build` build command and `dist` output directory. These values are also in
   `vercel.json`.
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
4. Once Vercel assigns and the owner confirms the actual production domain, add the non-secret build variable
   `PUBLIC_SITE_URL` with that HTTPS origin in Vercel's **Production** environment. Do not include a path, query or
   fragment. The build then adds the homepage canonical URL, absolute Open Graph image URL and a homepage-only
   `sitemap.xml`, and adds the sitemap URL to `robots.txt`. If the origin is not configured, no canonical URL or
   sitemap is emitted.
5. Supabase Auth redirect URLs are not changed by this preparation. The existing hosted configuration recorded above
   uses `http://localhost:5173` and the Devin preview URL. After the Vercel domain is assigned, the owner must set
   **Site URL** to the confirmed production origin and add `https://<confirmed-production-domain>/**` to **Redirect
   URLs**. If testing Vercel Previews with auth/email confirmation, add the exact assigned Preview origin as
   `https://<confirmed-preview-domain>/**`; do not guess a Vercel team or project domain.

### Routing, indexing and Google verification

- `vercel.json` rewrites only `/app`, `/app/*`, `/signin` and `/register` to `index.html`. Public files such as
  `/robots.txt`, `/favicon.svg`, `/images/*`, generated `/sitemap.xml`, and an owner-provided Search Console HTML
  verification file are not caught by an application-wide rewrite.
- `/app` routes, sign-in and registration return `X-Robots-Tag: noindex, nofollow`; the client also applies a
  route-aware `noindex` meta tag. The authenticated route guard remains in place. `robots.txt` allows crawling so
  crawlers can observe those noindex headers; private paths are never included in the sitemap.
- When Google Search Console provides a verification file, place that exact file at the root of `public/` (for
  example, `public/google<owner-provided-token>.html`) before the approved build. Vercel serves it at the matching
  root URL. No token is included or fabricated here.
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
