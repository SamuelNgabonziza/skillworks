# SkillWorks — Deployment

Deployment and merging into `main` require the owner's approval. This document distinguishes repository-verified settings from owner-reported production state.

## Current production status (verified 2026-12-11, read-only)

| Check | `skillworksfortisa.vercel.app` (canonical) | `skillworks-xi.vercel.app` (duplicate) |
| --- | --- | --- |
| DNS (Google 8.8.8.8, Cloudflare 1.1.1.1, Quad9 9.9.9.9) | Resolves on all three (Vercel anycast) | Resolves on all three |
| HTTPS `/`, `/app/requests`, Google verification file | 200 (HTTP → HTTPS 308) | 200 |
| `robots.txt` | 200, with `Sitemap:` line | 200, no `Sitemap:` line |
| `sitemap.xml` | 200 | 404 |
| Canonical link | `https://skillworksfortisa.vercel.app/` | missing |
| JavaScript bundle | `index-B465RVZJ.js` | same bundle |

Both projects build the same `main` commit. The duplicate was built without `PUBLIC_SITE_URL`, so it has no canonical
or sitemap.

### Mobile `DNS_PROBE_FINISHED_NXDOMAIN` (investigated 2026-12-11)
Owner evidence: the site loads on a PC; an Android phone on its default (carrier) DNS gets
`DNS_PROBE_FINISHED_NXDOMAIN`; setting Android Private DNS to `dns.google` fixes it immediately.

Measured from outside the affected network:
- `vercel.app` is served by Vercel's authoritative servers `ns1–ns4.vercel-dns-3.com`. All four return two A
  records for `skillworksfortisa.vercel.app` (TTL 300). There is no AAAA record, as for all `*.vercel.app` names.
  `vercel.app` is not DNSSEC-signed (no DS record), so validation failures are ruled out.
- 14 public resolvers (Google, Cloudflare including filtered 1.1.1.2/1.1.1.3, Quad9, OpenDNS incl. FamilyShield,
  AdGuard, CleanBrowsing, Control D, Level3, Verisign, Yandex) answer NOERROR with Vercel addresses.
- The authoritative servers also answer correctly for EDNS client subnets in several African/Ugandan address blocks.
- SOA: negative-cache value 86,400 s, SOA TTL 900 s. A standards-compliant resolver keeps a "name does not exist"
  answer for at most 15 minutes; a resolver that uses the SOA minimum can keep it for up to 24 hours.

Conclusion: the authoritative records and the Vercel domain assignment are correct. The failure is in the mobile
carrier's recursive resolver (a stale negative cache or carrier-side filtering of the name or of `vercel.app`). No
Vercel project or DNS setting controls how a carrier resolves a `*.vercel.app` name, so there is nothing to change in
Vercel for this address.

Owner-side next steps (no change to the production address):
1. On the phone with default DNS, open in Chrome incognito: `https://skillworks-xi.vercel.app`,
   `https://vercel.com` and `https://nextjs.org`. If every Vercel-hosted site fails, the carrier is filtering Vercel;
   if only `skillworksfortisa` fails, the carrier holds a stale cached answer.
2. Toggle airplane mode for 10 seconds to clear the phone's own DNS cache and retry.
3. Connect the PC to the phone's mobile hotspot, then run `nslookup skillworksfortisa.vercel.app` and
   `nslookup skillworksfortisa.vercel.app 8.8.8.8`. Then download Vercel's debug script
   (`https://github.com/vercel-support/vercel-connect-debug`, file `vercel-debug.ps1`), read it, and run it from
   PowerShell: `.\vercel-debug.ps1 | tee vercel-debug.txt`.
4. Send `vercel-debug.txt`, the carrier name, the time (EAT) and the site URL to Vercel Support
   (vercel.com/help). Report the `nslookup` output to the carrier's support as a DNS fault.
5. If the carrier filters `vercel.app` or does not fix its resolver, the Vercel-side remedy is a custom domain added to
   the same project. It needs a domain purchase (owner approval), Supabase Auth redirect and Search Console updates, and
   `skillworksfortisa.vercel.app` stays working.

