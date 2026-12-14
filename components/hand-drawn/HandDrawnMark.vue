<!--
  @file HandDrawnMark.vue
  @description Inline hand-drawn ring around (or scribble under) a word in
    prose. Auto-picks and varies the loop per instance; see the script block.
    Used on pages/hand-drawn.vue and pages/stats.vue.
  @props name ('auto'), placement ('around' | 'under'), inkClass, tone
  @slot the marked text
-->
<script>
import { computed, ref, onMounted } from 'vue'
import { useElementSize } from '@vueuse/core'

// shared by every instance (a `let` inside <script setup> is per instance,
// which left every mark on the same recipe)
let _seq = 0
const nextSeq = () => _seq++
</script>

<script setup>
/**
 * Lay a hand-drawn mark tightly over or under a word/phrase — the marked-up-draft
 * vocabulary, inline in real prose:
 *
 *   Just <HandDrawnMark>pm2 reload</HandDrawnMark>, no orchestration.
 *   This is the <HandDrawnMark placement="under">whole point</HandDrawnMark>.
 *
 * The mark stretches to fit the text box. Because the ring assets are all ~square
 * natively, a small ring stretched across a long phrase goes razor-thin while the
 * same ring around a short word looks hand-drawn. So by default we MEASURE the text
 * and pick a ring whose native size ≈ the rendered width — keeping the pen stroke
 * consistent whether we loop a 3-char number or a 3-word phrase. Pass an explicit
 * `name` to override the auto pick.
 */
const props = defineProps({
  // force a specific asset (e.g. "circle-lg" / "mark-dash"); "auto" lets the mark
  // size AND vary itself
  name: { type: String, default: 'auto' },
  // 'around' wraps the text (ring); 'under' sits beneath it (scribble / underline)
  placement: { type: String, default: 'around' },
  // ink: a class (default: the site's 1-bit grey, .hd-ink in global.css) ...
  inkClass: { type: String, default: 'hd-ink' },
  // ... or any CSS colour, which wins over the class
  tone: { type: String, default: '' },
  // animate the ring / scribble being drawn in on scroll via anime.js
  draw: { type: [Boolean, String], default: false },
  drawDuration: { type: Number, default: 700 },
  drawDelay: { type: Number, default: 0 },
})

const root = ref(null)
const markRef = ref(null)
const { width } = useElementSize(root)

function replay() {
  markRef.value?.replay()
}

// Every mark claims a sequence number on mount (client-only, so SSR stays stable)
// and uses it to vary ITSELF — different loop, tilt, mirror and thinning — so no two
// marks on a page look like the same stamp pasted twice. Fully automatic: a caller
// just writes <HandDrawnMark>. This IS the hand-drawn illusion; don't hand-tune it.
// Module-level, so the count runs across every mark in the session (it never
// resets on navigation; that only shifts which variant a mark starts on).
const seq = ref(0)
onMounted(() => {
  seq.value = nextSeq()
})

// candidate loops at this rendered width (kept close so the ring barely stretches)
// (a smaller loop stretched over a long phrase pinches at the ends and cuts the
// first/last letters, and circle-xs is too tight for any word, so only the
// middle bucket gets a choice)
const ringPool = (w) =>
  w <= 52
    ? ['circle-sm']
    : w <= 108
      ? ['circle-md', 'circle-sm']
      : ['circle-lg']

// how far each loop's stroke can erode before it vanishes (thinner native = less)
const SAFE_ERODE = {
  'circle-xs': 0.55,
  'circle-sm': 1.0,
  'circle-md': 1.1,
  'circle-lg': 1.15,
}

