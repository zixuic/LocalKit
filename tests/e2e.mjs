import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createServer } from '../server/index.mjs'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tmpStorage = path.join(rootDir, 'tests', 'tmp-e2e-storage')

fs.rmSync(tmpStorage, { recursive: true, force: true })
const ctx = await createServer({ host: '127.0.0.1', port: 0, storageDir: tmpStorage })
await new Promise((resolve) => ctx.server.listen(0, '127.0.0.1', resolve))
const baseUrl = `http://127.0.0.1:${ctx.server.address().port}`

let browser
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  const context = await browser.newContext({ viewport: { width: 1280, height: 820 } })
  const page = await context.newPage()

  const consoleErrors = []
  const pageErrors = []
  const externalRequests = []

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => pageErrors.push(err.message))
  page.on('request', (req) => {
    const u = req.url()
    if (!u.startsWith(baseUrl) && !u.startsWith('data:') && !u.startsWith('blob:')) {
      externalRequests.push(u)
    }
  })

  // 1. Load home & confirm all 41 tools
  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await page.waitForSelector('.tool-card')
  const toolCards = await page.locator('.tool-card').count()
  assert.equal(toolCards, 41, `Expected 41 tool cards, got ${toolCards}`)

  // 2. Theme toggle
  const beforeTheme = await page.getAttribute('html', 'data-theme')
  await page.click('#theme-toggle')
  const afterTheme = await page.getAttribute('html', 'data-theme')
  assert.notEqual(beforeTheme, afterTheme)

  // 3. Ctrl+K command palette search & navigate
  await page.keyboard.press('Control+k')
  await page.waitForSelector('#cmd-backdrop.open')
  await page.fill('#cmd-input', 'checksum')
  await page.waitForSelector('.cmd-item')
  await page.keyboard.press('Enter')
  await page.waitForSelector('#cs-run')

  // 4. Checksum client-side text hash + verify match
  await page.click('[data-tab="text"]')
  await page.fill('#cs-text', 'hello')
  await page.click('#cs-run')
  await page.waitForSelector('#cs-results:not(.hidden)')
  await page.fill('#cs-verify', '5d41402abc4b2a76b9719d911017c592') // RFC 1321 MD5('hello')
  const verifyMsg = await page.textContent('#cs-verify-msg')
  assert.match(verifyMsg || '', /COCOK dengan MD5/i)

  // 5. QR Code generates SVG
  await page.goto(`${baseUrl}/#/tool/qr-code`, { waitUntil: 'networkidle' })
  await page.waitForSelector('#qr-preview svg')

  // 6. Data Format JSON -> YAML
  await page.goto(`${baseUrl}/#/tool/data-format`, { waitUntil: 'networkidle' })
  await page.waitForSelector('#df-out')
  const yamlOut = await page.inputValue('#df-out')
  assert.match(yamlOut, /nama:\s*LocalKit/)

  // 7. AES-256-GCM encrypt -> decrypt roundtrip
  await page.goto(`${baseUrl}/#/tool/crypto-aes`, { waitUntil: 'networkidle' })
  await page.fill('#aes-pw', 'rahasia123')
  await page.fill('#aes-in', 'pesan rahasia')
  await page.click('#aes-enc-txt')
  await page.waitForFunction(() => document.querySelector('#aes-out').value.length > 20)
  const cipher = await page.inputValue('#aes-out')
  await page.fill('#aes-in', cipher)
  await page.click('#aes-dec-txt')
  await page.waitForFunction(() => document.querySelector('#aes-out').value === 'pesan rahasia')

  // 8. Regex tester highlights email
  await page.goto(`${baseUrl}/#/tool/regex-tester`, { waitUntil: 'networkidle' })
  await page.waitForSelector('#rx-preview mark')
  const marks = await page.locator('#rx-preview mark').count()
  assert.equal(marks, 2)

  // 9. Text Diff shows stats
  await page.goto(`${baseUrl}/#/tool/text-diff`, { waitUntil: 'networkidle' })
  const diffStats = await page.textContent('#diff-stats')
  assert.match(diffStats || '', /\+2 ditambah/)

  // 10. Backend job roundtrip via UI (doc-convert MD -> TXT) + "Lanjut →" workflow chaining
  await page.goto(`${baseUrl}/#/tool/doc-convert`, { waitUntil: 'networkidle' })
  await page.selectOption('#dc-to', 'txt')
  await page.click('#dc-run')
  await page.waitForSelector('#job-drawer.open')
  await page.waitForSelector('.job-file-link', { timeout: 30_000 })
  await page.waitForSelector('.chain-trigger')
  await page.click('.chain-trigger')
  await page.waitForSelector('.chain-menu .chain-option')
  await page.click('.chain-menu .chain-option >> text=Checksum')
  await page.waitForSelector('#cs-dz .file-item', { timeout: 15_000 })

  // 11. Smoke-check 4 newly added tools
  await page.goto(`${baseUrl}/#/tool/media-recorder`, { waitUntil: 'networkidle' })
  await page.waitForSelector('#mr-start')
  await page.goto(`${baseUrl}/#/tool/pdf-protect-unlock`, { waitUntil: 'networkidle' })
  await page.waitForSelector('input[type="password"]')
  await page.goto(`${baseUrl}/#/tool/pdf-watermark`, { waitUntil: 'networkidle' })
  await page.waitForSelector('#pwm-text')
  await page.goto(`${baseUrl}/#/tool/media-subtitle`, { waitUntil: 'networkidle' })
  await page.waitForSelector('#sub-format')

  // 12. Status & Privacy page
  await page.goto(`${baseUrl}/#/status`, { waitUntil: 'networkidle' })
  await page.waitForSelector('table.data-table')

  assert.equal(externalRequests.length, 0, `Unexpected external requests: ${externalRequests.join(', ')}`)
  assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join(' | ')}`)
  assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join(' | ')}`)

  console.log('E2E PASS: 41 tools, 0 external requests, 0 console/page errors, chaining & all roundtrips verified!')
} finally {
  await browser?.close()
  await ctx.close()
  fs.rmSync(tmpStorage, { recursive: true, force: true })
}
