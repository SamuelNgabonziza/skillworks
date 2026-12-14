# SkillWorks — UI Guidelines

- Premium, accessible nature palette in `src/index.css` (`@theme`): forest `#17491f`, leaf `#78a936`, warm orange
  `#c84b0e`, mint `#e6edc7`, warm cream `#fff7ec`, timber `#8a6343`, dark readable text and neutral surfaces.
- Font: locally bundled Nunito Variable (`@fontsource-variable/nunito`, SIL OFL 1.1); the Latin and Latin Extended
  subsets are used, with the license retained at `public/fonts/Nunito-OFL.txt`.
- Icons: Lucide plus the inline SkillWorks circular-leaf mark. Photography is local, licensed and optimized; do not
  use remote image URLs in the app.
- Layout: desktop sidebar (`lg+`), mobile sticky top bar with collapsible menu; content max-width 6xl; stacked cards on mobile.
- Every data view has loading (`Spinner`), empty (`EmptyState`), error/success/offline (`Alert`) states.
- Primitives live in `src/components/ui.tsx` (Button, Card, PageHeader, Field, Input, Textarea, Select, Badge, Alert, Spinner, EmptyState). Reuse them.
- No fake statistics or heavy animation. Restrained organic gradients, leaf details and natural material textures may
  support the brand, but are decorative only and never imply measured environmental outcomes. Estimates are labelled;
  missing data shows "Unavailable".
- Accessibility: labelled inputs, visible focus ring, `role="alert"` for errors, 40px minimum touch targets.

## Refinement 03A — global design system and landing page
- Global Nunito typography, palette tokens and shared component styling are implemented. Visible role labels use
  “Service Provider”; internal role values, routes, API contracts and database identifiers remain unchanged.
- The responsive landing page leads with furniture restoration, extended furniture life and reclaimed timber while
  keeping bags, clothing, textiles and other supported categories visible.
- The locally bundled Nunito font, natural palette, circular-leaf mark and Service Provider terminology remain in use.
- This milestone does not redesign dashboard layouts, quotation pages or order lifecycle screens.

## Refinement 03A.1 — compact homepage and release preparation
- The landing headline is “Give things a longer life.” The hero is shorter, and the category cards appear immediately
  below it. Furniture restoration remains the visual conservation focus without presenting the product as
  furniture-only.
- Customer actions for production and repair are immediately available. Each supported product category links to the
  existing request workflow with its category preselected; registration and sign-in preserve only safe `/app` return
  paths. The furniture card is non-interactive while the furniture feature gate is off.
