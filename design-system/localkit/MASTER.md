# LocalKit V18 Design System — Swiss Technical Instrument

LocalKit V18 reimagines the local web workbench as a precision hardware instrument inspired by **Teenage Engineering (OP-1 / TX-6)**, **Braun / Dieter Rams**, **Nothing OS**, **Linear / Vercel Geist**, and **Swiss International Typographic Style (Josef Müller-Brockmann)**.

- **Light Mode (Warm Instrument Grey)**: machined warm light-grey aluminum chassis (`#ecebe6`) with crisp `#121212` hairline partitions, elevated matte panels (`#f8f7f3`), and a high-contrast dark OLED readout block (`#161616`).
- **Dark Mode (Instrument Black — Nothing OS)**: deep obsidian instrument body (`#0e0e0e`) with `#181818` panels, subtle precision hairlines (`#5a5853` / `#2c2b29`), and `#050505` OLED readout blocks.
- **Rules, Not Shadows**: zero hard neo-brutalist offset shadows, zero blurs, zero gradients, zero external CDNs, and **0% idle CPU**.

All design tokens live in [`public/styles/tokens.css`](../../public/styles/tokens.css) and are consumed by [`public/styles/app.css`](../../public/styles/app.css).

---

## 1. Core Architectural Pillars

| Pillar | V18 Implementation |
| --- | --- |
| **Rules, Not Shadows** | Depth comes from 1px hairline rules (`--border` for primary chassis frames, `--border-mid` for interactive controls/cards, `--border-soft` for internal partitions). `--shadow-xs/sm/md` are `none`; `--shadow-hover` locks in a crisp 1px outer hairline (`0 0 0 1px var(--border-strong)`). Only floating overlays (`.job-drawer`, `.cmd-modal`, `.shortcuts-modal`, `.toast`) carry subtle ambient `--shadow-xl`. |
| **Single Signal Accent** | One functional accent: Signal Orange (`--signal`: `#ff5a1f` light / `#ff6a2b` dark) used strictly for primary action keys, LED indicators, active latches, progress meters, and focus rings. Text on `--signal` ALWAYS uses `--on-signal` (`#121212` / `#0e0e0e`, `>= 6.01:1`), never white. Orange text/links use accessible `--primary` (`#a83600` light / `#ff8a52` dark). |
| **Swiss Typography & Mono Telemetry** | Self-hosted `Inter Variable` for both display (`600–650`, tight `--track-display: -0.045em`) and body UI; `JetBrains Mono Variable` uppercase (`--track-label: 0.08em`, `tabular-nums`) for channel numbers, indices, counters, hardware badges, and OLED readouts. |
| **Machined Geometry** | Tight hardware radii (`--radius-xl: 8px`, `--radius-lg: 6px`, `--radius-md: 4px`, `--radius-sm/xs: 3px`, `--radius-2xs: 2px`). Circles reserved strictly for LED status dots and rotary dial geometry. |
| **OLED Readout & Dot-Matrix Surfaces** | `.hero-spec-strip` renders as an authentic dark OLED readout (`--lcd-bg`, `--lcd-fg`, 1px translucent vertical dividers, signal-orange channel LED). Static inline SVG grid/dot-matrix data URIs (`--poster-dots-main` 120px engineering grid, `--poster-dots-sidebar` 8px matrix, `--poster-dots-stage` 12px matrix, `--poster-corner-graphic` crosshair target) run at 0% idle CPU. |
| **Mechanical Motion & Accessibility** | Tight mechanical timings (`--dur-fast: 120ms`, `--dur-base: 200ms`, `--dur-slow: 300ms`), `transform`/`opacity` only, full `prefers-reduced-motion` compliance, `.skip-link`, `scroll-padding-top`, `touch-action: manipulation`, `100dvh`, `16px` mobile inputs, `>= 44×44px` mobile touch targets, and 0px horizontal overflow down to 390px. |

---

## 2. Typography (Self-Hosted `/vendor/*.woff2`)

No external font requests. All fonts load locally from `/vendor/`:
- **Display & UI (`--font-display`, `--font-sans`)**: `Inter Variable` (`/vendor/inter.woff2`, weights `100 900`).
- **Technical Labels & Telemetry (`--font-mono`)**: `JetBrains Mono Variable` (`/vendor/jetbrains-mono.woff2`, weights `100 800`).
- **Alternate Grotesk (`--font-alt`)**: `Space Grotesk Variable` (`/vendor/space-grotesk.woff2`, weights `300 700`).

