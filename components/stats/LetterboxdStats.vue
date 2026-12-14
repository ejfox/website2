<!--
  @file LetterboxdStats.vue
  @description FILMS section of /stats (pages/stats.vue): total films, average
    rating, a one-bar-per-film rating strip, eight recent diary entries and the
    top five rated. Data: stats.letterboxd from /api/stats, built by
    server/api/letterboxd.get.ts from the Letterboxd RSS diary.
  @props letterboxdStats?: LetterboxdStats | null - stats.letterboxd (note
    the prop name: the page passes :letterboxd-stats, not :stats)
-->
<script setup lang="ts">
import { computed } from 'vue'
import { format } from '~/utils/date'
import AnimatedNumber from '../ui/AnimatedNumber.vue'
import StatsSectionHeader from './StatsSectionHeader.vue'

interface LetterboxdFilm {
  title: string
  slug: string
  rating: number | null
  letterboxdUrl: string
  watchedDate: string | null
  isRewatch?: boolean
}

interface LetterboxdStats {
  films: LetterboxdFilm[]
  stats: {
    totalFilms: number
    thisYear: number
    thisMonth: number
    averageRating: number
    rewatches: number
    topRatedFilms: LetterboxdFilm[]
    recentFilms: LetterboxdFilm[]
    filmsByMonth: Record<string, number>
  }
  lastUpdated: string
  source: string
  error?: string
}

const props = defineProps<{
  letterboxdStats?: LetterboxdStats | null
}>()

const hasData = computed(() => {
  return (
    !!props.letterboxdStats?.stats && props.letterboxdStats.stats.totalFilms > 0
  )
})

// Zeroed fallback so the template can read stats.* without null checks.
const stats = computed(
  () =>
    props.letterboxdStats?.stats || {
      totalFilms: 0,
      thisYear: 0,
      thisMonth: 0,
      averageRating: 0,
      rewatches: 0,
      topRatedFilms: [],
      recentFilms: [],
      filmsByMonth: {},
    }
)

const recentFilms = computed(() => props.letterboxdStats?.films || [])

const formatDate = (dateString: string | null): string => {
  if (!dateString) return 'NO DATE'
  return format(new Date(dateString), 'MMM d').toUpperCase()
}

// Rating strip: one bar per film, oldest → newest, height = rating out of 5.
// Unrated films render as a baseline tick rather than being dropped.
const ratingStrip = computed(() =>
  [...(props.letterboxdStats?.films || [])]
    .filter((f) => f.watchedDate)
    .sort(
      (a, b) =>
        new Date(a.watchedDate!).getTime() - new Date(b.watchedDate!).getTime()
    )
    .map((f) => ({
      slug: f.slug,
      url: f.letterboxdUrl,
      pct: f.rating ? Math.round((f.rating / 5) * 100) : 0,
      label: [
        f.title,
        f.rating ? `${f.rating}★` : 'unrated',
        formatDate(f.watchedDate),
      ].join(' · '),
    }))
)

const FIVE_STAR_TILTS = [-10, 6, -4, 9, -7]
const fiveStarStyle = (idx: number) => ({
  transform: `rotate(${FIVE_STAR_TILTS[idx % FIVE_STAR_TILTS.length]}deg)`,
})

// Letterboxd ratings are 0.5–5 in half steps → ★ per whole point, ½ for the
// half, ☆ padding to five. Each glyph gets an id for its v-for key.
const renderStars = (rating: number | null) => {
  if (!rating) return []

  const fullStars = Math.floor(rating)
  const hasHalfStar = rating % 1 >= 0.5
  const emptyStars = 5 - fullStars - (hasHalfStar ? 1 : 0)

  const stars = []
  let id = 0

  for (let i = 0; i < fullStars; i++) {
    stars.push({
      id: id++,
      char: '★',
      class: 'text-zinc-700 dark:text-zinc-300',
    })
  }

  if (hasHalfStar) {
    stars.push({
      id: id++,
      char: '½',
      class: 'text-zinc-700 dark:text-zinc-300 text-3xs -ml-[1px]',
    })
  }

  for (let i = 0; i < emptyStars; i++) {
    stars.push({
      id: id++,
      char: '☆',
      class: 'text-zinc-500 dark:text-zinc-600',
    })
  }

  return stars
}
</script>

