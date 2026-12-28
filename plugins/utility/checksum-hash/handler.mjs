import fs from 'node:fs'
import crypto from 'node:crypto'

export async function run({ inputs, options, signal, onProgress }) {
  const algos = ['md5', 'sha1', 'sha256', 'sha512']

  if (inputs && inputs.length > 0) {
    const file = inputs[0]
    const total = file.size || fs.statSync(file.path).size
    const hashers = Object.fromEntries(algos.map((a) => [a, crypto.createHash(a)]))
    let read = 0

    await new Promise((resolve, reject) => {
      const stream = fs.createReadStream(file.path, { highWaterMark: 1024 * 1024 })
      const onAbort = () => stream.destroy(new Error('ABORTED'))
      signal?.addEventListener('abort', onAbort, { once: true })

      stream.on('data', (chunk) => {
        for (const a of algos) hashers[a].update(chunk)
        read += chunk.length
        if (total > 0) onProgress?.(Math.min(98, Math.floor((read / total) * 100)), 'Menghitung hash...')
      })
      stream.on('end', () => {
        signal?.removeEventListener('abort', onAbort)
        resolve()
      })
      stream.on('error', (err) => {
        signal?.removeEventListener('abort', onAbort)
        reject(err)
      })
    })

    const hashes = Object.fromEntries(algos.map((a) => [a, hashers[a].digest('hex')]))
    return {
      files: [],
      meta: {
        filename: file.originalName,
        size: total,
        hashes,
      },
    }
  }

  const text = String(options?.text ?? '')
  const hashes = Object.fromEntries(
    algos.map((a) => [a, crypto.createHash(a).update(text, 'utf8').digest('hex')])
  )
  return { files: [], meta: { size: Buffer.byteLength(text, 'utf8'), hashes } }
}
