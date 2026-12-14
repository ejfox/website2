<!--
  @file HandDrawn.vue
  @description One mark from my scanned notebook sprite, as an inline SVG
    that inks in currentColor. Asset list + viewBox math live in
    utils/handDrawn.ts; the sprite (public/hand-drawn/sprite.svg, one
    <g id="hd-<name>"> per mark) is injected once on the client by ensureHandDrawnSprite(). Unknown names
    render a red ⟨name?⟩ placeholder. Specimen page: pages/hand-drawn.vue.
  @props name, size?, stretch?, title?, erode? (documented inline below)
-->
<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import {
  HAND_DRAWN_BOOT_SCRIPT,
  buildDrawMaskPath,
  ensureHandDrawnSprite,
  findHandDrawnAsset,
  handDrawnViewBox,
  nativeHandDrawnDims,
  prefersReducedMotion,
  resolveDrawGesture,
} from '~/utils/handDrawn'

// One scanned-from-the-notebook sprite, sliced into named regions by viewBox.
// Renders inline so it inherits `currentColor` — drop it in text and it takes the text color.
const props = defineProps({
  // asset name from the manifest, e.g. "circled-3", "arrow-right-long", "badge-10k"
  name: { type: String, required: true },
  // optional explicit height (number => px, string => any CSS length).
  // when omitted, renders at 100% native sheet scale (uniform pen weight across all marks).
  size: { type: [Number, String], default: '' },
  // multiplier on top of native sheet scale when `size` is omitted (1 = 100% sheet scale)
  scale: { type: Number, default: 1 },
  // fill the parent box (used for frames around content); distorts to fit
  stretch: { type: Boolean, default: false },
  // accessible label; when set the mark is exposed as an image instead of decoration
  title: { type: String, default: '' },
  // erode (thin) the filled ink inward by N viewBox units via feMorphology — the
  // Illustrator "make it thinner" move. Shape/size stay put; the line gets finer.
  // 0 = off; ~0.5–2.5 reads as a progressively finer pen. Fully dynamic.
  erode: { type: Number, default: 0 },
  // animate the mark being "drawn in" via an SVG mask + anime.js svg.createDrawable.
  // true/'auto' picks the gesture from the asset group; or pass 'loop'|'box'|'ltr'|'rtl'|'ttb'|'btt'.
  draw: { type: [Boolean, String], default: false },
  drawDuration: { type: Number, default: 650 },
  drawDelay: { type: Number, default: 0 },
})

const asset = computed(() => findHandDrawnAsset(props.name))
const viewBox = computed(() => {
  if (asset.value) return handDrawnViewBox(asset.value)
  return '0 0 1 1'
})
// filter region = the cropped asset window, so feMorphology only rasterises the
// crop (not the neighbouring paths the mark's group also holds)
const region = computed(() => {
  const [x, y, w, h] = viewBox.value.split(' ').map(Number)
  return { x, y, w, h }
})
// Unique SSR-safe ids per instance: duplicate <filter id>s across multiple
// <svg> elements caused Safari/WebKit to blank out later marks (e.g. 144).
const uid = useId().replace(/[^a-z0-9-]/gi, '')
const erodeId = `hde-${uid}`
const maskId = `hdm-${uid}`

const ratio = computed(() => {
  if (asset.value) return asset.value.w / asset.value.h
  return 1
})
const hasExplicitSize = computed(() => {
  return props.size !== '' && props.size !== null && props.size !== undefined
})
const heightCss = computed(() => {
  if (typeof props.size === 'number') return `${props.size}px`
  return props.size
})
const dims = computed(() => {
  if (props.stretch) {
    return { width: '100%', height: '100%' }
  }
  if (hasExplicitSize.value) {
    return {
      height: heightCss.value,
      width: `calc(${heightCss.value} * ${ratio.value})`,
    }
  }
  if (asset.value) {
    return nativeHandDrawnDims(asset.value, props.scale)
  }
  return { width: '1.1em', height: '1.1em' }
})

const svgRef = ref(null)
const maskPathRef = ref(null)
const maskActive = ref(false)

const drawMask = computed(() => {
  if (!asset.value || !props.draw) return null
  const gesture = resolveDrawGesture(asset.value, props.draw)
  return buildDrawMaskPath(asset.value, gesture)
})

const useMaskAttr = computed(() => {
  if (maskActive.value && drawMask.value) return `url(#${maskId})`
  return undefined
})

const useFilterAttr = computed(() => {
  if (props.erode > 0) return `url(#${erodeId})`
  return undefined
})

const roleAttr = computed(() => {
  if (props.title) return 'img'
  return 'presentation'
})

const ariaHiddenAttr = computed(() => {
  if (props.title) return undefined
  return 'true'
})

