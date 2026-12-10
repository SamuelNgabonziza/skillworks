# SkillWorks — Demo Script (about 6 minutes)

Use the customer and Service Provider demo accounts shared privately by the project owner. Do not publish account
identifiers or passwords. Run `npm run seed:demo` first so the demo workshop has 3 kg recovered and 20 kg new cotton
canvas. Use two browser windows (or one normal and one private window), one per role.

The final outcome is explicitly labeled as illustrative demonstration data. It is not evidence of independently
verified real-world environmental achievements. Estimated order finances are not payments; SkillWorks processes no
payments or commissions.

1. **Problem (30 s).** Textile waste and idle artisan capacity: customers buy new; workshops hold usable offcuts.
2. **Artisan context (30 s).** Artisan → *Workshop & materials*: bag production capability (60 bags/week,
   0.2 kg canvas per bag), recovered navy canvas offcuts 3 kg, new canvas 20 kg.
3. **Natural-language request (45 s).** Customer → *New request*: “I need 20 navy tote bags with our logo for a
   conference. Recovered canvas preferred. Budget about UGX 260,000, needed in three weeks.” Optionally attach a photo.
   Click **Extract with AI**.
4. **AI extraction, human confirmation (45 s).** Gemini fills category, quantity, materials, budget, deadline and lists
   missing information. Point out the provenance note: AI only suggests; the customer edits and clicks
   **Confirm and find Service Providers**, then **Confirm and find providers** in the dialog. (If AI is unavailable the page says so and the same form is filled manually.)
5. **Deterministic matching (45 s).** The circular engine shows eligible routes with explanations: “recovered material
   covers 75% of the 4 kg needed”, capacity/deadline fit, and excluded options with reasons. Weights: cost 35%,
   resource conservation 35%, delivery 20%, location 10%. These are preliminary; prices come from quotations.
6. **Quotations (45 s).** Artisan → *Incoming requests* → request: quote **recovered materials UGX 240,000**
   (3 kg recovered + 1 kg new, baseline 4 kg), then **Add alternative quotation** for **new materials UGX 280,000** (4 kg new).
7. **Compare and accept (30 s).** Customer refreshes: the recovered quote is recommended — UGX 40,000 cheaper and 75% less
   new material. **Accept this quotation** → **Accept quotation**; inventory is reserved atomically.
8. **Fulfilment (45 s).** Artisan → order: **Accept order** → **Start work** → record measured material use
   (prefilled with the reserved 3 kg recovered + 1 kg new; more than reserved is blocked) → **Save material use** →
   **Mark ready for customer**. Each step asks for confirmation in a dialog.
9. **Completion and impact (45 s).** Customer → **Confirm completion** (confirm in the dialog). The impact panel labels the outcome as
   demonstration data and shows 3 kg recovered material used, 75% less new material than the comparable baseline,
   estimated customer savings of UGX 40,000, estimated commission of UGX 12,000 (5%; not collected), and estimated
   provider proceeds before costs of UGX 228,000. No payment is processed. Refresh to show persistence; the dashboard
   keeps demonstration totals separate from non-demo customer-confirmed orders. No carbon or other unmeasured claims
   are made.

Close: SDG 12 (responsible consumption and production), supported by SDG 8 (decent work) and SDG 11 (sustainable cities).

## Furniture scenario (available once the owner enables the furniture flag in Vercel)
Covered by `tests/e2e/furniture.spec.ts` (desktop and Pixel 7, also run against the hosted backend). Do not seed these
values as real stock or present them as a completed real transaction. Provider: furniture production capability (Carpentry, max 200 × 100 × 120 cm, 20 kg timber per table),
30 kg reclaimed mahogany boards confirmed structurally suitable, 50 kg new mahogany. Customer: one dining table,
180 × 90 × 75 cm, hardwood timber, recovered preferred. The circular quote (UGX 900,000, 20 kg new-timber baseline)
reserves 20 kg reclaimed timber; recording 21 kg is blocked; 18 kg is recorded. Impact shows 18 kg recovered timber in
kg only, with no tree, carbon or unit-converted claims.
