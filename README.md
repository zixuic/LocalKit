---
title: LocalKit
emoji: 🛠️
colorFrom: gray
colorTo: red
sdk: docker
app_port: 4800
---

# LocalKit

LocalKit is a self-hosted web toolkit with **41 file, media, PDF, audio, and developer utilities** that runs on your own machine or server.

No ads, no accounts, no analytics, and no external CDN requests. Everything — fonts, icons, scripts, FFmpeg, yt-dlp, Python workers, and optional ONNX models — runs locally or inside your own Docker container.

## Why LocalKit?

Most online converters upload your files to third-party servers, throttle file sizes, or bury the download button behind ads. LocalKit puts 41 everyday tools behind one fast, keyboard-friendly web interface that you control:

- **9 tools run 100% in the browser** (`0 KB` uploaded): Screen/Audio Recorder, QR Code, JSON/YAML/CSV, Base64, AES-256-GCM, Text Diff, Regex Tester, UUID/Password Generator, and text Checksum.
- **32 tools run on your local Node.js + Python + FFmpeg backend** with per-session isolation and automatic file cleanup (**30-minute TTL** by default).
- **Tool-to-tool chaining**: send the output of one job directly into another compatible tool from the job drawer (`Next →`).
- **Lightweight UI**: self-hosted variable fonts (`Inter`, `Space Grotesk`, `JetBrains Mono`), `0%` idle CPU (SVG animations pause when not hovered), Light & Dark themes, and full keyboard navigation (`Ctrl+K`, `/`, `J`, `D`, `?`, `Esc`).

---

## Included Tools (41)

### Media & Video (9)
| Tool | What it does | Engine |
| --- | --- | --- |
| Video & Audio Downloader | Download public video/audio streams via `yt-dlp` | Server |
| Video Trim & Cut | Fast stream-copy trim or frame-accurate re-encode | Server (`ffmpeg`) |
| Video Compress | H.264/AAC compression with CRF presets and resolution caps | Server (`ffmpeg`) |
| Video Convert | Convert between MP4, MKV, WEBM, MOV, AVI; optional audio/metadata strip | Server (`ffmpeg`) |
| Video Merge | Concatenate multiple clips sequentially | Server (`ffmpeg`) |
| Video to GIF / WebP | 2-pass `palettegen` GIF or animated WebP | Server (`ffmpeg`) |
| Media Inspector | Inspect streams, codecs, bitrates, and export JSON (`ffprobe`) | Server (`ffprobe`) |
| Subtitle Converter & Extractor | Convert SRT/VTT/ASS/SSA, shift timestamps (`+/-s`), strip HTML tags, extract from video | Server (`ffmpeg`) |
| Screen & Audio Recorder | Record screen, tab, or microphone with live `<canvas>` VU meter (`.webm`) | Browser |

### Image & Local AI (8)
| Tool | What it does | Engine |
| --- | --- | --- |
| Batch Image Convert & Compress | Convert and compress PNG, JPEG, WebP, AVIF | Server (`Pillow`) |
| Image Resize, Crop & Rotate | Exact pixel resize, aspect-ratio crop, rotation | Server (`Pillow`) |
| Image Watermark | Single or tiled text watermark | Server (`Pillow`) |
| Remove Background | Offline AI background removal (`rembg` ONNX `u2netp`) | Server (Optional AI) |
| Offline OCR | Extract text from images (`RapidOCR` ONNX) | Server (Optional AI) |
| ID / Passport Photo Maker | 3×4 / 4×6 solid background photo + printable 4R sheet | Server (`Pillow` / AI) |
| ICO & Favicon Generator | Multi-size `.ico` and PNG favicon pack | Server (`Pillow`) |
| EXIF Metadata Inspector | Inspect and strip camera/GPS metadata | Server (`Pillow`) |

### Document & PDF (10)
| Tool | What it does | Engine |
| --- | --- | --- |
| PDF Merge & Split | Combine PDFs or split by page ranges | Server (`pypdf`) |
| PDF Compress & Organize | Reorder, rotate, delete pages, add page numbers, compress | Server (`PyMuPDF`) |
| PDF to Images | Render PDF pages to PNG or JPEG | Server (`PyMuPDF`) |
| Images to PDF | Compile multiple images into a single PDF | Server (`Pillow`/`PyMuPDF`) |
| PDF Extract Text & Images | Extract text layers and embedded images | Server (`PyMuPDF`) |
| PDF Sign & Stamp | Draw a signature or place a transparent PNG stamp onto pages | Server (`PyMuPDF`) |
| PDF Protect & Unlock | Native AES-256 / AES-128 encryption, permissions, and password removal | Server (`PyMuPDF`) |
| PDF Watermark | Center, tiled, or header/footer text watermark with live A4 preview | Server (`PyMuPDF`) |
| Document Converter | Convert between Markdown, HTML, TXT, DOCX, and PDF | Server (`python-docx`) |
| Table Converter | Convert between XLSX, CSV, JSON, and Markdown tables | Server (`openpyxl`) |

### Audio & Speech (5)
| Tool | What it does | Engine |
| --- | --- | --- |
| Offline Text-to-Speech (TTS) | Generate MP3/WAV speech via Windows SAPI5, eSpeak-NG, or Piper Neural TTS | Server |
| Audio Convert & Extract | Convert MP3/WAV/FLAC/M4A/OGG/OPUS or extract audio from video | Server (`ffmpeg`) |
| Audio Trim & Merge | Cut and splice audio clips | Server (`ffmpeg`) |
| Audio Speed, Pitch & Volume | Adjust tempo (`0.5x–2.0x`), pitch (semitones), and dB gain | Server (`ffmpeg`) |
| Audio Loudness Normalize | EBU R128 LUFS normalization (`-14/-16/-23 LUFS`) and silence trim | Server (`ffmpeg`) |

