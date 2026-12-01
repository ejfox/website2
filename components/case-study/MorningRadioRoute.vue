<script setup lang="ts">
/**
 * The pipeline as one route: twelve stations, a story dot travelling it.
 * Ported from the retro explainer (~/lab/2026-11-30-morningradio-retro/explainer.html).
 * Ring = plain code, filled = a language model, pink glow = broke without telling anyone.
 * Labels are HTML over the SVG so they wrap; the dot moves along the same geometry
 * computed here (no DOM path measuring), so SSR renders the static route.
 */
import {
  useElementSize,
  useIntersectionObserver,
  useMediaQuery,
  useRafFn,
} from '@vueuse/core'
import { STAGES } from '~/data/morning-radio'

const box = ref<HTMLElement | null>(null)
const { width } = useElementSize(box)

const n = STAGES.length
const layout = computed(() => {
  const W = Math.round(width.value)
  const cols = W >= 860 ? 4 : W >= 600 ? 3 : 1
  const one = cols === 1
  const rows = Math.ceil(n / cols)
  const rowH = one ? 104 : 196
  const colW = W / cols
  const pts: [number, number][] = STAGES.map((_, i) => {
    const r = Math.floor(i / cols)
    let c = i % cols
    if (r % 2) c = cols - 1 - c
    return one ? [14, i * rowH + 14] : [colW * (c + 0.5), r * rowH + 18]
  })
  // each leg: straight within a row, a sideways S-bend between rows
  const legs = pts.slice(1).map((p1, i) => {
    const p0 = pts[i]
    if (one || p1[1] === p0[1]) return { p0, p1, c0: p0, c1: p1 }
    const out = (x: number) => x + colW * 0.42 * (Math.sign(x - W / 2) || 1)
    return {
      p0,
      p1,
      c0: [out(p0[0]), p0[1]] as [number, number],
      c1: [out(p1[0]), p1[1]] as [number, number],
    }
  })
  const d =
    `M${pts[0].join(' ')}` +
    legs
      .map((l) => ` C${l.c0.join(' ')} ${l.c1.join(' ')} ${l.p1.join(' ')}`)
      .join('')
  const H = (rows - 1) * rowH + (one ? 96 : 176)
  return { W, H, one, colW, pts, legs, d }
})

// ── the travelling dot ──
const t = ref(0) // 0..n-1, position along the route in legs
const LOOP = 26 // seconds for one trip
const bez = (a: number, b: number, c: number, e: number, u: number) =>
  (1 - u) ** 3 * a +
  3 * (1 - u) ** 2 * u * b +
  3 * (1 - u) * u ** 2 * c +
  u ** 3 * e
const dot = computed(() => {
  const L = layout.value
  if (!L.legs.length) return [0, 0]
  const i = Math.min(Math.floor(t.value), L.legs.length - 1)
  const u = t.value - i
  const { p0, p1, c0, c1 } = L.legs[i]
  return [
    bez(p0[0], c0[0], c1[0], p1[0], u),
    bez(p0[1], c0[1], c1[1], p1[1], u),
  ]
})
const active = computed(() => Math.round(t.value) % n)

const { pause, resume } = useRafFn(
  ({ delta }) => {
    t.value = (t.value + (delta / 1000) * ((n - 1) / LOOP)) % (n - 1)
  },
  { immediate: false }
)
const visible = ref(false)
useIntersectionObserver(box, ([e]) => {
  visible.value = !!e?.isIntersecting
})
// reactive, so turning reduced motion on or off mid-visit takes effect at once
// (only read in a watcher, never in the template, so no hydration mismatch)
const still = useMediaQuery('(prefers-reduced-motion: reduce)')
onMounted(() => {
  watch(
    [visible, still],
    ([v, s]) => {
      if (v && !s) resume()
      else pause()
      if (s) t.value = 0
    },
    { immediate: true }
  )
})
</script>

