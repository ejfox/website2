import { describe, expect, it } from 'vitest'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkDirective from 'remark-directive'
import remarkRehype from 'remark-rehype'
import rehypeStringify from 'rehype-stringify'
import { remarkHandDrawn } from '../remarkHandDrawn.mjs'

function render(md) {
  return String(
    unified()
      .use(remarkParse)
      .use(remarkDirective)
      .use(remarkHandDrawn)
      .use(remarkRehype, { allowDangerousHtml: true })
      .use(rehypeStringify, { allowDangerousHtml: true })
      .processSync(md)
  )
}

describe('remarkHandDrawn', () => {
  it('renders :hd inline marks with optional size and title', () => {
    const html = render(
      'Ship :hd[next]{name="arrow-right-long" size="1.5rem"} now.'
    )
    expect(html).toContain('data-hd="arrow-right-long"')
    expect(html).toContain('data-size="1.5rem"')
    expect(html).toContain('data-hd-title="next"')
  })

  it('renders :hd-mark as a circled prose mark and escapes HTML entities', () => {
    const html = render('Just :hd-mark[one & two] under pm2.')
    expect(html).toContain('data-hd-mark="around"')
    expect(html).toContain('hd-prose-mark--around')
    expect(html).toContain(
      '<span class="hd-prose-mark__text">one &amp; two</span>'
    )
  })

  it('renders :hd-under as a scribbled underline mark', () => {
    const html = render('It is gloriously :hd-under[boring].')
    expect(html).toContain('data-hd-mark="under"')
    expect(html).toContain('hd-prose-mark--under')
    expect(html).toContain('<span class="hd-prose-mark__text">boring</span>')
  })

  it('skips empty :hd-mark directives cleanly', () => {
    const html = render('Nothing :hd-mark[] here.')
    expect(html).not.toContain('data-hd-mark')
  })
})
