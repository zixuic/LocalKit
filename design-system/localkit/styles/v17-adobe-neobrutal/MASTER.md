# LocalKit V10 Design System — Eye-Comfort 2D Neo-Brutalist Workbench

An eye-comfort evolution of **Gumroad × Teenage Engineering × Risograph Print**: **Warm Oat Archival Paper** in Light mode and **Warm Matte Charcoal & Cocoa** in Dark mode. Zero stark `#000`/`#fff` buzzing, zero blinding white illustration boxes in Dark mode, softer ink borders (`2px` major / `1.5px` minor nested controls), capped hard zero-blur offset shadows (`2–6px`), muted Risograph category stamps, and 10 theme-adaptive `--sv-*` illustration tokens shared by all 37 animated SVGs — with **zero gradients**, **zero blurs**, **zero spotlights**, **zero grain textures**, **zero external URLs**, and **0% idle CPU**.

All design tokens live in [`public/styles/tokens.css`](../../public/styles/tokens.css).

## 1. The 6 Craft Pillars

| Pillar | Implementation in LocalKit V10 |
| --- | --- |
| **Art Direction & Eye Comfort** | Warm oat archival paper (`#f3ede2`) + warm cream sidebar (`#ebe3d5`) + soft oat cards (`#faf6ee`) in light mode; matte charcoal (`#1c1916` / `#211d1a` / `#27221e`) + cocoa illustration stages (`#2e2721`) in dark mode. Zero glaring `#ffffff` or `#000000` UI chrome. |
| **Advanced Typography** | Three self-hosted variable fonts from `/vendor/*.woff2` (`Space Grotesk Variable`, `Inter Variable`, `JetBrains Mono Variable`), fluid `--text-hero` clamp scale, optical modular scale (`--text-micro` to `--text-hero`), tight display tracking, tabular numerals for counters/sizes. |
| **Flat Print Materiality** | 100% opaque flat surfaces (`--topbar-bg`, `--glass-bg` alias `--bg-elevated`), zero `backdrop-filter`, zero gradients (`--hero-mesh: none`, `--primary-grad` solid), zero SVG noise (`--grain-texture: none`). |
| **Calmed Borders & Capped Shadows** | Solid `2px` softer borders (`#3a312a` light / `#6e6257` dark) on primary cards, panels, hero, buttons, modals, drawers, and topbar; calmed `1.5px` borders on minor nested elements (`.pill`, `.format-chip`, `.quick-launch-pill`, `.kbd`, `.nav-count`, `.tool-idx-badge`, `.shortcut-row`, `.fav-btn`). Hard zero-blur offset shadows capped `2–6px` (`#3f352d` light / `#120f0d` dark). |
| **Motion & Performance Design** | Snappy mechanical easings (`--ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1)`, `--ease-snap: cubic-bezier(0.22, 1, 0.36, 1)`) with tight timings (`130ms` / `210ms` / `320ms`). Zero continuous ambient animations, zero `will-change`, zero RAF loops. |
| **Adaptive SVG Illustrations** | All 37 inline SVGs consume 10 theme-adaptive `--sv-*` tokens so light mode renders warm oat print plates (`#f5e9d6` / `#fcf9f2`) and dark mode renders harmonious matte cocoa plates (`#2e2721` / `#383029`) with zero white flashes. Animations stay `paused` until hover/focus/header. |

## 2. Typography (Self-Hosted Local WOFF2)
No external font CDNs. Three variable faces served from `/vendor/`:
- **Display (`--font-display`)**: `Space Grotesk Variable` (`/vendor/space-grotesk.woff2`, weights `300 700`) — hero headline, section titles, brand mark, numeric callouts.
- **UI Body (`--font-sans`)**: `Inter Variable` (`/vendor/inter.woff2`, weights `100 900`) — labels, descriptions, navigation, controls.
- **Mono (`--font-mono`)**: `JetBrains Mono Variable` (`/vendor/jetbrains-mono.woff2`, weights `100 800`) — keyboard shortcuts, file sizes, timestamps, command metadata, code.

### Modular Scale Tokens
| Token | Size | Typical Usage |
| --- | --- | --- |
| `--text-hero` | `clamp(2.1rem, 3.2vw, 2.95rem)` | Main hero headline |
| `--text-h2` | `1.05rem` | Section headings & drawer headers |
| `--text-card` | `0.9375rem` | Tool card titles |
| `--text-body` | `0.875rem` | Body copy & form labels |
| `--text-sm` | `0.8125rem` | Secondary labels & card descriptions |
| `--text-xs` | `0.75rem` | Badges, metadata, hints |
| `--text-micro` | `0.6875rem` | Eyebrows, kbd caps, section kickers |

