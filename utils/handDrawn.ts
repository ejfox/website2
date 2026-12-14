/**
 * @file handDrawn.ts
 * @description Shared plumbing for the hand-drawn kit, used by <HandDrawn>,
 *   <HandDrawnAnnotation> (components/hand-drawn/) and
 *   plugins/hand-drawn.client.ts. The traced geometry lives in
 *   public/hand-drawn/sprite.svg as one <g id="hd-<name>"> per mark, holding
 *   only the paths that overlap its crop; every mark is a viewBox crop that
 *   <use>s its own group and inherits currentColor. Never point marks at one
 *   shared group: a <use> clones its whole target, and ~470 full-sprite clones
 *   crashed Safari on /hand-drawn (2026-12-07). Crop boxes come from
 *   assets/hand-drawn/manifest.json.
 *   Gotcha: ensureHandDrawnSprite() injects the sprite into <body> as
 *   #hd-sprite-root once per page; a mark rendered before it lands is blank
 *   until then.
 */
import manifest from '~/assets/hand-drawn/manifest.json'

export interface HandDrawnAsset {
  name: string
  group: string
  sub: string
  desc: string
  x: number
  y: number
  w: number
  h: number
}

export const handDrawnAssets = manifest as HandDrawnAsset[]
const byName = new Map(handDrawnAssets.map((a) => [a.name, a]))

export function findHandDrawnAsset(name: string): HandDrawnAsset | undefined {
  return byName.get(name)
}

export function handDrawnViewBox(a: HandDrawnAsset): string {
  return `${a.x} ${a.y} ${a.w} ${a.h}`
}

const NUMBER_WORDS = [
  'word-one',
  'word-two',
  'word-three',
  'word-four',
  'word-five',
  'word-six',
  'word-seven',
  'word-eight',
  'word-nine',
  'word-ten',
]

const STIPPLE_NAMES = Array.from({ length: 12 }, (_, i) => `stipple-${i + 1}`)

/**
 * Resolve a circled numeral asset for 1..12. The traced sheet skips thin 12 and
 * bold 11, so each bridges cleanly to the other weight.
 */
export function circledNumberAsset(n: number, bold = false): string | null {
  if (!Number.isInteger(n) || n < 1 || n > 12) return null
  if (bold) {
    if (n === 11) return 'circled-11'
    return `circled-bold-${n}`
  }
  if (n === 12) return 'circled-bold-12'
  return `circled-${n}`
}

/** Resolve a hand-lettered cardinal number word (ONE..TEN) for 1..10. */
export function wordNumberAsset(n: number): string | null {
  if (!Number.isInteger(n) || n < 1 || n > NUMBER_WORDS.length) return null
  return NUMBER_WORDS[n - 1]
}

/** Pick the highest magnitude stamp (badge-1k / 10k / 100k) for a figure. */
export function magnitudeBadgeAsset(value: number): string | null {
  if (!Number.isFinite(value) || value < 1000) return null
  if (value >= 100_000) return 'badge-100k'
  if (value >= 10_000) return 'badge-10k'
  return 'badge-1k'
}

