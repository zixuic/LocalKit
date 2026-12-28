import { spawn } from 'node:child_process'

export function killProcessTree(proc) {
  if (!proc || !proc.pid) return
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], {
        shell: false,
        windowsHide: true,
        stdio: 'ignore',
      })
    } else {
      try {
        process.kill(-proc.pid, 'SIGKILL')
      } catch {
        proc.kill('SIGKILL')
      }
    }
  } catch {
    // ignore already-exited
  }
}

export function spawnProcess(bin, args, { env, cwd, signal, onStdout, onStderr } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      return reject(Object.assign(new Error('Tugas dibatalkan.'), { code: 'ABORTED' }))
    }

    let proc
    let stderr = ''
    let stdout = ''
    let settled = false

    const finish = (fn, val) => {
      if (settled) return
      settled = true
      if (signal) signal.removeEventListener('abort', onAbort)
      fn(val)
    }

    const onAbort = () => {
      killProcessTree(proc)
      finish(reject, Object.assign(new Error('Tugas dibatalkan atau melewati batas waktu.'), { code: 'ABORTED' }))
    }

    try {
      proc = spawn(bin, args, {
        shell: false,
        windowsHide: true,
        detached: process.platform !== 'win32',
        cwd,
        env: env ? { ...process.env, ...env } : process.env,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (err) {
      return finish(reject, err)
    }

    if (signal) signal.addEventListener('abort', onAbort, { once: true })

    proc.stdout?.on('data', (chunk) => {
      const text = chunk.toString()
      if (onStdout) onStdout(text)
      else if (stdout.length < 256 * 1024) stdout += text
    })
    proc.stderr?.on('data', (chunk) => {
      const text = chunk.toString()
      if (onStderr) onStderr(text)
      stderr = (stderr + text).slice(-4000)
    })
    proc.on('error', (err) => finish(reject, err))
    proc.on('close', (code) => {
      if (code === 0) finish(resolve, { code, stdout, stderr })
      else {
        const err = new Error(stderr.trim().split(/\r?\n/).slice(-4).join(' | ') || `${bin} gagal (kode ${code})`)
        err.exitCode = code
        err.stderr = stderr
        finish(reject, err)
      }
    })
  })
}

export function parseFfmpegDurationSec(text) {
  const m = String(text || '').match(/Duration:\s*(\d+):(\d+):([\d.]+)/)
  if (!m) return 0
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
}

export function parseFfmpegTimeSec(text) {
  const matches = [...String(text || '').matchAll(/time=(\d+):(\d+):([\d.]+)/g)]
  if (!matches.length) return null
  const last = matches[matches.length - 1]
  return Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3])
}

export function runFfmpeg(args, { signal, onProgress, durationSec = 0 } = {}) {
  let detectedDuration = durationSec || 0
  let stderrBuf = ''
  return spawnProcess('ffmpeg', ['-nostdin', '-y', '-hide_banner', ...args], {
    signal,
    onStderr: (chunk) => {
      stderrBuf = (stderrBuf + chunk).slice(-3000)
      if (!detectedDuration) {
        const d = parseFfmpegDurationSec(stderrBuf)
        if (d > 0) detectedDuration = d
      }
      if (onProgress && detectedDuration > 0) {
        const t = parseFfmpegTimeSec(chunk)
        if (t !== null) {
          const pct = Math.min(99, Math.max(1, Math.floor((t / detectedDuration) * 100)))
          onProgress(pct, 'Memproses media...')
        }
      }
    },
  })
}
