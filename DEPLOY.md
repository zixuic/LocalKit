# Panduan Deploy LocalKit (Full 41 Tool via Docker)

LocalKit menggunakan **Node.js + FFmpeg + yt-dlp + Python (PyMuPDF, Pillow, python-docx, openpyxl, eSpeak-NG)** sehingga **seluruh 41 tool** berjalan penuh jika dideploy sebagai container Docker (bukan hosting statis/serverless seperti Vercel).

---

## 1. Hugging Face Spaces *(Rekomendasi — 100% Gratis, TANPA Kartu Kredit, 2 vCPU + 16 GB RAM, `*.hf.space`)*
`README.md` sudah dilengkapi metadata Docker (`sdk: docker`, `app_port: 4800`) sehingga siap langsung di-push ke Hugging Face Spaces:

1. Buat akun gratis di [huggingface.co/join](https://huggingface.co/join) *(tidak butuh kartu kredit)*.
2. Klik **New Space** ([huggingface.co/new-space](https://huggingface.co/new-space)):
   - **Space name**: `localkit`
   - **SDK**: pilih **Docker** → template **Blank**
   - **Hardware**: **CPU basic · 2 vCPU · 16 GB · FREE**
   - **Visibility**: Public atau Private (bebas)
   - Klik **Create Space**.
3. Buat Access Token (tipe **Write**) di [huggingface.co/settings/tokens](https://huggingface.co/settings/tokens).
4. Push repo LocalKit dari PowerShell:
   ```powershell
   Set-Location C:\Users\well\Documents\LocalKit
   git remote add hf https://huggingface.co/spaces/<USERNAME_HF>/localkit
   git push hf main
   ```
   *(Saat diminta password, masukkan **Access Token** Hugging Face Anda.)*
5. Tunggu build Docker selesai (~3–5 menit), lalu buka langsung di URL subdomain gratis Anda:
   **`https://<USERNAME_HF>-localkit.hf.space`**
6. *(Opsional)* Di tab **Settings → Variables and secrets**, tambahkan Secret `SESSION_SECRET` (string acak ≥ 32 karakter). Untuk mengaktifkan **AI RemoveBG + OCR + Piper TTS** di RAM 16 GB gratis, cukup ubah `ARG INSTALL_AI=0` menjadi `ARG INSTALL_AI=1` di `Dockerfile` lalu `git push hf main`.

---

## 2. Render.com *(Gratis Subdomain `*.onrender.com`, butuh verifikasi kartu)*
1. Login ke [dashboard.render.com](https://dashboard.render.com) menggunakan akun GitHub Anda.
2. Klik **New +** → **Blueprint** → pilih repository **`zixuic/LocalKit`**.
3. Render otomatis membaca `render.yaml` (`Dockerfile`, `/api/health`, `SESSION_SECRET` otomatis).
4. Klik **Apply** → tunggu build selesai (~3–5 menit).
5. Website langsung aktif di `https://localkit-xxxx.onrender.com` (bisa ditambah domain custom kapan saja di tab **Settings → Custom Domains**).

> **Catatan Free Tier Render**: RAM 512 MB (cukup untuk 39 tool inti termasuk FFmpeg, PDF, OCR ringan). Untuk mengaktifkan **RemoveBG ONNX + RapidOCR + Piper TTS** (`INSTALL_AI=1`), gunakan paket dengan RAM **≥ 2 GB**.

---

## 2. Railway.app *(Gratis Subdomain `*.up.railway.app`)*
1. Login ke [railway.com](https://railway.com) dengan GitHub.
2. Klik **New Project** → **Deploy from GitHub Repo** → pilih **`zixuic/LocalKit`**.
3. Railway otomatis membaca `railway.json` & `Dockerfile`.
4. Di tab **Settings → Networking**, klik **Generate Domain** untuk mendapatkan subdomain gratis `*.up.railway.app`.
5. Tambahkan env `SESSION_SECRET` (string acak ≥ 32 karakter) di tab **Variables**.

---

## 3. Fly.io *(Region Singapore `sin` — Gratis Subdomain `*.fly.dev`)*
```powershell
fly auth login
fly launch --copy-config --no-deploy
fly secrets set SESSION_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
fly deploy
```
Setelah selesai, aktif di `https://<nama-app>.fly.dev`.

---

## 4. VPS Sendiri (Docker Compose + Caddy HTTPS)
```bash
git clone https://github.com/zixuic/LocalKit.git
cd LocalKit
cp .env.example .env   # isi SESSION_SECRET acak
docker compose up -d --build
```
Untuk menyertakan **AI lokal** (`rembg` ONNX, `RapidOCR`, `Piper TTS`), ubah `INSTALL_AI: "1"` di `docker-compose.yml` (butuh RAM ≥ 2 GB).

---

## 5. Mode Hybrid: Domain Gratis `*.vercel.app` + Backend Docker *(Tetap Bebas Upload 512 MB)*
Jika Anda ingin URL cantik **`https://localkit-anda.vercel.app`** tanpa terkena batas upload 4.5 MB dari Vercel:

1. **Jalankan backend LocalKit di Docker** (Hugging Face Spaces / Docker Sandbox / VPS) dan set environment variable:
   ```env
   ALLOWED_ORIGINS=https://localkit-anda.vercel.app
   TRUST_PROXY=1
   ```
2. **Deploy frontend ke Vercel**:
   - Buka [vercel.com/new](https://vercel.com/new) → import repo **`zixuic/LocalKit`** (Vercel otomatis membaca `vercel.json`).
   - Di bagian **Environment Variables**, tambahkan:
     - `LOCALKIT_API_BASE` = `https://<URL-DOCKER-ANDA>` *(contoh: `https://username-localkit.hf.space`)*
   - Klik **Deploy**.
3. Browser membuka `https://localkit-anda.vercel.app`, sementara upload & proses tool langsung terhubung ke backend Docker Anda (tetap mendukung upload hingga **512 MB** dan seluruh **41 tool**).

```bash
git clone https://github.com/zixuic/LocalKit.git
cd LocalKit
cp .env.example .env   # isi SESSION_SECRET acak
docker compose up -d --build
```
Untuk menyertakan **AI lokal** (`rembg` ONNX, `RapidOCR`, `Piper TTS`), ubah `INSTALL_AI: "1"` di `docker-compose.yml` (butuh RAM ≥ 2 GB).
