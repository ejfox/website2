/**
 * @file hand-drawn.client.ts
 * @description Client-only. Hand-drawn marks in rendered content — two
 * organic paths:
 *
 *   1. Intentional: `:hd{name="arrow-right"}` in markdown becomes
 *      <span data-hd="arrow-right"> (via remarkHandDrawn) — hydrated here.
 *   2. Automatic: existing markup inside .blog-post-content is upgraded with no
 *      new syntax — <hr> becomes a hand-drawn divider, footnote markers ¹²³
 *      become circled numbers ①②③.
 *
 * Sibling to footnotes-to-sidenotes.client.ts; same onNuxtReady + page:finish hooks.
 * Elements it has handled get `data-hd-done` so re-runs skip them. Sprite
 * loading + mark building live in utils/handDrawn.ts.
 */
import {
  circledNumberAsset,
  createHandDrawnEl,
  ensureHandDrawnSprite,
} from '~/utils/handDrawn'

const PROSE_MARK_VARIANTS = [
  { ring: 0, rot: -3.5, flip: false },
  { ring: 1, rot: 2.5, flip: true },
  { ring: 0, rot: 3.5, flip: true },
  { ring: 1, rot: -2, flip: false },
  { ring: 0, rot: -1.5, flip: true },
  { ring: 1, rot: 4, flip: false },
]

function pickProseRing(width: number, ringIdx: number): string {
  let pool = ['circle-lg', 'circle-md']
  if (width <= 52) {
    pool = ['circle-sm', 'circle-xs']
  } else if (width <= 108) {
    pool = ['circle-md', 'circle-sm']
  }
  return pool[ringIdx % pool.length]
}

export default defineNuxtPlugin((nuxtApp) => {
  if (import.meta.server) return

  // Only fetch the sprite on pages that actually contain hand-drawn hooks.
  const HD_SELECTORS = [
    '.hand-drawn',
    'span[data-hd]',
    'span[data-hd-mark]',
    'span[data-sidenote-num]',
    '.blog-post-content hr',
    '.blog-post-content sup a[data-footnote-ref]',
  ].join(',')
  const pageUsesHandDrawn = () => !!document.querySelector(HD_SELECTORS)

  if (pageUsesHandDrawn()) ensureHandDrawnSprite()

  // 1. Intentional inline marks (:hd{name="..."})
  const hydrateInline = () => {
    document
      .querySelectorAll<HTMLElement>('span[data-hd]:not([data-hd-done])')
      .forEach((el) => {
        el.setAttribute('data-hd-done', '')
        const name = el.getAttribute('data-hd')
        if (!name) return
        const mark = createHandDrawnEl(name, {
          size: el.getAttribute('data-size') || '1.1em',
          title: el.getAttribute('data-hd-title') || undefined,
        })
        if (mark) el.replaceChildren(mark)
      })
  }

  // 1b. Prose circles & underlines (:hd-mark[phrase], :hd-under[phrase])
  let markSeq = 0
  const hydrateProseMarks = () => {
    document
      .querySelectorAll<HTMLElement>('span[data-hd-mark]:not([data-hd-done])')
      .forEach((el) => {
        el.setAttribute('data-hd-done', '')
        const placement = el.getAttribute('data-hd-mark') || 'around'
        const rect = el.getBoundingClientRect()
        const width = rect.width || 90
        let assetName = 'scribble'
        let transform = ''

        if (placement === 'around') {
          const variant =
            PROSE_MARK_VARIANTS[markSeq % PROSE_MARK_VARIANTS.length]
          markSeq += 1
          assetName = pickProseRing(width, variant.ring)
          transform = `rotate(${variant.rot}deg)`
          if (variant.flip) {
            transform += ' scaleX(-1)'
          }
        }

        const svg = createHandDrawnEl(assetName, { size: '100%' })
        if (!svg) return
        svg.setAttribute('preserveAspectRatio', 'none')
        svg.style.width = '100%'
        svg.style.height = '100%'
        svg.style.display = 'block'
        svg.style.verticalAlign = '0'

        const ink = document.createElement('span')
        ink.className = 'hd-prose-mark__ink hd-ink'
        ink.setAttribute('aria-hidden', 'true')
        if (transform) {
          ink.style.transform = transform
        }
        ink.appendChild(svg)
        el.appendChild(ink)
      })
  }

  // 2a. <hr> → hand-drawn divider (article content only)
  const enhanceDividers = () => {
    document
      .querySelectorAll<HTMLHRElement>(
        '.blog-post-content hr:not([data-hd-done])'
      )
      .forEach((hr) => {
        hr.setAttribute('data-hd-done', '')
        const mark = createHandDrawnEl('bead-chain', { size: '14px' })
        if (!mark) return
        const wrap = document.createElement('div')
        wrap.className = 'hd-divider'
        wrap.setAttribute('role', 'separator')
        wrap.appendChild(mark)
        hr.replaceWith(wrap)
      })
  }

  // 2b. footnote markers → circled numbers (1–12; leaves the rest alone)
  const enhanceFootnotes = () => {
    const refs = document.querySelectorAll<HTMLAnchorElement>(
      '.blog-post-content sup a[data-footnote-ref]:not([data-hd-done])'
    )
    refs.forEach((a, i) => {
      a.setAttribute('data-hd-done', '')
      const n = Number.parseInt(a.textContent || '', 10) || i + 1
      const asset = circledNumberAsset(n)
      if (!asset) return
      const mark = createHandDrawnEl(asset, {
        size: '1.25em',
        title: `footnote ${n}`,
      })
      if (!mark) return
      mark.style.margin = '0 0.1em'
      a.replaceChildren(mark)
      a.classList.add('hd-footnote-ref')
    })
  }

  // 2c. desktop sidenote prefixes → matching circled numbers (1–12)
  const enhanceSidenoteNums = () => {
    document
      .querySelectorAll<HTMLElement>(
        'span[data-sidenote-num]:not([data-hd-done])'
      )
      .forEach((el) => {
        el.setAttribute('data-hd-done', '')
        const n = Number.parseInt(
          el.getAttribute('data-sidenote-num') || '',
          10
        )
        const asset = circledNumberAsset(n)
        if (!asset) return
        const mark = createHandDrawnEl(asset, { size: '1.2em' })
        if (!mark) return
        mark.style.marginRight = '0.28em'
        el.replaceChildren(mark)
      })
  }

  const run = () => {
    if (!pageUsesHandDrawn()) return
    ensureHandDrawnSprite()
    hydrateInline()
    hydrateProseMarks()
    enhanceDividers()
    enhanceFootnotes()
    enhanceSidenoteNums()
  }

  onNuxtReady(() => nextTick(run))
  nuxtApp.hook('page:finish', () => nextTick(run))
})
