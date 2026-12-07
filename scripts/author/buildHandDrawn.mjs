#!/usr/bin/env node
/**
 * @file buildHandDrawn.mjs
 * @description Build the hand-drawn asset kit. No yarn script; run by hand
 *   after editing catalog.json. Local files only: no network, no git.
 *
 * Source of truth: assets/hand-drawn/master.svg — a single sheet of notebook
 * marginalia (arrows, circled numbers, badges, boxes, numerals) traced in
 * Illustrator — plus assets/hand-drawn/catalog.json, the curated taxonomy that
 * names every shape and its bounding box.
 *
 * Every asset is a viewBox rectangle into master.svg's coordinate space, so a
 * new asset is four numbers. The sprite holds one <g id="hd-<name>"> per asset
 * with just the paths overlapping that rectangle (bboxes measured by
 * measureHandDrawn.mjs), so each mark's <use> clones a few paths, not all 962.
 *
 * catalog.json entry: { name, group, sub, desc, x, y, w, h }
 *   group: arrows | numbers | circled | magnitudes | boxes | circles | letters | words | textures
 *
 * Outputs:
 *   - assets/hand-drawn/manifest.json : the catalog padded + sorted (imported by the component)
 *   - public/hand-drawn/sprite.svg    : per-asset geometry groups, recolored to currentColor
 *
 * Add/rename an asset: edit catalog.json, then `node scripts/author/buildHandDrawn.mjs`.
 * Changed master.svg? Run measureHandDrawn.mjs first.
 * manifest.json is read by utils/handDrawn.ts; the :hd{} markdown directive
 * (scripts/plugins/remarkHandDrawn.mjs) names assets from it.
 * (regions.csv / element bounding boxes came from the browser via element.getBBox().)
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const HD = join(ROOT, 'assets/hand-drawn')

const master = readFileSync(join(HD, 'master.svg'), 'utf8')
const catalog = JSON.parse(readFileSync(join(HD, 'catalog.json'), 'utf8'))

const PAD = 4 // default breathing room around each crop; override per-entry with `pad`
// (e.g. the stipple dots sit ~7px apart and need pad:0 to avoid bleed)
const assets = catalog.map((a) => {
  const pad = a.pad ?? PAD
  return {
    name: a.name,
    group: a.group,
    sub: a.sub || '',
    desc: a.desc || '',
    x: a.x - pad,
    y: a.y - pad,
    w: a.w + pad * 2,
    h: a.h + pad * 2,
  }
})

// dupe-name guard
const seen = new Set()
for (const a of assets) {
  if (seen.has(a.name)) console.warn('! duplicate name:', a.name)
  seen.add(a.name)
}

writeFileSync(join(HD, 'manifest.json'), JSON.stringify(assets, null, 2) + '\n')

// Per-asset geometry. Each asset gets its own <g id="hd-<name>"> holding only
// the leaf elements whose bbox overlaps its crop. Never one shared group that
// every mark <use>s: a <use> clones its whole target, so 469 marks on
// /hand-drawn × 962 paths ≈ 450k cloned nodes, which crashed Safari
// (2026-12-07). Bboxes come from measureHandDrawn.mjs (re-run when master.svg
// changes). Coordinates are untouched, so manifest viewBoxes still apply.
const leaves = master.match(/<path\b[\s\S]*?\/>|<text\b[\s\S]*?<\/text>/g)
const bboxes = JSON.parse(readFileSync(join(HD, 'leaf-bboxes.json'), 'utf8'))
if (leaves.length !== bboxes.length) {
  throw new Error(
    `master.svg has ${leaves.length} leaves but leaf-bboxes.json has ${bboxes.length}: run node scripts/author/measureHandDrawn.mjs`
  )
}
const SLOP = 2 // getBBox ignores stroke width (st0 strokes are 2 wide)
const overlaps = (b, a) =>
  b.x - SLOP < a.x + a.w &&
  b.x + b.w + SLOP > a.x &&
  b.y - SLOP < a.y + a.h &&
  b.y + b.h + SLOP > a.y
let totalRefs = 0
const groups = assets.map((a) => {
  const mine = leaves.filter((_, i) => overlaps(bboxes[i], a))
  if (!mine.length) console.warn('! no geometry in crop:', a.name)
  totalRefs += mine.length
  return `<g id="hd-${a.name}" class="hd-g">${mine.join('')}</g>`
})
const style = `<style>
.hd-g path{fill:currentColor;stroke:none}
.hd-g .st0{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.hd-g .st1{fill:currentColor}
.hd-g .st2{fill:currentColor}
.hd-g text{fill:currentColor}
</style>`
const sprite = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" style="display:none" aria-hidden="true">
${style}
<defs>
${groups.join('\n')}
</defs>
</svg>`
mkdirSync(join(ROOT, 'public/hand-drawn'), { recursive: true })
writeFileSync(join(ROOT, 'public/hand-drawn/sprite.svg'), sprite)

const byGroup = assets.reduce(
  (m, a) => ((m[a.group] = (m[a.group] || 0) + 1), m),
  {}
)
console.log(
  `✓ ${assets.length} assets → manifest.json, sprite.svg (${totalRefs} leaf copies, max ${Math.max(...assets.map((a) => leaves.filter((_, i) => overlaps(bboxes[i], a)).length))} per asset)`
)
console.log(
  '  ' +
    Object.entries(byGroup)
      .map(([g, n]) => `${g}:${n}`)
      .join('  ')
)
