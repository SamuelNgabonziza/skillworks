# SkillWorks — Acceptance Tests

Status key: ✅ automated · 👁 manual · ⏳ untested. Updated per milestone (see `PROJECT_STATUS.md`).

| # | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| 1 | Customer registration and authentication | `tests/e2e/auth.spec.ts`, `tests/integration/auth-security.test.ts` | ✅ local |
| 2 | Artisan registration and authentication | same | ✅ local |
| 3 | Workshop capabilities and materials persist | | ⏳ |
| 4 | Customer can create and edit a request | | ⏳ |
| 5 | Gemini processes a real request | | ⏳ |
| 6 | AI failure allows manual entry | | ⏳ |
| 7 | Matching excludes unsuitable resources | | ⏳ |
| 8 | Artisans submit database-backed quotations | | ⏳ |
| 9 | Customers compare and accept quotations | | ⏳ |
| 10 | Artisans accept and fulfil orders | | ⏳ |
| 11 | Customers confirm completed orders | | ⏳ |
| 12 | Sustainability metrics from recorded transactions | | ⏳ |
| 13 | Financial calculations correct | | ⏳ |
| 14 | Data persists after refresh and sign-out | auth E2E (session); data persistence pending | 🚧 |
| 15 | Unauthorised access blocked | RLS integration tests | 🚧 (A-scope tables) |
| 16 | Concurrent acceptance does not duplicate orders | | ⏳ |
| 17 | Invalid state transitions rejected | | ⏳ |
| 18 | Key unit tests pass | `npm test` | 🚧 |
| 19 | End-to-end transaction tests pass | | ⏳ |
| 20 | Production build and type checking pass | `npm run build` | ✅ |
| 21 | Mobile and desktop layouts tested | Playwright desktop + Pixel 7 projects | 🚧 |
| 22 | Git commits and evidence available | branch `feat/skillworks-mvp` | 🚧 |
