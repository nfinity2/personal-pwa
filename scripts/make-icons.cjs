// Renders scripts/icon.svg to the PNG sizes that iOS and the manifest need.
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { chromium } = require('playwright')

const svg = readFileSync(join(__dirname, 'icon.svg'), 'utf8')
const targets = { 'apple-touch-icon.png': 180, 'icon-192.png': 192, 'icon-512.png': 512 }

;(async () => {
  const browser = await chromium.launch()
  for (const [name, size] of Object.entries(targets)) {
    const page = await browser.newPage({ viewport: { width: size, height: size } })
    await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style>${svg}`)
    await page.screenshot({ path: join(__dirname, '../public', name) })
    await page.close()
  }
  await browser.close()
})()
