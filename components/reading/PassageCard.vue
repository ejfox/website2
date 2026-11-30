<script setup>
/**
 * @file PassageCard.vue
 * @description One passage EJ marked while reading: a photo of a highlighted
 *   paperback or newspaper page, a screenshot, or a text block, from his
 *   Are.na channel "Readings" (data/arena-readings.json, fetched by
 *   scripts/build/fetch-arena-readings.mjs). Date and attribution printed;
 *   links to the block on Are.na. Used in the /reading timeline.
 */
const props = defineProps({
  passage: { type: Object, required: true },
})

/** "darryl li on Twitter: \"saw ted chiang…\"" -> "darryl li on Twitter". */
const who = computed(() => {
  const title = props.passage.title
  if (!title) return ''
  const cut = title.split(': "')[0]
  if (cut.length > 60) return cut.slice(0, 58) + '…'
  return cut
})

const excerpt = computed(() => {
  const text = props.passage.text || ''
  if (text.length <= 600) return text
  return text.slice(0, 598).trimEnd() + '…'
})

const day = computed(() => {
  if (!props.passage.date) return ''
  return new Date(props.passage.date + 'T12:00:00Z').toLocaleDateString(
    'en-US',
    { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }
  )
})

const alt = computed(() => {
  if (who.value) return `Passage marked on ${day.value}, from ${who.value}`
  return `Photo of a passage marked on ${day.value}`
})
</script>

<template>
  <a :href="passage.arenaUrl" class="passage">
    <img
      v-if="passage.thumb"
      :src="passage.thumb"
      :width="passage.width || null"
      :height="passage.height || null"
      :alt="alt"
      loading="lazy"
      decoding="async"
      class="passage-img"
    />
    <p v-else class="passage-text font-serif">{{ excerpt }}</p>
    <span class="passage-meta font-mono text-3xs text-zinc-500 tabular-nums">
      Passage · {{ day }}
      <template v-if="who">· {{ who }}</template>
    </span>
  </a>
</template>

<style scoped>
.passage {
  display: block;
  text-decoration: none;
}
.passage-img {
  display: block;
  width: 100%;
  height: auto;
}
.passage-text {
  border-left: 1px solid rgb(113 113 122 / 0.5);
  padding-left: 0.5rem;
  margin: 0;
  /* global .prose/p rules otherwise blow this up to body size */
  font-size: 15px !important;
  line-height: 1.5 !important;
}
.passage-meta {
  display: block;
  margin-top: 0.5rem;
  line-height: 1.4;
}
</style>
