import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

export const ROOT_DIR = path.resolve(import.meta.dirname, '..')

function parseEnvFile(filePath) {
  const out = {}
  if (!fs.existsSync(filePath)) return out
  const raw = fs.readFileSync(filePath, 'utf8')
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    let val = trimmed.slice(eq + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    out[key] = val
  }
  return out
}

function toInt(val, fallback, min = 0) {
  if (val === undefined || val === '') return fallback
  const n = Number.parseInt(String(val), 10)
  return Number.isFinite(n) && n >= min ? n : fallback
}

function loadOrCreateSecret(storageDir, envSecret) {
  if (envSecret && envSecret.length >= 16) return envSecret
  const secretPath = path.join(storageDir, '.secret')
  try {
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, 'utf8').trim()
      if (existing.length >= 32) return existing
    }
  } catch {
    // Regenerate below
  }
  const secret = crypto.randomBytes(32).toString('hex')
  fs.mkdirSync(storageDir, { recursive: true })
  try {
    fs.writeFileSync(secretPath, secret, { mode: 0o600 })
  } catch {
    // Ignore permission errors on Windows NTFS
  }
  return secret
}

export function loadConfig(overrides = {}) {
  const fileEnv = parseEnvFile(path.join(ROOT_DIR, '.env'))
  const env = { ...fileEnv, ...process.env, ...overrides }

  const storageDir = path.resolve(
    overrides.storageDir ||
      env.LOCALKIT_STORAGE ||
      env.STORAGE_DIR ||
      path.join(ROOT_DIR, 'storage')
  )
  fs.mkdirSync(storageDir, { recursive: true })

  const allowedOrigins = String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean)

  return {
    rootDir: ROOT_DIR,
    storageDir,
    modelsDir: path.resolve(overrides.modelsDir || env.LOCALKIT_MODELS_DIR || path.join(ROOT_DIR, 'models')),
    pluginsDir: path.resolve(ROOT_DIR, 'plugins'),
    publicDir: path.resolve(ROOT_DIR, 'public'),
    host: String(env.HOST || '127.0.0.1'),
    port: toInt(env.PORT, 4800, 0),
    trustProxy: String(env.TRUST_PROXY || '0') === '1' || env.TRUST_PROXY === true,
    allowedOrigins,
    sessionSecret: loadOrCreateSecret(storageDir, env.SESSION_SECRET),
    maxConcurrency: toInt(env.MAX_CONCURRENCY, 1, 1),
    maxUploadMb: toInt(env.MAX_UPLOAD_MB, 512, 1),
    maxFilesPerJob: toInt(env.MAX_FILES_PER_JOB, 20, 1),
    maxZipExtractMb: toInt(env.MAX_ZIP_EXTRACT_MB, 512, 1),
    resultTtlMinutes: toInt(env.RESULT_TTL_MINUTES, 30, 1),
    maxStorageMb: toInt(env.MAX_STORAGE_MB, 2048, 16),
    jobTimeoutSec: toInt(env.JOB_TIMEOUT_SEC, 300, 5),
    rateLimitRpm: overrides.rateLimitRpm ?? toInt(env.RATE_LIMIT_RPM, 120, 1),
    jobRateLimitRpm: overrides.jobRateLimitRpm ?? toInt(env.JOB_RATE_LIMIT_RPM, 20, 1),
    maxActiveJobsPerSession: overrides.maxActiveJobsPerSession ?? toInt(env.MAX_ACTIVE_JOBS_PER_SESSION, 5, 1),
    pyIdleTimeoutMs: overrides.pyIdleTimeoutMs ?? toInt(env.PY_IDLE_TIMEOUT_MS, 180000, 1000),
    ytdlpProxy: String(env.YTDLP_PROXY || '').trim(),
    ytdlpCookiesFile: String(env.YTDLP_COOKIES_FILE || '').trim(),
    adminToken: String(env.ADMIN_TOKEN || '').trim(),
  }
}
