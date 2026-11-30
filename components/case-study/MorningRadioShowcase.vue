<!--
  @file case-study/MorningRadioShowcase.vue
  @description The Morning Radio showcase, told as a story in EJ's voice: the 2024
    wish, the cast, a playable clip, the pipeline and score, the best lines, how it
    stopped. Static; numbers and quotes come from data/morning-radio.ts.
  Gotchas: the player streams ONE episode (2026-10-18, on EJ's own bed) from
    radio-cdn and skips the listener-line phone number. Don't add clips from before
    2026-10-11: those aired over commercial records.
-->
<script setup lang="ts">
import { useIntersectionObserver } from '@vueuse/core'
import {
  CAST,
  BEATS,
  MONTHS,
  DUCK_OPEN,
  CLIP,
  MOMENTS,
} from '~/data/morning-radio'

// ── player: one episode, two parts stitched, transcript follows along ──
const audio = ref<HTMLAudioElement | null>(null)
const playing = ref(false)
const srcTime = ref(CLIP.parts[0][0])
const partLens = CLIP.parts.map(([a, b]) => b - a)
const total = partLens.reduce((s, v) => s + v, 0)
const elapsed = computed(() => {
  const t = srcTime.value
  const [p1, p2] = CLIP.parts
  if (t < p1[1]) return Math.max(0, t - p1[0])
  if (t < p2[0]) return partLens[0]
  return Math.min(total, partLens[0] + (t - p2[0]))
})
const activeLine = computed(() => {
  let idx = -1
  CLIP.lines.forEach((l, i) => {
    if (srcTime.value >= l.at - 0.3) idx = i
  })
  return idx
})
const fmt = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function seekTo(t: number) {
  const a = audio.value
  if (!a) return
  a.currentTime = t
  srcTime.value = t
}
async function toggle() {
  const a = audio.value
  if (!a) return
  if (playing.value) {
    a.pause()
    return
  }
  const t = a.currentTime
  if (t < CLIP.parts[0][0] || t >= CLIP.parts[1][1] - 0.2)
    seekTo(CLIP.parts[0][0])
  await a.play()
}
function onTime() {
  const a = audio.value
  if (!a) return
  const t = a.currentTime
  // timeupdate fires every ~250ms, so jump a beat early: never let the
  // listener-line number in the gap play, even for a syllable
  if (t >= CLIP.parts[0][1] - 0.3 && t < CLIP.parts[1][0]) {
    seekTo(CLIP.parts[1][0])
    return
  }
  if (t >= CLIP.parts[1][1]) {
    a.pause()
    seekTo(CLIP.parts[0][0])
    return
  }
  srcTime.value = t
}
function jumpLine(at: number) {
  seekTo(at)
  if (!playing.value) audio.value?.play()
}
function scrub(e: MouseEvent) {
  const el = e.currentTarget as HTMLElement
  const frac = Math.min(
    1,
    Math.max(0, (e.clientX - el.getBoundingClientRect().left) / el.clientWidth)
  )
  seekElapsed(frac * total)
}
// position on the stitched timeline → time in the source file
function seekElapsed(want: number) {
  want = Math.min(total - 0.5, Math.max(0, want))
  seekTo(
    want < partLens[0]
      ? CLIP.parts[0][0] + want
      : CLIP.parts[1][0] + (want - partLens[0])
  )
}
function nudge(by: number) {
  seekElapsed(elapsed.value + by)
}

// ── reveal-on-scroll: each figure animates once when it enters ──
const scoreEl = ref<HTMLElement | null>(null)
const runEl = ref<HTMLElement | null>(null)
const seen = reactive({ score: false, run: false })
for (const [el, key] of [
  [scoreEl, 'score'],
  [runEl, 'run'],
] as const) {
  useIntersectionObserver(
    el,
    ([entry]) => {
      if (entry?.isIntersecting) seen[key] = true
    },
    { threshold: 0.25 }
  )
}

// ── the run: episodes per month ──
const maxMonth = Math.max(...MONTHS.map((m) => m[1]))

// ── the rundown as a score ──
const totalDur = BEATS.reduce((s, b) => s + b.dur, 0)
const beatsX = BEATS.reduce<{ x: number; w: number }[]>((acc, b) => {
  const prev = acc[acc.length - 1]
  acc.push({ x: prev ? prev.x + prev.w : 0, w: (b.dur / totalDur) * 100 })
  return acc
}, [])
const lanes = CAST.filter((c) => BEATS.some((b) => b.voices.includes(c.id)))
const musicLevel: Record<string, number> = {
  s: 0,
  i: 1,
  b: 0.28,
  x: 0.28,
  f: 1,
  c: 1,
  o: 1,
}
const hoverBeat = ref<number | null>(null)

// ── ducking: the music under the cold open ──
const DW = 600,
  DH = 180
const dx = (t: number) => 40 + (t / 12) * (DW - 60)
const dy = (db: number) => 16 + ((-5 - db) / 15) * (DH - 46)
const duckPath = DUCK_OPEN.filter(([t, v]) => v !== null && t <= 12)
  .map(
    ([t, v], i) =>
      `${i ? 'L' : 'M'}${dx(t).toFixed(1)},${dy(v as number).toFixed(1)}`
  )
  .join(' ')
</script>

<template>
  <article class="mr font-serif">
    <!-- ── open ── -->
    <header class="mr-open">
      <h1 class="text-4xl md:text-6xl mb-6">Morning Radio</h1>
      <p class="mr-dek text-2xl">
        I wanted a calm morning. I built a radio station with nine fake
        coworkers.
      </p>
    </header>

    <!-- ── 1. the wish ── -->
    <section class="mr-sec mr-prose" aria-label="The wish">
      <p>
        In November 2024 I wrote a note to myself about the morning I wanted:
      </p>
      <blockquote class="mr-pull">
        Wake up in a sunbeam, my cat is cuddling next to me, I’m well-rested and
        ready for the day, even a little bit bored; “What to do?”
      </blockquote>
      <p>
        I didn’t want the news. I wanted the baseline: “did any huge bombs go
        off in the world, is it going to rain today, are my friends all okay,
        ok, looks good, now to get to work.” And I wanted it in “a more measured
        Ram Dass-y tone” than the American media I was used to waking up to.
      </p>
      <p>That isn’t what I built.</p>
    </section>

    <!-- ── 2. what I built ── -->
    <section class="mr-sec" aria-labelledby="mr-cast">
      <div class="mr-prose">
        <h2 id="mr-cast" class="heading-2 mb-4">What I built instead</h2>
        <p>
          The first episode went out on New Year’s Day 2026. It ran nineteen
          minutes and opened on Boards of Canada.
        </p>
        <p>
          Every day a program on my server read the river gauges, the weather,
          the ships on the Hudson, the public filings and the links I’d saved,
          and wrote a radio show about them. Then it handed the script to a
          cast:
        </p>
      </div>
      <ul class="mr-cast">
        <li v-for="c in CAST" :key="c.id" class="mr-member">
          <p class="mr-member-name">{{ c.name }}</p>
          <p class="mr-member-role">{{ c.role }}</p>
          <p class="mr-member-line">“{{ c.line }}”</p>
        </li>
      </ul>
      <p class="mr-prose">
        None of them exist. All nine come out of one open-source voice model
        with 904 speakers inside it, so casting the show meant auditioning
        speaker numbers.
      </p>
    </section>

    <!-- ── 3. listen ── -->
    <section class="mr-sec" aria-labelledby="mr-listen">
      <div class="mr-prose">
        <h2 id="mr-listen" class="heading-2 mb-4">
          The show asks what it’s for
        </h2>
        <p>
          By October it had become a Sunday show. On October 18, in the last few
          minutes, Rookie, the one who asks the listener’s questions, asked the
          question the whole project had been circling.
        </p>
      </div>
      <div class="mr-player">
        <audio
          ref="audio"
          :src="CLIP.src"
          preload="none"
          @play="playing = true"
          @pause="playing = false"
          @timeupdate="onTime"
        />
        <div class="flex items-center gap-4 mb-4">
          <button
            type="button"
            class="mr-play font-mono text-sm"
            :aria-label="playing ? 'Pause' : 'Play'"
            @click="toggle"
          >
            {{ playing ? 'pause' : 'play' }}
          </button>
          <div
            class="mr-track"
            role="slider"
            tabindex="0"
            aria-label="Position"
            :aria-valuenow="Math.round(elapsed)"
            aria-valuemin="0"
            :aria-valuemax="Math.round(total)"
            :aria-valuetext="`${fmt(elapsed)} of ${fmt(total)}`"
            @click="scrub"
            @keydown.left.prevent="nudge(-5)"
            @keydown.right.prevent="nudge(5)"
            @keydown.home.prevent="nudge(-total)"
          >
            <div
              class="mr-track-fill"
              :style="{ width: `${(elapsed / total) * 100}%` }"
            />
          </div>
          <span class="font-mono text-2xs text-zinc-500 tabular-nums"
            >{{ fmt(elapsed) }} / {{ fmt(total) }}</span
          >
        </div>
        <ol class="mr-transcript">
          <li
            v-for="(line, i) in CLIP.lines"
            :key="i"
            :class="{
              'is-on': playing && i === activeLine,
              'is-past': playing && i < activeLine,
            }"
          >
            <button
              type="button"
              class="text-left w-full"
              @click="jumpLine(line.at)"
            >
              <span class="mr-who">{{ line.who }}</span>
              <span>{{ line.text }}</span>
            </button>
          </li>
        </ol>
        <p class="text-sm text-zinc-500 mt-3">
          Every voice here is synthetic, and so is everything they say. The
          music under it is mine.
        </p>
      </div>
    </section>

    <!-- ── 4. how it worked ── -->
    <section class="mr-sec" aria-labelledby="mr-pipe">
      <div class="mr-prose">
        <h2 id="mr-pipe" class="heading-2 mb-4">How a morning got made</h2>
        <p>
          Each episode took about twelve minutes of computer time and about
          thirty cents. Six of the twelve steps ask a language model to do
          something: weed out repeats, draft the show, polish it into nine
          voices, make it stranger, check its facts, pick the records.
          Everything else is plain code, including the dice that decide which
          stories make the cut.
        </p>
      </div>
      <CaseStudyMorningRadioRoute />
    </section>

    <section ref="scoreEl" class="mr-sec" aria-labelledby="mr-score">
      <div class="mr-prose">
        <h2 id="mr-score" class="heading-2 mb-4">Ten minutes, as a score</h2>
        <p>
          Here’s a typical fall episode laid out like sheet music. Each row is a
          voice. The bottom row is the music, which comes up loud between
          segments and ducks under anyone talking.
        </p>
      </div>
      <figure
        class="mr-score"
        :class="{ 'is-in': seen.score }"
        @mouseleave="hoverBeat = null"
      >
        <div v-for="v in lanes" :key="v.id" class="mr-lane">
          <span class="mr-lane-name">{{ v.name.replace('The ', '') }}</span>
          <div class="mr-lane-track">
            <template v-for="(b, i) in BEATS" :key="i">
              <span
                v-if="b.voices.includes(v.id)"
                class="mr-note"
                :class="{ 'is-hover': hoverBeat === i }"
                :style="{
                  left: `${beatsX[i].x}%`,
                  width: `${beatsX[i].w}%`,
                  transitionDelay: `${i * 70}ms`,
                }"
                @mouseenter="hoverBeat = i"
              />
            </template>
          </div>
        </div>
        <div class="mr-lane">
          <span class="mr-lane-name">music</span>
          <div class="mr-lane-track">
            <span
              v-for="(b, i) in BEATS"
              :key="i"
              class="mr-music"
              :style="{
                left: `${beatsX[i].x}%`,
                width: `${beatsX[i].w}%`,
                height: `${musicLevel[b.music] * 100}%`,
                transitionDelay: `${i * 70}ms`,
              }"
              tabindex="0"
              :aria-label="`${b.label}, about ${Math.round(b.dur)} seconds`"
              @mouseenter="hoverBeat = i"
              @focus="hoverBeat = i"
              @blur="hoverBeat = null"
            />
          </div>
        </div>
        <figcaption class="text-sm text-zinc-500 mt-3 min-h-[1.5rem]">
          <template v-if="hoverBeat !== null"
            >{{ BEATS[hoverBeat].label }}, about
            {{ Math.round(BEATS[hoverBeat].dur) }} seconds</template
          >
          <template v-else
            >Point at any block to see what’s happening.</template
          >
        </figcaption>
      </figure>
      <div class="mr-duck-wrap">
        <p class="mr-prose">
          Most of the craft was in getting out of the way. After the chime the
          music swells, and the instant the host starts talking it drops about
          three decibels. It sounds like nothing. It took a lot of ffmpeg.
        </p>
        <svg
          :viewBox="`0 0 ${DW} ${DH}`"
          class="w-full mr-duck"
          role="img"
          aria-label="Music level over the first twelve seconds of an episode"
        >
          <g class="mr-axis">
            <line
              v-for="db in [-5, -10, -15, -20]"
              :key="db"
              :x1="40"
              :x2="DW - 20"
              :y1="dy(db)"
              :y2="dy(db)"
            />
            <text
              v-for="db in [-10, -15, -20]"
              :key="`t${db}`"
              x="34"
              :y="dy(db) + 3"
              text-anchor="end"
            >
              {{ db }} dB
            </text>
            <text
              v-for="t in [0, 3, 6, 9, 12]"
              :key="`x${t}`"
              :x="dx(t)"
              :y="DH - 6"
              text-anchor="middle"
            >
              {{ t }}s
            </text>
          </g>
          <rect
            :x="dx(9)"
            :y="10"
            :width="dx(12) - dx(9)"
            :height="DH - 40"
            class="mr-voice-zone"
          />
          <text :x="dx(10.5)" y="24" text-anchor="middle" class="mr-ann">
            host speaks
          </text>
          <text :x="dx(0.75)" y="24" text-anchor="middle" class="mr-ann">
            chime
          </text>
          <path :d="duckPath" class="mr-duck-line" />
        </svg>
      </div>
    </section>

    <!-- ── 5. the weird parts ── -->
    <section class="mr-sec" aria-labelledby="mr-best">
      <div class="mr-prose">
        <h2 id="mr-best" class="heading-2 mb-4">
          The best parts were the seams
        </h2>
        <p>
          I asked for a few moments in every episode where the voices admit
          they’re machines. Those turned out to be the best lines in the
          archive. So did the accidents.
        </p>
      </div>
      <ol class="mr-moments">
        <li v-for="m in MOMENTS" :key="m.date">
          <blockquote class="mr-quote">{{ m.quote }}</blockquote>
          <p class="text-sm text-zinc-500 mt-2">
            {{ m.date }}. {{ m.title }}.<template v-if="m.note">
              {{ m.note }}</template
            >
          </p>
        </li>
      </ol>
    </section>

    <!-- ── 6. how it stopped ── -->
    <section ref="runEl" class="mr-sec" aria-labelledby="mr-run">
      <div class="mr-prose">
        <h2 id="mr-run" class="heading-2 mb-4">How it stopped</h2>
        <p>
          It ran almost every morning until July 19. That day I cleaned up the
          scheduled jobs on my server, and the show went with them. My
          monitoring checked that the website was up, and it was. Nothing told
          me for 74 days.
        </p>
      </div>
      <figure class="mb-8">
        <div class="mr-months" :class="{ 'is-in': seen.run }">
          <div v-for="([m, n], i) in MONTHS" :key="m" class="mr-month">
            <span class="text-xs text-zinc-500 tabular-nums">{{
              n || ''
            }}</span>
            <div class="mr-month-col">
              <div
                class="mr-month-bar"
                :style="{
                  height: `${(n / maxMonth) * 100}%`,
                  transitionDelay: `${i * 60}ms`,
                }"
              />
            </div>
            <span class="text-xs text-zinc-500">{{ m }}</span>
          </div>
          <div class="mr-gap text-xs">nothing, and no alarm</div>
        </div>
        <figcaption class="text-sm text-zinc-500 mt-2">
          Episodes per month, 2026. June went thirty for thirty.
        </figcaption>
      </figure>
      <div class="mr-prose">
        <p>
          It came back in October as a Sunday show and made five more episodes.
          In November its model calls started failing, and it stopped again,
          just as quietly.
        </p>
        <p>
          That’s the part I keep. Every optional step was built to carry on if
          it broke, and every one of them did. The fact-checker and the music
          director were skipped for seven weeks and the show shipped anyway. The
          tools that kept it from repeating itself all looked back one to three
          days, so when it went weekly they found nothing and the repeats came
          back. Nothing was loud. A healthy episode cost thirty cents. Money was
          never the problem. Silence was.
        </p>
      </div>
    </section>

    <!-- ── 7. close ── -->
    <section class="mr-close" aria-label="Sign-off">
      <p class="mr-last">I was here. I noticed.</p>
      <p class="mr-last mr-last-2">Good morning.</p>
      <p class="text-sm text-zinc-500 mt-8">
        176 episodes, 30 hours, January 1 to November 1, 2026.
      </p>
      <p class="text-sm text-zinc-500 mt-2">
        <NuxtLink
          to="/consulting"
          class="underline underline-offset-4"
          data-umami-event="project-hire-cta"
          data-umami-event-location="case-study-morning-radio"
          data-umami-event-project="morning-radio"
          >Let’s talk</NuxtLink
        >
      </p>
    </section>
  </article>
