# Panduan Deploy LocalKit (Full 41 Tool via Docker)

LocalKit menggunakan **Node.js + FFmpeg + yt-dlp + Python (PyMuPDF, Pillow, python-docx, openpyxl, eSpeak-NG)** sehingga **seluruh 41 tool** berjalan penuh jika dideploy sebagai container Docker (bukan hosting statis/serverless seperti Vercel).

Repo sudah dilengkapi konfigurasi siap pakai untuk **Render**, **Railway**, **Fly.io**, dan **VPS Docker** — semuanya otomatis memberi **subdomain HTTPS gratis**.

---

## 1. Render.com *(Paling Cepat — Gratis Subdomain `*.onrender.com`)*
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