## 3. Color Palette & Surfaces

### Warm Orange Ramp (`--o-50` – `--o-900`, preserved legacy ramp)
| Token | Hex |
| --- | --- |
| `--o-50` | `#fff7ed` |
| `--o-100` | `#ffedd5` |
| `--o-200` | `#fed7aa` |
| `--o-300` | `#fdba74` |
| `--o-400` | `#fb923c` |
| `--o-500` | `#f97316` |
| `--o-600` | `#ea580c` |
| `--o-700` | `#c2410c` |
| `--o-800` | `#9a3412` |
| `--o-900` | `#7c2d12` |

### Light Default (`:root, [data-theme='light']` — Warm Oat Archival Paper)
| Role | Token | Value | Contrast on `--bg` / `--bg-elevated` |
| --- | --- | --- | --- |
| Canvas | `--bg` | `#f3ede2` | — |
| Sidebar | `--bg-sidebar` | `#ebe3d5` | — |
| Elevated Surface | `--bg-elevated` | `#faf6ee` | — |
| Subtle Surface | `--bg-subtle` | `#e7dccb` | — |
| Surface Alt | `--bg-surface-alt` | `#ece4d6` | — |
| Hover Surface | `--bg-hover` | `#e7dccb` | — |
| Topbar | `--topbar-bg` | `#f3ede2` | Flat opaque top chrome |
| Glass Alias | `--glass-bg` | `var(--bg-elevated)` | Flat opaque popovers & palette |
| Illustration Plate | `--illus-bg` | `#f5e9d6` | Warm oat plate for 37 SVGs |
| Display Ink | `--ink` | `#2b2520` | `12.98:1` / `14.03:1` |
| Body Ink | `--ink-body` | `#3c342e` | `10.46:1` / `11.31:1` |
| Muted Ink | `--ink-muted` | `#5c524a` | `6.53:1` / `7.06:1` |
| Subtle Ink | `--ink-subtle` | `#665b52` | `5.66:1` / `6.12:1` (`5.18:1` sidebar, `4.87:1` subtle) |
| Border | `--border` | `#3a312a` | Softer espresso-charcoal border |
| Soft Border | `--border-soft` | `#cabfae` | Internal rules & dividers |
| Strong Border | `--border-strong` | `#2b2520` | Active/focused outlines |
| Scrim | `--scrim` | `rgba(43, 37, 32, 0.48)` | Modal/drawer backdrop |
| Primary CTA | `--primary` | `#b84414` | `4.65:1` / `5.03:1`; hover `#9f3a11`; `--on-primary: #faf6ee` (`5.03:1`) |
| Accent | `--accent` | `#e07436` | Hover `#b84414`, soft `#f5e9d6`, `--on-accent: #2b2520` (`4.84:1`) |

### Dark Mode (`[data-theme='dark']` — Warm Matte Charcoal & Cocoa)
| Role | Token | Value | Contrast on `--bg` / `--bg-elevated` |
| --- | --- | --- | --- |
| Canvas | `--bg` | `#1c1916` | — |
| Sidebar | `--bg-sidebar` | `#211d1a` | — |
| Elevated Surface | `--bg-elevated` | `#27221e` | — |
| Subtle Surface | `--bg-subtle` | `#312a24` | — |
| Surface Alt | `--bg-surface-alt` | `#2b2520` | — |
| Hover Surface | `--bg-hover` | `#352e27` | — |
| Topbar | `--topbar-bg` | `#1c1916` | Flat opaque top chrome |
| Glass Alias | `--glass-bg` | `var(--bg-elevated)` | Flat opaque popovers & palette |
| Illustration Plate | `--illus-bg` | `#2e2721` | Warm matte cocoa (zero blinding white!) |
| Display Ink | `--ink` | `#e5dcd1` | `12.91:1` / `11.61:1` |
| Body Ink | `--ink-body` | `#d6cbc0` | `10.97:1` / `9.87:1` |
| Muted Ink | `--ink-muted` | `#bfb3a5` | `8.51:1` / `7.65:1` |
| Subtle Ink | `--ink-subtle` | `#a39688` | `6.06:1` / `5.45:1` (`4.89:1` subtle, `4.63:1` hover) |
| Border | `--border` | `#6e6257` | Calm warm taupe-stone border |
| Soft Border | `--border-soft` | `#433b34` | Internal dividers |
| Strong Border | `--border-strong` | `#87796c` | Active/focused outlines |
| Scrim | `--scrim` | `rgba(16, 13, 11, 0.72)` | Modal/drawer backdrop |
| Primary CTA | `--primary` | `#de7436` | `5.55:1` / `4.99:1`; hover `#e78a52`; `--on-primary: #1a1613` (`5.70:1`) |
| Accent | `--accent` | `#e08248` | Hover `#eab07a`, soft `#3d2c20`, `--on-accent: #1a1613` (`6.38:1`) |