<template>
  <figure class="mrr">
    <!-- the drawn route needs a measured width, so it's client-only; this list
         carries the same content in the server HTML for readers and crawlers -->
    <ol class="sr-only">
      <li v-for="s in STAGES" :key="`sr${s.name}`">
        {{ s.name }}: {{ s.what }}.<template v-if="s.kind === 'llm'">
          A language model.</template
        ><template v-if="s.broke"> Later broke: {{ s.broke }}.</template>
      </li>
    </ol>
    <div
      ref="box"
      class="mrr-box"
      aria-hidden="true"
      :style="{ height: layout.W ? `${layout.H}px` : undefined }"
    >
      <template v-if="layout.W">
        <svg
          :viewBox="`0 0 ${layout.W} ${layout.H}`"
          :width="layout.W"
          :height="layout.H"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="mrr-hw">
              <stop offset="0" class="mrr-glow-ink" stop-opacity=".45" />
              <stop offset="1" class="mrr-glow-ink" stop-opacity="0" />
            </radialGradient>
            <radialGradient id="mrr-hp">
              <stop offset="0" stop-color="#ff277d" stop-opacity=".8" />
              <stop offset="1" stop-color="#ff277d" stop-opacity="0" />
            </radialGradient>
            <radialGradient id="mrr-ht">
              <stop offset="0" class="mrr-glow-ink" stop-opacity=".95" />
              <stop offset=".35" class="mrr-glow-ink" stop-opacity=".35" />
              <stop offset="1" class="mrr-glow-ink" stop-opacity="0" />
            </radialGradient>
          </defs>
          <path :d="layout.d" class="mrr-line" />
          <g
            v-for="(s, i) in STAGES"
            :key="s.name"
            class="mrr-node"
            :class="{
              'is-on': i === active,
              'is-broke': s.broke,
              'is-llm': s.kind === 'llm',
            }"
          >
            <circle
              class="mrr-halo"
              :cx="layout.pts[i][0]"
              :cy="layout.pts[i][1]"
              r="26"
              :fill="s.broke ? 'url(#mrr-hp)' : 'url(#mrr-hw)'"
            />
            <circle
              class="mrr-dot"
              :cx="layout.pts[i][0]"
              :cy="layout.pts[i][1]"
              r="7.5"
            />
          </g>
          <circle
            class="mrr-tok"
            r="15"
            fill="url(#mrr-ht)"
            :cx="dot[0]"
            :cy="dot[1]"
          />
        </svg>
        <div
          v-for="(s, i) in STAGES"
          :key="`l${i}`"
          class="mrr-label"
          :class="{ 'is-one': layout.one, 'is-on': i === active }"
          :style="
            layout.one
              ? {
                  left: `${layout.pts[i][0] + 26}px`,
                  top: `${layout.pts[i][1] - 13}px`,
                  right: '0',
                }
              : {
                  left: `${layout.pts[i][0] - layout.colW / 2 + 10}px`,
                  top: `${layout.pts[i][1] + 26}px`,
                  width: `${layout.colW - 20}px`,
                }
          "
        >
          <p class="mrr-name">{{ s.name }}</p>
          <p class="mrr-what">{{ s.what }}</p>
          <p v-if="s.broke" class="mrr-broke">{{ s.broke }}</p>
        </div>
      </template>
    </div>
    <figcaption class="mrr-key">
      <span><i class="k-free" />plain code</span>
      <span><i class="k-llm" />a language model</span>
      <span><i class="k-broke" />later broke without telling me</span>
    </figcaption>
  </figure>
</template>

<style scoped>
.mrr {
  --ink: theme('colors.zinc.900');
  --body: theme('colors.zinc.600');
  --line: theme('colors.zinc.300');
  --dead: #e60067;
  margin: 2.5rem 0 0;
}
:global(.dark) .mrr {
  --ink: theme('colors.zinc.100');
  --body: theme('colors.zinc.400');
  --line: theme('colors.zinc.700');
  --dead: #ff277d;
}
@media (prefers-color-scheme: dark) {
  .mrr {
    --ink: theme('colors.zinc.100');
    --body: theme('colors.zinc.400');
    --line: theme('colors.zinc.700');
    --dead: #ff277d;
  }
}
/* Reserve the drawn route's height before it's measured, so nothing jumps.
   Container widths match the JS column breakpoints: 1 col below 600px,
   3 cols to 860px, then 4. Heights = (rows - 1) * rowH + tail. */
.mrr {
  container-type: inline-size;
}
.mrr-box {
  position: relative;
  width: 100%;
  min-height: 1240px;
}
@container (min-width: 600px) {
  .mrr-box {
    min-height: 764px;
  }
}
@container (min-width: 860px) {
  .mrr-box {
    min-height: 568px;
  }
}
.mrr-box svg {
  position: absolute;
  inset: 0;
  overflow: visible;
}
.mrr-glow-ink {
  stop-color: var(--ink);
}
.mrr-line {
  fill: none;
  stroke: var(--line);
  stroke-width: 2;
}
.mrr-dot {
  fill: var(--bg-page, #000);
  stroke: var(--ink);
  stroke-width: 2;
}
.mrr-node.is-llm .mrr-dot {
  fill: var(--ink);
}
.mrr-node.is-broke .mrr-dot {
  stroke: var(--dead);
}
.mrr-node.is-broke.is-llm .mrr-dot {
  fill: var(--dead);
}
.mrr-halo {
  opacity: 0;
  transition: opacity 0.3s;
}
.mrr-node.is-broke .mrr-halo {
  opacity: 0.45;
}
.mrr-node.is-on .mrr-halo {
  opacity: 1;
}
.mrr-label {
  position: absolute;
  font-family: Georgia, serif;
  letter-spacing: 0.01em;
}
.mrr-label:not(.is-one) {
  text-align: center;
}
.mrr-label p {
  margin: 0;
  text-indent: 0;
}
.mrr-name {
  font-size: 1.0625rem;
  line-height: 1.4;
  color: var(--ink);
}
.mrr-what {
  font-size: 0.875rem;
  line-height: 1.45;
  color: var(--body);
  margin-top: 0.2rem !important;
}
.mrr-broke {
  font-size: 0.875rem;
  line-height: 1.45;
  font-style: italic;
  color: var(--dead);
  margin-top: 0.2rem !important;
}
.mrr-key {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.5rem;
  margin-top: 1.5rem;
  font-family: Georgia, serif;
  font-size: 0.875rem;
  color: var(--body);
}
.mrr-key i {
  display: inline-block;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  margin-right: 0.5rem;
  vertical-align: -1px;
  border: 2px solid var(--ink);
}
.mrr-key .k-llm {
  background: var(--ink);
}
.mrr-key .k-broke {
  border-color: var(--dead);
  box-shadow: 0 0 8px var(--dead);
}
@media (prefers-reduced-motion: reduce) {
  .mrr-halo {
    transition: none;
  }
  .mrr-tok {
    display: none;
  }
}
</style>
