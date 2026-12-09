# SkillWorks — Deployment

Nothing in this document has been executed against Vercel. Deployment and merging into `main` require the owner's approval.

## Hosted Supabase (project `pnppdridnghzakkmebzw`)
Already applied from this branch:
- Migrations `20261209000100` … `20261209000750` (`supabase migration list --remote` shows local = remote).
- Edge Functions `extract-requirements` and `match-request` (`supabase functions deploy --remote --yes --use-api`).
- Edge Function secrets `GEMINI_API_KEY`, `GEMINI_MODEL` (`supabase secrets set --remote --yes --env-file supabase/functions/.env`).
- Auth: email confirmation **on**; site URL `http://localhost:5173`; redirect allow-list includes `localhost:5173` and the Devin preview URL `https://skillworks-hosted-supabase--700fr1b1.preview.devinapps.com/**`.
- Confirmed demo accounts and the demo workshop (`npm run seed:demo`, see below).

To re-apply after changes:
```bash
supabase link --project-ref pnppdridnghzakkmebzw
supabase db push --remote -p "$SUPABASE_DB_PASSWORD" --yes
supabase functions deploy --remote --yes --use-api
```

## Vercel (not yet deployed)
`vercel.json` configures the Vite build (`npm run build` → `dist`), SPA rewrites for React Router, long-lived caching
for hashed assets and basic security headers.

1. Import the GitHub repository in Vercel; framework preset **Vite**, root directory `/`.
2. Environment variables (Production and Preview):

   | Name | Value | Exposure |
   | --- | --- | --- |
   | `VITE_SUPABASE_URL` | `https://pnppdridnghzakkmebzw.supabase.co` | public (browser) |
   | `VITE_SUPABASE_ANON_KEY` | project anon/publishable key | public (browser, protected by RLS) |

   Never add `GEMINI_API_KEY`, the service-role key or the database password to Vercel; they live only in Supabase.
3. After the first deployment, add the Vercel URL in Supabase → Authentication → URL Configuration:
   set **Site URL** to the production URL and add `https://<production-domain>/**` (and the preview pattern
   `https://*-<team>.vercel.app/**` if preview deployments are used) to **Redirect URLs**, so confirmation emails
   link back to the deployed app.
4. Run the hosted smoke test (below) and sign in with both demo accounts on the deployed URL.

## Demo accounts and pre-demo checks
Run from a trusted machine; the service-role key must never be committed or exposed to the browser.
```bash
export SUPABASE_URL=https://pnppdridnghzakkmebzw.supabase.co
export SUPABASE_ANON_KEY=...            # anon key
export SUPABASE_SERVICE_ROLE_KEY=...    # service-role key (Supabase dashboard → API keys)
export DEMO_CUSTOMER_PASSWORD=... DEMO_ARTISAN_PASSWORD=...
npm run seed:demo      # creates/refreshes confirmed accounts and restores demo inventory (if no live orders)
npm run smoke:hosted   # sign-in, live Gemini extraction, matching, quotation, privacy; cleans up after itself
npm run verify:live    # one complete transaction to completion with temporary accounts; checks outcomes, then cleans up
```
Demo accounts: `demo.customer@skillworks.example` (customer) and `demo.artisan@skillworks.example` (artisan,
workshop “Nakawa Circular Stitch (demo)” with 3 kg recovered and 20 kg new cotton canvas). All demo rows are flagged
`is_demo` and named “(demo)”. Re-run `seed:demo` before each live demonstration to reset passwords and inventory.