### Dev & Utility (9)
| Tool | What it does | Engine |
| --- | --- | --- |
| Checksum & Verifier | MD5, SHA-1, SHA-256, SHA-512 for text (browser) and large files (streaming server) | Browser + Server |
| QR Code Generator & Scanner | Create SVG/PNG QR codes or scan from image/camera | Browser |
| JSON / YAML / CSV Formatter | Validate, minify, format, and convert across JSON, YAML, CSV | Browser |
| Base64 & Data URI | Encode/decode UTF-8 text or files | Browser |
| AES-256-GCM Encryption | Password-based encryption (`PBKDF2`, 310k iterations) for text and files | Browser |
| Text Diff | Line-by-line diff viewer | Browser |
| Regex Tester | Live match highlighting, capture groups, and replace preview | Browser |
| UUID, Password & Token Gen | Cryptographic UUID v4/v7, passphrases, and hex/base64url tokens | Browser |
| ZIP Archive | Create and extract `.zip` files (`yazl`/`yauzl`) with Zip Slip protection | Server |

---

## Quick Start

### 1. Docker (Recommended)
```bash
git clone https://github.com/zixuic/LocalKit.git
cd LocalKit
cp .env.example .env
docker compose up -d --build
```
Open `http://127.0.0.1:4800`.

To include optional offline AI models (`rembg`, `RapidOCR`, `Piper TTS`), set `INSTALL_AI: "1"` in `docker-compose.yml` (2 GB+ RAM recommended).

### 2. Local Node.js + Python
Requires **Node.js 20+**, **Python 3.10+**, and **FFmpeg** in `PATH`.

```bash
git clone https://github.com/zixuic/LocalKit.git
cd LocalKit
npm install
python -m venv .venv
# Linux / macOS:
.venv/bin/pip install -r worker/requirements-core.txt
# Windows PowerShell:
.venv\Scripts\pip install -r worker/requirements-core.txt
npm start
```
On Windows, you can also start it by double-clicking `Start-LocalKit.cmd`.

Install optional AI modules locally:
```bash
npm run setup:ai -- rembg
npm run setup:ai -- ocr
npm run setup:ai -- piper
# or everything at once:
npm run setup:ai -- all
```

### 3. Cloud & Hybrid Deployment
See **[DEPLOY.md](./DEPLOY.md)** for ready-to-use configs for **Hugging Face Spaces** (free Docker, 16 GB RAM), **Docker Sandboxes / VPS**, **Render**, **Railway**, **Fly.io**, and **Hybrid Vercel** (`*.vercel.app` frontend connected directly to a Docker backend with 512 MB upload support).

---

## Security & Privacy Model

LocalKit is built to be safe both on `localhost` and when exposed to multiple users on a server:

- **Per-session isolation**: Signed `HttpOnly` session cookies (`HMAC-SHA256`) ensure Session B cannot list, inspect, cancel, or download Session A's jobs.
- **Automatic cleanup**: Uploaded inputs are removed once processing finishes; output files expire automatically after `RESULT_TTL_MINUTES` (default `30` minutes).
- **SSRF protection**: `yt-downloader` validates target URLs and blocks loopback, private IPv4/IPv6 ranges, link-local, and cloud metadata IPs (`169.254.169.254`).
- **Archive & path safety**: All file operations enforce directory confinement (`assertInsideDir`), filename sanitization, and Zip Slip / zip-bomb extraction limits.
- **HTTP hardening**: Strict `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-LocalKit: 1` CSRF/Origin guard, sliding-window rate limiting, and backend `handler.mjs`/`handler.py` files are never served to browsers.

---

## Configuration

Copy `.env.example` to `.env` to customize limits:

| Variable | Default | Description |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Bind address (`0.0.0.0` in Docker/VPS) |
| `PORT` | `4800` | HTTP port |
| `TRUST_PROXY` | `0` | Set to `1` behind Caddy/Nginx/cloud reverse proxies |
| `ALLOWED_ORIGINS` | *(empty)* | Comma-separated origins allowed for cross-origin Hybrid frontends |
| `SESSION_SECRET` | *(auto)* | HMAC secret for session cookies (32+ random chars in production) |
| `MAX_UPLOAD_MB` | `512` | Max upload size per file (MB) |
| `RESULT_TTL_MINUTES` | `30` | Minutes before job outputs are permanently deleted |
| `MAX_CONCURRENCY` | `1` | Max simultaneous heavy backend jobs |

---

## Verification & Tests

```bash
npm run doctor        # Check Node, Python, FFmpeg, yt-dlp, and optional AI availability
npm run lint:plugins  # Validate all 41 plugin manifests and folder structure
npm test              # API, security, session isolation, and media/PDF pipeline tests
npm run test:e2e      # Playwright end-to-end tests across all 41 tools
```

## Archived UI Presets

Two complete UI themes (including all 41 SVG illustrations) are archived in [`design-system/localkit/styles/`](./design-system/localkit/styles/README.md) and tagged in Git:
- `style-v18-swiss-instrument` *(current default)*
- `style-v17-adobe-neobrutal`

## Contributing

Contributions are welcome — see **[CONTRIBUTING.md](./CONTRIBUTING.md)** for the plugin structure, UI guidelines, and test checklist.

## License

[MIT](./LICENSE)
