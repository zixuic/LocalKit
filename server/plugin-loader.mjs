import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const VALID_CATEGORIES = new Set(['media', 'image', 'document', 'audio', 'utility'])
export const VALID_ENGINES = new Set(['browser', 'node', 'ffmpeg', 'ytdlp', 'python', 'sapi'])

export function validateManifest(manifest, pluginDir) {
  const errors = []
  if (!manifest || typeof manifest !== 'object') {
    return ['manifest.json harus berupa objek JSON.']
  }
  for (const field of ['id', 'name', 'category', 'icon', 'description', 'engine']) {
    if (typeof manifest[field] !== 'string' || !manifest[field].trim()) {
      errors.push(`Field "${field}" wajib berupa string non-kosong.`)
    }
  }
  if (manifest.id && !/^[a-z0-9][a-z0-9-]*$/.test(manifest.id)) {
    errors.push(`ID "${manifest.id}" hanya boleh huruf kecil, angka, dan tanda hubung.`)
  }
  if (manifest.category && !VALID_CATEGORIES.has(manifest.category)) {
    errors.push(`Kategori "${manifest.category}" tidak valid.`)
  }
  if (manifest.engine && !VALID_ENGINES.has(manifest.engine)) {
    errors.push(`Engine "${manifest.engine}" tidak valid.`)
  }
  if (typeof manifest.offline !== 'boolean') {
    errors.push('Field "offline" wajib boolean.')
  }
  if (!Array.isArray(manifest.tags)) {
    errors.push('Field "tags" wajib array string.')
  }
  if (pluginDir) {
    const uiPath = path.join(pluginDir, 'ui.js')
    if (!fs.existsSync(uiPath)) errors.push('File ui.js tidak ditemukan.')

    if (manifest.engine === 'python') {
      if (!fs.existsSync(path.join(pluginDir, 'handler.py'))) {
        errors.push('Engine python membutuhkan file handler.py.')
      }
    } else if (manifest.engine && manifest.engine !== 'browser') {
      if (!fs.existsSync(path.join(pluginDir, 'handler.mjs'))) {
        errors.push(`Engine ${manifest.engine} membutuhkan file handler.mjs.`)
      }
    }
  }
  return errors
}

export async function loadPlugins(pluginsDir) {
  const plugins = []
  const byId = new Map()
  const categoryOrder = ['media', 'image', 'document', 'audio', 'utility']

  if (!fs.existsSync(pluginsDir)) return { plugins, byId }

  const categories = fs
    .readdirSync(pluginsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && VALID_CATEGORIES.has(d.name))
    .map((d) => d.name)
    .sort((a, b) => categoryOrder.indexOf(a) - categoryOrder.indexOf(b))

  for (const cat of categories) {
    const catDir = path.join(pluginsDir, cat)
    const dirs = fs
      .readdirSync(catDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort()

    for (const toolFolder of dirs) {
      const pluginDir = path.join(catDir, toolFolder)
      const manifestPath = path.join(pluginDir, 'manifest.json')
      if (!fs.existsSync(manifestPath)) continue

      let manifest
      try {
        manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
      } catch (err) {
        console.warn(`[plugin-loader] Gagal parse ${manifestPath}: ${err.message}`)
        continue
      }

      const errs = validateManifest(manifest, pluginDir)
      if (errs.length) {
        console.warn(`[plugin-loader] Plugin invalid ${cat}/${toolFolder}:`, errs.join('; '))
        continue
      }
      if (byId.has(manifest.id)) {
        console.warn(`[plugin-loader] ID duplikat "${manifest.id}" di ${cat}/${toolFolder}`)
        continue
      }

      let handlerMod = null
      const handlerMjsPath = path.join(pluginDir, 'handler.mjs')
      const handlerPyPath = path.join(pluginDir, 'handler.py')
      if (fs.existsSync(handlerMjsPath)) {
        handlerMod = await import(pathToFileURL(handlerMjsPath).href)
      }

      const entry = {
        manifest: {
          order: 99,
          requires: [],
          accepts: [],
          multiFile: false,
          hasBackendHandler: Boolean(handlerMod) || fs.existsSync(handlerPyPath),
          ...manifest,
        },
        dir: pluginDir,
        uiUrl: `/plugins/${cat}/${toolFolder}/ui.js`,
        handlerPath: fs.existsSync(handlerPyPath) ? handlerPyPath : null,
        handler: handlerMod,
      }
      plugins.push(entry)
      byId.set(manifest.id, entry)
    }
  }

  plugins.sort((a, b) => {
    const ca = categoryOrder.indexOf(a.manifest.category)
    const cb = categoryOrder.indexOf(b.manifest.category)
    if (ca !== cb) return ca - cb
    if (a.manifest.order !== b.manifest.order) return a.manifest.order - b.manifest.order
    return a.manifest.name.localeCompare(b.manifest.name, 'id')
  })

  return { plugins, byId }
}
