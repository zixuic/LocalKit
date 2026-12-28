import fs from 'node:fs'
import path from 'node:path'

function dirSize(dirPath) {
  let total = 0
  if (!fs.existsSync(dirPath)) return 0
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name)
    if (entry.isDirectory()) total += dirSize(full)
    else {
      try {
        total += fs.statSync(full).size
      } catch {
        // ignore missing race
      }
    }
  }
  return total
}

export class StorageSweeper {
  constructor(jobQueue, config) {
    this.jobQueue = jobQueue
    this.config = config
    this.timer = null
  }

  sweepOnce(now = Date.now()) {
    let removedCount = 0
    const jobsRoot = path.join(this.config.storageDir, 'jobs')

    // 1. Remove expired completed/failed/cancelled jobs
    const expired = this.jobQueue.jobs.filter(
      (j) =>
        (j.status === 'done' || j.status === 'failed' || j.status === 'cancelled') &&
        j.expiresAt &&
        now >= j.expiresAt
    )
    for (const job of expired) {
      this.jobQueue.removeJobInternal(job.id)
      removedCount++
    }

    // 2. Clean orphaned job directories not referenced in queue
    if (fs.existsSync(jobsRoot)) {
      const known = new Set(this.jobQueue.jobs.map((j) => j.id))
      for (const entry of fs.readdirSync(jobsRoot, { withFileTypes: true })) {
        if (entry.isDirectory() && !known.has(entry.name)) {
          fs.rmSync(path.join(jobsRoot, entry.name), { recursive: true, force: true })
          removedCount++
        }
      }
    }

    // 3. Enforce max storage cap by evicting oldest completed jobs
    const maxBytes = this.config.maxStorageMb * 1024 * 1024
    let currentBytes = dirSize(jobsRoot)
    if (currentBytes > maxBytes) {
      const candidates = this.jobQueue.jobs
        .filter((j) => j.status === 'done' || j.status === 'failed' || j.status === 'cancelled')
        .sort((a, b) => (a.finishedAt || a.createdAt) - (b.finishedAt || b.createdAt))
      for (const job of candidates) {
        if (currentBytes <= maxBytes) break
        const jobDir = path.join(jobsRoot, job.id)
        currentBytes -= dirSize(jobDir)
        this.jobQueue.removeJobInternal(job.id)
        removedCount++
      }
    }

    return { removedCount, storageBytes: Math.max(0, currentBytes) }
  }

  start(intervalMs = 60_000) {
    if (this.timer) return
    this.timer = setInterval(() => {
      try {
        this.sweepOnce()
      } catch (err) {
        console.error('[sweeper]', err.message)
      }
    }, intervalMs)
    this.timer.unref?.()
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }
}