### Modular Scale Tokens
| Token | Value | Usage |
| --- | --- | --- |
| `--text-hero` | `clamp(2.25rem, 4.2vw, 3.6rem)` | Hero Swiss display headline (`weight: 650`, `line-height: 1.04`, `--track-display: -0.045em`) |
| `--text-h2` | `1.0625rem` | Numbered uppercase section headers |
| `--text-card` | `0.9375rem` | Tool card titles (`weight: 600`) |
| `--text-body` | `0.875rem` | Standard body copy & form controls |
| `--text-sm` | `0.8125rem` | Card descriptions & secondary UI |
| `--text-xs` | `0.75rem` | Hints, metadata, compact controls |
| `--text-micro` | `0.6875rem` | Uppercase mono eyebrows, section labels, index pills (`--track-label: 0.08em`) |

---

## 3. Color Palette & Surfaces

### Light Mode (`:root, [data-theme='light']` — Warm Instrument Grey)
| Role | Token | Hex / Value | Notes |
| --- | --- | --- | --- |
| Canvas | `--bg` | `#ecebe6` | Warm machined instrument grey + 120px grid |
| Sidebar | `--bg-sidebar` | `#e6e4de` | Channel strip + 8px micro dot matrix |
| Elevated Panel | `--bg-elevated` | `#f8f7f3` | Hero chassis, cards, panels, modals, drawer |
| Surface Alt | `--bg-surface-alt` | `#f1f0eb` | Recessed inputs, segmented tracks, dropzones |
| Subtle / Hover | `--bg-subtle` / `--bg-hover` | `#e3e1da` / `#e8e6df` | Stage hover, key hover |
| Illustration Stage | `--illus-bg` | `#eceae4` | 12px dot-matrix stage behind 41 schematic SVGs |
| OLED Readout | `--lcd-bg` / `--lcd-fg` | `#161616` / `#f2f1ec` | Dark hardware readout strip (micro labels `#c7c5be`, `>10:1`) |
| Inks | `--ink` / `--ink-body` / `--ink-muted` / `--ink-subtle` | `#121212` / `#2e2d2a` / `#4f4d48` / `#5f5d57` | All `>= 4.5:1` across light surfaces |
| Hairlines | `--border` / `--border-mid` / `--border-soft` | `#121212` / `#a9a69d` / `#cfccc3` | 1px hierarchy (chassis / control / internal) |
| Signal Orange | `--signal` / `--signal-hover` / `--on-signal` | `#ff5a1f` / `#ff7038` / `#121212` | Primary fills, LEDs, focus (`6.01:1` ink-on-signal) |
| Orange Ink | `--primary` / `--primary-hover` / `--primary-soft` | `#a83600` / `#8f2e00` / `#ffe6da` | Accessible orange text & links |
| Technical Blue | `--accent` / `--accent-hover` / `--accent-soft` | `#2950bf` / `#2447a8` / `#e1e8fb` | Secondary technical accent |

### Dark Mode (`[data-theme='dark']` — Instrument Black / Nothing OS)
| Role | Token | Hex / Value | Notes |
| --- | --- | --- | --- |
| Canvas | `--bg` | `#0e0e0e` | Deep instrument black + subtle 120px grid |
| Sidebar / Topbar | `--bg-sidebar` / `--topbar-bg` | `#121212` | Recessed instrument frame |
| Elevated Panel | `--bg-elevated` | `#181818` | Cards, panels, hero chassis, overlays |
| Surface Alt | `--bg-surface-alt` | `#1d1d1d` | Recessed input wells & segmented tracks |
| Subtle / Hover | `--bg-subtle` / `--bg-hover` | `#222222` / `#242424` | Interactive states |
| Illustration Stage | `--illus-bg` | `#141414` | Dark matte dot-matrix stage |
| OLED Readout | `--lcd-bg` / `--lcd-fg` | `#050505` / `#f2f1ec` | Deep obsidian readout strip |
| Inks | `--ink` / `--ink-body` / `--ink-muted` / `--ink-subtle` | `#f2f1ec` / `#d9d7d0` / `#aeaba3` / `#9a978f` | Warm off-white hierarchy |
| Hairlines | `--border` / `--border-mid` / `--border-soft` / `--border-strong` | `#5a5853` / `#43423e` / `#2c2b29` / `#f2f1ec` | Crisp non-glaring dividers |
| Signal Orange | `--signal` / `--signal-hover` / `--on-signal` | `#ff6a2b` / `#ff8250` / `#0e0e0e` | Primary keys & LEDs (`6.76:1` ink-on-signal) |
| Orange Ink | `--primary` / `--primary-hover` / `--primary-soft` | `#ff8a52` / `#ffa478` / `#3a1c0e` | Accessible orange text & links |

---

## 4. Category Channels & Semantic Status

