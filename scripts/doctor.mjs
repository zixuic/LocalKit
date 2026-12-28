import { loadConfig } from '../server/config.mjs'
import { EngineManager } from '../server/engine-manager.mjs'
import { loadPlugins } from '../server/plugin-loader.mjs'

const config = loadConfig()
const engine = new EngineManager(config)
const status = await engine.probe(true)
const { plugins } = await loadPlugins(config.pluginsDir)

console.log('=== LocalKit System Doctor ===')
console.log(`Platform : ${status.versions.platform}`)
console.log(`Node.js  : ${status.versions.node}`)
console.log(`FFmpeg   : ${status.capabilities.ffmpeg ? status.versions.ffmpeg : 'TIDAK ADA'}`)
console.log(`FFprobe  : ${status.capabilities.ffprobe ? status.versions.ffprobe : 'TIDAK ADA'}`)
console.log(`Python   : ${status.capabilities.python ? status.versions.python : 'TIDAK ADA'}`)
console.log(`Plugins  : ${plugins.length} terdeteksi`)
console.log('\nModul Core:')
for (const k of ['ytdlp', 'pillow', 'pymupdf', 'pypdf', 'docx', 'openpyxl', 'markdown', 'bs4', 'yaml']) {
  console.log(`  [${status.capabilities[k] ? 'OK' : 'NO'}] ${k}`)
}
console.log('\nTTS & AI Opsional:')
console.log(`  [${status.capabilities.sapi ? 'OK' : 'NO'}] Windows SAPI5 (${status.voices.filter((v) => v.engine === 'sapi').length} suara)`)
console.log(`  [${status.capabilities.espeak ? 'OK' : 'NO'}] eSpeak-NG`)
console.log(`  [${status.capabilities.rembg ? 'OK' : 'NO'}] rembg / ONNX (install: npm run setup:ai -- rembg)`)
console.log(`  [${status.capabilities.ocr ? 'OK' : 'NO'}] RapidOCR ONNX (install: npm run setup:ai -- ocr)`)
console.log(`  [${status.capabilities.piper ? 'OK' : 'NO'}] Piper Neural TTS (${status.voices.filter((v) => v.engine === 'piper').length} model) (install: npm run setup:ai -- piper)`)
