import crypto from 'node:crypto'
import dns from 'node:dns/promises'
import net from 'node:net'
import path from 'node:path'

const COOKIE_NAME = 'localkit_sid'

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.yaml': 'application/x-yaml; charset=utf-8',
  '.yml': 'application/x-yaml; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.zip': 'application/zip',
  '.mp4': 'video/mp4',
  '.mkv': 'video/x-matroska',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.avi': 'video/x-msvideo',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.vtt': 'text/vtt; charset=utf-8',
  '.srt': 'text/plain; charset=utf-8',
}

export function getMimeType(filename) {
  const ext = path.extname(String(filename || '')).toLowerCase()
  return MIME_MAP[ext] || 'application/octet-stream'
}

export function sanitizeFilename(rawName, fallback = 'file') {
  const base = path.basename(String(rawName || '').replaceAll('\\', '/'))
  const cleaned = base
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*]+/g, '_')
    .replace(/^\.+/, '')
    .trim()
  if (!cleaned || cleaned === '.' || cleaned === '..') return fallback
  if (cleaned.length > 160) {
    const ext = path.extname(cleaned).slice(0, 16)
    return cleaned.slice(0, 160 - ext.length) + ext
  }
  return cleaned
}

export function assertInsideDir(baseDir, targetPath) {
  const resolvedBase = path.resolve(baseDir)
  const resolvedTarget = path.resolve(targetPath)
  const prefix = resolvedBase.endsWith(path.sep) ? resolvedBase : resolvedBase + path.sep
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(prefix)) {
    const err = new Error('Akses path di luar direktori diizinkan ditolak.')
    err.statusCode = 400
    throw err
  }
  return resolvedTarget
}

export function applySecurityHeaders(res) {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'"
  )
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(self), display-capture=(self)')
  res.setHeader('X-Frame-Options', 'DENY')
}

function parseCookies(header) {
  const out = {}
  if (!header) return out
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const k = part.slice(0, idx).trim()
    const v = part.slice(idx + 1).trim()
    if (k) {
      try {
        out[k] = decodeURIComponent(v)
      } catch {
        out[k] = v
      }
    }
  }
  return out
}

function signSessionId(sid, secret) {
  return crypto.createHmac('sha256', secret).update(sid).digest('hex')
}

function verifySignedToken(token, secret) {
  if (!token || typeof token !== 'string') return null
  const dot = token.indexOf('.')
  if (dot <= 0) return null
  const sid = token.slice(0, dot)
  const sig = token.slice(dot + 1)
  if (!/^[a-f0-9-]{36}$/i.test(sid) || !/^[a-f0-9]{64}$/i.test(sig)) return null
  const expected = signSessionId(sid, secret)
  const a = Buffer.from(sig, 'hex')
  const b = Buffer.from(expected, 'hex')
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  return sid
}

export function applyCorsHeaders(req, res, config) {
  const origin = req.headers.origin
  if (!origin || !config.allowedOrigins?.length) return false
  const cleanOrigin = String(origin).replace(/\/+$/, '')
  const matched = config.allowedOrigins.some((o) => o.toLowerCase() === cleanOrigin.toLowerCase())
  if (!matched) return false
  res.setHeader('Access-Control-Allow-Origin', cleanOrigin)
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-LocalKit')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
  res.setHeader('Vary', 'Origin')
  return true
}

