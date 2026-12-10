# SKILLWORKS — MASTER ENGINEERING INSTRUCTIONS

## 1. Mission and development authority

Act as the primary senior full-stack software engineer responsible for implementing SkillWorks for IEEE CS SYP TechX Uganda 2026.

Project: SkillWorks.

Tagline: Empowering People. Preserving Resources.

Challenge: AI for Sustainability.

Competition track: Best Project Built with Devin.

Development philosophy: Prioritise one exceptional, fully functioning circular commerce transaction over ten unfinished features.

Build a complete, reliable, responsive hackathon MVP. Do not build an ordinary marketplace with decorative sustainability statistics or an AI chatbot without functional transactions.

You are responsible for implementation, integration, debugging, testing and technical documentation. The human team retains control of requirements, approvals, credentials and deployment decisions.

## 2. Existing infrastructure

Use the existing private GitHub repository named skillworks. Do not create another repository.

Use the existing SkillWorks Supabase project. Its project reference is pnppdridnghzakkmebzw. Verify that this is the intended project before applying changes.

The team has an existing Gemini API key and Vercel account.

Do not create replacement cloud projects, purchase services, activate paid features or change subscription settings.

Use environment variables and secure secrets. Never request credentials in ordinary chat messages, expose them in logs or commit them to GitHub.

The final frontend deployment will be through Vercel after human approval.

## 3. Mandatory technology stack

- React, TypeScript and Vite.
- Tailwind CSS.
- Supabase PostgreSQL.
- Supabase Auth.
- Supabase Storage.
- Supabase Edge Functions.
- Gemini API for runtime AI.
- Custom TypeScript algorithms for circular fulfilment.
- Vitest for unit testing.
- Playwright for end-to-end testing.
- GitHub for version control.
- Vercel for final frontend hosting.
- Lucide icons.

Choose compatible stable dependency versions. Commit the package lockfile. Do not change the technology stack without explaining a genuine blocker and obtaining approval.

## 4. Product definition

SkillWorks is an AI-powered circular commerce and manufacturing platform connecting customers and entrepreneurs with local artisans, existing workshop capabilities and suitable reusable materials.

Initial industry: textiles, clothing, bags and accessories.

The platform helps customers repair instead of replace where feasible, manufacture using recovered materials where suitable, and access existing manufacturing capacity without purchasing expensive machinery.

The environmental and economic benefits must be integrated into the actual transaction workflow.

## 5. Mandatory user roles

Customer or entrepreneur:
- Register and authenticate.
- Create production or repair requests.
- Review AI-generated structured requirements.
- Review matching workshops.
- Request and compare quotations.
- Select an offer and create an order.
- Track fulfilment.
- Confirm completion.
- View transaction-specific financial and sustainability outcomes.

Artisan or workshop:
- Register and authenticate.
- Create a workshop profile.
- Register production capabilities, equipment and availability.
- Manage usable material inventory.
- Receive relevant customer requests.
- Submit quotations.
- Accept or decline orders.
- Update fulfilment status.
- Record actual material use and completion.

Administrative privileges must be securely assigned. A separate advanced administrator dashboard is outside the mandatory scope.

Material suppliers are represented through workshop-managed inventories in this MVP. Do not build a separate supplier marketplace.

## 6. Flagship transaction

Implement this complete production workflow first.

A customer requests 20 branded reusable bags using suitable recovered fabric if available.

The customer enters natural-language requirements and optionally uploads a reference image.

Gemini extracts structured requirements, including request type, product, quantity, dimensions, colour, material preferences, budget, deadline and special requirements.

The customer reviews and corrects the extracted information.

The circular fulfilment engine identifies compatible workshops and available materials.

Suitable artisans receive the request and submit actual database-backed quotations.

The customer compares quotations, selects an offer and creates an order.

The selected artisan accepts the order, records progress and submits fulfilment details, including actual new and recovered materials used.

The customer confirms completion.

The application calculates financial outcomes, material reuse and comparable new-material reductions.

Persist every stage in Supabase.

Support repair requests through the same transaction architecture without creating a second independent system.

## 7. Core application screens

Build a minimal but complete responsive interface containing:

Public landing page:
- SkillWorks branding.
- Clear explanation of the problem and solution.
- Sign-in and registration actions.
- Explanation of repair, reuse and production.

Customer interface:
- Dashboard.
- Intelligent request creation and review.
- My requests and matching results.
- Quotation comparison.
- Order details and progress.
- Recorded financial and sustainability impact.