Supabase Auth (read-only check): site URL `https://skillworksfortisa.vercel.app`; redirect allow-list includes
`https://skillworksfortisa.vercel.app/**` and `localhost:5173`; email confirmation on. No hosted setting was changed.

### Vercel consolidation (done 2026-12-11)
The single hosting project is `skillworksfortisa` (`prj_gaqi1c2YqvhCNWcimhpaV764A0HY`, team `samuel-prosper`).
It is linked to `SamuelNgabonziza/skillworks` and deploys production from `main`. The duplicate `skillworks` project
(`skillworks-xi.vercel.app`) was deleted with owner approval.

Production environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (Production + Preview),
`PUBLIC_SITE_URL` and `VITE_FURNITURE_FEATURE_ENABLED=true` (Production only, so Preview keeps furniture hidden).
Do not add other Vercel addresses to Supabase redirect URLs or Search Console.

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

## Furniture release (hosted backend applied 2026-12-11)

`20261210000200_furniture_support.sql` and `20261211000100_furniture_structural_quotes.sql` are applied to the
hosted project, and `extract-requirements` v7 / `match-request` v5 are deployed. A full backup was taken first and
kept outside the repository.

### Owner: enable furniture in Vercel (after `main` is deployed)
1. Vercel dashboard → project **skillworksfortisa** → **Settings** → **Environment Variables**.
2. Edit `VITE_FURNITURE_FEATURE_ENABLED`, or add it if missing. Set the value to `true`, tick only **Production**,
   then **Save**.
3. **Deployments** → the latest Production deployment (from `main`) → **⋯** → **Redeploy**. Leave
   "Use existing Build Cache" unticked, because `VITE_` values are compiled into the bundle.
4. When it shows **Ready**, open `https://skillworksfortisa.vercel.app/app` and check that **Furniture** is selectable
   under New request.
5. To turn furniture off again: set the value to `false` and redeploy the same way.

### Rollback
- **Frontend:** Vercel → Deployments → previous Production deployment → **⋯** → **Promote to Production**
  (instant rollback). Alternatively, set the furniture flag to `false` and redeploy.
- **Edge Functions:** redeploy the previous versions (`extract-requirements` v6, `match-request` v4). Their
  downloaded sources were kept outside the repository with the backup.
- **Database:** the migrations are additive. The `furniture` enum value and new columns are ignored by the earlier
  frontend and functions. If needed, restore the earlier definitions of `confirm_request` and
  `confirm_order_completion` from their previous migrations, or restore data from the pre-release backup.

## Hosted Supabase (project `pnppdridnghzakkmebzw`)
Already applied from this branch:
- Migrations `20261209000100` … `20261211000100` (local/remote histories match, verified 2026-12-11).
- Edge Functions `extract-requirements` v7 and `match-request` v5 (`supabase functions deploy --remote --yes --use-api`).
- Edge Function secrets `GEMINI_API_KEY`, `GEMINI_MODEL` and `GEMINI_FALLBACK_MODEL` are configured.
- Auth: email confirmation **off** (owner decision); site URL `https://skillworksfortisa.vercel.app`; redirect allow-list includes the production origin, `localhost:5173` and an old Devin preview URL.
- Confirmed demo accounts and the demo workshop (`npm run seed:demo`, see below).

### Public registration and password recovery (owner configuration required)

The registration and login UI supports any standard valid email address, including Gmail, Outlook, Yahoo and university
domains. Providers are not allow-listed. Accounts choose Customer or Service Provider; the database trigger assigns only
those two roles and a client cannot change `role`, `is_admin` or `is_demo`. RLS continues to restrict private requests,
orders, workshop records and inventory.

Email confirmation is currently off by owner decision. Before production testing:
1. In Supabase **Authentication → URL Configuration**, keep Site URL
   `https://skillworksfortisa.vercel.app` and add exact redirect URLs:
   `https://skillworksfortisa.vercel.app/signin`,
   `https://skillworksfortisa.vercel.app/reset-password`, and
   `https://skillworksfortisa.vercel.app/**`.
