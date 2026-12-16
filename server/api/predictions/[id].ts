/**
 * @file predictions/[id].ts
 * @description GET /api/predictions/:id. One prediction with its evidence and
 *   resolution rendered to HTML (remark + GFM), plus relatedPredictions
 *   enriched with statements. Looks up content/predictions/<id>.md, then
 *   <year>/<rest>.md for year-prefixed ids. No cache.
 *   Read-only: any non-GET is 405. Throws 400 without an id, 404 if the id
 *   isn't a plain name, the file is missing, or it isn't visibility: public.
 */
import { defineEventHandler, getRouterParam, createError, getMethod } from 'h3'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import matter from 'gray-matter'
import { glob } from 'glob'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import rehypeStringify from 'rehype-stringify'
import remarkGfm from 'remark-gfm'

const predictionsDir = join(process.cwd(), 'content/predictions')

async function findPredictionFile(id: string): Promise<string | null> {
  // Handle different ID formats
  // Could be: "ai-models-2025" (flat) or "2025-ai-adoption" (year-based)

  // Try flat structure first
  let filePath = join(predictionsDir, `${id}.md`)
  try {
    await fs.access(filePath)
    return filePath
  } catch {
    // File doesn't exist, try next location
  }

  // Try year-based structure
  if (id.includes('-')) {
    const parts = id.split('-')
    const year = parts[0]
    if (!year) return null
    const filename = parts.slice(1).join('-') + '.md'

    // Try year/filename
    filePath = join(predictionsDir, year, filename)
    try {
      await fs.access(filePath)
      return filePath
    } catch {
      // File doesn't exist, try next location
    }

    // Try reconstructed filename
    filePath = join(predictionsDir, year, `${id.substring(5)}.md`)
    try {
      await fs.access(filePath)
      return filePath
    } catch {
      // File doesn't exist, continue to return null
    }
  }

  return null
}

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const method = getMethod(event)

  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Prediction ID required',
    })
  }

  // Ids are file base names (optionally year-prefixed), never paths.
  if (!/^[\w.-]+$/.test(id) || id.includes('..')) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Prediction not found',
    })
  }

  // Read-only. A PATCH branch used to rewrite the prediction's .md on the
  // server with no auth (anyone could set an outcome); predictions change
  // through git and `yarn predict` instead.
  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
  }

  if (method === 'GET') {
    // Fetch single prediction with SSR markdown
    const filePath = await findPredictionFile(id)
    if (!filePath) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Prediction not found',
      })
    }

    const content = await fs.readFile(filePath, 'utf-8')
    const { data, content: body } = matter(content)

    // Non-public predictions 404 like missing ones.
    if ((data.visibility || 'public') !== 'public') {
      throw createError({
        statusCode: 404,
        statusMessage: 'Prediction not found',
      })
    }

    // SSR markdown processing
    // allowDangerousHtml: prediction files are my own committed markdown.
    const processor = unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkRehype, { allowDangerousHtml: true })
      .use(rehypeStringify, { allowDangerousHtml: true })

    const evidenceHtml = body.trim()
      ? String(await processor.process(body))
      : null
    const resolutionHtml = data.resolution
      ? String(await processor.process(data.resolution))
      : null

    // Enrich related predictions with statements
    let relatedPredictions: Array<{
      id: string
      slug: string
      statement: string
      confidence: number
      status?: string
    }> = []

    if (data.related?.length) {
      const files = await glob('**/*.md', { cwd: predictionsDir })
      const allPredictions = await Promise.all(
        files.map(async (file) => {
          const fp = join(predictionsDir, file)
          const c = await fs.readFile(fp, 'utf-8')
          const { data: d } = matter(c)
          if ((d.visibility || 'public') !== 'public') return null
          const fileId = file.replace(/\.md$/, '').replace(/\//g, '-')
          return {
            id: d.id || fileId,
            slug: file.replace(/\.md$/, ''),
            statement: d.statement,
            confidence: d.confidence,
            status: d.status,
          }
        })
      )

      relatedPredictions = data.related
        .map((relId: string) =>
          allPredictions.find((p) => p && (p.id === relId || p.slug === relId))
        )
        .filter(Boolean)
    }

    const fileId = filePath
      .replace(predictionsDir + '/', '')
      .replace(/\.md$/, '')
      .replace(/\//g, '-')

    return {
      id: data.id || fileId,
      slug: filePath.replace(predictionsDir + '/', '').replace(/\.md$/, ''),
      statement: data.statement,
      confidence: data.confidence,
      deadline: data.deadline,
      status: data.status,
      resolved: data.resolved ?? false,
      resolved_date: data.resolved_date,
      evidence: body.trim(),
      evidenceHtml,
      resolution: data.resolution,
      resolutionHtml,
      updates: data.updates || [],
      relatedPredictions,
      crowd: data.crowd,
      // Committed, checkable on GitHub. Hash + "signed" deliberately not exposed
      // (see predictions.get.ts). TODO: reproducible hash + real signatures.
      gitCommit: data.gitCommit,
    }
  }

  throw createError({
    statusCode: 405,
    statusMessage: 'Method not allowed',
  })
})