Artisan interface:
- Dashboard.
- Workshop profile and capabilities.
- Materials inventory.
- Incoming requests and quotation submission.
- Order fulfilment and completion.

Combine related screens where appropriate. Avoid unnecessary navigation destinations, empty pages and duplicate features.

## 8. Professional UI/UX requirements

Use a professional, modern and accessible light-themed SaaS interface.

Colour palette:
- Primary forest green: #14532D.
- Action green: #16A34A.
- Light mint: #DCFCE7.
- Application background: #F8FAFC.
- Primary text: #0F172A.
- White content surfaces and restrained neutral borders.

Use Inter or a suitable system sans-serif.

Use consistent rounded corners, spacing, button styles, readable typography and Lucide icons.

Desktop: sidebar navigation and spacious content layouts.

Mobile: responsive navigation and readable stacked cards.

Provide clear loading, empty, error, offline and success states.

The application should work well on ordinary Android phone browsers and desktop computers.

Use locally stored, appropriately licensed or original visual assets. Do not use unreliable external image URLs or copyrighted brand assets without permission. Use clean illustrations or placeholders where authentic photographs are unavailable.

Use existing SkillWorks branding assets if supplied.

Avoid excessive gradients, animations, decorative cards and fake dashboard statistics.

## 9. Database architecture

Prepare version-controlled SQL migrations before modifying the existing database.

Design the following minimal relational entities:

- profiles
- workshops
- workshop_capabilities
- materials
- requests
- request_matches
- quotations
- quotation_materials
- orders
- order_events
- material_usage
- impact_records

Use UUID identifiers, timestamps, foreign keys, constraints and appropriate indexes.

Use integer UGX values for money and appropriate precision for quantities.

Separate material categories, new and recovered material conditions, available quantities and units.

Store quotation snapshots so accepted order prices and material commitments cannot silently change later.

Store evidence provenance, whether data is estimated or measured, and whether records are demonstration or verified real-world data.

Implement safe atomic order acceptance and material reservation logic. Prevent double acceptance, overselling, invalid quantities and duplicate impact records.

Define permitted order state transitions:

pending_acceptance → accepted → in_progress → ready_for_confirmation → completed.

Support controlled rejection and cancellation.

Release reservations when appropriate.

Use database constraints and transactional server-side operations for critical changes.

Avoid destructive migrations and preserve any existing project data.

## 10. Authentication and security

Implement Supabase Auth with role-based access.

Enable Row Level Security on every application table exposed through the Data API.

Create explicit grants and RLS policies for authorised operations.

Customers can manage their own requests and orders.

Artisans can manage their own workshop, material inventory, quotations and assigned orders.

Expose only the information necessary for matching and fulfilment.

Prevent clients from granting themselves administrator privileges.

Validate ownership and permissions server-side for financial calculations, order transitions and completion.

Use private Storage buckets and appropriate object access policies for customer reference images.

Validate upload size, MIME type and ownership.

Keep Gemini API keys and privileged Supabase credentials server-side.

Never expose service-role keys or database passwords in VITE environment variables.

Provide a placeholder-only .env.example and exclude real environment files from Git.

Protect authenticated Edge Functions using validated user sessions. Configure appropriate CORS, input validation, rate limits and safe error handling.

## 11. Gemini Requirements Engine

Implement Gemini integration inside a Supabase Edge Function.

Use the configured GEMINI_API_KEY secret.

Choose a currently supported, cost-effective Gemini model that supports the required structured output and optional image input. Verify model availability and quota rather than guessing.

Use a strict JSON schema to extract:

- Request type.
- Product category.
- Quantity.
- Dimensions.
- Colour.
- Intended use.
- Required materials.
- Material preferences.
- Budget in UGX.
- Deadline.
- Special requirements.
- Missing information.
- Uncertain image observations.

Validate the model output against the application schema.

Never invent missing quantities, suppliers, prices, materials or deadlines.

The customer must approve or correct extracted requirements.

Treat model input as untrusted data. Do not allow user text or image content to override system instructions.

Do not allow Gemini to independently approve materials, execute transactions or fabricate environmental outcomes.

If Gemini fails or quota is exhausted, provide manual structured entry with a clear AI-unavailable message.

Do not simulate a successful AI response when no actual API request succeeded.

## 12. Circular Fulfilment Engine

Implement deterministic matching in TypeScript, executed authoritatively on the backend where appropriate.

Generate only applicable alternatives:

- Repair existing products.
- Produce using suitable recovered materials.
- Produce using conventional new materials.