<template>
  <!-- ── Headline + rating strip ──────────────── -->
  <div v-if="hasData" class="space-y-8 font-mono">
    <div class="text-center py-2">
      <div class="text-2xl font-bold">
        <AnimatedNumber
          :value="stats.totalFilms"
          format="default"
          :duration="800"
          priority="primary"
        />
      </div>
      <div class="text-xs text-zinc-500 uppercase tracking-wider mt-2">
        LETTERBOXD FILMS WATCHED
      </div>
      <div class="text-sm text-zinc-600 dark:text-zinc-400 mt-2 space-y-1">
        <div>
          <AnimatedNumber
            :value="stats.averageRating"
            format="decimal"
            :decimals="1"
            :duration="400"
            priority="secondary"
          />
          ★ AVG
        </div>
        <!-- Rating strip: one bar per film, height = rating / 5 -->
        <div
          v-if="ratingStrip.length"
          class="flex items-end justify-center gap-px h-4 pt-1"
          aria-label="Films watched, one bar per film, height is the rating"
        >
          <a
            v-for="film in ratingStrip"
            :key="film.slug"
            :href="film.url"
            target="_blank"
            rel="noopener noreferrer"
            class="w-1 h-full flex items-end"
            :title="film.label"
          >
            <span
              v-if="film.pct"
              class="w-full bg-zinc-400 dark:bg-zinc-600 hover:bg-zinc-600 dark:hover:bg-zinc-400 transition-colors"
              :style="{ height: film.pct + '%' }"
            />
            <span v-else class="w-full h-px bg-zinc-300 dark:bg-zinc-800" />
          </a>
        </div>

        <div class="text-xs space-x-3">
          <span>
            <AnimatedNumber
              :value="stats.thisYear"
              format="default"
              :duration="400"
              priority="tertiary"
            />
            THIS YEAR
          </span>
          <span v-if="stats.thisMonth > 0" class="text-zinc-500">
            <AnimatedNumber
              :value="stats.thisMonth"
              format="default"
              :duration="400"
              priority="tertiary"
            />
            THIS MONTH
          </span>
          <span v-if="stats.rewatches > 0" class="text-zinc-500">
            <AnimatedNumber
              :value="stats.rewatches"
              format="default"
              :duration="400"
              priority="tertiary"
            />
            REWATCHED
          </span>
        </div>
      </div>
    </div>

    <!-- ── Recent diary ──────────────── -->
    <div v-if="recentFilms.length" class="space-y-2">
      <StatsSectionHeader title="RECENT FILMS" />
      <div class="space-y-2">
        <a
          v-for="film in recentFilms.slice(0, 8)"
          :key="film.slug"
          :href="film.letterboxdUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="group flex items-baseline justify-between gap-2 text-xs py-0.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/40 transition-colors"
        >
          <div class="flex-1 min-w-0">
            <div
              class="truncate"
              :class="[
                'text-zinc-700 dark:text-zinc-300',
                'group-hover:text-zinc-900 dark:group-hover:text-zinc-100',
              ]"
            >
              {{ film.title }}
              <span
                v-if="film.isRewatch"
                class="text-zinc-500 dark:text-zinc-600 ml-1"
                title="Rewatch"
              >
                ↻
              </span>
            </div>
            <div class="text-zinc-500 text-3xs">
              {{ formatDate(film.watchedDate) }}
            </div>
          </div>
          <div
            v-if="film.rating"
            class="text-xs tabular-nums flex-shrink-0"
            :class="['text-zinc-600 dark:text-zinc-400']"
          >
            <span class="inline-flex gap-px">
              <span
                v-for="star in renderStars(film.rating)"
                :key="star.id"
                :class="star.class"
              >
                {{ star.char }}
              </span>
            </span>
          </div>
        </a>
      </div>
    </div>

    <!-- ── Top rated ──────────────── -->
    <div v-if="stats.topRatedFilms.length > 0" class="space-y-2">
      <StatsSectionHeader title="TOP RATED FILMS" />
      <div class="space-y-1">
        <a
          v-for="film in stats.topRatedFilms.slice(0, 5)"
          :key="film.slug"
          :href="film.letterboxdUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="group flex items-center justify-between gap-2 text-xs py-0.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/40 transition-colors"
        >
          <div
            class="truncate"
            :class="[
              'text-zinc-700 dark:text-zinc-300',
              'group-hover:text-zinc-900 dark:group-hover:text-zinc-100',
            ]"
          >
            {{ film.title }}
          </div>
          <div
            class="text-zinc-600 dark:text-zinc-400 tabular-nums flex-shrink-0"
          >
            <span
              v-if="film.rating === 5"
              class="inline-flex items-center gap-0.5 text-zinc-700 dark:text-zinc-300"
              aria-label="5 stars"
            >
              <HandDrawn
                v-for="n in 5"
                :key="n"
                name="star-5pt"
                :scale="0.65"
                :style="fiveStarStyle(n - 1)"
              />
            </span>
            <span v-else class="inline-flex gap-px">
              <span
                v-for="star in renderStars(film.rating)"
                :key="star.id"
                :class="star.class"
              >
                {{ star.char }}
              </span>
            </span>
          </div>
        </a>
      </div>
    </div>
  </div>
  <div v-else class="text-center py-8">
    <div class="text-xl font-mono text-zinc-700 dark:text-zinc-500">
      NO FILM DATA
    </div>
  </div>
</template>
