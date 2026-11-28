<script setup>
/**
 * @file MarkedPassages.vue
 * @description Contact sheet of passages EJ marked while reading: photos of
 *   highlighted paperback and newspaper pages, and screenshots, from his Are.na
 *   channel "Readings" (data/arena-readings.json, scripts/build/fetch-arena-readings.mjs).
 *   Newest first; every date printed; each opens the full image on Are.na.
 */
const props = defineProps({
  passages: { type: Array, required: true },
  channel: { type: String, required: true },
})

const span = computed(() => {
  const years = props.passages
    .map((p) => p.date.slice(0, 4))
    .filter(Boolean)
    .sort()
  if (!years.length) return ''
  return `${years[0]}–${years[years.length - 1]}`
})

/** "darryl li on Twitter: \"saw ted chiang…\"" -> "darryl li on Twitter". */
function shortTitle(title) {
  if (!title) return ''
  const cut = title.split(': "')[0]
  if (cut.length > 60) return cut.slice(0, 58) + '…'
  return cut
}

function excerpt(text) {
  if (text.length <= 280) return text
  return text.slice(0, 278).trimEnd() + '…'
}

function formatDay(iso) {
  if (!iso) return ''
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

function altText(p) {
  const who = shortTitle(p.title)
  if (who) return `Passage marked on ${formatDay(p.date)}, from ${who}`
  return `Photo of a passage marked on ${formatDay(p.date)}`
}
</script>

<template>
  <section class="passages section-spacing-lg">
    <div
      class="rule-dotted-b pb-2 mb-6 flex items-baseline justify-between gap-4"
    >
      <h2 class="font-mono text-2xs uppercase tracking-[0.2em] text-zinc-500">
        Marked passages
      </h2>
      <a
        :href="channel"
        class="font-mono text-3xs text-zinc-500 tabular-nums hover:text-zinc-300"
      >
        {{ passages.length }} · {{ span }} · Are.na
      </a>
    </div>

    <div class="passage-sheet">
      <a
        v-for="p in passages"
        :key="p.id"
        :href="p.arenaUrl"
        class="passage group"
      >
        <img
          v-if="p.thumb"
          :src="p.thumb"
          :width="p.width || null"
          :height="p.height || null"
          :alt="altText(p)"
          loading="lazy"
          decoding="async"
          class="passage-img"
        />
        <p v-else class="passage-text font-serif">
          {{ excerpt(p.text) }}
        </p>
        <span
          class="passage-meta font-mono text-3xs text-zinc-500 tabular-nums"
        >
          {{ formatDay(p.date) }}
          <template v-if="p.title">· {{ shortTitle(p.title) }}</template>
        </span>
      </a>
    </div>
  </section>
</template>

<style scoped>
.passage-sheet {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem 0.75rem;
  align-items: start;
}
@media (min-width: 640px) {
  .passage-sheet {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (min-width: 1024px) {
  .passage-sheet {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
}
.passage {
  display: block;
  text-decoration: none;
}
.passage-img {
  display: block;
  width: 100%;
  height: auto;
  opacity: 0.85;
  transition: opacity 150ms;
}
.passage:hover .passage-img,
.passage:focus-visible .passage-img {
  opacity: 1;
}
.passage-text {
  border-left: 1px solid rgb(113 113 122 / 0.5);
  padding-left: 0.5rem;
  margin: 0;
  /* global .prose/p rules otherwise blow this up to body size */
  font-size: 12px !important;
  line-height: 1.45 !important;
}
.passage-meta {
  display: block;
  margin-top: 0.25rem;
  line-height: 1.3;
}
</style>
