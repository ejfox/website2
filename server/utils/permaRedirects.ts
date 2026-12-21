/**
 * @file permaRedirects.ts
 * @description Parser and lookup key for data/redirects.txt, the hand-kept
 *   list of permanent redirects (format and rules are in that file's header).
 *   Pure: server/middleware/0-perma-redirects.ts does the file read.
 *
 *   A bad line is skipped and reported in `errors`, never thrown, so one typo
 *   cannot take the site down. scripts/meta/check-urls.mjs loads this same
 *   file (via jiti) and fails on any error, so a typo doesn't reach main.
 *   Tests: server/utils/__tests__/permaRedirects.test.ts.
 */

export interface PermaRedirects {
  /** redirectKey(old path) → target: a path on this site or an https:// URL */
  map: Map<string, string>
  /** One message per skipped line. */
  errors: string[]
}

export function isExternalTarget(to: string): boolean {
  return to.startsWith('https://')
}

/** Lookup key for a request path: no query or hash, decoded, lowercase, no trailing slash. */
export function redirectKey(pathname: string): string {
  let p = pathname.split('#')[0].split('?')[0]
  try {
    p = decodeURIComponent(p)
  } catch {
    // malformed escape: match it as sent
  }
  p = p.toLowerCase().replace(/\/+$/, '')
  if (p === '') return '/'
  return p
}

export function parseRedirects(text: string): PermaRedirects {
  const map = new Map<string, string>()
  const errors: string[] = []

  text.split('\n').forEach((raw, i) => {
    const line = raw.trim()
    if (!line || line.startsWith('#')) return
    const where = `data/redirects.txt line ${i + 1}`
    const parts = line.split(/\s+/)
    if (parts.length !== 2) {
      errors.push(`${where}: expected "/old/path /new/path", got "${line}"`)
      return
    }
    const [from, to] = parts
    if (!from.startsWith('/')) {
      errors.push(`${where}: the old path must start with "/" (${from})`)
      return
    }
    if (!to.startsWith('/') && !isExternalTarget(to)) {
      errors.push(`${where}: the target must be a /path or https:// (${to})`)
      return
    }
    const key = redirectKey(from)
    if (map.has(key)) {
      errors.push(`${where}: ${from} is already listed`)
      return
    }
    map.set(key, to)
  })

  // A target that is itself an old path would take two hops, or loop forever.
  const chained = [...map].filter(
    ([, to]) => !isExternalTarget(to) && map.has(redirectKey(to))
  )
  for (const [key, to] of chained) {
    errors.push(
      `data/redirects.txt: ${key} points at ${to}, which is redirected too. Point it at the final page`
    )
    map.delete(key)
  }

  return { map, errors }
}