- Local optimized WebP photos are illustrative only, not current SkillWorks listings or outcome evidence. Public
  imagery shows East African makers and workshops (Uganda first) so the product reads as local. People photos are
  from Wikimedia Commons under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); they were resized and
  cropped to WebP, and the derivatives stay under the same licence:
  - `public/images/furniture-workshop.webp` (hero, dashboard, social preview) — Shona Kobuyambi,
    [Young female carpenter 01](https://commons.wikimedia.org/wiki/File:Young_female_carpenter_01.jpg), Uganda.
  - `public/images/timber-carpentry.webp` (furniture) — Zavuga chrispus,
    [Carpentery](https://commons.wikimedia.org/wiki/File:Carpentery.jpg), Uganda.
  - `public/images/tailoring-uganda.webp` (clothing) — Kateregga1,
    [A woman tailoring clothes in Uganda](https://commons.wikimedia.org/wiki/File:A_woman_tailoring_clothes_in_Uganda.jpg).
  - `public/images/bag-making.webp` (bags) — Wuzyprod,
    [African tailor sewing a leather bag](https://commons.wikimedia.org/wiki/File:African_tailor_sewing_a_leather_bag.jpg),
    Senegal. This broad African maker image complements the Uganda-focused craft photography.
  - `public/images/tailor-workshop.webp` (home textiles) — Yemi festus,
    [An African tailor](https://commons.wikimedia.org/wiki/File:An_African_tailor.jpg), Nigeria.
  - `public/images/woven-bag.webp` (accessories) — Delight Dzansi,
    [Unsplash photo RhElxpk8WNg](https://unsplash.com/photos/a-colorful-bag-with-a-handle-RhElxpk8WNg), [Unsplash License](https://unsplash.com/license).
  - `public/images/furniture-chair.webp` remains the chair illustration from Unsplash photo `1598300056393-4aac492f4344`.
- Each Wikimedia derivative is an adapted WebP crop/resizing of the named source. Credits, source links and the
  [CC BY-SA 4.0 licence](https://creativecommons.org/licenses/by-sa/4.0/) are retained here; reused derivatives must
  also retain this attribution and remain available under CC BY-SA 4.0 or a compatible licence.
- Canonical URL and homepage sitemap generation require an explicitly configured, confirmed HTTPS `PUBLIC_SITE_URL`.
  The current production domain is unknown, so no production URL is embedded. Authenticated and auth pages are
  non-indexable; only the homepage is eligible for the generated sitemap.

## Remaining approved design requirements
- Continue using Nunito globally and “Service Provider” in visible interface text; keep the internal role name unchanged.
- Use premium natural photography and subtle forest/resource-conservation imagery.
- Prefer simple everyday English, minimal text and scrolling, clear primary actions, and mobile-first layouts.
- Use modern confirmation dialogs and visual sustainability/economic impact reporting.
- Prioritize furniture restoration, extended furniture life and responsibly reclaimed timber as the environmental
  story. Keep bags, textiles and all other supported categories visible and accessible within the existing platform.
- Use imagery and copy to explain repair/reuse and material choice; forest imagery is atmosphere, not evidence that a
  forest outcome was measured or achieved.
- Design references in `docs/design-references/` are inspiration only, not production assets or exact specifications.
  Reviewed all 11: `01-landing-page.png`, `02-create-request.png`, `03-quotation-comparison.png`,
  `04-provider-dashboard.png`, `Customer experience.jpg`, `Order experience.jpg`, `Provider experience.jpg`,
  `Sustainability experience.jpg`, `bag.jpg`, `chair.jpg`, and `table.jpg`. Their natural-wood photography, category
  presentation, request/review flow, comparison layout and order-progress dashboard are visual cues only. Do not
  reproduce unsupported statistics, tree counts, foreign currencies, invented navigation or incorrect locations.
- Sustainability visuals must distinguish projections from customer-confirmed completed outcomes and show the
  evidence basis: recorded material quantities with provenance, same-type/same-unit baselines for reductions, or
  completed repair records for repair counts. Do not invent conversions, tree/carbon/forest claims, or independently
  verified achievements.

## Final visual refinement
- The visual identity uses brighter forest green and leaf accents, warm orange primary actions, cream page surfaces,
  soft organic gradients and low-contrast leaf decoration. Nunito, focus indicators, touch targets and mobile layouts
  remain part of the shared system.
- Shared buttons, cards, fields, page headings and the authenticated application shell carry these styles across
  the landing page, authentication, Customer, and Service Provider screens, including request/review, matching,
  quotations, workshop/inventory, order tracking, dialogs, notifications and impact reports. Public landing cards
  retain the existing supported categories only: furniture, bags, clothing, accessories and home textiles.
- Continue using the existing locally stored, licensed workshop photography. Photography is illustrative and must not
  be presented as a current listing or proof of a completed transaction. Decorative resource imagery is not impact
  evidence; sustainability wording remains tied to recorded outcomes.
- Do not add a separate settings or notifications destination unless it is approved as a product feature; existing
  account controls, badges and alert states use the shared design system.

## Refinement 03B.1 + consolidated UI handover
- The customer dashboard is implemented locally on `feat/refinement-03b-customer-journey`: prominent Make/Repair
  actions, compact category photography, real customer requests/quotations/orders, clear empty states, and
  customer-confirmed impact separated from demonstrations. Furniture remains a non-interactive “In testing” tile
  while the release flag is off.
- Request creation is a short guided flow with request type, supported category, natural-language description,
  optional private reference image, AI extraction and manual continuation. AI suggestions remain drafts until
  customer confirmation; a visible retry/fallback route remains available.
- Requirement details beyond type/category/product/quantity are collapsed by default. Confirmed requirements collapse
  into a summary and expose Edit only while the request is still editable; submitted quotations continue to lock them.
- Request detail surfaces quotation availability before the requirement form. Quotes prioritize price, expected
  completion, material mix, comparable evidence and location; material types/units are not combined. Methods,
  assumptions and technical ranking details remain expandable. Preliminary matches are explicitly not offers.
- Important request, quote and order decisions use the shared native accessible `<dialog>` confirmation pattern.
  Order material recording sits before the ready action and compares reserved to entered quantities. Successful
  material and quotation submissions collapse with feedback; alternative quote routes remain available.
- The Service Provider dashboard now links directly to incoming work and workshop/inventory. Workshop profile and
  inventory save buttons are disabled when unchanged. Existing capabilities, quotations, provider order lifecycle
  and matching/inventory rules remain intact.
- Verification, limitations, and the next developer's continuation steps are maintained in `PROJECT_STATUS.md` and
  `docs/DEVIN_HANDOVER.md`. These screens are preserved on the review branch; no production deployment was made.

Remaining follow-up: visually review the provider incoming/quotation and full order lifecycle screens on desktop and
mobile; confirm page-level accessibility and browser behavior with an approved test account; and complete isolated
database integration tests before enabling furniture. Do not treat these UI refinements as approval to deploy or to
change hosted configuration.