## 4. Adaptive SVG Illustration Tokens (`--sv-*`)
All 37 inline animated SVGs reference these 10 CSS custom properties so illustrations adapt seamlessly between Light and Dark modes without duplicating SVG files or flashing bright paper boxes at night:

| Token | Light Value | Dark Value | Role |
| --- | --- | --- | --- |
| `--sv-bg` | `#f5e9d6` | `#2e2721` | Stage / backdrop fill |
| `--sv-card` | `#fcf9f2` | `#383029` | Primary paper / object fill |
| `--sv-ink` | `#2f2822` | `#dfd4c6` | Linework, glyphs, labels (`12.1:1` / `10.06:1` on `--sv-bg`) |
| `--sv-shadow` | `#3d342c` | `#14110f` | Solid zero-blur offset shadows |
| `--sv-accent` | `#d95d24` | `#de7436` | Primary terracotta-amber highlight |
| `--sv-accent-soft` | `#f2c395` | `#6e4527` | Soft amber secondary fill |
| `--sv-tint` | `#eed9bf` | `#45382c` | Warm neutral secondary panel |
| `--sv-tint-2` | `#d8e7ef` | `#2b3c47` | Cool muted slate counterpoint |
| `--sv-muted` | `#7a6d60` | `#a89a8b` | Subtle guide lines & ticks (`5.36:1` dark on `--sv-bg`) |
| `--sv-on-accent` | `#fcf9f2` | `#1a1613` | Text/glyphs placed on `--sv-accent` |

> UI overlays on `.tool-illus-stage` (`.tool-idx-badge`, `.fav-btn`) use `var(--bg-elevated)`, `var(--ink)`, `1.5px solid var(--border)`, and `var(--shadow-xs)` rather than hardcoded `#ffffff` / `#141210`, staying calm and legible in both modes.

## 5. Crisp 2D Radii, Calmed Borders & Capped Shadows
- **Major frames (`2px solid var(--border)`)**: `.tool-card`, `.panel`, `.hero-editorial`, `.hero-dropbay`, `.btn`, `.topbar`, `.job-drawer`, `.cmd-modal`, `.shortcuts-modal`, `.filter-bar`.
- **Minor nested elements (`1.5px solid var(--border)`)**: `.pill`, `.format-chip`, `.quick-launch-pill`, `.kbd`, `.nav-count`, `.tool-idx-badge`, `.shortcut-row`, `.fav-btn`.
- **Radii**: `--radius-xl: 12px` · `--radius-lg: 10px` · `--radius-md: 8px` · `--radius-sm: 6px` · `--radius-xs: 5px` · `--radius-2xs: 4px` · `--radius-pill: 999px`.
- **Hard Zero-Blur Offset Shadows** (capped `2–6px`, `#3f352d` light / `#120f0d` dark):
  - `--shadow-xs`: `2px 2px 0`
  - `--shadow-sm`: `3px 3px 0`
  - `--shadow-md`: `4px 4px 0`
  - `--shadow-lg`: `5px 5px 0`
  - `--shadow-xl`: `6px 6px 0`
  - `--shadow-hover`: `5px 5px 0`
  - `--shadow-cta`: `3px 3px 0`
  - `--shadow-press`: `1px 1px 0`
  - `--shadow-inset`: `none`
  - `--shadow-focus`: `3px 3px 0 #b84414` (light) / `3px 3px 0 #de7436` (dark)

### Disabled Ambient Effect Aliases (V8/V9 Compatibility)
- `--hero-mesh: none`
- `--spotlight-color: transparent`
- `--grain-texture: none`

