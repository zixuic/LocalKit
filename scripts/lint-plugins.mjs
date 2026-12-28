import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateManifest, VALID_CATEGORIES } from '../server/plugin-loader.mjs'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pluginsDir = path.join(rootDir, 'plugins')

let count = 0
let errors = 0
const seenIds = new Map()

if (!fs.existsSync(pluginsDir)) {
  console.log('Folder plugins/ belum ada.')
  process.exit(0)
}

for (const cat of fs.readdirSync(pluginsDir, { withFileTypes: true })) {
  if (!cat.isDirectory()) continue
  if (!VALID_CATEGORIES.has(cat.name)) {
    console.error(`[ERROR] Kategori tidak dikenal: ${cat.name}`)
    errors++
    continue
  }
  const catDir = path.join(pluginsDir, cat.name)
  for (const tool of fs.readdirSync(catDir, { withFileTypes: true })) {
    if (!tool.isDirectory()) continue
    const pluginDir = path.join(catDir, tool.name)
    const manifestPath = path.join(pluginDir, 'manifest.json')
    if (!fs.existsSync(manifestPath)) {
      console.error(`[ERROR] ${cat.name}/${tool.name}: manifest.json tidak ditemukan.`)
      errors++
      continue
    }
    let manifest
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    } catch (err) {
      console.error(`[ERROR] ${cat.name}/${tool.name}: JSON invalid — ${err.message}`)
      errors++
      continue
    }
    const errs = validateManifest(manifest, pluginDir)
    if (manifest.category && manifest.category !== cat.name) {
      errs.push(`category "${manifest.category}" tidak cocok dengan folder "${cat.name}".`)
    }
    if (seenIds.has(manifest.id)) {
      errs.push(`ID "${manifest.id}" duplikat dengan ${seenIds.get(manifest.id)}.`)
    } else if (manifest.id) {
      seenIds.set(manifest.id, `${cat.name}/${tool.name}`)
    }
    if (errs.length) {
      errors += errs.length
      console.error(`[ERROR] ${cat.name}/${tool.name}:`)
      for (const e of errs) console.error(`  - ${e}`)
    } else {
      count++
    }
  }
}

console.log(`Lint selesai: ${count} plugin valid, ${errors} error.`)
process.exit(errors > 0 ? 1 : 0)
