/**
 * @file 0-perma-redirects.ts
 * @description 301 for every line in data/redirects.txt, the hand-kept list
 *   of URLs that must keep working. Parsing and its rules live in
 *   server/utils/permaRedirects.ts.
 *
 *   Order: first of the seven middleware (Nitro runs server/middleware/* in
 *   filename order; the `0-` prefix is what puts it first). A line in the file
 *   therefore wins over every other rule, including week-notes-gone's 410.
 *
 *   The file is read once at startup from the checkout (process.cwd()), like
 *   content/processed. A deploy reloads pm2, so edits go live with the deploy.
 *   If the file is missing the site runs without these redirects, and the
 *   deploy's smoke test (scripts/meta/smoke-prod.mjs) fails.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getRequestURL, sendRedirect } from 'h3'
import {
  isExternalTarget,
  parseRedirects,
  redirectKey,
} from '~/server/utils/permaRedirects'

function load(): Map<string, string> {
  try {
    const text = readFileSync(join(process.cwd(), 'data/redirects.txt'), 'utf8')
    return parseRedirects(text).map
  } catch {
    return new Map()
  }
}

const redirects = load()

export default defineEventHandler((event) => {
  const url = getRequestURL(event)
  const to = redirects.get(redirectKey(url.pathname))
  if (!to) return
  if (isExternalTarget(to)) return sendRedirect(event, to, 301)
  return sendRedirect(event, `${to}${url.search}`, 301)
})
