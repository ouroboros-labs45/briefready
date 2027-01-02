# BriefReady — Design System Specification (`DESIGN.md`)

**Visual Direction:** Architectural Proofreader's Desk — Swiss grid precision meets editorial clarity. Cool daylight drafting vellum (`#F7F8FA`), pure sheet white (`#FFFFFF`), carbon blueprint ink (`#0C1220`), and one disciplined cobalt action signal (`#1D4ED8`). Zero AI beige, zero pill badges, zero decorative gradients.

## 1. Explicit Taste Dials
- **Variance (`6 / 10`):** Structured asymmetric split-pane workbench (`420px` sticky evidence column + fluid review workbench) paired with disciplined tabular ledgers and focused reading measures.
- **Motion (`4 / 10`):** Purposeful tactile feedback only (`120ms–180ms cubic-bezier(0.23, 1, 0.32, 1)` on `transform`, `opacity`, `color`, `border-color`, `background-color`). Never `transition: all`. Full `prefers-reduced-motion: reduce` support.
- **Density (`6 / 10`):** Airy editorial intake on first screen (`32px–48px` section separation), workbench-crisp density (`12px–16px` control padding, `4px` spatial grid) inside Studio and Briefs Archive.

## 2. Color Tokens (Primitive → Semantic)
All colors are defined strictly in `:root` inside `app/globals.css`. Zero literal hex values appear past `:root`.

| Token | Value | Role |
|---|---|---|
| `--canvas` | `#F7F8FA` | Primary application ground (cool daylight drafting alabaster) |
| `--sheet` | `#FFFFFF` | Elevated working sheet (source pane, editor, top bar) |
| `--recess` | `#EEF1F6` | Inset surfaces (inputs, recessed quote rails, code cells) |
| `--ink` | `#0C1220` | Primary carbon ink (contrast > 16:1 on `--sheet`) |
| `--ink-2` | `#334155` | Secondary reading copy |
| `--ink-3` | `#5B677B` | Supporting metadata and labels (≥ 5.2:1 contrast) |
| `--ink-4` | `#7C879B` | Disabled / subtle structural indices |
| `--line` | `rgba(12, 18, 32, 0.10)` | Quiet hairline structure |
| `--line-strong` | `rgba(12, 18, 32, 0.22)` | Control outlines and section boundaries |
| `--signal` | `#1D4ED8` | Primary interactive signal (active tab, primary CTA, focus ring) |
| `--signal-hover` | `#1E40AF` | Primary CTA hover |
| `--signal-wash` | `rgba(29, 78, 216, 0.07)` | Active selection wash |
| `--verified` | `#047857` | Epistemic Confirmed state (emerald ink) |
| `--verified-wash` | `rgba(4, 120, 87, 0.07)` | Confirmed surface tint |
| `--warn` | `#B91C1C` | Epistemic Unclear, Clash, and Vague underline signal |
| `--warn-wash` | `rgba(185, 28, 28, 0.07)` | Clash / Unclear surface tint |
| `--human` | `#3730A3` | Human-authored (`Decided by you`) provenance |
| `--human-wash` | `rgba(55, 48, 163, 0.07)` | Human decision tint |

## 3. Mathematical Corner Curvature Law (Zero Pills)
Generic `rounded-full` pills are banned across the entire system. Every corner radius follows the **Concentric Nesting Equation** on a 4px spatial grid:

$$r_{\text{inner}} = \max(0,\; r_{\text{outer}} - p_{\text{inset}})$$

Control aspect-curvature ratio is engineered at $\kappa = r / h = 4\text{px} / 40\text{px} = 0.10$ for crisp hardware precision:

| Token | Value | Application |
|---|---|---|
| `--r-frame` | `8px` | Outer major container / modal / workbench shell (`p = 4px` → inner `4px`) |
| `--r-surface` | `6px` | Standalone panel / alert frame (`p = 2px` → inner `4px`) |
| `--r-control` | `4px` | Buttons, inputs, textareas, selects (`h = 40px`, $\kappa = 0.10$) |
| `--r-mark` | `2px` | Sharp architectural status stamps (`1px` hairline border — never a pill) |

## 4. Typography (`better-typography` Verified)
- **Self-hosted zero-network-error families:** `Young Serif` (`--serif`, display H1/H2 only) + `Figtree` (`--text`, variable `300 900`, UI & body copy, floor weight `400` below `18px`) + system monospace (`--mono`, strictly for span indices `S1`, `S2` and offsets).
- **Scale & Unitless Line-Height:**
  - `H1`: `clamp(2rem, 3.6vw, 2.75rem)` / `1.12` / `-0.025em` / `text-wrap: balance`
  - `H2`: `1.375rem` (`22px`) / `1.24` / `-0.015em`
  - `H3`: `1.0625rem` (`17px`) / `1.32` / `600`
  - `Body`: `1rem` (`16px`) / `1.55` / `text-wrap: pretty` / `max-width: 68ch`
  - `Control / Input`: `1rem` (`16px`) on mobile (prevents iOS Safari zoom), `0.9375rem` (`15px`) on desktop
  - `Meta / Caption`: `0.8125rem` (`13px`) / `1.45` — sentence case, untracked (zero ALL-CAPS eyebrows!)
- **Tabular Numerals:** `font-variant-numeric: tabular-nums` enforced on all counters, latencies, day swings, and rupee estimates.

## 5. Multi-Page Information Architecture
1. **`/` (Studio):** Instant paste-and-review entry above the fold at `1280×800` → transitions seamlessly into the Split-Pane Verification Workbench (`Review`, `Brief`, `Checklist`, `Questions`), including 3-Lens Context, Effort-Swing + Private ₹ Day-Rate Risk Meter, and 1-click Save to Archive / Share to Commons.
2. **`/briefs` (Briefs Archive):** Multi-brief Swiss tabular ledger for all locally saved client briefs + 3 hand-written reference examples.
3. **`/commons` (Zero-Money Anti-LARP Commons):** Structured `Field Notes`, `Scope Playbooks` (1-click Load into Studio), and `Open Scoped Briefs`, enforced by a real-time Zero-Money & Anti-LARP guard.
4. **`/how-it-works` (Verification Architecture):** Interactive 5-gate pipeline inspector & live deterministic guardrail tester (speaker isolation, prompt injection, clash detection, negation checks).

## 6. Anti-Slop Ban List (Enforced)
- No AI beige (`#f3eee3`, `#f4f1ea`)
- No `rounded-full` pill badges or pill button spam
- No purple/blue gradients or glassmorphism blur decoration
- No tracked ALL-CAPS eyebrows above headings
- No middle-dot-joined metadata strings (`A · B · C`) or glued `→` arrows
- No one-sided decorative colored side-stripes on cards
- No emojis as UI icons (1.5px consistent stroke SVG only)
- No nested card-inside-card stacks
