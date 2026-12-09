# SkillWorks — Demo Script (about 6 minutes)

Accounts: `demo.customer@skillworks.example` and `demo.artisan@skillworks.example` (passwords held by the team; see
`docs/DEPLOYMENT.md`). Run `npm run seed:demo` first so the artisan has 3 kg recovered and 20 kg new cotton canvas.
Use two browser windows (or one normal and one private window), one per role.

1. **Problem (30 s).** Textile waste and idle artisan capacity: customers buy new; workshops hold usable offcuts.
2. **Artisan context (30 s).** Artisan → *Workshop & materials*: bag production capability (60 bags/week,
   0.2 kg canvas per bag), recovered navy canvas offcuts 3 kg, new canvas 20 kg.
3. **Natural-language request (45 s).** Customer → *New request*: “I need 20 navy tote bags with our logo for a
   conference. Recovered canvas preferred. Budget about UGX 260,000, needed in three weeks.” Optionally attach a photo.
   Click **Extract requirements with AI**.
4. **AI extraction, human confirmation (45 s).** Gemini fills category, quantity, materials, budget, deadline and lists
   missing information. Point out the provenance note: AI only suggests; the customer edits and clicks
   **Confirm and find artisans**. (If AI is unavailable the page says so and the same form is filled manually.)
5. **Deterministic matching (45 s).** The circular engine shows eligible routes with explanations: “recovered material
   covers 75% of the 4 kg needed”, capacity/deadline fit, and excluded options with reasons. Weights: cost 35%,
   resource conservation 35%, delivery 20%, location 10%. These are preliminary; prices come from quotations.
6. **Quotations (45 s).** Artisan → *Incoming requests* → request: quote **recovered materials UGX 240,000**
   (3 kg recovered + 1 kg new, baseline 4 kg) and **new materials UGX 280,000** (4 kg new).
7. **Compare and accept (30 s).** Customer refreshes: the recovered quote is recommended — UGX 40,000 cheaper and 75% less
   new material. **Accept this quotation**; inventory is reserved atomically.
8. **Fulfilment (45 s).** Artisan → order: **Accept order** → **Start work** → record measured material use
   (3 kg recovered, 1 kg new) → **Mark ready for customer**.
9. **Completion and impact (45 s).** Customer → **Confirm completion**. The impact panel shows values calculated from
   recorded data: 3 kg recovered material used, 75% less new material than the conventional baseline, customer saving
   UGX 40,000, platform commission UGX 12,000 (5%), artisan proceeds UGX 228,000. Refresh to show persistence; the
   dashboard totals update. No carbon or other unmeasured claims are made.

Close: SDG 12 (responsible consumption and production), supported by SDG 8 (decent work) and SDG 11 (sustainable cities).
