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
  handDrawnRing,
} from '~/utils/handDrawn'

export default defineNuxtPlugin((nuxtApp) => {
  // Only fetch the sprite on pages that actually contain hand-drawn hooks.
  const HD_SELECTORS = [
    '.hand-drawn',
    'span[data-hd]',
    'span[data-hd-mark]',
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
        const ink = document.createElement('span')
        ink.className = 'hd-prose-mark__ink hd-ink'
        ink.setAttribute('aria-hidden', 'true')
        let assetName = 'scribble'
        if (el.dataset.hdMark === 'around') {
          const ring = handDrawnRing(
            el.getBoundingClientRect().width || 90,
            markSeq++
          )
          assetName = ring.name
          ink.style.transform = ring.transform
          el.style.setProperty('--hd-reach', ring.reach)
        }

        const svg = createHandDrawnEl(assetName, { size: '100%' })
        if (!svg) return
        svg.setAttribute('preserveAspectRatio', 'none')
        svg.style.width = '100%'
        svg.style.display = 'block'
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

  // Inline references and their sidenotes use the same printed number.
  const enhanceFootnotes = () => {
    const refs = document.querySelectorAll<HTMLElement>(
      '.blog-post-content sup a[data-footnote-ref], .sidenote-num'
    )
    for (const el of refs) {
      if (el.hasAttribute('data-hd-done')) continue
      el.setAttribute('data-hd-done', '')
      const n = Number.parseInt(el.textContent || '', 10)
      const asset = circledNumberAsset(n)
      if (!asset) continue
      if (el.classList.contains('sidenote-num')) {
        const mark = createHandDrawnEl(asset, { size: '1.2em' })
        if (mark) el.replaceChildren(mark)
        continue
      }
      const mark = createHandDrawnEl(asset, {
        size: '1.25em',
        title: `footnote ${n}`,
      })
      if (!mark) continue
      el.classList.add('hd-footnote-ref')
      el.replaceChildren(mark)
    }
  }

  const run = () => {
    if (!pageUsesHandDrawn()) return
    ensureHandDrawnSprite()
    hydrateInline()
    hydrateProseMarks()
    enhanceDividers()
    enhanceFootnotes()
  }

  onNuxtReady(() => nextTick(run))
  nuxtApp.hook('page:finish', () => nextTick(run))
})
