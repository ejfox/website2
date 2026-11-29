<!--
  @file reading/index.vue
  @description /reading: grid of books with cover, author, one random
    highlight and counts, plus a "Library" sidebar (last read, totals, most
    highlighted). SSR. Data: /api/reading (server/api/reading.get.ts) reads
    content/processed/reading/*.json merged with Kindle sync data
    (server/utils/readingKindle.ts), drops scheduled books, newest annotated
    first.
  Gotchas:
    - Reading notes go through the blog pipeline under reading/, and
      /blog/reading/* 301s here (server/middleware/blog-reading-redirect.ts).
      getBlogRoutes() skips them so no prerendered twin defeats the redirect.
    - Book fields live under metadata['kindle-sync'], not top-level.
-->
<script setup>
import arenaReadings from '~/data/arena-readings.json'
// ── Setup + data ────────────────────────────────────────────
const { tocTarget } = useTOC()
const { revealContainer: booksReveal } = useScrollReveal({
  selector: ':scope > a',
  staggerDelay: 12,
  translateY: 3,
  duration: 150,
})

const { data: books, pending, error } = await useFetch('/api/reading')

// Passages marked in paperbacks, papers and on screen (Are.na "Readings").
// Static file refreshed by scripts/build/fetch-arena-readings.mjs at prebuild.
const passages = arenaReadings.passages
let newestPassage = ''
// Noon, so formatDate's local-time parse can't slip it to the day before.
if (passages.length) newestPassage = `${passages[0].date}T12:00:00`

const booksGridClass = 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'
const bookCardClass = 'interactive-card group block'
const bookCoverClass =
  'max-h-full max-w-full object-contain rounded-sm shadow-sm'
const bookTitleClass = 'card-title-group-hover'

// ── Library stats ───────────────────────────────────────────
const totalHighlights = computed(() => {
  if (!books.value) return 0
  return books.value.reduce((total, book) => {
    return total + (book.metadata?.['kindle-sync']?.highlightsCount || 0)
  }, 0)
})

const lastUpdated = computed(() => {
  if (!books.value?.length) return 'Never'

  const dates = books.value
    .map(
      (book) =>
        book.metadata?.['kindle-sync']?.lastAnnotatedDate || book.metadata?.date
    )
    .filter(Boolean)
    .concat([newestPassage])
    // Plain string sort: correct for ISO dates, so the last entry is newest.
    .sort()

  if (dates.length === 0) return 'Unknown'

  return formatDate(dates[dates.length - 1])
})

const avgHighlights = computed(() => {
  if (!books.value?.length || !totalHighlights.value) return 0
  return Math.round(totalHighlights.value / books.value.length)
})

const currentlyReading = computed(() => {
  if (!books.value?.length) return null
  return [...books.value].sort((a, b) => {
    const aDate = a.metadata?.['kindle-sync']?.lastAnnotatedDate || ''
    const bDate = b.metadata?.['kindle-sync']?.lastAnnotatedDate || ''
    return bDate.localeCompare(aDate)
  })[0]
})

const topHighlighted = computed(() => {
  if (!books.value?.length) return []
  return [...books.value]
    .filter((b) => b.metadata?.['kindle-sync']?.highlightsCount > 0)
    .sort(
      (a, b) =>
        (b.metadata?.['kindle-sync']?.highlightsCount || 0) -
        (a.metadata?.['kindle-sync']?.highlightsCount || 0)
    )
    .slice(0, 5)
})

// ── SEO ─────────────────────────────────────────────────────
usePageSeo({
  // This page renders its own JSON-LD below; don't add a second one.
  schema: false,
  title: 'Reading Collection - EJ Fox',
  description: "Books I've read, and the highlights I saved from them",
  type: 'article',
  section: 'Reading',
  tags: ['Reading list', 'Books', 'Highlights', 'Notes'],
  label1: 'Library',
  data1: computed(() => `${books.value?.length || 0} books`),
  label2: 'Highlights',
  data2: computed(() => `${totalHighlights.value} saved`),
})

const readingSchema = computed(() => ({
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  name: 'Reading Collection',
  numberOfItems: books.value?.length || 0,
  itemListElement:
    books.value?.slice(0, 30).map((book, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url: `https://ejfox.com/reading/${book.slug}`,
      name:
        book.metadata?.['kindle-sync']?.title ||
        book.title ||
        book.metadata?.title,
    })) || [],
}))

useHead(() => ({
  script: [
    {
      type: 'application/ld+json',
      innerHTML: JSON.stringify(readingSchema.value),
    },
  ],
}))

function formatDate(dateString) {
  return new Date(dateString).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}
</script>

<template>
  <div class="min-h-screen pt-8">
    <div class="px-4 md:px-8 max-w-4xl">
      <header class="section-spacing-lg max-w-prose">
        <div class="mono-xs text-secondary mb-2 tabular">
          <span>READING</span>
          <span class="mx-2 text-divider">·</span>
          <span>{{ books?.length || 0 }} BOOKS</span>
          <span class="mx-2 text-divider">·</span>
          <span>{{ totalHighlights }} HIGHLIGHTS</span>
          <span class="mx-2 text-divider">·</span>
          <span>{{ passages.length }} PASSAGES</span>
        </div>
        <h1
          class="font-serif text-3xl font-normal mb-2"
          style="letter-spacing: -0.02em"
        >
          Reading Collection
        </h1>
        <p class="font-serif text-base text-secondary">
          Books, highlights, and notes from my digital library.
        </p>

        <div v-if="books" class="mt-4 mono-xs text-muted tabular">
          <span>UPDATED: {{ lastUpdated }}</span>
        </div>
      </header>

      <ReadingMarkedPassages
        v-if="passages.length"
        :passages="passages"
        :channel="arenaReadings.channel"
      />

      <!-- ── Books: Kindle library, its charts, then the grid ─────────── -->
      <div
        class="rule-dotted-b pb-2 mb-6 flex items-baseline justify-between gap-4"
      >
        <h2 class="font-mono text-2xs uppercase tracking-[0.2em] text-zinc-500">
          Books
        </h2>
        <span class="font-mono text-3xs text-zinc-500 tabular-nums">
          {{ books?.length || 0 }} · {{ totalHighlights }} highlights · Kindle
        </span>
      </div>

      <div v-if="books?.length" class="mb-12">
        <ReadingSparklines :books="books" />
      </div>

      <!-- ── Book grid ─────────── -->
      <div v-if="pending" :class="booksGridClass">
        <div v-for="i in 6" :key="i" class="animate-pulse">
          <div
            class="bg-zinc-100 dark:bg-surface rounded-sm aspect-[3/4]"
          ></div>
        </div>
      </div>

      <div v-else-if="error" class="text-center py-8">
        <h2 class="font-serif text-xl text-red-600 dark:text-red-400 mb-4">
          Error Loading Books
        </h2>
        <p class="font-serif text-base text-zinc-600 dark:text-zinc-400">
          {{ error.message }}
        </p>
      </div>

      <div v-else-if="books?.length" ref="booksReveal" :class="booksGridClass">
        <NuxtLink
          v-for="book in books"
          :key="book.slug"
          :to="`/reading/${book.slug}`"
          :class="bookCardClass"
        >
          <div class="aspect-[3/4] mb-4 flex items-center justify-center">
            <img
              v-if="book.metadata?.['kindle-sync']?.bookImageUrl"
              :src="book.metadata['kindle-sync'].bookImageUrl"
              :alt="`Cover of ${
                book.metadata['kindle-sync']?.title || book.title
              }`"
              :class="bookCoverClass"
            />
            <div v-else class="text-zinc-500 text-center p-4">
              <div class="text-2xl mb-2">📖</div>
              <div class="text-sm">No Cover</div>
            </div>
          </div>

          <div class="stack-2">
            <h3 :class="bookTitleClass" style="letter-spacing: -0.01em">
              {{ book.metadata?.['kindle-sync']?.title || book.title }}
            </h3>
            <p class="font-serif text-sm text-secondary">
              {{ book.metadata?.['kindle-sync']?.author }}
            </p>

            <div
              v-if="book.randomHighlight"
              class="font-serif text-xs text-muted italic line-clamp-3"
            >
              "{{ book.randomHighlight }}"
            </div>

            <div
              class="flex items-center justify-between gap-2 mono-xs text-secondary tabular"
            >
              <span v-if="book.metadata?.['kindle-sync']?.highlightsCount">
                {{ book.metadata['kindle-sync'].highlightsCount }}
                highlights
              </span>
              <span v-if="book.metadata?.['kindle-sync']?.lastAnnotatedDate">
                {{ formatDate(book.metadata['kindle-sync'].lastAnnotatedDate) }}
              </span>
            </div>
          </div>
        </NuxtLink>
      </div>

      <div v-else class="text-center py-8">
        <div class="mono-xs text-secondary section-spacing-lg">NO_DATA</div>
        <h2 class="font-serif text-xl text-primary section-spacing-sm">
          No Books Found
        </h2>
        <p class="font-serif text-base text-secondary">
          No reading notes have been processed yet.
        </p>
      </div>
    </div>

    <!-- ── Sidebar ─────────── -->
    <ClientOnly>
      <Teleport v-if="tocTarget" to="#nav-toc-container">
        <div class="space-y-4">
          <div
            class="font-mono text-3xs uppercase tracking-wider text-zinc-500"
          >
            Library
          </div>

          <!-- Currently reading (most recently annotated) -->
          <div v-if="currentlyReading" class="space-y-1">
            <div
              class="font-mono text-3xs text-zinc-500 uppercase tracking-wider"
            >
              Last Read
            </div>
            <NuxtLink
              :to="`/reading/${currentlyReading.slug}`"
              class="block font-serif text-3xs text-zinc-700 dark:text-zinc-300 leading-3"
            >
              {{
                currentlyReading.metadata?.['kindle-sync']?.title ||
                currentlyReading.title
              }}
            </NuxtLink>
            <div class="font-mono text-3xs text-zinc-500">
              {{ currentlyReading.metadata?.['kindle-sync']?.author }}
            </div>
          </div>

          <div
            class="space-y-1 pt-2 border-t border-zinc-800 font-mono text-3xs tabular-nums"
          >
            <div class="flex justify-between">
              <span class="text-zinc-500">Books</span>
              <span class="text-zinc-700 dark:text-zinc-300">
                {{ books?.length || 0 }}
              </span>
            </div>
            <div class="flex justify-between">
              <span class="text-zinc-500">Highlights</span>
              <span class="text-zinc-700 dark:text-zinc-300">
                {{ totalHighlights }}
              </span>
            </div>
            <div v-if="avgHighlights > 0" class="flex justify-between">
              <span class="text-zinc-500">Avg/book</span>
              <span class="text-zinc-700 dark:text-zinc-300">
                {{ avgHighlights }}
              </span>
            </div>
            <div class="flex justify-between">
              <span class="text-zinc-500">Updated</span>
              <span class="text-zinc-700 dark:text-zinc-300">
                {{ lastUpdated }}
              </span>
            </div>
          </div>

          <div v-if="topHighlighted.length > 0">
            <div
              class="font-mono text-3xs text-zinc-500 uppercase tracking-wider mb-1"
            >
              Most Highlighted
            </div>
            <div class="space-y-1">
              <NuxtLink
                v-for="book in topHighlighted"
                :key="book.slug"
                :to="`/reading/${book.slug}`"
                class="flex justify-between font-mono text-3xs text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 transition-colors"
              >
                <span class="truncate mr-2">
                  {{
                    (
                      book.metadata?.['kindle-sync']?.title || book.title
                    )?.slice(0, 25)
                  }}
                </span>
                <span class="text-zinc-500 whitespace-nowrap">
                  {{ book.metadata?.['kindle-sync']?.highlightsCount }}
                </span>
              </NuxtLink>
            </div>
          </div>
        </div>
      </Teleport>
    </ClientOnly>
  </div>
</template>

<style scoped>
.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
