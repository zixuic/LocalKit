import fs from 'node:fs'
import path from 'node:path'
import yazl from 'yazl'
import yauzl from 'yauzl'
import { getZipSafetyLimits, sanitizeFilename } from '../../../server/security.mjs'

function isUnsafeZipEntry(entryName) {
  const norm = String(entryName || '').replaceAll('\\', '/')
  if (!norm || norm.startsWith('/') || /^[a-zA-Z]:/.test(norm)) return true
  const parts = norm.split('/')
  if (parts.some((p) => p === '..')) return true
  return false
}

export async function run({ inputs, options, outDir, config, onProgress }) {
  if (!inputs || !inputs.length) throw new Error('Pilih minimal 1 file.')
  const mode = options?.mode === 'extract' ? 'extract' : 'create'

  if (mode === 'create') {
    const outName = sanitizeFilename(options?.name || 'arsip.zip', 'arsip.zip')
    const zipName = outName.toLowerCase().endsWith('.zip') ? outName : `${outName}.zip`
    const outPath = path.join(outDir, zipName)
    const level = Math.max(0, Math.min(9, Number(options?.level ?? 6)))

    await new Promise((resolve, reject) => {
      const output = fs.createWriteStream(outPath)
      const zipfile = new yazl.ZipFile()
      let settled = false
      const fail = (err) => {
        if (settled) return
        settled = true
        output.destroy()
        reject(err)
      }
      output.on('close', () => {
        if (settled) return
        settled = true
        resolve()
      })
      output.on('error', fail)
      zipfile.outputStream.on('error', fail)
      zipfile.outputStream.pipe(output)
      const used = new Set()
      let added = 0
      for (const f of inputs) {
        let name = sanitizeFilename(f.originalName, 'file')
        if (used.has(name)) {
          const ext = path.extname(name)
          const stem = name.slice(0, name.length - ext.length)
          let i = 1
          while (used.has(`${stem}_${i}${ext}`)) i++
          name = `${stem}_${i}${ext}`
        }
        used.add(name)
        zipfile.addFile(f.path, name, { compress: level > 0 })
        added++
        onProgress?.(Math.min(95, Math.floor((added / inputs.length) * 100)), 'Mengemas arsip ZIP...')
      }
      zipfile.end()
    })

    return {
      files: [{ name: zipName }],
      meta: { mode: 'create', count: inputs.length },
    }
  }

  // Extract mode with strict Zip Slip + Zip Bomb limits
  const zipFile = inputs[0]
  const limits = getZipSafetyLimits(config)
  const entries = []
  const outputFiles = []
  let totalUncompressed = 0
  let count = 0

  await new Promise((resolve, reject) => {
    yauzl.open(zipFile.path, { lazyEntries: true, decodeStrings: true }, (err, zipfile) => {
      if (err) return reject(new Error('File ZIP tidak valid atau rusak.'))

      const fail = (msg) => {
        zipfile.close()
        reject(new Error(msg))
      }

      zipfile.readEntry()
      zipfile.on('entry', (entry) => {
        const entryName = entry.fileName
        if (isUnsafeZipEntry(entryName)) {
          return fail(`Entri ZIP tidak aman ditolak (proteksi Zip Slip): ${entryName}`)
        }
        if (/\/$/.test(entryName)) {
          return zipfile.readEntry()
        }
        count++
        if (count > limits.maxFiles) {
          return fail(`Jumlah file dalam ZIP melebihi batas aman (${limits.maxFiles}).`)
        }
        if (entry.uncompressedSize > limits.maxSingleBytes) {
          return fail(`File "${entryName}" melebihi batas ukuran ekstraksi.`)
        }

        const safeOutName = sanitizeFilename(
          `${String(count).padStart(2, '0')}_${entryName.replaceAll('/', '__')}`,
          `entry_${count}`
        )
        const dest = path.join(outDir, safeOutName)

        entries.push({ path: entryName, size: entry.uncompressedSize })
        if (options?.inspectOnly) {
          return zipfile.readEntry()
        }

        zipfile.openReadStream(entry, (sErr, readStream) => {
          if (sErr) return fail(sErr.message)
          const ws = fs.createWriteStream(dest)
          readStream.on('data', (chunk) => {
            totalUncompressed += chunk.length
            if (totalUncompressed > limits.maxTotalBytes) {
              readStream.destroy()
              ws.destroy()
              fail('Total ukuran hasil ekstrak melebihi batas aman (proteksi Zip Bomb).')
            }
          })
          readStream.on('error', (re) => fail(re.message))
          ws.on('error', (we) => fail(we.message))
          ws.on('finish', () => {
            outputFiles.push({ name: safeOutName })
            onProgress?.(Math.min(95, Math.floor((count / Math.max(1, zipfile.entryCount)) * 100)), `Mengekstrak ${entryName}...`)
            zipfile.readEntry()
          })
          readStream.pipe(ws)
        })
      })
      zipfile.on('end', resolve)
      zipfile.on('error', (ze) => reject(ze))
    })
  })

  return {
    files: options?.inspectOnly ? [] : outputFiles,
    meta: { mode: 'extract', entries, totalEntries: entries.length },
  }
}
