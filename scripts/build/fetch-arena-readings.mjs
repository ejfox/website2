#!/usr/bin/env node
/**
 * @file fetch-arena-readings.mjs
 * @description Fetch EJ's public Are.na channel "Readings" (photos and screenshots
 *   of passages he marked in paperbacks, newspapers and on screen) and write
 *   data/arena-readings.json for /reading. `yarn readings:fetch`; also every
 *   `prebuild` (a failure keeps the existing file, like fetch-goodreads).
 * Gotchas: Are.na's v2 user/channel listings now need auth; the v3 channel
 *   contents endpoint is public for an open ("closed" = owner-only adds) channel.
 *   Image URLs are Are.na's signed CDN links, stable per upload.
 * @usage node scripts/build/fetch-arena-readings.mjs
 * @env None required
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const outputFile = path.join(root, 'data', 'arena-readings.json')

const CHANNEL = 'readings-qz1isaw2iea'
const API = `https://api.are.na/v3/channels/${CHANNEL}/contents`
const PER = 100

function src(image, size) {
  if (!image) return ''
  const v = image[size]
  if (v && typeof v === 'object' && v.src) return v.src
  return ''
}

// Upload filenames ("img_7100.jpeg", "screenshot-2026-03-19-at-11.14.28-am.png",
// "gjpqat4xaaaaglu?format=jpg-name=medium") are not attributions.
// Nor is the page a screenshot was grabbed from ("(1) Home / X", "Instagram").
// Opaque upload ids always carry a digit; a one-word title ("Metamorphosis")
// doesn't, so it keeps its attribution.
const FILENAME =
  /\.(?:jpe?g|png|gif|webp|heic)$|^(?:img|image|screenshot|photo)[-_ ]|format=|^(?=[\w-]*\d)[\w-]{10,20}$/i
const PAGE_CHROME =
  /^(?:\(\d+\) )?(?:Home|Notifications|Explore) \/ (?:X|Twitter)$|^(?:Instagram|Facebook|Twitter|X)$/i

/** A real title for the passage (the block's, else its source page's), or ''. */
export function attribution(blockTitle, sourceTitle) {
  for (const t of [blockTitle, sourceTitle]) {
    const s = String(t || '').trim()
    if (s && !FILENAME.test(s) && !PAGE_CHROME.test(s)) return s
  }
  return ''
}

/** One Are.na block -> one passage, or null for blocks with nothing to show. */
export function toPassage(block) {
  const image = block.image || null
  let text = ''
  if (block.type === 'Text' && block.content) {
    if (typeof block.content === 'string') text = block.content.trim()
    else if (typeof block.content.markdown === 'string')
      text = block.content.markdown.trim()
  }
  if (!image && !text) return null
  let width = 0
  let height = 0
  if (image) {
    width = image.width || 0
    height = image.height || 0
  }
  let sourceUrl = ''
  let sourceTitle = ''
  if (block.source && typeof block.source === 'object') {
    sourceUrl = block.source.url || ''
    sourceTitle = block.source.title || ''
  }
  return {
    id: block.id,
    title: attribution(block.title, sourceTitle),
    sourceUrl,
    date: String(
      block.connection?.connected_at || block.created_at || ''
    ).slice(0, 10),
    type: block.type,
    thumb: src(image, 'medium') || src(image, 'small'),
    large: src(image, 'large') || image?.src || '',
    width,
    height,
    text,
    arenaUrl: `https://www.are.na/block/${block.id}`,
  }
}

async function fetchAll() {
  const blocks = []
  for (let page = 1; page <= 20; page++) {
    const res = await fetch(`${API}?per=${PER}&page=${page}`, {
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) throw new Error(`Are.na ${res.status} on page ${page}`)
    const body = await res.json()
    blocks.push(...(body.data || []))
    if (!body.meta || !body.meta.has_more_pages) break
  }
  return blocks
}

async function main() {
  console.info('📖 Fetching Are.na Readings...')
  const blocks = await fetchAll()
  const passages = blocks
    .map(toPassage)
    .filter(Boolean)
    .sort((a, b) => b.date.localeCompare(a.date))
  if (!passages.length)
    throw new Error('no passages returned; keeping the old file')
  const out = {
    channel: `https://www.are.na/ej-fox/${CHANNEL}`,
    fetchedAt: new Date().toISOString(),
    count: passages.length,
    passages,
  }
  // Unchanged passages: leave the file alone so a build doesn't dirty the tree.
  if (fs.existsSync(outputFile)) {
    const prev = JSON.parse(fs.readFileSync(outputFile, 'utf8'))
    if (JSON.stringify(prev.passages) === JSON.stringify(passages)) {
      console.info(`  ${passages.length} passages, unchanged`)
      return
    }
  }
  fs.mkdirSync(path.dirname(outputFile), { recursive: true })
  fs.writeFileSync(outputFile, JSON.stringify(out, null, 2) + '\n')
  console.info(`  ${passages.length} passages, newest ${passages[0].date}`)
}

const isMain =
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
if (isMain) {
  main().catch((err) => {
    console.error(`Are.na Readings fetch failed: ${err.message}`)
    process.exit(1)
  })
}