## 6. Muted Risograph Category Stamps & Semantic Status Tokens
All category and status foregrounds clear WCAG AA (`>= 5.25:1` light, `>= 7.56:1` dark) on their flat stamp background.

| Category | Light (`bg` / `fg`) | Ratio (stamp / elev) | Dark (`bg` / `fg`) | Ratio (stamp / elev) |
| --- | --- | --- | --- | --- |
| Media (`--cat-media-*`) | `#f1dec7` / `#9c3b12` | `5.25:1` / `6.39:1` | `#3b2a1e` / `#e7bc92` | `7.82:1` / `9.00:1` |
| Image (`--cat-image-*`) | `#f2dce0` / `#96203d` | `6.26:1` / `7.58:1` | `#3a2329` / `#e6aeb8` | `7.65:1` / `8.33:1` |
| Document (`--cat-document-*`) | `#d9e6ee` / `#185173` | `6.70:1` / `7.91:1` | `#1e2f3b` / `#9cc6dc` | `7.56:1` / `8.64:1` |
| Audio (`--cat-audio-*`) | `#dae8dc` / `#215e37` | `6.09:1` / `7.16:1` | `#203126` / `#a1cda9` | `7.73:1` / `8.86:1` |
| Utility (`--cat-utility-*`) | `#ede3c5` / `#754b0f` | `5.92:1` / `7.03:1` | `#382f1d` / `#e3ca8a` | `8.21:1` / `9.81:1` |

| Status | Light (`bg` / `fg` / `border`) | Dark (`bg` / `fg` / `border`) |
| --- | --- | --- |
| OK (`--ok-*`) | `#dae8dc` / `#215e37` / `#215e37` | `#203126` / `#a1cda9` / `#68a877` |
| Warning (`--warn-*`) | `#ede3c5` / `#754b0f` / `#754b0f` | `#382f1d` / `#e3ca8a` / `#c9a653` |
| Error (`--err-*`) | `#f2dce0` / `#96203d` / `#96203d` | `#3a2329` / `#e6aeb8` / `#c97c8b` |
| Info (`--info-*`) | `#d9e6ee` / `#185173` / `#185173` | `#1e2f3b` / `#9cc6dc` / `#619ec0` |

## 7. Motion & Performance Discipline
- **Easings**: `--ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1)` · `--ease-snap: cubic-bezier(0.22, 1, 0.36, 1)`.
- **Durations**: `--dur-fast: 130ms` · `--dur-base: 210ms` · `--dur-slow: 320ms`.
- **0% idle CPU**: ZERO Lenis RAF loops, ZERO ScrollTrigger scroll listeners, ZERO `backdrop-filter`, ZERO `will-change`, ZERO radial dot-grid repaints, ZERO gradients, ZERO spotlight `pointermove` handlers, ZERO infinite ambient idle animations.
- **Render containment**: Keep `content-visibility: auto` on `.tool-card`.
- **37 inline cached SVG illustrations**: stay `animation-play-state: paused` when idle, `running` only on card hover/focus or inside an opened tool's `.tool-header-illus`.
- **Zero external URLs or CDNs**; UI icons use Lucide SVG icons (never emojis).
- **Full legacy/V8/V9 alias compatibility**: all previous tokens (`--fg*`, `--text-muted`, `--bg-surface-2`, `--bg-muted`, `--bg-hover`, `--topbar-bg`, `--bg-topbar`, `--glass-bg`, `--hero-mesh`, `--spotlight-color`, `--grain-texture`, `--surface`, `--border-strong`, `--scrim`, `--primary-grad`, `--primary-soft`, `--accent-*`, `--success*`, `--warning*`, `--danger*`, `--cat-*`, `--radius-*`, `--shadow-hover`, `--shadow-cta`, `--shadow-inset`, `--focus-ring`, `--topbar-h`, `--sidebar-w`, `--drawer-w`, `--transition*`) remain defined for all 37 plugins and `app.css`.


---

## V11 Palette Update — Clean Bright Daylight Paper & Neutral Slate Studio

Refreshed tokens in `public/styles/tokens.css` to remove muddy beige/brown warmth while keeping soft eye-comfort contrast, `2px` Neo-Brutalist ink frames, capped `2–6px` offset shadows, and all 37 adaptive `--sv-*` SVG illustrations:

