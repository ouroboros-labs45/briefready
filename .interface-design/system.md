# BriefReady — Interface Design System Ledger

## Intent & Domain
- **Human:** Independent freelancer, small agency builder, or student tech lead receiving a messy WhatsApp/email client request 10 minutes before replying.
- **Job:** Separate verbatim client facts from vague words, clashes, and missing decisions; approve verified claims; send 3–5 razor-sharp boundary questions; export a clean brief & checklist.
- **Feel:** Architectural proofreader's desk — crisp, quiet, exact, daylight-clear. Structure through hairline rules, typographic weight, and concentric geometry.
- **Signature Element:** The Epistemic Evidence Ledger — numbered client spans (`S1`, `S2`) with semantic underline grammar (solid ink = quoted fact, dashed crimson = vague smell, struck muted = excluded builder line) linked directly to structured brief entries with sharp `2px` architectural stamps.

## Architecture & Decisions
- **Depth Strategy:** Hairline borders (`1px solid var(--line)`) + whisper-light elevation only on primary sticky sheet (`0 1px 2px rgba(12,18,32,0.04)`). No heavy drop shadows, no mixed depth.
- **Spacing Grid:** `4px` base unit (`4 / 8 / 12 / 16 / 24 / 32 / 48px`).
- **Curvature Law:** Concentric nesting (`r_inner = max(0, r_outer - padding)`): `--r-frame: 8px`, `--r-surface: 6px`, `--r-control: 4px`, `--r-mark: 2px`. Strictly zero pills (`999px` banned).
- **Navigation Shell:** Single `56px` sticky top bar on `--sheet` with `1px solid var(--line)` bottom border, brand mark left, 4 primary routes (`Studio`, `Briefs`, `Commons`, `How it works`) with `2px` `--signal` bottom active rule, single contextual action right.

## Reusable Component Measurements
- **Top Navigation Bar:** `56px` h · `max-width: 1280px` · `0 24px` pad · `1px` bottom rule.
- **Primary Button (`.btn-primary`):** `40px` min-h (`44px` mobile) · `10px 18px` pad · `4px` radius (`κ = 0.10`) · `14px/600` · `--ink` bg / `--sheet` text → `--signal` hover · `scale(0.98)` active (`120ms`).
- **Secondary Button (`.btn-secondary`):** `40px` min-h · `9px 14px` pad · `4px` radius · `1px solid var(--line-strong)` · `--sheet` bg / `--ink` text.
- **Text Action (`.btn-ghost`):** `36px` min-h · `6px 8px` pad · `4px` radius · transparent bg → `--recess` hover.
- **Architectural Status Stamp (`.stamp`):** `2px` radius · `2px 7px` pad · `12px/600` sentence case untracked · `1px` hairline border.
- **Workbench Split Grid (`.split`):** `420px minmax(0, 1fr)` on `>= 1024px` (`gap: 32px`), stacking cleanly below `1024px`.
- **Ledger Table Row:** `1px solid var(--line)` top hairline · `14px 12px` cell padding · `tabular-nums` for counts.