function deterministicUnitHash(i: number): number {
  const x = Math.sin(i * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

/**
 * Deterministic stipple dot + hand-jitter for unit charts and ledgers.
 * Stable across SSR and hydration so dots never jump on mount.
 */
export function stippleMark(index: number): {
  name: string
  rot: number
  scale: number
} {
  const r = deterministicUnitHash(index)
  const r2 = deterministicUnitHash(index + 97)
  return {
    name: STIPPLE_NAMES[Math.floor(r * STIPPLE_NAMES.length)],
    rot: Number((r * 40 - 20).toFixed(1)),
    scale: Number((0.8 + r2 * 0.45).toFixed(2)),
  }
}

export const HAND_DRAWN_SPRITE_URL = '/hand-drawn/sprite.svg?v=2'

/**
 * Unified physical scale factor for the scanned notebook sheet (master.svg).
 * Using one constant across every mark keeps the original pen stroke weight
 * and relative proportions consistent whenever `size` is omitted.
 */
export const HAND_DRAWN_SCALE = 0.65

/** Compute the default rendered CSS dimensions (px) at native sheet scale. */
export function nativeHandDrawnDims(
  asset: HandDrawnAsset,
  scale = 1
): { width: string; height: string } {
  const factor = HAND_DRAWN_SCALE * scale
  return {
    width: `${(asset.w * factor).toFixed(1)}px`,
    height: `${(asset.h * factor).toFixed(1)}px`,
  }
}

/**
 * Tiny inline boot snippet injected once into <head> on SSR pages that render
 * <HandDrawn>. Starts fetching + injecting the sprite during HTML parse, before
 * Nuxt/Vite JS finishes downloading and hydrating — eliminates the multi-second
 * blank-mark gap. Exposes window.__hdSpritePromise so ensureHandDrawnSprite()
 * shares the same in-flight request.
 */
export const HAND_DRAWN_BOOT_SCRIPT = `(function(){if(document.getElementById('hd-sprite-root')||window.__hdSpritePromise)return;window.__hdSpritePromise=fetch('${HAND_DRAWN_SPRITE_URL}').then(function(r){return r.text()}).then(function(s){function put(){if(document.getElementById('hd-sprite-root'))return;var d=document.createElement('div');d.id='hd-sprite-root';d.setAttribute('aria-hidden','true');d.style.cssText='position:absolute;width:0;height:0;overflow:hidden';d.innerHTML=s;document.body.appendChild(d)}if(document.body)put();else document.addEventListener('DOMContentLoaded',put,{once:true})}).catch(function(){window.__hdSpritePromise=null})})();`

let spriteState: 'idle' | 'loading' | 'ready' = 'idle'
let spritePromise: Promise<void> | null = null

export type DrawGesture = 'loop' | 'box' | 'ltr' | 'rtl' | 'ttb' | 'btt'
export type DrawMode = boolean | 'auto' | DrawGesture

/** True when the user prefers reduced motion (safe to call during SSR). */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Pick the natural pen stroke direction for a hand-drawn asset. */
export function resolveDrawGesture(
  asset: HandDrawnAsset,
  mode: DrawMode = 'auto'
): DrawGesture {
  if (typeof mode === 'string' && mode !== 'auto') {
    return mode
  }
  if (
    asset.group === 'circled' ||
    (asset.group === 'circles' && asset.sub === 'ring') ||
    (asset.group === 'magnitudes' && asset.sub === 'badge')
  ) {
    return 'loop'
  }
  if (asset.group === 'boxes') {
    return 'box'
  }
  if (asset.name === 'arrow-left') {
    return 'rtl'
  }
  if (asset.name.startsWith('arrow-up')) {
    return 'btt'
  }
  if (
    asset.name.startsWith('arrow-down') ||
    asset.name.startsWith('arrow-hook') ||
    asset.name.startsWith('arrow-bend')
  ) {
    return 'ttb'
  }
  return 'ltr'
}

/**
 * Build an SVG mask stroke path in the asset's viewBox coordinates so anime.js
 * svg.createDrawable() can "draw in" filled Illustrator-traced marks.
 */
export function buildDrawMaskPath(
  asset: HandDrawnAsset,
  gesture: DrawGesture
): { d: string; strokeWidth: number } {
  const { x, y, w, h } = asset
  const cx = x + w / 2
  const cy = y + h / 2
  const minSide = Math.min(w, h)

  if (gesture === 'loop') {
    const rx = (w * 0.44).toFixed(2)
    const ry = (h * 0.44).toFixed(2)
    const topY = (cy - h * 0.44).toFixed(2)
    const botY = (cy + h * 0.44).toFixed(2)
    const cxStr = cx.toFixed(2)
    return {
      d: `M ${cxStr} ${topY} A ${rx} ${ry} 0 1 1 ${cxStr} ${botY} A ${rx} ${ry} 0 1 1 ${cxStr} ${topY}`,
      strokeWidth: Number((minSide * 0.46).toFixed(2)),
    }
  }

  if (gesture === 'box') {
    const inset = minSide * 0.1
    const x1 = (x + inset).toFixed(2)
    const y1 = (y + inset).toFixed(2)
    const x2 = (x + w - inset).toFixed(2)
    const y2 = (y + h - inset).toFixed(2)
    return {
      d: `M ${x1} ${y1} L ${x2} ${y1} L ${x2} ${y2} L ${x1} ${y2} L ${x1} ${y1}`,
      strokeWidth: Number((minSide * 0.34).toFixed(2)),
    }
  }

  if (gesture === 'rtl') {
    return {
      d: `M ${(x + w + 4).toFixed(2)} ${cy.toFixed(2)} L ${(x - 4).toFixed(2)} ${cy.toFixed(2)}`,
      strokeWidth: Number((h * 1.4).toFixed(2)),
    }
  }

  if (gesture === 'ttb') {
    return {
      d: `M ${cx.toFixed(2)} ${(y - 4).toFixed(2)} L ${cx.toFixed(2)} ${(y + h + 4).toFixed(2)}`,
      strokeWidth: Number((w * 1.4).toFixed(2)),
    }
  }

  if (gesture === 'btt') {
    return {
      d: `M ${cx.toFixed(2)} ${(y + h + 4).toFixed(2)} L ${cx.toFixed(2)} ${(y - 4).toFixed(2)}`,
      strokeWidth: Number((w * 1.4).toFixed(2)),
    }
  }

  return {
    d: `M ${(x - 4).toFixed(2)} ${cy.toFixed(2)} L ${(x + w + 4).toFixed(2)} ${cy.toFixed(2)}`,
    strokeWidth: Number((h * 1.4).toFixed(2)),
  }
}

const normalizedPathCache = new Map<string, string>()

/**
 * Sample a single-contour mark from the injected sprite and normalize it into
 * a centered 0..boxW × 0..boxH box so anime.js svg.morphTo() can tween any two
 * marks in place without jumping across the sprite sheet or squishing wide marks.
 */
export function extractNormalizedPathD(
  name: string,
  boxW = 100,
  boxH = 100,
  samplePoints = 96
): string | null {
  const cacheKey = `${name}:${boxW}:${boxH}:${samplePoints}`
  const cached = normalizedPathCache.get(cacheKey)
  if (cached) return cached

  if (typeof document === 'undefined') return null
  const asset = findHandDrawnAsset(name)
  if (!asset) return null
  const group = document.getElementById(`hd-${name}`)
  if (!group) return null
  const paths = group.querySelectorAll('path')
  if (paths.length !== 1) return null

  const pathEl = paths[0]
  const rawD = pathEl.getAttribute('d') || ''
  const subpaths = rawD.match(/m/gi)
  if (!subpaths || subpaths.length !== 1) return null

  const totalLen = pathEl.getTotalLength()
  if (!totalLen || !Number.isFinite(totalLen)) return null

  const padX = boxW * 0.06
  const padY = boxH * 0.06
  const innerW = boxW - padX * 2
  const innerH = boxH - padY * 2
  const scale = Math.min(innerW / asset.w, innerH / asset.h)
  const ox = (boxW - asset.w * scale) / 2
  const oy = (boxH - asset.h * scale) / 2

  const parts: string[] = []
  for (let i = 0; i < samplePoints; i++) {
    const pt = pathEl.getPointAtLength((i / samplePoints) * totalLen)
    const nx = (ox + (pt.x - asset.x) * scale).toFixed(2)
    const ny = (oy + (pt.y - asset.y) * scale).toFixed(2)
    let cmd = 'L'
    if (i === 0) cmd = 'M'
    parts.push(`${cmd}${nx} ${ny}`)
  }
  const d = `${parts.join(' ')} Z`
  normalizedPathCache.set(cacheKey, d)
  return d
}

/** Inject the shared geometry into the document once (client only, idempotent). */
export function ensureHandDrawnSprite(): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve()
  if (spriteState === 'ready' || document.getElementById('hd-sprite-root')) {
    spriteState = 'ready'
    return Promise.resolve()
  }
  const win = window as Window & { __hdSpritePromise?: Promise<void> | null }
  if (win.__hdSpritePromise) {
    return win.__hdSpritePromise.then(() => {
      if (document.getElementById('hd-sprite-root')) {
        spriteState = 'ready'
      }
    })
  }
  if (spritePromise) return spritePromise

  spriteState = 'loading'
  // ?v= busts browser/Cloudflare caches: bump it whenever the sprite's ids change
  // (v2 = per-asset groups; old cached copies only have #hd-ink → blank marks)
  spritePromise = fetch(HAND_DRAWN_SPRITE_URL)
    .then((r) => r.text())
    .then((svg) => {
      if (document.getElementById('hd-sprite-root')) {
        spriteState = 'ready'
        return
      }
      const holder = document.createElement('div')
      holder.id = 'hd-sprite-root'
      holder.setAttribute('aria-hidden', 'true')
      holder.style.cssText =
        'position:absolute;width:0;height:0;overflow:hidden'
      holder.innerHTML = svg
      document.body.appendChild(holder)
      spriteState = 'ready'
    })
    .catch(() => {
      spriteState = 'idle'
      spritePromise = null
    })
  return spritePromise
}

const SVG_NS = 'http://www.w3.org/2000/svg'

/**
 * Build a standalone inline <svg> for a named asset (for the DOM-enhancement
 * plugin, where there's no Vue component to mount). Height drives size; width
 * follows the aspect ratio. Inherits currentColor.
 */
export function createHandDrawnEl(
  name: string,
  opts: { size?: string; className?: string; title?: string } = {}
): SVGSVGElement | null {
  const a = findHandDrawnAsset(name)
  if (!a) return null
  ensureHandDrawnSprite()
  const size = opts.size ?? '1.1em'
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', handDrawnViewBox(a))
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  svg.setAttribute(
    'class',
    `hand-drawn${opts.className ? ' ' + opts.className : ''}`
  )
  svg.style.height = size
  svg.style.width = `calc(${size} * ${a.w / a.h})`
  svg.style.display = 'inline-block'
  svg.style.verticalAlign = '-0.18em'
  svg.style.overflow = 'hidden'
  svg.style.clipPath = 'inset(0)' // Safari: clip out-of-viewBox <use> content
  svg.style.color = 'inherit'
  if (opts.title) {
    svg.setAttribute('role', 'img')
    svg.setAttribute('aria-label', opts.title)
  } else {
    svg.setAttribute('aria-hidden', 'true')
  }
  const use = document.createElementNS(SVG_NS, 'use')
  use.setAttribute('href', `#hd-${a.name}`)
  svg.appendChild(use)
  return svg
}
