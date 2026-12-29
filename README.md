---
title: LocalKit
emoji: 🛠️
colorFrom: gray
colorTo: red
sdk: docker
app_port: 4800
---

# LocalKit

**LocalKit** is a self-hosted, open-source, ad-free web workbench with **41 modular tools** for video, audio, images, offline AI, PDF/documents, and developer utilities — engineered with **zero telemetry**, **zero external CDNs**, and **0% idle CPU**.

Run it locally on your own machine or deploy it as a multi-user web toolkit on Docker/VPS with automatic session isolation and file auto-deletion (TTL).

---

## Highlights

- **41 Modular Plugins** across 5 categories (`media`, `image`, `document`, `audio`, `utility`), each with its own animated schematic SVG illustration.
- **Zero Ads · Zero Accounts · Zero External Requests**: Self-hosted fonts (`Inter`, `Space Grotesk`, `JetBrains Mono`) and libraries (`GSAP`, `Lucide`, `jsQR`, `qrcode-generator`, `js-yaml`) served locally.
- **Privacy & Multi-User Security Built-In**:
  - Signed `HttpOnly` session cookies (`HMAC-SHA256`) isolating jobs and downloads per user.
  - Automatic input cleanup and configurable result auto-deletion (**30-minute TTL** by default).
  - Strict SSRF guard (blocks loopback, private IPv4/IPv6, link-local, metadata endpoints), Zip Slip protection, `X-LocalKit` CSRF/Origin guard, CSP, and sliding-window rate limiting.
  - `0` production `npm audit` vulnerabilities.
- **Swiss Technical Instrument UI** (*Light* & *Dark* themes, WCAG AA verified, `44px` mobile touch targets, keyboard shortcuts `Ctrl+K`, `/`, `J`, `D`, `?`, `Esc`, smart drag-and-drop router, and tool-to-tool output chaining).

---

## 41 Built-In Tools

### 1. Media & Video (9)
- **Video & Audio Downloader** (`yt-dlp`) — download public video/audio streams
- **Video Trim & Cut** — instant stream copy or frame-accurate re-encode
- **Video Compress** — H.264/AAC CRF presets and resolution caps
- **Video Convert** — MP4, MKV, WEBM, MOV, AVI with optional audio/metadata strip
- **Video Merge** — concatenate multiple clips sequentially
- **Video to GIF / Animated WebP** — 2-pass palettegen GIF and lightweight WebP
- **Media Inspector** (`ffprobe`) — inspect codecs, streams, bitrates, export JSON
- **Subtitle Converter & Extractor** — SRT/VTT/ASS/SSA convert, time shift (`+/-s`), tag strip, extract from video
- **Screen & Audio Recorder** — 100% browser-side (`0 KB` upload) with live `<canvas>` VU meter

### 2. Image & Local AI (8)
- **Batch Image Convert & Compress** — PNG, JPEG, WebP, AVIF
- **Image Resize, Crop & Rotate** — aspect ratios and exact dimensions
- **Image Watermark** — text / tiled watermark overlay
- **Remove Background (Offline AI)** — `rembg` ONNX (`u2netp`)
- **OCR Offline** — `RapidOCR` ONNX text extraction
- **ID / Passport Photo Maker** — 3×4 / 4×6 solid background + printable 4R sheet
- **ICO & Favicon Generator** — multi-size icon bundle
- **EXIF Metadata Inspector & Stripper** — inspect and scrub camera/GPS metadata

### 3. Document & PDF (10)
- **PDF Merge & Split**
- **PDF Compress, Reorder, Rotate & Page Numbers**
- **PDF to Images** (PNG/JPEG)
- **Images to PDF**
- **PDF Extract Text & Embedded Images**
- **PDF Sign & Stamp** — draw signature or upload transparent PNG stamp
- **PDF Protect & Unlock** — native `PyMuPDF` AES-256 / AES-128 encryption & unlock
- **PDF Watermark** — center, tiled, or header/footer text watermark with live A4 preview
- **Document Converter** — Markdown, HTML, TXT, DOCX ↔ PDF, DOCX, HTML, MD, TXT
- **Table Converter** — XLSX ↔ CSV ↔ JSON ↔ Markdown

### 4. Audio & Speech (5)
- **Offline Text-to-Speech (TTS)** — Windows SAPI5, eSpeak-NG, or Piper Neural TTS
- **Audio Convert & Extract** — MP3, WAV, FLAC, M4A, OGG, OPUS
- **Audio Trim & Merge**
- **Audio Speed, Pitch & Volume**
- **Audio Loudness Normalize (LUFS)** & silence trim

### 5. Dev & Utility (9)
- **Checksum & Verifier** — MD5, SHA-1, SHA-256, SHA-512 (browser text + streaming server files)
- **QR Code Generator & Scanner** — 100% browser
- **JSON / YAML / CSV Formatter & Converter** — 100% browser
- **Base64 & Data URI** — 100% browser
- **AES-256-GCM Encryption** (PBKDF2 310k iterations) — 100% browser
- **Text Diff** — 100% browser
- **Regex Tester & Cheatsheet** — 100% browser
- **UUID v4/v7, Password & Token Generator** — 100% browser
- **ZIP Archive (Create & Extract)** — streaming `yazl` / `yauzl` with Zip Slip protection

---

## Quick Start

### Option A — Docker (Recommended for All Platforms)
```bash
git clone https://github.com/zixuic/LocalKit.git
cd LocalKit
cp .env.example .env
docker compose up -d --build
```
Open **`http://127.0.0.1:4800`**.
To enable optional offline AI models (`rembg`, `RapidOCR`, `Piper TTS`), set `INSTALL_AI: "1"` in `docker-compose.yml` (recommended ≥ 2 GB RAM).

### Option B — Local Node.js + Python
Requirements: **Node.js ≥ 20**, **Python 3.10+**, and **FFmpeg**.
```bash
git clone https://github.com/zixuic/LocalKit.git
cd LocalKit
npm install
python -m venv .venv
# Linux/macOS: .venv/bin/pip install -r worker/requirements-core.txt
# Windows:     .venv\Scripts\pip install -r worker/requirements-core.txt
npm start
```
On Windows, you can also double-click **`Start-LocalKit.cmd`**.

Optional offline AI modules:
```bash
npm run setup:ai -- rembg
npm run setup:ai -- ocr
npm run setup:ai -- piper
# or all at once:
npm run setup:ai -- all
```

### Option C — Cloud Deploy (Hugging Face Spaces, Render, Railway, Fly.io, Hybrid Vercel)
See **[DEPLOY.md](./DEPLOY.md)** for ready-to-use manifests (`Dockerfile`, `render.yaml`, `railway.json`, `fly.toml`, `vercel.json`).

---

## Development & Verification

```bash
npm run doctor        # Check Node, Python, FFmpeg, yt-dlp, and optional AI capabilities
npm run lint:plugins  # Validate all 41 plugin manifests & structure
npm test              # Run API, security, isolation, and media/PDF pipeline tests
npm run test:e2e      # Run Playwright end-to-end suite across all 41 tools
```

## Archived Design Presets

Two complete UI themes (including all 41 SVG illustrations) are archived in [`design-system/localkit/styles/`](./design-system/localkit/styles/README.md) and tagged in Git:
- `style-v18-swiss-instrument` *(active default)*
- `style-v17-adobe-neobrutal`

---

## License

Released under the **[MIT License](./LICENSE)**.