</template>

<style scoped>
.mr {
  --ink: theme('colors.zinc.900');
  --body: theme('colors.zinc.700');
  --mute: theme('colors.zinc.500');
  --dim: theme('colors.zinc.300');
  --hair: theme('colors.zinc.200');
  --track: 0;
}
:global(.dark) .mr {
  --ink: theme('colors.zinc.100');
  --body: theme('colors.zinc.300');
  --mute: theme('colors.zinc.400');
  --dim: theme('colors.zinc.700');
  --hair: theme('colors.zinc.800');
  --track: 0.015em;
}
@media (prefers-color-scheme: dark) {
  .mr {
    --ink: theme('colors.zinc.100');
    --body: theme('colors.zinc.300');
    --mute: theme('colors.zinc.400');
    --dim: theme('colors.zinc.700');
    --hair: theme('colors.zinc.800');
    --track: 0.015em;
  }
}
/* light-on-dark serif reads tight; open it up a touch (body copy only) */
.mr p,
.mr li,
.mr blockquote {
  letter-spacing: var(--track);
}
.mr figcaption {
  font-family: Georgia, serif;
  letter-spacing: 0;
  text-transform: none;
}

.mr-open {
  padding: 2rem 0 3rem;
}
.mr-dek {
  max-width: 30ch;
  line-height: 1.35;
  font-family: Georgia, serif !important;
  text-transform: none !important;
  letter-spacing: 0 !important;
  font-weight: 400 !important;
  font-style: italic;
  color: var(--body);
}
.mr-sec {
  padding: 4rem 0;
}
.mr-sec h2 {
  margin-bottom: 1.75rem !important;
}
.mr-prose {
  max-width: 65ch;
}
.mr-prose p,
p.mr-prose {
  margin-bottom: 1.1rem;
  line-height: 1.7;
  color: var(--body);
  font-size: 1.125rem;
}
.mr-pull {
  font-size: 1.5rem;
  line-height: 1.45;
  font-style: italic;
  color: var(--ink);
  margin: 1.5rem 0 1.75rem;
  padding-left: 1.25rem;
  border-left: 2px solid var(--ink);
  max-width: 40ch;
}
.mr-pull::before,
.mr-quote::before {
  content: none !important;
}

