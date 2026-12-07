#!/usr/bin/env node
/**
 * @file measureHandDrawn.mjs
 * @description Measure every leaf element (path/text) in
 *   assets/hand-drawn/master.svg with a real SVG engine (headless system Chrome via
 *   playwright-core) and write assets/hand-drawn/leaf-bboxes.json:
 *   [{ i, x, y, w, h }], in master.svg user space, document order.
 *   buildHandDrawn.mjs reads it to give each asset only the paths it overlaps.
 *   Re-run only when master.svg changes. Local file only, no network.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { chromium } from 'playwright-core'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const HD = join(ROOT, 'assets/hand-drawn')
const master = readFileSync(join(HD, 'master.svg'), 'utf8')

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage()
await page.setContent(`<!doctype html><body style="margin:0">${master}</body>`)
const boxes = await page.evaluate(() => {
  const svg = document.querySelector('svg')
  // map an element's local bbox into the root svg's user space
  // (only <text> carries a transform; groups are plain)
  const toUser = svg.getScreenCTM().inverse()
  return [...svg.querySelectorAll('path, text')].map((el, i) => {
    const b = el.getBBox()
    const m = toUser.multiply(el.getScreenCTM())
    const pts = [
      [b.x, b.y],
      [b.x + b.width, b.y],
      [b.x, b.y + b.height],
      [b.x + b.width, b.y + b.height],
    ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m))
    const xs = pts.map((p) => p.x)
    const ys = pts.map((p) => p.y)
    const r = (n) => Math.round(n * 100) / 100
    return {
      i,
      x: r(Math.min(...xs)),
      y: r(Math.min(...ys)),
      w: r(Math.max(...xs) - Math.min(...xs)),
      h: r(Math.max(...ys) - Math.min(...ys)),
    }
  })
})
await browser.close()
writeFileSync(join(HD, 'leaf-bboxes.json'), JSON.stringify(boxes) + '\n')
console.log(`✓ ${boxes.length} leaf bboxes → leaf-bboxes.json`)