export function getOrCreateSession(req, res, config) {
  const cookies = parseCookies(req.headers.cookie)
  const verified = verifySignedToken(cookies[COOKIE_NAME], config.sessionSecret)
  if (verified) return verified

  const sid = crypto.randomUUID()
  const sig = signSessionId(sid, config.sessionSecret)
  const isHttps =
    Boolean(req.socket?.encrypted) ||
    (config.trustProxy && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https')
  const origin = String(req.headers.origin || '').replace(/\/+$/, '')
  const isCrossOriginAllowed =
    Boolean(origin) &&
    config.allowedOrigins?.some((o) => o.toLowerCase() === origin.toLowerCase())
  const sameSite = isHttps && isCrossOriginAllowed ? 'SameSite=None' : 'SameSite=Lax'
  const flags = [`${COOKIE_NAME}=${sid}.${sig}`, 'HttpOnly', sameSite, 'Path=/']
  if (isHttps) flags.push('Secure')
  const prev = res.getHeader('Set-Cookie')
  const next = Array.isArray(prev) ? [...prev, flags.join('; ')] : prev ? [prev, flags.join('; ')] : flags.join('; ')
  res.setHeader('Set-Cookie', next)
  return sid
}

export function getClientIp(req, config) {
  if (config.trustProxy) {
    const xff = req.headers['x-forwarded-for']
    if (xff) {
      const first = String(xff).split(',')[0].trim()
      if (first) return first
    }
  }
  return req.socket?.remoteAddress || 'unknown'
}

export function checkMutationGuard(req, config) {
  if (req.headers['x-localkit'] !== '1') {
    return { ok: false, status: 403, error: 'Header X-LocalKit: 1 wajib disertakan.' }
  }
  const origin = req.headers.origin
  if (origin) {
    const cleanOrigin = String(origin).replace(/\/+$/, '')
    const host = String(req.headers.host || '').toLowerCase()
    const allowed =
      cleanOrigin.toLowerCase() === `http://${host}` ||
      cleanOrigin.toLowerCase() === `https://${host}` ||
      config.allowedOrigins.some((o) => o.toLowerCase() === cleanOrigin.toLowerCase())
    if (!allowed) {
      return { ok: false, status: 403, error: 'Origin tidak diizinkan.' }
    }
  }
  return { ok: true }
}

export class SlidingRateLimiter {
  constructor(maxRequests, windowMs = 60000) {
    this.maxRequests = maxRequests
    this.windowMs = windowMs
    this.buckets = new Map()
  }

  check(key) {
    const now = Date.now()
    const cutoff = now - this.windowMs
    let hits = this.buckets.get(key)
    if (!hits) {
      hits = []
      this.buckets.set(key, hits)
    }
    while (hits.length && hits[0] <= cutoff) hits.shift()
    if (hits.length >= this.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((hits[0] + this.windowMs - now) / 1000))
      return { ok: false, retryAfterSec }
    }
    hits.push(now)
    return { ok: true, remaining: this.maxRequests - hits.length }
  }

  prune() {
    const cutoff = Date.now() - this.windowMs
    for (const [key, hits] of this.buckets) {
      while (hits.length && hits[0] <= cutoff) hits.shift()
      if (!hits.length) this.buckets.delete(key)
    }
  }
}

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true
  const [a, b] = parts
  if (a === 0) return true // 0.0.0.0/8
  if (a === 10) return true // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true // CGNAT 100.64.0.0/10
  if (a === 127) return true // loopback
  if (a === 169 && b === 254) return true // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true // 172.16.0.0/12
  if (a === 192 && b === 168) return true // 192.168.0.0/16
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true
  if (a === 198 && (b === 18 || b === 19)) return true // benchmark
  if (a >= 224) return true // multicast / reserved
  return false
}

function isPrivateIp(rawIp) {
  const ip = String(rawIp || '').toLowerCase()
  const ver = net.isIP(ip)
  if (ver === 4) return isPrivateIpv4(ip)
  if (ver === 6) {
    if (ip === '::' || ip === '::1') return true
    if (ip.startsWith('::ffff:')) {
      const v4 = ip.slice(7)
      if (net.isIP(v4) === 4) return isPrivateIpv4(v4)
      // Hex mapped form
      const m = v4.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/)
      if (m) {
        const hi = parseInt(m[1], 16)
        const lo = parseInt(m[2], 16)
        return isPrivateIpv4(`${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`)
      }
      return true
    }
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true // unique local
    if (/^fe[89ab]/.test(ip)) return true // link-local
    if (ip.startsWith('ff')) return true // multicast
    if (ip.startsWith('2001:db8:')) return true // documentation
    return false
  }
  return true
}

export async function validatePublicUrl(rawUrl, options = {}) {
  const str = String(rawUrl || '').trim()
  if (!str) throw Object.assign(new Error('URL tidak boleh kosong.'), { statusCode: 400 })
  if (str.length > 2048) throw Object.assign(new Error('URL terlalu panjang.'), { statusCode: 400 })

  let parsed
  try {
    parsed = new URL(str)
  } catch {
    throw Object.assign(new Error('Format URL tidak valid.'), { statusCode: 400 })
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw Object.assign(new Error('Hanya protokol http:// dan https:// yang diizinkan.'), { statusCode: 400 })
  }
  if (parsed.username || parsed.password) {
    throw Object.assign(new Error('URL dengan kredensial tidak diizinkan.'), { statusCode: 400 })
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (!hostname) throw Object.assign(new Error('Hostname URL tidak valid.'), { statusCode: 400 })

  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw Object.assign(new Error('Akses ke alamat lokal atau internal diblokir (proteksi SSRF).'), { statusCode: 400 })
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw Object.assign(new Error('Akses ke IP privat/loopback/metadata diblokir (proteksi SSRF).'), { statusCode: 400 })
    }
    return parsed.href
  }

  // Skip DNS only if explicitly requested in unit tests for synthetic unreachable hosts
  if (options.skipDns) return parsed.href

  let records
  try {
    records = await dns.lookup(hostname, { all: true })
  } catch {
    throw Object.assign(new Error('Host URL tidak dapat diresolusi. Periksa kembali tautan.'), { statusCode: 400 })
  }

  if (!records || records.length === 0) {
    throw Object.assign(new Error('Host URL tidak memiliki alamat IP valid.'), { statusCode: 400 })
  }
  for (const rec of records) {
    if (isPrivateIp(rec.address)) {
      throw Object.assign(new Error('Domain mengarah ke IP privat/internal yang diblokir (proteksi SSRF).'), { statusCode: 400 })
    }
  }
  return parsed.href
}

export function getZipSafetyLimits(config) {
  return {
    maxFiles: 2000,
    maxTotalBytes: (config.maxZipExtractMb || 512) * 1024 * 1024,
    maxSingleBytes: (config.maxZipExtractMb || 512) * 1024 * 1024,
  }
}
