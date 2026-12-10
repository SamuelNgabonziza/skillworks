# SkillWorks — Product Specification

Tagline: **Empowering People. Preserving Resources.** Challenge: AI for Sustainability (IEEE CS SYP TechX Uganda 2026).
The full master specification is kept verbatim in `docs/DEVIN_INSTRUCTIONS.md`; this file summarises the product decisions.

## Product
AI-powered circular commerce and manufacturing platform connecting customers/entrepreneurs with local artisans,
existing workshop capability and suitable reusable materials. Supported products include bags, clothing, accessories,
home textiles and furniture; this remains one shared request, matching, quotation and order system.

## Primary environmental direction
Furniture restoration and longer use of existing furniture, together with responsible use of reclaimed timber, are
SkillWorks' primary environmental focus. The product should foreground repair/restoration and reclaimed-wood
production as ways to extend product life and potentially reduce demand for newly harvested timber. This is a product
priority, not a claim that SkillWorks has measured or caused forest conservation.

This priority does not replace or demote existing bags, clothing, accessories, textiles, repairs or other supported
categories. They remain available through the same customer, workshop, matching, quotation, order and impact flows.
The existing bag transaction and its demonstration data must remain intact.

### Evidence and claim rules
- Completed material outcomes come from recorded material-usage quantities on customer-confirmed completed orders.
  Show the recorded provenance (`measured`, `declared` or `estimated`) and do not imply independent auditing.
- A new-timber reduction can be stated only when actual new timber use is compared with an explicit baseline for the
  same material type and unit. Do not convert between kilograms, metres, cubic metres or pieces.
- Count a furniture repair only from its completed customer-confirmed repair record. A repair count alone does not
  quantify timber saved or prove a forest benefit.
- Any pre-completion material comparison is a projection based on explicit quotation quantities and must be labelled
  as projected; never present it as a completed outcome.
- Never infer trees saved, carbon avoided, forest area preserved or a direct forest-conservation result from reclaimed
  material use. Do not fabricate environmental statistics.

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
For every repair category, the customer must confirm that the existing item is available before matching.

## Furniture support — priority category
- Furniture production and repair use the existing product-category and service architecture.
- Requests can describe chairs, tables, desks, benches, shelves and other furniture, including dimensions, use,
  damage, material preferences, budget, deadline and optional required skills.
- Furniture dimensions are matched as explicit length × width × height values with units; workshop capability must
  declare all three maximum dimensions in centimetres. Unknown or oversized fit is not treated as suitable.
- Furniture skills include carpentry, furniture manufacturing/restoration, upholstery, woodworking and finishing.
- Recovered wood is eligible for structural furniture only when the provider confirms its structural suitability.
- Recovered/new stock of one primary material family can be combined. Matching does not infer a material split for
  multiple distinct furniture material families; those requests are held back until per-component use can be declared.
- For meaningful new-vs-recovered comparisons, providers should use the same material type (for example `timber`)
  for equivalent new and reclaimed stock; condition is tracked separately. Upholstery textiles and timber remain
  distinct by material type and unit in completed reporting.

## Order states
`pending_acceptance → accepted → in_progress → ready_for_confirmation → completed`, plus `rejected` (artisan declines
a pending order) and `cancelled` (before work completes). Rejection/cancellation releases reservations and reopens the request.

## Metrics (completed orders only)
- Recovered material used = Σ measured recovered quantities.
- New-material reduction = baseline new material − actual new material, compared only for the same material type
  and unit. Unit-level or cross-order aggregate reductions are unavailable if any included material type or order
  has no comparable baseline.
- Reduction % = reduction / baseline × 100 (only when baseline > 0 and both material type and unit are comparable).
- Customer savings = comparable conventional quotation − selected price (may be negative; unavailable if no comparable quote).
- Estimated commission = order value × commission rate (default 5%, `platform_settings`). Artisan proceeds before
  operating costs = order value − commission. These are estimates, not collected revenue or profit.
- Completed repairs = count of confirmed completed repair orders.
- Completed furniture repairs are counted only from customer-confirmed completed orders.
- Material quantities remain separated by unit, material type and new/recovered condition; no conversions are inferred.
- Repairs and reuse can extend product life and may reduce demand for new materials. No carbon, tree, forest-area or
  landfill claims are calculated. SDG 12 primary; SDG 8 and 11 supporting.

## Demonstration fixture (labelled demo data)
20 reusable bags: conventional UGX 280,000 / 4 kg new fabric; circular UGX 240,000 / 1 kg new + 3 kg recovered.
Expected: savings UGX 40,000, reduction 75%, 5% commission UGX 12,000.

An optional furniture software-test fixture compares 20 kg of new timber with 15 kg reclaimed + 5 kg new timber.
Its calculated 75% comparable new-timber reduction is illustrative test data, not a carpentry estimate or a verified
real-world environmental outcome. It must not be inserted as a live demonstration transaction.

## Out of scope
Payments, crypto/carbon credits, native apps, live chat, GPS tracking, complex admin dashboards, supplier marketplace,
social features, fake AI responses, fabricated users or environmental claims.