/* cast */
.mr-cast {
  display: grid;
  grid-template-columns: 1fr;
  gap: 2.75rem 3.5rem;
  margin: 3rem 0 3.5rem;
  max-width: 62rem;
}
@media (min-width: 768px) {
  .mr-cast {
    grid-template-columns: 1fr 1fr;
  }
}
.mr-member {
  border-top: 1px solid var(--hair);
  padding-top: 1rem;
}
.mr-member p {
  text-indent: 0;
  margin: 0;
}
.mr-member-name {
  font-size: 1.25rem;
  line-height: 1.4;
  color: var(--ink);
}
.mr-member-role {
  font-size: 0.9375rem;
  line-height: 1.55;
  color: var(--mute);
  margin-top: 0.25rem !important;
  max-width: 40ch;
}
.mr-member-line {
  font-style: italic;
  font-size: 1.0625rem;
  line-height: 1.6;
  color: var(--body);
  margin-top: 0.875rem !important;
  max-width: 40ch;
}

/* player */
.mr-player {
  margin-top: 1rem;
}
.mr-play {
  border: 1px solid var(--ink);
  color: var(--ink);
  padding: 0.4rem 1.25rem;
  min-width: 5.5rem;
  border-radius: 999px;
}
.mr-play:hover {
  background: var(--ink);
  color: var(--bg-page);
}
.mr-track {
  flex: 1;
  height: 24px;
  position: relative;
  cursor: pointer;
}
.mr-track::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  border-top: 1px solid var(--dim);
}
.mr-track-fill {
  position: absolute;
  left: 0;
  top: calc(50% - 1px);
  height: 3px;
  background: var(--ink);
}
.mr-transcript {
  max-height: 26rem;
  overflow-y: auto;
  scrollbar-width: none;
}
.mr-transcript li {
  padding: 0.8rem 0 0.8rem 1.25rem;
  border-left: 1px solid var(--hair);
  color: var(--body);
  font-size: 1.15rem;
  line-height: 1.6;
  transition:
    color 0.5s,
    border-color 0.5s;
}
.mr-transcript li.is-past {
  color: theme('colors.zinc.500');
}
.mr-transcript li.is-on {
  color: var(--ink);
  border-left: 2px solid var(--ink);
}
.mr-who {
  display: block;
  font-size: 0.8rem;
  font-style: italic;
  color: theme('colors.zinc.500');
  margin-bottom: 0.15rem;
}

