<!--
  @file predictions/[slug].vue
  @description /predictions/<slug>: one prediction with its resolution,
    evidence, update log, related calls, and the hit rate of its confidence
    bucket. Data: /api/predictions/<slug> (server/api/predictions/[id].ts,
    markdown pre-rendered to *Html), /api/predictions for "still open", and
    useCalibration() → /api/calibration.
  Covered by the /predictions/** prerender rule (prod). No hook lists these
  slugs and crawlLinks is off, so check the build log before assuming they're
  baked.
  Gotcha: the sidebar bucket uses the "as updated" basis, while
  recordSummary's Brier is "as published"; both are deliberate.
-->
<script setup lang="ts">
import { format } from '~/utils/date'
import { findCalibrationBucket } from '~/utils/calibration'

const { tocTarget } = useTOC()
const { data: calibration } = useCalibration()

interface PredictionResponse {
  id: string
  slug: string
  statement: string
  confidence: number
  deadline?: string
  status?: string
  resolved: boolean
  resolved_date?: string
  evidence?: string
  evidenceHtml?: string
  resolution?: string
  resolutionHtml?: string
  updates?: Array<{
    timestamp: string
    confidenceBefore?: number
    confidenceAfter?: number
    reasoning?: string
  }>
  related?: string[]
  crowd?: { confidence: number; source: string; url?: string; date?: string }
  relatedPredictions?: Array<{
    id: string
    slug: string
    statement: string
    confidence: number
    status?: string
  }>
}

// ── Data loading ────────────────────────────────────────────
const route = useRoute()
const params = route.params as { slug?: string | string[] }
const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug || ''

// Fetch single prediction with SSR markdown
const { data: prediction, error } = await useFetch<PredictionResponse>(
  `/api/predictions/${slug}`
)
if (error.value || !prediction.value) {
  throw createError({
    statusCode: 404,
    statusMessage: 'Prediction not found',
    fatal: true,
  })
}

// The calibration bucket this prediction's confidence falls in. The page shows
// the current confidence (last logged change), so the bucket comes from the
// "as updated" basis; older JSON only has `calibration`, which is the same basis
const confidenceContext = computed(() => {
  if (!prediction.value) return null
  const buckets =
    calibration.value?.calibration_as_updated ?? calibration.value?.calibration
  const bucket = findCalibrationBucket(buckets, prediction.value.confidence)
  if (!bucket) return null
  return {
    bucket: bucket.label,
    count: bucket.count,
    // Older calibration JSON has no `correct`; rebuild it from accuracy %.
    correct:
      bucket.correct ?? Math.round((bucket.accuracy / 100) * bucket.count),
  }
})

// End of page: the record, and the two open calls with the nearest deadlines
const { data: allPredictions } = await useFetch<
  Array<{
    slug: string
    statement: string
    confidence: number
    deadline?: string
    resolved?: boolean
    visibility?: string
  }>
>('/api/predictions', { key: 'predictions-all' })

const nextOpen = computed(() =>
  (allPredictions.value || [])
    .filter(
      (p) =>
        p.visibility === 'public' &&
        !p.resolved &&
        p.slug !== prediction.value?.slug &&
        p.statement
    )
    // Soonest deadline first; open-ended calls sort last.
    .sort((a, b) => {
      const da = a.deadline ? new Date(a.deadline).getTime() : Infinity
      const db = b.deadline ? new Date(b.deadline).getTime() : Infinity
      return da - db
    })
    .slice(0, 2)
)

const recordSummary = computed(() => {
  const resolved = calibration.value?.summary?.resolved
  const brier = calibration.value?.brier?.as_signed
  const parts: string[] = []
  if (typeof resolved === 'number') parts.push(`${resolved} resolved`)
  if (typeof brier === 'number')
    parts.push(`Brier ${brier.toFixed(3)} as published`)
  return parts.join(' · ')
})

// ── Derived display values ──────────────────────────────────
// Sorted updates (newest first)
const sortedUpdates = computed(() => {
  if (!prediction.value?.updates) return []
  return [...prediction.value.updates].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  )
})

// Deadline display
const deadline = computed(() => {
  if (!prediction.value?.deadline) return null
  const d = new Date(prediction.value.deadline)
  const now = new Date()
  const days = Math.ceil((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
  // Countdown within a year; past or far-off deadlines show month + year.
  if (days > 0 && days < 365) return `${days}d`
  return format(d, 'MMM yyyy')
})

const formatDate = (date: string) => {
  try {
    return format(new Date(date), 'MMM d, yyyy')
  } catch {
    return date
  }
}

const updateDeltaArrow = (before: number, after: number) => {
  if (after > before) return 'arrow-up-thin'
  if (after < before) return 'arrow-down-thin'
  return 'arrow-right-thick'
}

// ── SEO ─────────────────────────────────────────────────────
usePageSeo({
  title: computed(() => prediction.value?.statement || 'Prediction'),
  description: computed(() => {
    const p = prediction.value
    if (!p) return 'A git-committed prediction.'
    return `${p.confidence}% · ${p.statement}`
  }),
  type: 'article',
  section: 'Forecasting',
  tags: ['Predictions'],
  label1: 'Confidence',
  data1: computed(() =>
    prediction.value?.confidence ? `${prediction.value.confidence}%` : '—'
  ),
  label2: 'Status',
  data2: computed(() => prediction.value?.status || 'Active'),
})
</script>

<template>
  <div v-if="prediction" data-page-main class="container-main pt-8">
    <!-- ── Header ─────────── -->
    <!-- Back link -->
    <NuxtLink
      to="/predictions"
      class="font-mono text-xs text-zinc-500 hover:underline"
    >
      ← predictions
    </NuxtLink>

    <!-- Statement + Confidence -->
    <header class="mt-8 mb-6">
      <div class="flex flex-col sm:flex-row items-baseline gap-2 sm:gap-4 mb-3">
        <div
          class="font-mono text-4xl md:text-5xl font-bold tabular-nums shrink-0"
        >
          <HandDrawnMark
            v-if="prediction.status === 'correct'"
            ink-class="text-success opacity-60"
            draw
          >
            {{ prediction.confidence }}%
          </HandDrawnMark>
          <HandDrawnMark
            v-else-if="prediction.status === 'incorrect'"
            placement="under"
            ink-class="text-error opacity-70"
            draw
          >
            {{ prediction.confidence }}%
          </HandDrawnMark>
          <template v-else>{{ prediction.confidence }}%</template>
        </div>
        <h1 class="font-serif text-xl md:text-2xl leading-tight">
          {{ prediction.statement }}
        </h1>
      </div>

      <!-- Status line -->
      <div class="font-mono text-xs text-zinc-500 flex flex-wrap gap-x-2">
        <span
          v-if="
            prediction.status === 'correct' || prediction.status === 'incorrect'
          "
          :class="
            prediction.status === 'correct' ? 'text-success' : 'text-error'
          "
          class="font-bold"
        >
          {{ prediction.status === 'correct' ? '✓' : '✗' }}
          {{ prediction.status }}
        </span>
        <span v-if="prediction.updates?.length">
          · {{ prediction.updates.length }} update{{
            prediction.updates.length === 1 ? '' : 's'
          }}
        </span>
        <span v-if="deadline">· {{ deadline }}</span>
        <span v-if="prediction.crowd">
          · crowd
          <span class="tabular-nums">{{ prediction.crowd.confidence }}%</span>
          (<a
            v-if="prediction.crowd.url"
            :href="prediction.crowd.url"
            class="underline"
            >{{ prediction.crowd.source }}</a
          ><template v-else>{{ prediction.crowd.source }}</template
          >)
        </span>
      </div>
    </header>

    <!-- ── Body: resolution, evidence, updates, related ─────────── -->
    <!-- Resolution -->
    <section v-if="prediction.resolutionHtml" class="mb-8">
      <h2
        class="font-mono text-xs uppercase tracking-wider mb-2"
        :class="
          prediction.status === 'correct'
            ? 'text-success'
            : prediction.status === 'incorrect'
              ? 'text-error'
              : 'text-zinc-500'
        "
      >
        Resolution
      </h2>
      <div
        class="prose prose-sm dark:prose-invert max-w-none break-words"
        v-html="prediction.resolutionHtml"
      />
    </section>

    <!-- Evidence -->
    <section v-if="prediction.evidenceHtml" class="mb-8">
      <h2 class="font-mono text-xs text-zinc-500 uppercase tracking-wider mb-2">
        Evidence
      </h2>
      <div
        class="prose prose-sm dark:prose-invert max-w-none break-words"
        v-html="prediction.evidenceHtml"
      />
    </section>

    <!-- Updates -->
    <section v-if="prediction.updates?.length" class="mb-8">
      <h2 class="font-mono text-xs text-zinc-500 uppercase tracking-wider mb-4">
        Updates
      </h2>
      <div class="space-y-4">
        <div
          v-for="(update, i) in sortedUpdates"
          :key="i"
          class="font-mono text-xs border-l-2 border-zinc-200 dark:border-zinc-800 pl-3"
        >
          <div class="text-zinc-500 mb-1">
            {{ formatDate(update.timestamp) }}
            <span
              v-if="
                update.confidenceBefore !== undefined &&
                update.confidenceAfter !== undefined
              "
              class="inline-flex items-center gap-1 tabular-nums"
            >
              · {{ update.confidenceBefore }}%
              <HandDrawn
                :name="
                  updateDeltaArrow(
                    update.confidenceBefore,
                    update.confidenceAfter
                  )
                "
                size="0.95rem"
                class="hd-ink"
              />
              {{ update.confidenceAfter }}%
            </span>
          </div>
          <div class="text-zinc-700 dark:text-zinc-300 text-sm">
            {{ update.reasoning }}
          </div>
        </div>
      </div>
    </section>

    <!-- Related (now with statements!) -->
    <section v-if="prediction.relatedPredictions?.length" class="mb-8">
      <h2 class="font-mono text-xs text-zinc-500 uppercase tracking-wider mb-2">
        Related
      </h2>
      <ul class="space-y-2">
        <li
          v-for="related in prediction.relatedPredictions"
          :key="related.id"
          class="text-sm"
        >
          <NuxtLink
            :to="`/predictions/${related.slug}`"
            class="hover:underline"
          >
            <span class="font-mono text-zinc-500 tabular-nums">
              {{ related.confidence }}%
            </span>
            <span
              v-if="
                related.status === 'correct' || related.status === 'incorrect'
              "
              :class="
                related.status === 'correct' ? 'text-success' : 'text-error'
              "
              class="mx-1"
            >
              {{ related.status === 'correct' ? '✓' : '✗' }}
            </span>
            <span class="text-zinc-700 dark:text-zinc-300">
              {{ related.statement }}
            </span>
          </NuxtLink>
        </li>
      </ul>
    </section>

    <!-- End: the record + what's still open -->
    <footer
      class="mt-12 mb-16 pt-6 border-t border-zinc-200 dark:border-zinc-800 font-mono text-xs space-y-4"
    >
      <NuxtLink to="/predictions" class="block hover:underline">
        <span class="text-zinc-900 dark:text-zinc-100">All predictions</span>
        <span v-if="recordSummary" class="text-zinc-500 tabular-nums">
          · {{ recordSummary }}
        </span>
      </NuxtLink>
      <div v-if="nextOpen.length">
        <div class="text-zinc-500 uppercase tracking-wider mb-2">
          Still open
        </div>
        <ul class="space-y-2">
          <li v-for="p in nextOpen" :key="p.slug" class="text-sm">
            <NuxtLink :to="`/predictions/${p.slug}`" class="hover:underline">
              <span class="text-zinc-500 tabular-nums mr-2"
                >{{ p.confidence }}%</span
              ><span class="font-serif text-zinc-700 dark:text-zinc-300">{{
                p.statement
              }}</span>
            </NuxtLink>
          </li>
        </ul>
      </div>
    </footer>
  </div>

  <!-- Error/Loading -->
  <!-- Mostly unreachable: a missing prediction throws a fatal 404 in setup. -->
  <div v-else class="container-main pt-8 font-mono text-xs text-zinc-500">
    {{ error ? 'Prediction not found' : 'Loading...' }}
    <NuxtLink v-if="error" to="/predictions" class="block mt-2 hover:underline">
      ← back
    </NuxtLink>
  </div>

  <!-- ── Sidebar ─────────── -->
  <!-- Sidebar teleport -->
  <ClientOnly>
    <Teleport v-if="tocTarget && prediction" to="#nav-toc-container">
      <div class="space-y-4">
        <!-- Confidence display -->
        <div class="space-y-0.5">
          <div
            class="font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-100"
          >
            {{ prediction.confidence }}%
          </div>
          <div class="font-mono text-3xs text-zinc-500">Confidence</div>
        </div>

        <!-- Status -->
        <div
          v-if="
            prediction.status === 'correct' || prediction.status === 'incorrect'
          "
          class="space-y-0.5"
        >
          <div
            class="font-mono text-sm font-bold"
            :class="
              prediction.status === 'correct' ? 'text-success' : 'text-error'
            "
          >
            {{ prediction.status === 'correct' ? '✓ Correct' : '✗ Incorrect' }}
          </div>
          <div
            v-if="prediction.resolved_date"
            class="font-mono text-3xs text-zinc-500"
          >
            {{ formatDate(prediction.resolved_date) }}
          </div>
        </div>
        <div v-else-if="deadline" class="space-y-0.5">
          <div class="font-mono text-sm text-zinc-700 dark:text-zinc-300">
            {{ deadline }}
          </div>
          <div class="font-mono text-3xs text-zinc-500">Deadline</div>
        </div>

        <!-- Calibration context at this confidence level -->
        <div
          v-if="confidenceContext"
          class="space-y-1 pt-2 border-t border-zinc-200 dark:border-zinc-800"
        >
          <div
            class="font-mono text-3xs uppercase tracking-wider text-zinc-500 mb-1"
          >
            {{ confidenceContext.bucket }} calls · as updated
          </div>
          <div class="space-y-0.5 font-mono text-3xs tabular-nums">
            <div class="flex justify-between">
              <span class="text-zinc-500">Resolved</span>
              <span class="text-zinc-700 dark:text-zinc-300">
                {{ confidenceContext.count }}
              </span>
            </div>
            <div class="flex justify-between">
              <span class="text-zinc-500">Came true</span>
              <span class="text-zinc-700 dark:text-zinc-300">
                {{ confidenceContext.correct }} of {{ confidenceContext.count }}
              </span>
            </div>
          </div>
        </div>

        <!-- Updates count -->
        <div
          v-if="prediction.updates?.length"
          class="pt-2 border-t border-zinc-800"
        >
          <div class="font-mono text-3xs text-zinc-500">
            {{ prediction.updates.length }} update{{
              prediction.updates.length === 1 ? '' : 's'
            }}
          </div>
        </div>
      </div>
    </Teleport>
  </ClientOnly>
</template>
