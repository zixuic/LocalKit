import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { ROOT_DIR } from './config.mjs'

export function getPythonBin(rootDir = ROOT_DIR) {
  const candidates = [
    path.join(rootDir, '.venv', 'Scripts', 'python.exe'),
    path.join(rootDir, '.venv', 'bin', 'python'),
    path.join(rootDir, '.venv', 'bin', 'python3'),
  ]
  for (const c of candidates) {
    if (fs.existsSync(c)) return c
  }
  return process.platform === 'win32' ? 'python' : 'python3'
}

export function runQuick(bin, args, timeoutMs = 8000) {
  return new Promise((resolve) => {
    let stdout = ''
    let stderr = ''
    let settled = false
    const finish = (ok, code = null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ ok, code, stdout, stderr })
    }
    let proc
    try {
      proc = spawn(bin, args, {
        shell: false,
        windowsHide: true,
        env: { ...process.env, PYTHONUTF8: '1' },
      })
    } catch (err) {
      return finish(false, err.code || -1)
    }
    const timer = setTimeout(() => {
      try { proc.kill() } catch {}
      finish(false, 'TIMEOUT')
    }, timeoutMs)
    proc.stdout?.on('data', (d) => { if (stdout.length < 32768) stdout += d.toString() })
    proc.stderr?.on('data', (d) => { if (stderr.length < 32768) stderr += d.toString() })
    proc.on('error', () => finish(false, 'ENOENT'))
    proc.on('close', (code) => finish(code === 0, code))
  })
}

export class EngineManager {
  constructor(config) {
    this.config = config
    this.capabilities = null
    this.versions = {}
    this.voices = { sapi: [], piper: [] }
    this.lastProbe = 0
  }

  getPythonBin() {
    return getPythonBin(this.config.rootDir)
  }

  getPiperModels() {
    const piperDir = path.join(this.config.modelsDir, 'piper')
    if (!fs.existsSync(piperDir)) return []
    return fs
      .readdirSync(piperDir)
      .filter((f) => f.endsWith('.onnx'))
      .map((f) => ({
        id: f.replace(/\.onnx$/i, ''),
        file: f,
        path: path.join(piperDir, f),
      }))
  }

  async probe(force = false) {
    if (!force && this.capabilities && Date.now() - this.lastProbe < 60_000) {
      return this.getPublicStatus()
    }

    const pyBin = this.getPythonBin()
    const [ff, fp, pyRes, espeakRes] = await Promise.all([
      runQuick('ffmpeg', ['-version']),
      runQuick('ffprobe', ['-version']),
      runQuick(
        pyBin,
        [
          '-c',
          [
            'import importlib.util, json, sys',
            'mods = {"ytdlp":"yt_dlp","pillow":"PIL","pymupdf":"pymupdf","pypdf":"pypdf","docx":"docx","openpyxl":"openpyxl","markdown":"markdown","bs4":"bs4","yaml":"yaml","rembg":"rembg","onnxruntime":"onnxruntime","numpy":"numpy","ocr":"rapidocr_onnxruntime","piper":"piper"}',
            'out = {k: (importlib.util.find_spec(m) is not None) for k, m in mods.items()}',
            'print(json.dumps({"version": sys.version.split()[0], "mods": out}))',
          ].join('\n'),
        ],
        15000
      ),
      process.platform === 'linux' ? runQuick('espeak-ng', ['--version']) : Promise.resolve({ ok: false }),
    ])

    let pyInfo = { version: null, mods: {} }
    if (pyRes.ok) {
      try {
        pyInfo = JSON.parse(pyRes.stdout.trim())
      } catch {
        // leave empty
      }
    }

    let sapiVoices = []
    if (process.platform === 'win32') {
      const sv = await runQuick(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          'Add-Type -AssemblyName System.Speech; (New-Object System.Speech.Synthesis.SpeechSynthesizer).GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name + "|" + $_.VoiceInfo.Culture.Name }',
        ],
        10000
      )
      if (sv.ok) {
        sapiVoices = sv.stdout
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l.includes('|'))
          .map((l) => {
            const [name, culture] = l.split('|')
            return { id: name, name, culture, engine: 'sapi' }
          })
      }
    }

    const piperModels = this.getPiperModels().map((m) => ({
      id: m.id,
      name: m.id,
      culture: m.id.split('-')[0] || 'unknown',
      engine: 'piper',
    }))

    this.voices = { sapi: sapiVoices, piper: piperModels }

    const ffVer = ff.ok ? (ff.stdout.match(/ffmpeg version\s+([^\s]+)/i)?.[1] || 'ok') : null
    const fpVer = fp.ok ? (fp.stdout.match(/ffprobe version\s+([^\s]+)/i)?.[1] || 'ok') : null
    const mods = pyInfo.mods || {}

    const u2netpFile = path.join(this.config.modelsDir, 'u2net', 'u2netp.onnx')
    const hasU2netp = fs.existsSync(u2netpFile) && fs.statSync(u2netpFile).size > 1_000_000
    const hasRembg = Boolean((mods.rembg && mods.onnxruntime) || (mods.onnxruntime && mods.numpy && hasU2netp))

    this.capabilities = {
      node: true,
      browser: true,
      ffmpeg: ff.ok,
      ffprobe: fp.ok,
      python: pyRes.ok,
      ytdlp: Boolean(mods.ytdlp),
      pillow: Boolean(mods.pillow),
      pymupdf: Boolean(mods.pymupdf),
      pypdf: Boolean(mods.pypdf),
      docx: Boolean(mods.docx),
      openpyxl: Boolean(mods.openpyxl),
      markdown: Boolean(mods.markdown),
      bs4: Boolean(mods.bs4),
      yaml: Boolean(mods.yaml),
      rembg: hasRembg,
      ocr: Boolean(mods.ocr),
      piper: Boolean(mods.piper && piperModels.length > 0),
      piperPkg: Boolean(mods.piper),
      sapi: sapiVoices.length > 0,
      espeak: espeakRes.ok,
      tts: sapiVoices.length > 0 || espeakRes.ok || Boolean(mods.piper && piperModels.length > 0),
    }

    this.versions = {
      node: process.version,
      ffmpeg: ffVer,
      ffprobe: fpVer,
      python: pyInfo.version,
      platform: process.platform,
    }

    this.lastProbe = Date.now()
    return this.getPublicStatus()
  }

  checkRequirements(requires = []) {
    if (!this.capabilities) return { available: true, missing: [] }
    const missing = []
    for (const req of requires) {
      if (!this.capabilities[req]) missing.push(req)
    }
    return { available: missing.length === 0, missing }
  }

  getPublicStatus() {
    return {
      capabilities: this.capabilities || {},
      versions: this.versions || {},
      voices: [...(this.voices.piper || []), ...(this.voices.sapi || [])],
      limits: {
        maxUploadMb: this.config.maxUploadMb,
        maxFilesPerJob: this.config.maxFilesPerJob,
        resultTtlMinutes: this.config.resultTtlMinutes,
        maxConcurrency: this.config.maxConcurrency,
        rateLimitRpm: this.config.rateLimitRpm,
      },
    }
  }
}