// distinct (which-loop, tilt°, mirror) recipes; seq walks them so the first six marks
// are guaranteed visually different before anything can repeat. Tilt stays within
// ±1.5°: more swings the loop's ends into the first and last letters.
const VARIANTS = [
  { ring: 0, rot: -1.5, flip: false },
  { ring: 1, rot: 1, flip: true },
  { ring: 0, rot: 1.5, flip: true },
  { ring: 1, rot: -1, flip: false },
  { ring: 0, rot: -0.5, flip: true },
  { ring: 1, rot: 1.5, flip: false },
]
const recipe = computed(() => VARIANTS[seq.value % VARIANTS.length])

const resolvedName = computed(() => {
  if (props.name !== 'auto') return props.name
  if (props.placement === 'under') return 'scribble'
  // width is 0 during SSR and before the first measure; 90 picks the md pool.
  const pool = ringPool(width.value || 90)
  return pool[recipe.value.ring % pool.length]
})

// nudge the underline's thickness up a touch as the phrase widens, so a stretched
// scribble doesn't thin out to a hairline. stays between 0.26em and 0.4em.
const markVars = computed(() => {
  // rings are egg-shaped and narrow at the ends, so a long phrase needs more
  // side room than a short word or its first/last letters poke through
  if (props.placement === 'around') {
    return { '--hd-reach': `${((width.value || 0) * 0.05).toFixed(1)}px` }
  }
  const h = Math.min(0.4, Math.max(0.26, (width.value || 0) / 700 + 0.26))
  return { '--hd-under-h': `${h.toFixed(3)}em` }
})

// auto thinning, for rings only (scribbled underlines stay as-drawn)
const erode = computed(() =>
  props.placement === 'around' ? (SAFE_ERODE[resolvedName.value] ?? 1.0) : 0
)

// ink colour (tone wins over the class) + the auto tilt/mirror
const inkStyle = computed(() => {
  const s = props.tone ? { color: props.tone } : {}
  if (props.placement === 'around') {
    s.transform = `rotate(${recipe.value.rot}deg)${recipe.value.flip ? ' scaleX(-1)' : ''}`
  }
  return s
})

defineExpose({ replay })
</script>

<template>
  <span
    ref="root"
    class="hd-mark"
    :class="`hd-mark--${placement}`"
    :style="markVars"
  >
    <span class="hd-mark__text"><slot /></span>
    <span
      class="hd-mark__ink"
      :class="inkClass"
      :style="inkStyle"
      aria-hidden="true"
    >
      <HandDrawn
        ref="markRef"
        :name="resolvedName"
        stretch
        :erode="erode"
        :draw="draw"
        :draw-duration="drawDuration"
        :draw-delay="drawDelay"
      />
    </span>
  </span>
</template>

<style scoped>
.hd-mark {
  position: relative;
  display: inline-block;
}
.hd-mark__text {
  position: relative;
  z-index: 1;
}
.hd-mark__ink {
  position: absolute;
  pointer-events: none;
  z-index: 0;
}
.hd-mark__ink :deep(.hand-drawn) {
  display: block;
  width: 100%;
  height: 100%;
}
/* wrap the whole word box. The mark reserves as much margin as the loop
   reaches past each side, so the ring stays in its own room and never crosses
   a neighbouring word or the punctuation right after it */
.hd-mark--around {
  margin-inline: calc(0.55em + var(--hd-reach, 0px));
  /* the loop also reaches above and below the line; reserve that too, so it
     can't cross descenders on the line above or ascenders on the line below */
  margin-block: 0.3em;
}
/* the drawn loop sits ~0.15em inside this box, so it ends inside the margin */
.hd-mark--around .hd-mark__ink {
  left: calc(-0.7em - var(--hd-reach, 0px));
  right: calc(-0.7em - var(--hd-reach, 0px));
  top: -0.58em;
  bottom: -0.52em;
}
/* sit just below the baseline — height tracks width (via --hd-under-h) so a
   wide stretch reads as a line, not a sprawl */
.hd-mark--under .hd-mark__ink {
  left: -0.05em;
  right: -0.05em;
  top: 100%;
  height: var(--hd-under-h, 0.32em);
  margin-top: -0.04em;
}
</style>
