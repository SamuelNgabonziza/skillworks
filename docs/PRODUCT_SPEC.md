# SkillWorks — Product Specification

Tagline: **Empowering People. Preserving Resources.** Challenge: AI for Sustainability (IEEE CS SYP TechX Uganda 2026).
The full master specification is kept verbatim in `docs/DEVIN_INSTRUCTIONS.md`; this file summarises the product decisions.

## Product
AI-powered circular commerce and manufacturing platform connecting customers/entrepreneurs with local artisans,
existing workshop capability and suitable reusable materials. Initial industry: textiles, clothing, bags, accessories.

## Roles
- **Customer / entrepreneur** — creates production or repair requests, reviews AI-structured requirements, reviews
  matches, compares quotations, places an order, tracks fulfilment, confirms completion, sees transaction outcomes.
- **Artisan / workshop** — maintains workshop profile, capabilities, equipment/capacity and material inventory
  (new and recovered), receives matched requests, submits quotations, accepts/declines orders, records progress and
  measured material use.
- **Admin** — `profiles.is_admin`, assignable only with the service role / SQL editor. No admin dashboard in MVP.
- Material suppliers are represented through workshop inventories (no supplier marketplace).

## Flagship transaction (production)
1. Customer describes "20 branded reusable bags using recovered fabric if available" (+ optional reference image).
2. Gemini (Edge Function) extracts structured requirements; customer reviews/corrects; manual entry if AI unavailable.
3. Customer publishes; the circular fulfilment engine filters and ranks workshops/routes from database records.
4. Matched artisans submit database-backed quotations (price, date, method, new/recovered material quantities,
   baseline, assumptions, validity).
5. Customer compares and accepts one quotation → order (`pending_acceptance`) with an immutable quotation snapshot
   and atomic material reservation.
6. Artisan accepts → `in_progress` → records measured material use → `ready_for_confirmation`.
7. Customer confirms → `completed`; server computes impact record (financial + material outcomes).

Repair requests use the same tables, engine and order lifecycle with `request_type = 'repair'` and route `repair`.

## Order states
`pending_acceptance → accepted → in_progress → ready_for_confirmation → completed`, plus `rejected` (artisan declines
a pending order) and `cancelled` (before work completes). Rejection/cancellation releases reservations and reopens the request.

## Metrics (completed orders only)
- Recovered material used = Σ measured recovered quantities.
- New-material reduction = baseline new material − actual new material.
- Reduction % = reduction / baseline × 100 (only when baseline > 0 and units comparable).
- Customer savings = comparable conventional quotation − selected price (may be negative; unavailable if no comparable quote).
- Estimated commission = order value × commission rate (default 5%, `platform_settings`). Artisan proceeds before
  operating costs = order value − commission. These are estimates, not collected revenue or profit.
- Completed repairs = count of confirmed completed repair orders.
No carbon, tree, or landfill claims. SDG 12 primary; SDG 8 and 11 supporting.

## Demonstration fixture (labelled demo data)
20 reusable bags: conventional UGX 280,000 / 4 kg new fabric; circular UGX 240,000 / 1 kg new + 3 kg recovered.
Expected: savings UGX 40,000, reduction 75%, 5% commission UGX 12,000.

## Out of scope
Payments, crypto/carbon credits, native apps, live chat, GPS tracking, complex admin dashboards, supplier marketplace,
social features, multi-industry expansion, fake AI responses, fabricated users or environmental claims.
