# SkillWorks — Architecture

## Overview
```
Browser (React + Vite SPA, Vercel)
  │  supabase-js with anon key + user JWT
  ├──► Supabase PostgREST  ── tables protected by RLS + explicit grants
  ├──► Supabase RPC        ── security-definer functions for critical transitions
  ├──► Supabase Storage    ── private bucket `request-images` (owner folder policy, 5 MB, jpeg/png/webp)
  └──► Supabase Edge Functions (Deno)
         ├─ extract-requirements  → Gemini API (GEMINI_API_KEY secret), schema-validated output
         └─ match-request         → circular fulfilment engine (`supabase/functions/_shared/matching.ts`) using service role reads
```

## Source layout
- `src/pages` — route screens. `src/components` — shell and design-system primitives.
- `src/services` — Supabase client, auth context and data access.
- `supabase/functions/_shared` — pure TypeScript domain logic and catalog (matching/ranking, extraction schema,
  furniture categories/specialties); shared by Edge Functions, browser validation and unit tests.
- `src/domain` — customer-facing outcome aggregation and financial calculations.
- `src/utils` — formatting and small hooks. `src/types` — generated DB types (`supabase gen types`) + aliases.
- `supabase/migrations` — version-controlled SQL. `supabase/functions` — Edge Functions.
- `tests/unit`, `tests/integration` (against local Supabase), `tests/e2e` (Playwright, desktop + mobile).

## Data model
profiles, workshops, workshop_capabilities, materials, requests, request_matches, quotations, quotation_materials,
orders, order_events, material_usage, impact_records, plus platform_settings (commission rate) and ai_requests_log
(rate limiting). UUID keys, timestamps, FKs, check constraints, integer UGX (`bigint`), `numeric(12,3)` quantities,
`is_demo` and `provenance` (`estimated` / `measured` / `declared`) on evidence-bearing rows.

Key integrity rules:
- `orders_one_live_per_request` partial unique index + row locks → no duplicate live orders under concurrency.
- `quotation_id` unique on orders; `quotation_snapshot` jsonb freezes accepted terms.
- `materials_reserved_le_available` check → no overselling; reservations adjusted only inside RPCs.
- `record_material_usage` rejects inventory use above the quantity reserved for that specific order; repeated lines
  for one material are aggregated before the check. Recording again replaces that order's usage rows.
- `impact_records.order_id` unique → no double counting.
- `impact_records.material_totals` records new/recovered use and any comparable baseline separately by unit; units
  are never converted or combined.
- `material_breakdown` compares baselines only for matching material type and unit. Unit-level and cross-order
  aggregate reductions are withheld if any included material type/order lacks a comparable baseline.
- `requests` has explicit existing-item confirmation for repairs and optional required furniture specialties.
- `workshop_capabilities` records specialties and maximum furniture length/width/height in cm. All three are required
  for furniture matching; dimensional units must be explicit and fit is never inferred.
- `materials.structural_suitable` is provider-confirmed. Recovered wood is excluded from furniture matching unless
  this flag is true.
- `impact_records.product_category` and `material_breakdown` preserve completed product type and per-material-type
  new/recovered quantities by unit. Historical records are backfilled where source data exists; no unit conversion occurs.
- Furniture matching does not allocate declared use across multiple distinct material families. It excludes such
  requests rather than implying an unsupported component split.

## Security
- RLS on every public table; `revoke all` from anon/authenticated then explicit grants.
- Profiles: role from sign-up metadata limited to customer/artisan; `role`, `is_admin`, `is_demo` not client-writable
  (column grants + trigger guard).
- Customers see own requests/orders; artisans see own workshop, inventory, quotations, orders and only requests
  matched to their workshop. Workshop public profile/capabilities visible to signed-in users.
- Requests are editable only in draft/open and never after quotations exist (keeps quotes comparable).
- Edge Functions verify the user JWT, validate input, rate-limit, and return safe errors. Gemini key never leaves the server.

## Environments
- Local: `supabase start` (Docker), `.env.local` with local URL/anon key.
- Remote: Supabase project `pnppdridnghzakkmebzw` (migrations via `supabase db push`, functions via
  `supabase functions deploy`, secrets via `supabase secrets set`). Vercel hosts `dist/` after approval.
- Furniture schema is additive in `20261210000200_furniture_support.sql`, after the hosted-applied
  `20261210000100_reserved_usage_and_unit_totals.sql`. Apply only after reviewing the dry run and owner approval;
  deploy both updated Edge Functions after the schema is applied.
