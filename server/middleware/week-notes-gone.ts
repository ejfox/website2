/**
 * @file week-notes-gone.ts
 * @description 410 Gone for every old week-notes URL: /week-notes-rss.xml,
 *   /blog/week-notes(/**) and /api/posts/week-notes/**. Last of the six
 *   middleware in filename order. Earlier ones answer two shapes first:
 *   json-twin any `.json` URL, markdown-twin any /blog/**.md (a plain 404).
 *
 * Week notes were retired on 2026-10-11: they leaked screenshots and were
 * indexed by search engines. Every old URL answers 410 Gone (not 404), which
 * tells crawlers the removal is deliberate and drops pages from results faster.
 * The notes themselves live on privately in the vault.
 *
 * One exception: /blog/week-notes/2024-49 went out in a grant application on
 * 2026-12-21 as the link for Morning Radio, so it redirects to that project
 * page instead of answering 410.
 */
const MORNING_RADIO_NOTE = '/blog/week-notes/2024-49'

export default defineEventHandler((event) => {
  const path = getRequestURL(event).pathname
  if (path.replace(/\/+$/, '') === MORNING_RADIO_NOTE) {
    return sendRedirect(event, '/projects/MorningRadio', 302)
  }
  if (
    path === '/week-notes-rss.xml' ||
    path === '/blog/week-notes' ||
    path.startsWith('/blog/week-notes/') ||
    path.startsWith('/api/posts/week-notes/')
  ) {
    setResponseHeader(event, 'X-Robots-Tag', 'noindex')
    throw createError({ statusCode: 410, statusMessage: 'Gone' })
  }
})