/* score */
.mr-score {
  margin-top: 1.5rem;
}
.mr-lane {
  display: grid;
  grid-template-columns: 5.5rem 1fr;
  align-items: center;
  height: 22px;
}
.mr-lane-name {
  color: theme('colors.zinc.500');
  font-size: 0.8rem;
  font-style: italic;
}
.mr-lane-track {
  position: relative;
  height: 100%;
  border-bottom: 1px solid var(--hair);
}
.mr-note {
  position: absolute;
  top: 6px;
  bottom: 6px;
  background: var(--ink);
  border-radius: 2px;
  transform: scaleX(0);
  transform-origin: left;
  transition:
    transform 0.4s,
    opacity 0.2s;
  border-right: 2px solid var(--bg-page);
}
.mr-score.is-in .mr-note {
  transform: scaleX(1);
}
.mr-note.is-hover {
  opacity: 0.55;
}
.mr-lane:last-of-type {
  height: 40px;
}
.mr-music {
  position: absolute;
  bottom: 3px;
  background: var(--dim);
  border-right: 1px solid var(--bg-page);
  transform: scaleY(0);
  transform-origin: bottom;
  transition: transform 0.5s;
  max-height: calc(100% - 6px);
}
.mr-score.is-in .mr-music {
  transform: scaleY(1);
}