2. **Authentication → Providers → Email → Confirm email** is off by owner decision. Turning it on needs no code
   change; the branded confirmation template is already applied.
3. Auth email is sent through the owner's Gmail SMTP sender (see “Auth email” below). The SMTP password lives only in
   Supabase; never place it in Vercel, the repository or `VITE_` variables.
4. With an approved test account, register each role and sign in straight away (no confirmation email is sent while
   Confirm email is off), and verify the correct `/app` dashboard. Then test Forgot password, open the reset email,
   set a new password and sign in again. If Confirm email is turned on later, also open the confirmation email and
   confirm before signing in.
5. Do not use demo credentials for public registration tests. Preserve existing demo accounts and their passwords
   for the competition; do not create or alter them through this public-auth UI change.

Production delivery and confirmation cannot be verified from source code alone. The owner must supply or authorize
separate test inboxes and use the steps above to confirm actual sender delivery, spam handling, confirmation redirects
and password-reset redirects on desktop and mobile.

### Gemini extraction retries and fallback

Deployed: `extract-requirements` v7 (2026-12-11) contains this retry/fallback code and furniture-aware extraction.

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

## Auth email (SMTP and templates)
Connected 2026-12-15. Everything below can be done by the owner without Devin.

**Current hosted settings** (Supabase → Authentication):
| Setting | Value |
| --- | --- |
| SMTP host / port | `smtp.gmail.com` / `465` (SSL) |
| SMTP username and sender email | the dedicated SkillWorks Gmail address |
| SMTP password | a Google App Password named `SkillWorks Supabase` (stored only in Supabase) |
| Sender name | `SkillWorks` |
| Rate limits → emails sent per hour | `20` (Gmail allows about 500/day; 20 × 24 = 480) |
| Minimum interval per user | 60 s (Supabase default) |
| Email OTP / link expiry | 3600 s, matching “expires in 1 hour” in the templates |
| Confirm email | off (owner decision) |
| Site URL | `https://skillworksfortisa.vercel.app`; redirect allow-list includes `https://skillworksfortisa.vercel.app/**` |

**Rotate the Gmail app password** (if it leaks, or yearly):
1. Sign in to Google as the SkillWorks Gmail account → myaccount.google.com/apppasswords.
2. Create a new app password, then delete the old `SkillWorks Supabase` entry.
3. Supabase → Authentication → Emails → SMTP Settings: paste the new 16 characters (no spaces) into Password, Save.
4. Test with Forgot password on the live site. Never paste the password into chat, GitHub, Vercel or `VITE_` variables.

**Change the email wording or design**:
1. Edit `supabase/templates/<name>.html` (recovery, confirmation, magic_link, email_change, invite) and the subject in
   both `scripts/apply-auth-email-templates.ts` and `auth.email.template` in `supabase/config.jsonc`. Keep
   `{{ .ConfirmationURL }}` and inline styles (email clients ignore stylesheets). If you change the expiry wording, also
   change Email OTP Expiration in Supabase.
2. Preview locally: `supabase start`, trigger the email, and open Mailpit at http://127.0.0.1:54324.
3. Merge through a reviewed PR, then apply to the hosted project with a Supabase personal access token
   (supabase.com/dashboard/account/tokens):
   `SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=pnppdridnghzakkmebzw node scripts/apply-auth-email-templates.ts`.
   Alternatively paste the HTML into Supabase → Authentication → Emails → Templates.
   Hosted templates can only be changed while custom SMTP is connected (free-tier rule).

**Troubleshooting**:
- “Error sending recovery email” or nothing arrives: the app password was deleted, 2-Step Verification was turned off,
  or Gmail's daily limit was hit. Check Supabase → Logs → Auth, then rotate the app password.
- `email rate limit exceeded`: more than 20 emails in the hour; wait or raise the limit (stay below about 20/hour).
- Emails in spam: ask the recipient to mark the message “Not spam”. A sender on your own domain (paid) would
  improve deliverability later.
- Link opens “Reset link unavailable”: the link is older than 1 hour or was already used; request a new one.

