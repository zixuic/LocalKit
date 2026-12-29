---
title: LocalKit
emoji: 🛠️
colorFrom: gray
colorTo: red
sdk: docker
app_port: 4800
---

# LocalKit

**LocalKit** adalah web toolkit serbaguna open-source, tanpa iklan, tanpa akun, dan tanpa pelacak. Seluruh pemrosesan dilakukan di komputer Anda sendiri (mode lokal) atau di VPS milik Anda sendiri (mode web publik multi-user) menggunakan tool open-source seperti **FFmpeg**, **yt-dlp**, **Python 3.12**, **Pillow**, **PyMuPDF**, **pypdf**, **python-docx**, **openpyxl**, **ONNX**, dan Web Crypto API.

## Fitur Utama (41 Tools dalam 5 Kategori)

- **Media & Video (9)**: Video/Audio Downloader (`yt-dlp`), Potong Video (Stream Copy & Re-encode), Kompres Video (H.264), Konversi Format, Gabung Video, Video ke GIF/WebP Animasi, Inspektor Metadata (`ffprobe`), Konversi & Sinkronisasi Subtitle SRT/VTT/ASS (`media-subtitle`), Rekam Layar & Audio Browser (`media-recorder`).
- **Gambar & AI Lokal (8)**: Konversi & Kompres Batch, Resize/Crop/Rotate (Canvas), Watermark Teks/Tiled, Remove Background Offline (`rembg` ONNX `u2netp`), OCR Offline (`RapidOCR` ONNX), Pembuat Pas Foto Otomatis (`image-pas-foto`), Generator Favicon & ICO, Inspeksi & Hapus EXIF.
- **Dokumen & PDF (10)**: Gabung & Pisah PDF, Kompres/Putar/Hapus/Nomor Halaman PDF, PDF ke Gambar, Gambar ke PDF, Ekstrak Teks & Gambar Tertanam PDF, Tanda Tangan & Stempel PDF (`pdf-sign-stamp`), Kunci & Buka Password PDF (`pdf-protect-unlock`), Watermark PDF (`pdf-watermark`), Konversi Dokumen (MD/HTML/TXT/DOCX → PDF/DOCX/HTML/MD/TXT), Konversi Tabel (XLSX ↔ CSV ↔ JSON ↔ Markdown).
- **Audio & Suara (5)**: Text-to-Speech (TTS) Offline (Windows SAPI5 / eSpeak-NG / Piper Neural TTS), Konversi & Ekstrak Audio, Potong & Gabung Audio, Kecepatan/Pitch/Volume, Normalisasi Loudness (LUFS) & Hapus Hening.
- **Dev & Utilitas (9)**: Checksum & Verifier (MD5/SHA-1/SHA-256/SHA-512, browser & streaming server), QR Code Generator & Scanner, Formatter JSON/YAML/CSV, Base64 & Data URI, Enkripsi AES-256-GCM, Text Diff, Regex Tester, Generator UUID v4/v7 & Password/Token, Arsip ZIP (anti Zip Slip).

## Menjalankan Secara Lokal (Windows 1-Klik)

1. Klik dua kali **`Start-LocalKit.cmd`**.
2. Browser akan membuka `http://127.0.0.1:4800`.
3. Untuk mengaktifkan fitur AI opsional (**Remove Background**, **OCR Offline**, **Piper Neural TTS**):
   ```powershell
   npm run setup:ai -- rembg
   npm run setup:ai -- ocr
   npm run setup:ai -- piper
   # atau semua sekaligus:
   npm run setup:ai -- all
   ```
4. Cek status sistem kapan saja dengan `npm run doctor`.

## Deploy ke VPS Publik (Docker + HTTPS Otomatis)

1. Salin `.env.example` menjadi `.env` dan sesuaikan `ALLOWED_ORIGINS`, `MAX_UPLOAD_MB`, `RESULT_TTL_MINUTES`, serta opsional `YTDLP_PROXY` / `YTDLP_COOKIES_FILE` jika IP VPS dibatasi oleh situs sumber.
2. Untuk mengaktifkan HTTPS otomatis, salin `Caddyfile.example` menjadi `Caddyfile`, ganti domain Anda, lalu aktifkan blok `caddy` di `docker-compose.yml`.
3. Jalankan:
   ```bash
   docker compose up -d --build
   ```
   *(Ganti `INSTALL_AI: "1"` di `docker-compose.yml` bila ingin `rembg`, `RapidOCR`, dan `piper-tts` ikut dibundel ke image.)*

## Keamanan & Privasi

- **Isolasi Sesi Multi-User**: Setiap pengunjung memperoleh cookie sesi anonim bertanda tangan (`HttpOnly`, `SameSite=Lax`, HMAC-SHA256). Pengguna lain tidak dapat melihat, membatalkan, atau mengunduh hasil Anda.
- **Auto-TTL Storage**: File input langsung dihapus setelah proses selesai; file hasil otomatis terhapus permanen setelah `RESULT_TTL_MINUTES` (default 30 menit).
- **Proteksi Web Publik**: CSRF guard (`X-LocalKit: 1` + validasi `Origin`), Rate Limiting per-IP, proteksi SSRF untuk `yt-dlp` (memblokir IP privat/loopback/metadata cloud), proteksi Zip Slip & Zip Bomb, Strict CSP tanpa CDN eksternal, dan eksekusi subprocess tanpa shell (`shell: false`).

## Pengujian

```bash
npm run lint:plugins   # Validasi seluruh manifest & struktur 41 plugin
npm run doctor         # Cek runtime & library lokal
npm test               # Uji keamanan, API, & seluruh pipeline backend (media sintetis lokal)
npm run test:e2e       # Uji browser E2E via Playwright + Edge
```