/* ducking */
.mr-duck-wrap {
  margin-top: 3rem;
}
.mr-duck {
  max-width: 42rem;
}
.mr-axis line {
  stroke: var(--hair);
  stroke-width: 1;
}
.mr-axis text,
.mr-ann {
  fill: theme('colors.zinc.500');
  font-size: 11px;
  font-style: italic;
  font-family: Georgia, serif;
}
.mr-voice-zone {
  fill: var(--hair);
  opacity: 0.5;
}
.mr-duck-line {
  fill: none;
  stroke: var(--ink);
  stroke-width: 2;
}

/* moments */
.mr-moments {
  margin-top: 1.5rem;
}
.mr-moments li {
  padding: 1.5rem 0;
}
.mr-moments li + li {
  border-top: 1px solid var(--hair);
}
.mr-quote {
  font-size: 1.4rem;
  line-height: 1.45;
  font-style: italic;
  color: var(--ink);
  max-width: 42ch;
  padding: 0;
  margin: 0;
  border: 0;
}

/* the run */
.mr-months {
  position: relative;
  display: grid;
  grid-template-columns: repeat(11, 1fr);
  gap: 4px;
  height: 160px;
  align-items: end;
  margin-top: 1.5rem;
}
.mr-month {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  height: 100%;
  gap: 4px;
}
.mr-month-bar {
  width: 100%;
  background: var(--ink);
  transform: scaleY(0);
  transform-origin: bottom;
  transition: transform 0.7s cubic-bezier(0.2, 0.7, 0.2, 1);
}
/* bars scale against this column, not the whole cell (labels sit outside it) */
.mr-month-col {
  flex: 1;
  width: 100%;
  display: flex;
  align-items: flex-end;
  min-height: 0;
}
.mr-months.is-in .mr-month-bar {
  transform: scaleY(1);
}
.mr-gap {
  position: absolute;
  left: calc(100% * 7 / 11);
  width: calc(100% * 2 / 11);
  bottom: 40%;
  text-align: center;
  color: theme('colors.zinc.500');
  font-style: italic;
  border-top: 1px dashed var(--dim);
  padding-top: 4px;
}

/* close */
.mr-close {
  padding: 5rem 0 4rem;
}
.mr-last {
  font-size: 2.25rem;
  line-height: 1.2;
  color: var(--ink);
  font-style: italic;
}
.mr-last-2 {
  margin-top: 1.5rem;
}
@media (min-width: 768px) {
  .mr-last {
    font-size: 3rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .mr * {
    transition: none !important;
  }
  .mr-month-bar,
  .mr-music,
  .mr-note {
    transform: none;
  }
}
</style>
