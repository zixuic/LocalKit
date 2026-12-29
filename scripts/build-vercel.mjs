import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(rootDir, 'dist-vercel')

fs.rmSync(outDir, { recursive: true, force: true })
fs.mkdirSync(outDir, { recursive: true })

// 1. Copy public/
fs.cpSync(path.join(rootDir, 'public'), outDir, { recursive: true })

// 2. Copy allowlisted browser vendor assets from node_modules
const vendorMap = [
  ['vendor/inter.woff2', 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'],
  ['vendor/space-grotesk.woff2', 'node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2'],
  ['vendor/jetbrains-mono.woff2', 'node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2'],
  ['vendor/gsap.min.js', 'node_modules/gsap/dist/gsap.min.js'],
  ['vendor/lucide.min.js', 'node_modules/lucide/dist/umd/lucide.min.js'],
  ['vendor/jsQR.js', 'node_modules/jsqr/dist/jsQR.js'],
  ['vendor/qrcode.js', 'node_modules/qrcode-generator/qrcode.js'],
  ['vendor/js-yaml.min.js', 'node_modules/js-yaml/dist/js-yaml.min.js'],
]
fs.mkdirSync(path.join(outDir, 'vendor'), { recursive: true })
for (const [dstRel, srcRel] of vendorMap) {
  const src = path.join(rootDir, srcRel)
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(outDir, dstRel))
  }
}

// 3. Copy ONLY frontend plugin assets (ui.js / .css / .svg) — NEVER backend handlers!
const pluginsRoot = path.join(rootDir, 'plugins')
for (const cat of fs.readdirSync(pluginsRoot, { withFileTypes: true })) {
  if (!cat.isDirectory()) continue
  const catDir = path.join(pluginsRoot, cat.name)
  for (const tool of fs.readdirSync(catDir, { withFileTypes: true })) {
    if (!tool.isDirectory()) continue
    const toolDir = path.join(catDir, tool.name)
    for (const file of fs.readdirSync(toolDir, { withFileTypes: true })) {
      if (!file.isFile()) continue
      const ext = path.extname(file.name).toLowerCase()
      if (file.name === 'handler.mjs' || file.name === 'handler.py' || file.name === 'manifest.json') continue
      if (!['.js', '.css', '.svg'].includes(ext)) continue
      const dstDir = path.join(outDir, 'plugins', cat.name, tool.name)
      fs.mkdirSync(dstDir, { recursive: true })
      fs.copyFileSync(path.join(toolDir, file.name), path.join(dstDir, file.name))
    }
  }
}

// 4. Inject LOCALKIT_API_BASE for Hybrid mode
const apiBase = String(process.env.LOCALKIT_API_BASE || '').trim().replace(/\/+$/, '')
fs.writeFileSync(
  path.join(outDir, 'js', 'config.js'),
  `window.LOCALKIT_API_BASE = ${JSON.stringify(apiBase)};\n`,
  'utf8'
)

console.log(`Vercel static build selesai -> dist-vercel (LOCALKIT_API_BASE=${apiBase || '(same-origin)'})`)