const aspectAttr = computed(() => {
  if (props.stretch) return 'none'
  return 'xMidYMid meet'
})

let observer = null
let activeAnim = null
let unmounted = false

async function runDraw(delayMs = props.drawDelay) {
  if (!asset.value || !drawMask.value || prefersReducedMotion()) {
    maskActive.value = false
    return
  }
  if (activeAnim) {
    activeAnim.pause()
    activeAnim = null
  }
  maskActive.value = true
  await Promise.all([ensureHandDrawnSprite(), nextTick()])
  if (unmounted || !maskPathRef.value) return

  const { animate, svg } = await import('animejs')
  if (unmounted || !maskPathRef.value) return

  const [drawable] = svg.createDrawable(maskPathRef.value)
  if (!drawable) {
    maskActive.value = false
    return
  }
  activeAnim = animate(drawable, {
    draw: ['0 0', '0 1'],
    duration: props.drawDuration,
    delay: delayMs,
    ease: 'outQuart',
    onComplete: () => {
      maskActive.value = false
      activeAnim = null
    },
  })
}

function replay() {
  runDraw(0)
}

onMounted(() => {
  if (!props.draw || !asset.value || prefersReducedMotion()) return
  if (typeof IntersectionObserver === 'undefined' || !svgRef.value) {
    runDraw()
    return
  }
  maskActive.value = true
  observer = new IntersectionObserver(
    (entries) => {
      const visible = entries.some((e) => e.isIntersecting)
      if (!visible) return
      if (observer) {
        observer.disconnect()
        observer = null
      }
      runDraw()
    },
    { threshold: 0.15 }
  )
  observer.observe(svgRef.value)
})

onBeforeUnmount(() => {
  unmounted = true
  if (observer) {
    observer.disconnect()
    observer = null
  }
  if (activeAnim) {
    activeAnim.pause()
    activeAnim = null
  }
})

// On SSR, emit a single deduplicated inline fetch script at bodyOpen so the
// sprite fetches immediately during HTML parse and injects as soon as it lands
// (no waiting for DOMContentLoaded or Vue hydration).
if (import.meta.server) {
  const headAdded = useState('hd-sprite-head', () => false)
  if (!headAdded.value) {
    headAdded.value = true
    useHead({
      script: [
        {
          key: 'hd-sprite-boot',
          tagPosition: 'bodyOpen',
          innerHTML: HAND_DRAWN_BOOT_SCRIPT,
        },
      ],
    })
  }
}

// client-only, idempotent; runs as soon as the component is set up
ensureHandDrawnSprite()

defineExpose({ replay })
</script>

<template>
  <svg
    v-if="asset"
    ref="svgRef"
    class="hand-drawn"
    :viewBox="viewBox"
    :style="dims"
    :role="roleAttr"
    :aria-label="title || undefined"
    :aria-hidden="ariaHiddenAttr"
    :preserveAspectRatio="aspectAttr"
  >
    <filter
      v-if="erode > 0"
      :id="erodeId"
      filterUnits="userSpaceOnUse"
      :x="region.x"
      :y="region.y"
      :width="region.w"
      :height="region.h"
    >
      <feMorphology operator="erode" :radius="erode" />
    </filter>
    <mask
      v-if="maskActive && drawMask"
      :id="maskId"
      maskUnits="userSpaceOnUse"
      :x="region.x - 12"
      :y="region.y - 12"
      :width="region.w + 24"
      :height="region.h + 24"
    >
      <path
        ref="maskPathRef"
        :d="drawMask.d"
        fill="none"
        stroke="white"
        :stroke-width="drawMask.strokeWidth"
        stroke-linecap="round"
        stroke-linejoin="round"
        pathLength="1000"
        stroke-dasharray="0 1001"
      />
    </mask>
    <use :href="`#hd-${name}`" :filter="useFilterAttr" :mask="useMaskAttr" />
  </svg>
  <span
    v-else
    class="hand-drawn-missing"
    :title="`unknown hand-drawn asset: ${name}`"
  >
    ⟨{{ name }}?⟩
  </span>
</template>

<style scoped>
.hand-drawn {
  display: inline-block;
  vertical-align: -0.18em;
  /* no `color: inherit` — its scoped [data-v] specificity beats utility color
     classes like text-amber-400; color inherits by default anyway */
  /* MUST clip: a mark's group holds every path that overlaps its crop, and
     neighbours' paths poke out past it; the viewBox crop only hides them
     because the outer SVG clips everything outside it. overflow:hidden covers
     Chrome/Firefox; clip-path forces it in Safari, which otherwise leaks
     out-of-viewBox <use> content (neighbouring marks bleed into the crop). */
  overflow: hidden;
  clip-path: inset(0);
}
.hand-drawn-missing {
  @apply font-mono;
  font-size: 0.8em;
  color: #f43f5e;
}
</style>