- **Light (`:root, [data-theme='light']`)**: `#fafafa` canvas, `#f4f4f5` sidebar, `#ffffff` cards/topbar, `#fff9f2` illustration stage, `#18181b` ink, `#27272a` borders/shadows, `#c74306` vibrant primary (`#ffffff` text), `#f97316` accent, clean pastel category stamps.
- **Dark (`[data-theme='dark']`)**: `#18181b` canvas/topbar, `#1e1e22` sidebar, `#242429` cards, `#2a2a30` illustration stage, `#f4f4f5` ink, `#63636e` borders, `#0f0f12` offset shadows, `#f97316` primary (`#18181b` text), clean dark category stamps.
- **Adaptive SVGs**: Light `--sv-bg: #fff9f2`, `--sv-card: #ffffff`, `--sv-ink: #1f1f23`, `--sv-accent: #ea580c`; Dark `--sv-bg: #2a2a30`, `--sv-card: #34343c`, `--sv-ink: #e4e4e7`, `--sv-accent: #f97316`.


---

## V12 Palette Update — Adobe Spectrum 2 Bright Light & Dark Gray

Shifted tokens in `public/styles/tokens.css` to the lighter, airier **Adobe Spectrum 2** palette while keeping crisp 2D Neo-Brutalist structure, zero blurs/gradients, and all 37 adaptive `--sv-*` SVGs:

- **Light (`:root, [data-theme='light']`)**: `#ffffff` canvas/cards/topbar, `#f8f8f8` sidebar, `#fff8f1` SVG stage, `#222222` ink, `#464646` clean borders, soft gray resting shadows (`#d8d8d8`–`#c8c8c8`) snapping to sunny orange `#ff9847` on hover, `#cc4b00` primary (`#ffffff` text), `#ff7a1a` accent, and Adobe Spectrum 2 semantic/category colors (`#0265dc` Blue, `#007a4d` Green, `#b81858` Magenta, `#8f5400` Amber, `#b54000` Orange).
- **Dark (`[data-theme='dark']`)**: Lighter Photoshop/Lightroom Dark Gray (`#222222` canvas, `#292929` sidebar, `#2f2f2f` cards, `#363636` SVG stage), `#f5f5f5` ink, `#707070` borders, `#161616` resting shadows with `#d96b14` hover pop, `#ff8a2b` primary (`#1e1e1e` text), and bright Spectrum 2 Dark category swatches.
- **Adaptive SVGs**: Light `--sv-bg: #fff8f1`, `--sv-card: #ffffff`, `--sv-ink: #292929`, `--sv-shadow: #dfd3c5`, `--sv-accent: #f26419`; Dark `--sv-bg: #363636`, `--sv-card: #424242`, `--sv-ink: #efefef`, `--sv-shadow: #1d1d1d`, `--sv-accent: #ff8a2b`.


---

## V13 Palette Update — Adobe Royal Blue & Sky + Deep Slate Navy

Switched tokens in `public/styles/tokens.css` from orange to **Adobe Royal Blue & Sky** (`#1473E6`) while preserving bright airy Neo-Brutalist 2D craft, zero blurs/gradients, 0% idle CPU, and all 37 adaptive `--sv-*` SVGs:

- **Light (`:root, [data-theme='light']`)**: `#ffffff` canvas/cards/topbar, `#f6f8fc` sidebar, `#f4f8ff` SVG stage, `#172033` ink, `#3b4b66` borders, airy cool silver-blue resting shadows (`#d6e0ee`–`#bccce2`) popping to sky blue `#5aa4f8` on hover, `#1473e6` primary (`#ffffff` text), `#3b8ef3` accent, and crisp category stamps.
- **Dark (`[data-theme='dark']`)**: Deep Slate Navy (`#1c222e` canvas, `#222938` sidebar, `#283042` cards, `#2e374b` SVG stage), `#f1f5f9` ink, `#607294` borders, `#121620` resting shadows with `#3b8ef3` hover pop, and `#5aa4f8` primary (`#141a24` text).
- **Adaptive SVGs**: Light `--sv-bg: #f4f8ff`, `--sv-card: #ffffff`, `--sv-ink: #1e293b`, `--sv-shadow: #cbd8ec`, `--sv-accent: #1473e6`; Dark `--sv-bg: #2e374b`, `--sv-card: #38435a`, `--sv-ink: #e8eef7`, `--sv-shadow: #151a26`, `--sv-accent: #5aa4f8`.
