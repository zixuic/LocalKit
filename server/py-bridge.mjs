import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { spawn } from 'node:child_process'
import { getPythonBin } from './engine-manager.mjs'

export class PythonBridge {
  constructor(config) {
    this.config = config
    this.workerScript = path.join(config.rootDir, 'worker', 'py_worker.py')
    this.proc = null
    this.rl = null
    this.idleTimer = null
    this.pending = new Map() // jobId -> { resolve, reject, onProgress }
    this.stderrTail = ''
  }

  _clearIdleTimer() {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }
  }

  _scheduleIdleShutdown() {
    this._clearIdleTimer()
    if (this.pending.size > 0 || !this.proc) return
    this.idleTimer = setTimeout(() => {
      if (this.pending.size === 0 && this.proc) {
        this.shutdown()
      }
    }, this.config.pyIdleTimeoutMs)
    this.idleTimer.unref?.()
  }

  _ensureProcess() {
    if (this.proc && this.proc.exitCode === null && !this.proc.killed) {
      return this.proc
    }

    const pyBin = getPythonBin(this.config.rootDir)
    const u2netHome = path.join(this.config.modelsDir, 'u2net')
    fs.mkdirSync(u2netHome, { recursive: true })
    fs.mkdirSync(this.config.modelsDir, { recursive: true })

    this.stderrTail = ''
    const proc = spawn(pyBin, ['-u', this.workerScript], {
      shell: false,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        ...process.env,
        PYTHONUTF8: '1',
        PYTHONIOENCODING: 'utf-8',
        OMP_NUM_THREADS: '2',
        OPENBLAS_NUM_THREADS: '2',
        MKL_NUM_THREADS: '2',
        U2NET_HOME: u2netHome,
        LOCALKIT_MODELS_DIR: this.config.modelsDir,
      },
    })

    const rl = readline.createInterface({ input: proc.stdout, crlfDelay: Infinity })
    rl.on('line', (line) => {
      const trimmed = line.trim()
      if (!trimmed) return
      let msg
      try {
        msg = JSON.parse(trimmed)
      } catch {
        this.stderrTail = (this.stderrTail + '\n' + trimmed).slice(-2000)
        return
      }
      const entry = this.pending.get(msg.jobId)
      if (!entry) return
      if (msg.type === 'progress') {
        entry.onProgress?.(msg.percent ?? 0, msg.stage || '')
      } else if (msg.type === 'result') {
        this.pending.delete(msg.jobId)
        entry.resolve({ files: msg.files || [], meta: msg.meta || {} })
        this._scheduleIdleShutdown()
      } else if (msg.type === 'error') {
        this.pending.delete(msg.jobId)
        const err = new Error(msg.message || 'Gagal memproses di Python worker.')
        if (msg.code) err.code = msg.code
        entry.reject(err)
        this._scheduleIdleShutdown()
      }
    })

    proc.stderr.on('data', (chunk) => {
      this.stderrTail = (this.stderrTail + chunk.toString()).slice(-2000)
    })

    const onTerminate = (code) => {
      if (this.proc === proc) {
        this.proc = null
        this.rl?.close()
        this.rl = null
      }
      for (const [id, entry] of this.pending) {
        entry.reject(new Error(`Python worker berhenti (kode ${code ?? 'killed'}). ${this.stderrTail.trim().slice(-400)}`))
        this.pending.delete(id)
      }
      this._clearIdleTimer()
    }

    proc.on('error', (err) => {
      onTerminate(err.code || 'ENOENT')
    })
    proc.on('close', onTerminate)

    this.proc = proc
    this.rl = rl
    return proc
  }

  runJob({ jobId, pluginPath, inputs, options, outDir, onProgress, signal }) {
    this._clearIdleTimer()
    let proc
    try {
      proc = this._ensureProcess()
    } catch (err) {
      return Promise.reject(err)
    }

    return new Promise((resolve, reject) => {
      const cleanupAbort = () => {
        if (signal) signal.removeEventListener('abort', onAbort)
      }

      const onAbort = () => {
        if (this.pending.has(jobId)) {
          this.pending.delete(jobId)
          reject(Object.assign(new Error('Tugas dibatalkan.'), { code: 'ABORTED' }))
          // Recycle worker to cleanly interrupt blocking native C/ONNX work
          this.forceKill()
        }
      }

      if (signal) {
        if (signal.aborted) {
          return reject(Object.assign(new Error('Tugas dibatalkan.'), { code: 'ABORTED' }))
        }
        signal.addEventListener('abort', onAbort, { once: true })
      }

      this.pending.set(jobId, {
        resolve: (res) => {
          cleanupAbort()
          resolve(res)
        },
        reject: (err) => {
          cleanupAbort()
          reject(err)
        },
        onProgress,
      })

      const payload = JSON.stringify({
        cmd: 'run',
        jobId,
        pluginPath,
        inputs,
        options: options || {},
        outDir,
      })

      proc.stdin.write(payload + '\n', (err) => {
        if (err && this.pending.has(jobId)) {
          this.pending.delete(jobId)
          cleanupAbort()
          reject(err)
        }
      })
    })
  }

  shutdown() {
    this._clearIdleTimer()
    const proc = this.proc
    if (!proc) return
    try {
      proc.stdin.write(JSON.stringify({ cmd: 'shutdown' }) + '\n')
      proc.stdin.end()
    } catch {
      this.forceKill()
    }
    setTimeout(() => {
      if (this.proc === proc) this.forceKill()
    }, 1500).unref?.()
  }

  forceKill() {
    this._clearIdleTimer()
    const proc = this.proc
    if (!proc) return
    this.proc = null
    this.rl?.close()
    this.rl = null
    try {
      if (process.platform === 'win32' && proc.pid) {
        spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { shell: false, windowsHide: true })
      } else {
        proc.kill('SIGKILL')
      }
    } catch {
      // ignore
    }
  }

  isRunning() {
    return Boolean(this.proc && this.proc.exitCode === null && !this.proc.killed)
  }
}
