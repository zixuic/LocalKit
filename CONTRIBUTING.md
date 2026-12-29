# Contributing to LocalKit

Thanks for your interest in contributing to **LocalKit**. This guide covers local setup, how plugins are structured, and the checks we run before merging changes.

---

## Local Development Setup

1. Fork and clone the repository:
   ```bash
   git clone https://github.com/zixuic/LocalKit.git
   cd LocalKit
   ```
2. Install Node.js dependencies (**Node.js 20+**):
   ```bash
   npm install
   ```
3. Set up the Python core worker (**Python 3.10+**):
   ```bash
   python -m venv .venv
   # Linux / macOS:
   .venv/bin/pip install -r worker/requirements-core.txt
   # Windows PowerShell:
   .venv\Scripts\pip install -r worker/requirements-core.txt
   ```
4. Verify your local environment and start the dev server:
   ```bash
   npm run doctor
   npm start
   ```
   LocalKit runs at `http://127.0.0.1:4800`.

---

## Project Layout

```text
server/                 Node.js HTTP server, job queue, security & TTL sweeper
worker/                 Persistent Python JSON-RPC bridge & core requirements
public/                 Frontend shell, design tokens, styles, self-hosted assets
  assets/illustrations/ 41 inline-hydrated SVG tool schematics
plugins/
  <category>/<tool-id>/ Self-contained plugin folder
scripts/                Doctor, plugin linter, AI setup, Vercel static build
tests/                  Unit/API tests (node:test) & Playwright E2E suite
```

---

## Adding or Editing a Plugin

Every tool lives in `plugins/<category>/<tool-id>/`, where `<category>` is one of `media`, `image`, `document`, `audio`, or `utility`.

### Required Files
1. **`manifest.json`** — metadata validated by `npm run lint:plugins`:
   - `id` (kebab-case, matches folder name)
   - `name`, `description`, `category`, `icon` (Lucide icon name), `tags`
   - `engine`: `"browser"`, `"node"`, or `"python"`
   - `offline`: `true` or `false`
   - `accepts`: array of file extensions (e.g. `[".pdf"]`, or `[]` for text/browser tools)
   - `requirements`: array of runtime capabilities (e.g. `["ffmpeg"]`, `["python", "pymupdf"]`, or `[]`)
2. **`ui.js`** — exports `mount(root, ctx)` (optional cleanup function returned on unmount).
3. **`handler.mjs`** *(for `engine: "node"`)* or **`handler.py`** *(for `engine: "python"`)* — omitted for `engine: "browser"`.
4. **`public/assets/illustrations/<tool-id>.svg`** — `220×96` inline SVG using only `--sv-*` tokens with light fallbacks, unique `@keyframes` prefixes, and `@media (prefers-reduced-motion: reduce)`.

---

## Coding, UI & Security Rules

Please keep these invariants intact in all PRs:

- **Zero external requests**: Do not add CDN links, Google Fonts, or remote images/scripts. All browser assets must be self-hosted.
- **0% idle CPU**: Avoid `backdrop-filter`, `will-change`, continuous `requestAnimationFrame` loops, or ambient CSS `@keyframes` in `public/styles/app.css`. SVG animations must stay `paused` until hover/focus/header.
- **Design tokens**: Use CSS variables from `public/styles/tokens.css` rather than hardcoded hex colors so both Light and Dark themes remain WCAG AA (`>= 4.5:1`).
- **Accessibility**:
  - Decorative `<i data-lucide="...">` icons must include `aria-hidden="true"`.
  - All inputs, selects, textareas, and icon-only buttons must have visible labels or `aria-label`.
  - Interactive mobile controls (`<= 768px`) should stay `>= 44×44px` with `16px` input font size.
- **Security**:
  - Never use `shell: true` when spawning subprocesses; pass argument arrays directly.
  - Confine all file paths with `assertInsideDir()` and sanitize user filenames with `sanitizeFilename()`.
  - Validate any outbound URL with `validatePublicUrl()` to prevent SSRF.
  - Never commit `.env`, private keys, tokens, `storage/`, or `models/`.

---

## Pre-PR Checklist

Run all checks locally before opening a pull request:

```bash
npm run lint:plugins
npm test
npm run test:e2e
```

If you added a new backend tool or changed security logic, include a test case in `tests/api.test.mjs`.

## Reporting Security Issues

If you discover a security vulnerability (SSRF, path traversal, session isolation bypass, XSS), please avoid posting exploit details in a public issue — use GitHub's private security advisory or contact the maintainer directly.
