import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { getPythonBin } from '../server/engine-manager.mjs'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const modelsDir = path.join(rootDir, 'models')
const targets = process.argv.slice(2).map((s) => s.toLowerCase())

if (!targets.length || targets.includes('--help') || targets.includes('-h')) {
  console.log('Penggunaan: npm run setup:ai -- <rembg|ocr|piper|all>')
  console.log('Contoh: npm run setup:ai -- rembg ocr')
  process.exit(0)
}

const wanted = new Set(targets.includes('all') ? ['rembg', 'ocr', 'piper'] : targets)
const pyBin = getPythonBin(rootDir)

function runCmd(bin, args) {
  return new Promise((resolve, reject) => {
    console.log(`> ${bin} ${args.join(' ')}`)
    const p = spawn(bin, args, { shell: false, stdio: 'inherit', env: { ...process.env, PYTHONUTF8: '1' } })
    p.on('error', reject)
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`Perintah gagal (kode ${code})`))))
  })
}

async function hasUv() {
  return new Promise((resolve) => {
    const p = spawn('uv', ['--version'], { shell: false, stdio: 'ignore' })
    p.on('error', () => resolve(false))
    p.on('close', (code) => resolve(code === 0))
  })
}

const useUv = await hasUv()
async function pipInstall(pkgs) {
  if (useUv) {
    await runCmd('uv', ['pip', 'install', '--python', pyBin, ...pkgs])
  } else {
    await runCmd(pyBin, ['-m', 'pip', 'install', ...pkgs])
  }
}

async function downloadFile(url, destPath, minBytes = 1_000_000) {
  if (fs.existsSync(destPath) && fs.statSync(destPath).size >= minBytes) {
    console.log(`Sudah tersedia: ${destPath} (${Math.round(fs.statSync(destPath).size / 1024)} KB)`)
    return
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true })
  console.log(`Mengunduh ${url} ...`)
  const res = await fetch(url, { redirect: 'follow' })
  if (!res.ok || !res.body) {
    throw new Error(`Gagal mengunduh model (HTTP ${res.status})`)
  }
  const tmp = `${destPath}.tmp`
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmp))
  const size = fs.statSync(tmp).size
  if (size < minBytes) {
    fs.rmSync(tmp, { force: true })
    throw new Error(`Ukuran model terlalu kecil (${size} bytes), kemungkinan unduhan rusak.`)
  }
  fs.renameSync(tmp, destPath)
  console.log(`Tersimpan: ${destPath} (${(size / 1024 / 1024).toFixed(2)} MB)`)
}

if (wanted.has('rembg')) {
  console.log('\n[1] Memasang Remove Background ringan (onnxruntime + numpy + model u2netp ~4.7 MB)...')
  await pipInstall(['onnxruntime>=1.20.0', 'numpy>=1.26.0'])
  const modelPath = path.join(modelsDir, 'u2net', 'u2netp.onnx')
  await downloadFile(
    'https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx',
    modelPath,
    4_000_000
  )
  console.log('Remove Background & Pas Foto ONNX siap 100% offline!')
}

if (wanted.has('ocr')) {
  console.log('\n[2] Memasang Offline OCR (rapidocr-onnxruntime)...')
  await pipInstall(['rapidocr-onnxruntime>=1.4.0'])
  console.log('Memverifikasi & menyiapkan cache model RapidOCR...')
  await runCmd(pyBin, ['-c', 'from rapidocr_onnxruntime import RapidOCR; RapidOCR(); print("RapidOCR siap offline!")'])
}

if (wanted.has('piper')) {
  console.log('\n[3] Memasang Piper Neural TTS...')
  await pipInstall(['piper-tts>=1.2.0'])
  const piperDir = path.join(modelsDir, 'piper')
  fs.mkdirSync(piperDir, { recursive: true })
  console.log('Piper TTS terpasang. Letakkan model suara .onnx + .onnx.json di:', piperDir)
}

console.log('\nSelesai! Jalankan "npm run doctor" untuk mengecek status.')