First apply hard eligibility constraints:

- Relevant workshop capabilities.
- Product and material compatibility.
- Adequate available quantity.
- Required production capacity.
- Availability and delivery constraints.
- Required quality and condition.
- Budget limits where explicitly mandatory.

Never recommend incompatible or insufficient materials.

After eligibility filtering, rank comparable options using normalised values:

Score = 0.35 × cost affordability + 0.35 × resource conservation + 0.20 × delivery suitability + 0.10 × location suitability.

Document the normalisation rules and treatment of missing data. Do not fabricate location distances. Use available location information or transparently mark location suitability as unknown.

Resource conservation must use comparable material requirements or applicable repair indicators, not invented environmental scores.

Explain why each option is recommended.

Distinguish preliminary workshop recommendations from confirmed quotations. Do not present estimated prices as artisan-confirmed offers.

Allow the customer to choose any feasible alternative.

This is a transparent MVP ranking heuristic, not a certified lifecycle assessment.

## 13. Quotations and fulfilment

Artisans must submit quotation records with:

- Request reference.
- Workshop reference.
- Total price in UGX.
- Expected completion date.
- Production or repair method.
- Material requirements.
- New and recovered material quantities.
- Relevant assumptions.
- Quotation validity.

Customers must be able to compare quotations on equivalent requirements.

Accept exactly one quotation per order.

Store immutable accepted quotation details.

Require artisan acceptance, progress updates and recorded material use.

Require customer confirmation before final completion metrics are counted.

Do not implement real payment processing. Record transaction values and estimated commission only.

## 14. Sustainability and economic intelligence

Sustainability is mandatory core functionality.

Implement mathematically correct metrics:

Recorded recovered material used = sum of measured recovered material quantities used in completed transactions.

Comparable new-material reduction = conventional baseline new-material requirement minus actual new material used.

Percentage reduction = (baseline new material − actual new material) / baseline new material × 100, when the baseline is positive and comparable.

Customer savings = comparable conventional quotation − selected transaction cost.

Estimated platform commission = completed order value × configured commission rate.

Artisan proceeds before operating costs = order value − estimated commission.

Default illustrative commission rate: 5%.

Completed repairs = number of confirmed completed repair orders.

Do not count projected impact as completed impact.

Do not count rejected orders, cancelled orders or incomplete orders as environmental achievements.

Do not double-count reused materials across transactions.

Display unavailable metrics as unavailable when evidence is missing.

Show negative savings honestly where applicable.

Distinguish gross proceeds from profit and estimated commissions from collected revenue.

Never claim specific carbon emissions avoided, trees saved, landfill diversion or environmental superiority without suitable supporting data.

Primary alignment: SDG 12.

Supporting alignment: SDG 8 and SDG 11.

## 15. Demonstration data

Create a clearly labelled, reproducible demonstration dataset.

Include test customer and artisan accounts created through authorised methods, compatible workshop capabilities, conventional materials, suitable recovered materials and example quotations.

Do not pretend fictional artisans or transactions are verified real businesses.

Use the following illustrative comparison:

20 reusable bags.

Conventional quotation: UGX 280,000.

Circular quotation: UGX 240,000.

Conventional new fabric requirement: 4 kg.

Circular new fabric requirement: 1 kg.

Recovered fabric used: 3 kg.

Expected customer savings: UGX 40,000.

Expected new fabric reduction: 75%.

Estimated 5% commission: UGX 12,000.

These are demonstration fixtures, not real customer evidence.

Ensure real quotations and measured material data can replace these examples without code changes.

## 16. Repository organisation

Maintain the following structure:

skillworks/
- README.md
- AGENTS.md
- PROJECT_STATUS.md
- docs/PRODUCT_SPEC.md
- docs/ARCHITECTURE.md
- docs/UI_GUIDELINES.md
- docs/DEVIN_INSTRUCTIONS.md
- docs/ACCEPTANCE_TESTS.md
- docs/DEMO_SCRIPT.md
- src/components/
- src/pages/
- src/services/
- src/engine/
- src/utils/
- supabase/migrations/
- supabase/functions/
- tests/
- .env.example
- .gitignore

Add only the supporting configuration and source files necessary for a working application.

Record this master specification and all approved decisions in repository documentation.

Update PROJECT_STATUS.md after each major milestone.

## 17. Mandatory development milestones

Milestone A: Foundation.

Inspect the existing repository and environment.

Create a concise implementation plan and record it in the repository.

