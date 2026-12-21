import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseRedirects, redirectKey } from '../permaRedirects'

describe('data/redirects.txt', () => {
  it('the real file parses clean and holds the week-note line', () => {
    const { map, errors } = parseRedirects(
      readFileSync(join(process.cwd(), 'data/redirects.txt'), 'utf8')
    )
    expect(errors).toEqual([])
    expect(map.get('/blog/week-notes/2024-49')).toBe('/projects/MorningRadio')
  })

  it('matches whatever the case, trailing slash or query', () => {
    const { map } = parseRedirects('# note\n\n/Old/Page   /blog/2024/new\n')
    expect(map.get(redirectKey('/old/page/'))).toBe('/blog/2024/new')
    expect(map.get(redirectKey('/OLD/page?utm=x'))).toBe('/blog/2024/new')
    expect(map.get(redirectKey('/old/page/more'))).toBeUndefined()
  })

  it('skips and reports a bad line without losing the good ones', () => {
    const { map, errors } = parseRedirects(
      [
        '/good /blog/2024/x',
        '/three /fields /here',
        'no-slash /blog/2024/x',
        '/to-nowhere http://insecure.example',
        '/good /blog/2024/y',
        '/out https://example.com/page',
      ].join('\n')
    )
    expect([...map]).toEqual([
      ['/good', '/blog/2024/x'],
      ['/out', 'https://example.com/page'],
    ])
    expect(errors).toHaveLength(4)
  })

  it('refuses a chain or a loop', () => {
    const { map, errors } = parseRedirects('/a /b\n/b /c\n/x /x\n')
    expect([...map]).toEqual([['/b', '/c']])
    expect(errors).toHaveLength(2)
  })
})