Category colors appear strictly as functional channel LEDs (`--cat-*-led`, `6px` squares in sidebar / section headers / command palette) and compact category tags (`--cat-*-fg` on `--cat-*-bg`).

| Category | Light (`bg` / `fg` / `led`) | Dark (`bg` / `fg` / `led`) |
| --- | --- | --- |
| Media (`media`) | `#ffe6da` / `#a83600` / `#ff5a1f` | `#3a1c0e` / `#ff9a66` / `#ff6a2b` |
| Image (`image`) | `#e1e8fb` / `#2447a8` / `#3a6df0` | `#17223d` / `#8fb0ff` / `#5f8bff` |
| Document (`document`) | `#ece6fb` / `#5634b8` / `#8a63f0` | `#241b3f` / `#bba5ff` / `#a083ff` |
| Audio (`audio`) | `#dff1e7` / `#006b45` / `#13b07a` | `#0f2e22` / `#5fd6a2` / `#2fd08f` |
| Utility (`utility`) | `#fbefc9` / `#7d5600` / `#f2b400` | `#33290d` / `#f5c84a` / `#ffc61a` |

| Semantic Status | Light (`bg` / `fg` / `border`) | Dark (`bg` / `fg` / `border`) |
| --- | --- | --- |
| OK (`--ok-*`) | `#dff1e7` / `#006b45` / `#006b45` | `#0f2e22` / `#5fd6a2` / `#3fbf88` |
| Warning (`--warn-*`) | `#fbefc9` / `#7d5600` / `#7d5600` | `#33290d` / `#f5c84a` / `#d9a91f` |
| Error (`--err-*`) | `#fde3df` / `#b4231b` / `#b4231b` | `#3a1714` / `#ff9a90` / `#f0675b` |
| Info (`--info-*`) | `#e1e8fb` / `#2447a8` / `#2447a8` | `#17223d` / `#8fb0ff` / `#6a92f5` |

---

## 5. Adaptive Technical Schematic SVG Tokens (`--sv-*`)

All 41 inline SVG tool illustrations in `public/assets/illustrations/` consume 10 CSS custom properties for instant light/dark adaptation:

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `--sv-bg` | `#eceae4` | `#141414` | Schematic plate background |
| `--sv-card` | `#f8f7f3` | `#1f1f1f` | Component body fill |
| `--sv-ink` | `#121212` | `#ece9e2` | Primary 1.25–1.5px technical linework & mono labels |
| `--sv-shadow` | `#cfccc3` | `#050505` | Subtle 1px under-rule accent |
| `--sv-accent` | `#ff5a1f` | `#ff6a2b` | Single signal element per drawing |
| `--sv-accent-soft` | `#ffd2bf` | `#4a2312` | Secondary signal highlight |
| `--sv-tint` | `#dfddd6` | `#2a2a2a` | Secondary matte component fill |
| `--sv-tint-2` | `#d6dff5` | `#1d2436` | Cool technical panel counterpoint |
| `--sv-muted` | `#6a6862` | `#8f8c85` | Registration ticks, crosshairs, dashed paths |
| `--sv-on-accent` | `#121212` | `#0e0e0e` | Label ink on `--sv-accent` |

---

## 6. Component & Performance Contracts

- **Zero Idle CPU**: `public/styles/app.css` contains **0** `backdrop-filter`, **0** `will-change`, **0** `gradient(`, **0** `@keyframes`, and **0** hard offset box-shadows. All 41 inline SVG illustrations remain `animation-play-state: paused !important` until `.tool-card:hover`, `.tool-card:focus-visible`, or inside `.tool-header-illus`.
- **Signature Component Patterns**:
  - **Brand Mark (`.brand-mark`)**: Machined 1.5px Swiss instrument frame housing a rotary encoder dial, top horizontal status bar, and `#ff5a1f` signal LED dot.
  - **Segmented Glider (`.filter-pills.has-glider`)**: Recessed `--bg-surface-alt` track with a solid `--ink` sliding `.filter-glider` behind active chip labels rendered in `--bg-elevated`.
  - **Hardware Keys (`.icon-btn`, `.btn`, `.btn-primary`, `.queue-trigger`, `.toggle-chip`)**: Crisp 1px borders with `translateY(1px)` + `--shadow-press` mechanical actuation.
  - **Mobile Responsive & A11y**: `60px` topbar at `<= 820px`, slide-over sidebar with `.sidebar-backdrop`, `16px` font-size on inputs/selects/textareas at `<= 768px`, `>= 44×44px` interactive touch targets, wrapping `.tool-header` at `<= 680px`, and guaranteed `scrollWidth <= clientWidth` at `390px`.