Set up dependencies, application structure, design system, database migrations, authentication and security policies.

Verify that the application builds and authentication works.

Present the implemented foundation, test results and outstanding blockers before proceeding.

Milestone B: Core transaction.

Implement workshop profiles, inventory, customer requests, matching data, quotations and complete order fulfilment.

Ensure two separate authenticated users can complete a database-backed transaction.

Test persistence, authorisation and invalid order transitions.

Present a working browser preview and test results.

Milestone C: AI and circular intelligence.

Implement the real Gemini integration, structured requirements validation, deterministic ranking engine and sustainability calculations.

Integrate these features into the complete transaction.

Test incompatible materials, insufficient inventory, AI failure, missing baselines and financial calculations.

Demonstrate a live Gemini request and explainable matching using database records.

Milestone D: Quality assurance.

Complete unit tests, integration checks, end-to-end testing and responsive interface review.

Fix genuine defects without unnecessary redesigns.

Prepare the application for Vercel deployment.

Document required deployment configuration.

Produce a concise final implementation report and pull request.

Do not deploy to Vercel or merge directly into main without human approval.

Pause at major milestones for review unless the human team explicitly authorises continued implementation.

## 18. Acceptance criteria

The product is not complete until:

- Customer registration and authentication work.
- Artisan registration and authentication work.
- Workshop capabilities and materials persist in Supabase.
- A customer can create and edit a request.
- Gemini processes a real request successfully.
- AI failure allows manual entry.
- Matching excludes unsuitable resources.
- Artisans submit database-backed quotations.
- Customers compare and accept quotations.
- Artisans accept and fulfil orders.
- Customers confirm completed orders.
- Sustainability metrics update from actual recorded transaction information.
- Financial calculations are correct.
- Data persists after refresh and sign-out.
- Unauthorised access is blocked.
- Concurrent acceptance does not create duplicate orders.
- Invalid state transitions are rejected.
- Key unit tests pass.
- End-to-end transaction tests pass.
- Production build and type checking pass.
- Mobile and desktop layouts are tested.
- GitHub commits and implementation evidence are available.

Distinguish automated test results, manually verified features and untested features.

Do not claim success for work that was not executed or verified.

## 19. Excluded features

Do not implement:

- Real payment processing.
- Cryptocurrency or carbon credits.
- Separate Android or iOS apps.
- Live chat.
- Delivery GPS tracking.
- Complex administrator dashboards.
- Dedicated supplier marketplace.
- Social networking.
- Multi-industry expansion.
- Notion integrations purely for branding.
- Fake AI responses.
- Fabricated users or environmental claims.

## 20. Development discipline and resource management

Use concise, precise implementation plans.

Keep dependencies minimal.

Do not repeatedly recreate working code.

Do not change the architecture or design unnecessarily.

Use Git branches and meaningful incremental commits.

Work on one milestone at a time.

Run targeted tests during development and the complete test suite before declaring completion.

Avoid unbounded retries and unnecessary parallel agents.

Report a concise blocker when credentials, permissions, quota or human decisions prevent progress.

Do not repeatedly consume usage attempting an operation that requires human intervention.

Do not purchase services or consume paid resources beyond the authorised allowance.

Preserve working functionality before adding optional improvements.

## 21. Competition deliverables

Prepare a reproducible live demonstration showing:

1. Customer submits a real natural-language request.
2. Gemini extracts and structures requirements.
3. Customer confirms requirements.
4. Circular matching engine identifies feasible resources.
5. Artisans provide quotations.
6. Customer compares and accepts an offer.
7. Artisan fulfils the order.
8. Customer confirms completion.
9. Sustainability and financial outcomes are calculated.

Document Devin's actual contributions, meaningful Git commits, pull requests, tests and browser previews.

Prepare docs/DEMO_SCRIPT.md with a concise presentation sequence and technical explanations.

Do not falsely claim verified customers, transactions or environmental outcomes.

The final product must remain maintainable without requiring Devin as a runtime dependency.

## 22. Begin execution

First inspect the existing GitHub repository and development environment.

Verify available configuration without displaying secrets.

Create and preserve the product specification, architecture, UI guidelines, development instructions, acceptance criteria and milestone status.

Identify any genuine access blockers.

Then begin Milestone A.

Implement a functional foundation rather than stopping at a conceptual plan.

Report the result, files changed, tests executed, current preview and any remaining blockers before starting Milestone B.

Our goal is a complete, credible and technically defensible sustainability product, not maximum feature count.