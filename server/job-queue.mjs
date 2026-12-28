import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { getMimeType, sanitizeFilename } from './security.mjs'

export class JobQueue {
  constructor({ config, pluginsById, pyBridge, engineManager }) {
    this.config = config
    this.pluginsById = pluginsById
    this.pyBridge = pyBridge
    this.engineManager = engineManager
    this.jobsRoot = path.join(config.storageDir, 'jobs')
    this.stateFile = path.join(config.storageDir, 'jobs.json')
    fs.mkdirSync(this.jobsRoot, { recursive: true })

    this.jobs = this._loadState()
    this.activeControllers = new Map() // jobId -> AbortController
    this.sseClients = new Map() // sessionId -> Set<res>
    this.runningCount = 0
    this.lastServedSession = null
    this._recoverStaleJobs()
  }

  _loadState() {
    if (!fs.existsSync(this.stateFile)) return []
    try {
      const parsed = JSON.parse(fs.readFileSync(this.stateFile, 'utf8'))
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  _saveState() {
    const tmp = `${this.stateFile}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(this.jobs))
    fs.renameSync(tmp, this.stateFile)
  }

  _recoverStaleJobs() {
    let changed = false
    const now = Date.now()
    for (const j of this.jobs) {
      if (j.status === 'running' || j.status === 'queued') {
        j.status = 'failed'
        j.error = 'Server dimulai ulang sebelum tugas selesai.'
        j.stage = 'Terhenti'
        j.finishedAt = now
        j.expiresAt = now + this.config.resultTtlMinutes * 60_000
        changed = true
      }
    }
    if (changed) this._saveState()
  }

  registerSseClient(sessionId, res) {
    let set = this.sseClients.get(sessionId)
    if (!set) {
      set = new Set()
      this.sseClients.set(sessionId, set)
    }
    set.add(res)
    return () => {
      set.delete(res)
      if (set.size === 0) this.sseClients.delete(sessionId)
    }
  }

  _emit(job) {
    const set = this.sseClients.get(job.sessionId)
    if (!set || set.size === 0) return
    const payload = `event: job\ndata: ${JSON.stringify(this.toPublicJob(job))}\n\n`
    for (const res of set) {
      try {
        res.write(payload)
      } catch {
        set.delete(res)
      }
    }
  }

  toPublicJob(job) {
    const { sessionId, inputs, options, ...pub } = job
    return pub
  }

  listForSession(sessionId) {
    return this.jobs
      .filter((j) => j.sessionId === sessionId)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((j) => this.toPublicJob(j))
  }

  getForSession(sessionId, jobId) {
    const j = this.jobs.find((x) => x.id === jobId && x.sessionId === sessionId)
    return j || null
  }

  countActiveForSession(sessionId) {
    return this.jobs.filter((j) => j.sessionId === sessionId && (j.status === 'queued' || j.status === 'running')).length
  }

  createJobDirs(jobId) {
    const base = path.join(this.jobsRoot, jobId)
    const inDir = path.join(base, 'in')
    const outDir = path.join(base, 'out')
    fs.mkdirSync(inDir, { recursive: true })
    fs.mkdirSync(outDir, { recursive: true })
    return { base, inDir, outDir }
  }

  enqueue({ jobId, sessionId, toolId, inputs = [], options = {} }) {
    const plugin = this.pluginsById.get(toolId)
    if (!plugin) {
      throw Object.assign(new Error(`Tool "${toolId}" tidak ditemukan.`), { statusCode: 404 })
    }
    if (this.countActiveForSession(sessionId) >= this.config.maxActiveJobsPerSession) {
      throw Object.assign(
        new Error(`Batas maksimum ${this.config.maxActiveJobsPerSession} tugas aktif per pengguna tercapai. Tunggu hingga selesai.`),
        { statusCode: 429 }
      )
    }

    const id = jobId || crypto.randomUUID()
    const now = Date.now()
    const job = {
      id,
      sessionId,
      toolId,
      toolName: plugin.manifest.name,
      category: plugin.manifest.category,
      status: 'queued',
      percent: 0,
      stage: 'Menunggu antrean...',
      createdAt: now,
      startedAt: null,
      finishedAt: null,
      expiresAt: null,
      files: [],
      meta: null,
      error: null,
      inputs,
      options,
    }
    this.jobs.unshift(job)
    this._saveState()
    this._emit(job)
    this._pump()
    return this.toPublicJob(job)
  }

  _pickNextJob() {
    const queued = this.jobs.filter((j) => j.status === 'queued')
    if (!queued.length) return null
    // Fair scheduling across sessions (prefer a session different from lastServedSession)
    queued.sort((a, b) => a.createdAt - b.createdAt)
    if (this.lastServedSession) {
      const other = queued.find((j) => j.sessionId !== this.lastServedSession)
      if (other) return other
    }
    return queued[0]
  }

  _pump() {
    while (this.runningCount < this.config.maxConcurrency) {
      const job = this._pickNextJob()
      if (!job) break
      this.runningCount++
      this.lastServedSession = job.sessionId
      this._executeJob(job).finally(() => {
        this.runningCount--
        this._pump()
      })
    }
  }

  async _executeJob(job) {
    const plugin = this.pluginsById.get(job.toolId)
    const { inDir, outDir } = this.createJobDirs(job.id)
    const controller = new AbortController()
    this.activeControllers.set(job.id, controller)

    const timeoutTimer = setTimeout(() => {
      controller.abort(new Error('TIMEOUT'))
    }, this.config.jobTimeoutSec * 1000)
    timeoutTimer.unref?.()

    job.status = 'running'
    job.startedAt = Date.now()
    job.stage = 'Memulai proses...'
    job.percent = 2
    this._saveState()
    this._emit(job)

    let lastEmitAt = 0
    const onProgress = (percent, stage) => {
      const p = Math.max(0, Math.min(99, Math.floor(Number(percent) || 0)))
      job.percent = p
      if (stage) job.stage = String(stage).slice(0, 120)
      const now = Date.now()
      if (now - lastEmitAt >= 180 || p >= 99) {
        lastEmitAt = now
        this._emit(job)
      }
    }

    try {
      if (!plugin) throw new Error('Plugin tidak tersedia.')
      const reqCheck = this.engineManager.checkRequirements(plugin.manifest.requires || [])
      if (!reqCheck.available) {
        throw new Error(`Modul belum terpasang: ${reqCheck.missing.join(', ')}. Jalankan npm run setup:ai atau cek halaman Status.`)
      }

      let result
      if (plugin.manifest.engine === 'python') {
        result = await this.pyBridge.runJob({
          jobId: job.id,
          pluginPath: plugin.handlerPath,
          inputs: job.inputs,
          options: job.options,
          outDir,
          onProgress,
          signal: controller.signal,
        })
      } else if (plugin.handler && typeof plugin.handler.run === 'function') {
        result = await plugin.handler.run({
          job,
          inputs: job.inputs,
          options: job.options,
          inDir,
          outDir,
          config: this.config,
          engineManager: this.engineManager,
          pyBridge: this.pyBridge,
          signal: controller.signal,
          onProgress,
        })
      } else {
        throw new Error(`Handler backend untuk "${job.toolId}" tidak ditemukan.`)
      }

      // Normalize outputs from disk
      const outFiles = []
      const reportedFiles = Array.isArray(result?.files) && result.files.length > 0
        ? result.files
        : fs.existsSync(outDir)
          ? fs.readdirSync(outDir).map((name) => ({ name }))
          : []

      for (const f of reportedFiles) {
        const safeName = sanitizeFilename(f.name)
        const full = path.join(outDir, f.name)
        if (fs.existsSync(full) && fs.statSync(full).isFile()) {
          const stat = fs.statSync(full)
          outFiles.push({
            name: f.name,
            displayName: safeName,
            size: stat.size,
            mime: f.mime || getMimeType(f.name),
          })
        }
      }

      if (controller.signal.aborted) {
        job.status = 'cancelled'
        job.stage = 'Dibatalkan'
        job.error = 'Tugas dibatalkan.'
      } else {
        job.status = 'done'
        job.percent = 100
        job.stage = 'Selesai'
        job.files = outFiles
        job.meta = result?.meta || null
      }
    } catch (err) {
      if (controller.signal.aborted) {
        const reason = controller.signal.reason
        if (reason instanceof Error && reason.message === 'TIMEOUT') {
          job.status = 'failed'
          job.stage = 'Melewati batas waktu'
          job.error = `Proses dihentikan karena melebihi batas waktu ${this.config.jobTimeoutSec} detik.`
        } else {
          job.status = 'cancelled'
          job.stage = 'Dibatalkan'
          job.error = 'Tugas dibatalkan oleh pengguna.'
        }
      } else {
        job.status = 'failed'
        job.stage = 'Gagal'
        job.error = String(err?.message || 'Terjadi kesalahan saat memproses.').slice(0, 600)
      }
    } finally {
      clearTimeout(timeoutTimer)
      this.activeControllers.delete(job.id)
      job.finishedAt = Date.now()
      job.expiresAt = job.finishedAt + this.config.resultTtlMinutes * 60_000
      // Drop sensitive options/inputs from persisted record
      delete job.inputs
      delete job.options
      // Always clean input directory immediately after run
      try {
        fs.rmSync(inDir, { recursive: true, force: true })
      } catch {
        // ignore
      }
      if (job.status !== 'done') {
        try {
          fs.rmSync(outDir, { recursive: true, force: true })
        } catch {
          // ignore
        }
      }
      this._saveState()
      this._emit(job)
    }
  }

  cancelForSession(sessionId, jobId) {
    const job = this.getForSession(sessionId, jobId)
    if (!job) return null
    if (job.status === 'queued') {
      job.status = 'cancelled'
      job.stage = 'Dibatalkan'
      job.finishedAt = Date.now()
      job.expiresAt = job.finishedAt + this.config.resultTtlMinutes * 60_000
      delete job.inputs
      delete job.options
      fs.rmSync(path.join(this.jobsRoot, job.id), { recursive: true, force: true })
      this._saveState()
      this._emit(job)
      return this.toPublicJob(job)
    }
    if (job.status === 'running') {
      const ctrl = this.activeControllers.get(job.id)
      if (ctrl) ctrl.abort(new Error('USER_CANCEL'))
      return this.toPublicJob(job)
    }
    return this.toPublicJob(job)
  }

  removeJobInternal(jobId) {
    const idx = this.jobs.findIndex((j) => j.id === jobId)
    if (idx === -1) return false
    const [removed] = this.jobs.splice(idx, 1)
    fs.rmSync(path.join(this.jobsRoot, removed.id), { recursive: true, force: true })
    this._saveState()
    return true
  }

  deleteForSession(sessionId, jobId) {
    const job = this.getForSession(sessionId, jobId)
    if (!job) return false
    if (job.status === 'running' || job.status === 'queued') {
      this.cancelForSession(sessionId, jobId)
    }
    return this.removeJobInternal(jobId)
  }

  clearCompletedForSession(sessionId) {
    const toRemove = this.jobs
      .filter((j) => j.sessionId === sessionId && j.status !== 'running' && j.status !== 'queued')
      .map((j) => j.id)
    for (const id of toRemove) {
      this.removeJobInternal(id)
    }
    return toRemove.length
  }

  getOutputFilePath(sessionId, jobId, filename) {
    const job = this.getForSession(sessionId, jobId)
    if (!job || job.status !== 'done') return null
    const meta = job.files.find((f) => f.name === filename)
    if (!meta) return null
    const outDir = path.join(this.jobsRoot, job.id, 'out')
    const full = path.join(outDir, filename)
    if (!fs.existsSync(full)) return null
    return { full, meta }
  }

  shutdown() {
    for (const [, ctrl] of this.activeControllers) {
      ctrl.abort(new Error('SHUTDOWN'))
    }
    for (const [, set] of this.sseClients) {
      for (const res of set) {
        try { res.end() } catch {}
      }
      set.clear()
    }
    this.pyBridge.forceKill()
  }
}
