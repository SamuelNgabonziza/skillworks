# SkillWorks — UI Guidelines

- Light, professional SaaS look. Tokens in `src/index.css` (`@theme`):
  forest `#14532D` (brand/headings), action `#16A34A` (primary buttons), mint `#DCFCE7` (selected/positive),
  app background `#F8FAFC`, ink `#0F172A`, white surfaces with `slate-200` borders.
- Font: Inter / system sans-serif. Rounded `lg` controls, `xl` cards, consistent 4/6-step spacing.
- Icons: Lucide only. Assets: local/original only (logo is an inline Lucide mark; no external image URLs).
- Layout: desktop sidebar (`lg+`), mobile sticky top bar with collapsible menu; content max-width 6xl; stacked cards on mobile.
- Every data view has loading (`Spinner`), empty (`EmptyState`), error/success/offline (`Alert`) states.
- Primitives live in `src/components/ui.tsx` (Button, Card, PageHeader, Field, Input, Textarea, Select, Badge, Alert, Spinner, EmptyState). Reuse them.
- No fake statistics, no decorative gradients or heavy animation. Estimates are labelled; missing data shows "Unavailable".
- Accessibility: labelled inputs, visible focus ring, `role="alert"` for errors, 40px minimum touch targets.
