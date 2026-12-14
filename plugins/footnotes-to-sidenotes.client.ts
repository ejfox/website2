/**
 * @file footnotes-to-sidenotes.client.ts
 * @description Client-only. Copies each Markdown footnote
 *   (a[data-footnote-ref] → section[data-footnotes]) into a `span.sidenote`
 *   right after its <sup>, Tufte-style. Styling lives in assets/css/global.css
 *   so the margin notes don't cause layout shift. On viewports ≥1280px it
 *   also hides the original footnote section (checked once, at run time; no
 *   resize handling).
 *   Runs on onNuxtReady and after every page:finish (nextTick). Not
 *   router.afterEach: that fires before the new page renders, so it saw the
 *   old page and in-site navigation got no sidenotes.
 *   Shares footnote markers with hand-drawn.client.ts, which swaps the
 *   marker text for circled numbers.
 */
export default defineNuxtPlugin((nuxtApp) => {
  const initializeSidenotes = () => {
    const footnoteRefs = document.querySelectorAll('a[data-footnote-ref]')
    const footnoteSection = document.querySelector<HTMLElement>(
      'section[data-footnotes]'
    )

    if (!footnoteRefs.length || !footnoteSection) return

    footnoteRefs.forEach((ref) => {
      const sup = ref.closest('sup')
      if (!sup || sup.nextElementSibling?.classList.contains('sidenote')) return
      // Repeated references reuse their printed number.
      const number = ref.textContent?.trim()
      if (!number) return
      const footnoteId = ref.getAttribute('href')?.slice(1)
      if (!footnoteId) return

      const footnoteContent = document.getElementById(footnoteId)
      if (!footnoteContent) return

      const source = footnoteContent.querySelector('p') || footnoteContent
      const cleanText = source.textContent
        ?.replace(/\u21A9/g, '')
        .replace(/\s+/g, ' ')
        .trim()
      if (!cleanText) return

      const sidenote = document.createElement('span')
      sidenote.className = 'sidenote'
      const numSpan = document.createElement('span')
      numSpan.className = 'sidenote-num'
      numSpan.textContent = `${number}. `
      sidenote.append(numSpan, cleanText)
      sup.after(sidenote)
    })

    // Hide original footnote section only on desktop
    // (where sidenotes are shown)
    if (window.innerWidth >= 1280) {
      footnoteSection.style.display = 'none'
    }
  }

  onNuxtReady(() => nextTick(initializeSidenotes))
  nuxtApp.hook('page:finish', () => nextTick(initializeSidenotes))
})
