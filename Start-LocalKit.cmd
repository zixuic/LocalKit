@echo off
setlocal
cd /d "%~dp0"
title LocalKit Server

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js tidak ditemukan di PATH. Pasang Node.js 20+ terlebih dahulu.
  pause
  exit /b 1
)

where ffmpeg >nul 2>nul
if errorlevel 1 (
  echo [WARN] FFmpeg tidak ditemukan di PATH. Tool video/audio mungkin tidak aktif.
)

if not exist "node_modules" (
  echo Memasang paket Node.js...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [ERROR] Gagal memasang paket npm.
    pause
    exit /b 1
  )
)

if not exist ".venv\Scripts\python.exe" (
  where uv >nul 2>nul
  if not errorlevel 1 (
    echo Menyiapkan Python 3.12 virtualenv dengan uv...
    uv venv --python 3.12 .venv
    uv pip install --python .venv -r worker\requirements-core.txt
  ) else (
    echo [WARN] uv tidak ditemukan. Membuat .venv memakai Python sistem...
    python -m venv .venv
    .venv\Scripts\python.exe -m pip install -r worker\requirements-core.txt
  )
)

echo.
echo Menyalakan LocalKit di http://127.0.0.1:4800
echo Biarkan jendela ini tetap terbuka selama menggunakan LocalKit.
start "" "http://127.0.0.1:4800"
node server/index.mjs
pause