## Notification email (business events)
Built in PR 2 of Phase 2; **off in production** until the rollout is approved. Supabase Auth SMTP only sends Auth
emails, so business notifications use their own worker on the same Gmail account:

`business event → notifications + notification_outbox (same transaction) → pg_cron every 2 min →
public._invoke_notification_worker() → pg_net POST → Edge Function send-notifications → Gmail smtp.gmail.com:465`

**Gmail capacity plan** (one account, about 500 emails per rolling 24 h):
| Sender | Limit | Max per day |
| --- | --- | --- |
| Supabase Auth (password recovery, sign-up) | Rate limits → emails sent per hour: set to `10` at rollout (now `20`) | 240 |
| Business notifications | `platform_settings.notification_email_daily_limit` = 100 (rolling 24 h), 10 per recipient | 100 |
| Headroom | | about 160 |

Password recovery keeps priority: business email can never exceed its own cap, and the worker pauses itself for 60
minutes when Gmail reports an authentication or quota error (`notification_email_paused_until`), leaving the rest of
the day's capacity to Supabase Auth.

**Delivery rules**: only to addresses verified through the in-app link (Auth confirmation is off); opt-outs are checked
again at send time; retries after 2 min, 10 min, 1 h and 6 h, then `failed`; permanent SMTP errors (5xx) fail at once.
If the connection drops after the message was handed to Gmail, the job is recorded as `sent` with
`last_error = 'delivery unconfirmed: …'` and is never resent, so recipients do not get duplicates.

**Schedules** (pg_cron, UTC expressions for Africa/Kampala times): `notifications-send` every 2 min;
`notifications-daily` 06:00 (deadline reminders, matching digest); `notifications-weekly-impact` Monday 07:00;
`notifications-prune` 03:30. See them with `select jobname, schedule, active from cron.job;`.

**Setup (owner, at rollout)**:
1. Edge Function secrets (Supabase → Edge Functions → Secrets): `NOTIFY_SMTP_USER` (Gmail address),
   `NOTIFY_SMTP_PASS` (a Google app password; a separate one named `SkillWorks Notifications` can be revoked without affecting Auth email), `NOTIFY_WORKER_SECRET` (a long random
   string, e.g. `openssl rand -hex 32`). Optional: `NOTIFY_SITE_URL` (defaults to the production site).
2. Deploy: `supabase functions deploy send-notifications --no-verify-jwt` (the function checks `x-worker-secret`).
3. In the SQL editor, store the worker address and the same secret in Vault:
   `select vault.create_secret('https://pnppdridnghzakkmebzw.supabase.co/functions/v1/send-notifications', 'notification_worker_url');`
   `select vault.create_secret('<same NOTIFY_WORKER_SECRET>', 'notification_worker_secret');`
4. Turn on: `update public.platform_settings set notification_email_enabled = true where id;`

**Emergency stop**: `update public.platform_settings set notification_email_enabled = false where id;` (in-app
notifications continue). Clear an automatic pause with
`update public.platform_settings set notification_email_paused_until = null, notification_email_pause_reason = null where id;`.

**Monitoring** (SQL editor):
- Last 24 h: `select status, count(*) from public.notification_outbox where created_at > now() - interval '24 hours' group by 1;`
- Problems: `select id, template, status, attempts, last_error, created_at from public.notification_outbox where status in ('failed') or last_error is not null order by id desc limit 20;`
- Worker calls: `select status_code, left(content, 200), created from net._http_response order by id desc limit 10;`

**Local testing**: add `NOTIFY_SMTP_HOST=supabase_inbucket_skillworks`, `NOTIFY_SMTP_PORT=1025`, `NOTIFY_SMTP_TLS=false`,
`NOTIFY_SMTP_FROM=notifications@skillworks.local`, `NOTIFY_SITE_URL=http://localhost:5173` and a `NOTIFY_WORKER_SECRET`
to `supabase/functions/.env`, run `supabase functions serve --env-file supabase/functions/.env`, then
`npm run test:integration`; delivered emails appear in Mailpit at http://127.0.0.1:54324. Scheduled jobs accept a
`p_today` date, so tests simulate dates instead of waiting.
