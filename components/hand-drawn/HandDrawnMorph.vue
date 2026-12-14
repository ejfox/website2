<!--
  @file HandDrawnMorph.vue
  @description Morphs smoothly between single-contour hand-drawn marks using
    anime.js svg.morphTo(). Use either reactively (:name) or with a self-contained
    :cycle list triggered on hover or click. Falls back to static <HandDrawn>
    during SSR or for multi-path marks.
  @props name?, cycle?, trigger ('none' | 'hover' | 'click'), size ('1.5rem'),
    duration (520), ease ('outBack(1.1)'), title ('')
  @emits change(name: string)
-->
<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  HAND_DRAWN_SCALE,
  ensureHandDrawnSprite,
  extractNormalizedPathD,
  findHandDrawnAsset,
  prefersReducedMotion,
} from '~/utils/handDrawn'

const props = defineProps({
  // Controlled asset name (reactive morph whenever this changes)
  name: { type: String, default: '' },
  // Optional list of mark names to cycle through on hover or click
  cycle: { type: Array, default: () => [] },
  // 'none' (reactive :name only) | 'hover' (swap 0 <-> 1) | 'click' (advance cycle)
  trigger: { type: String, default: 'none' },
  // Optional explicit height; when omitted, renders at 100% native sheet scale
  size: { type: [Number, String], default: '' },
  scale: { type: Number, default: 1 },
  duration: { type: Number, default: 520 },
  ease: { type: String, default: 'outBack(1.1)' },
  title: { type: String, default: '' },
})

const emit = defineEmits(['change'])

const cycleIndex = ref(0)
const pathRef = ref(null)
const targetRef = ref(null)
const currentD = ref('')
const ready = ref(false)

const activeName = computed(() => {
  if (props.cycle.length > 0) {
    return props.cycle[cycleIndex.value % props.cycle.length]
  }
  return props.name
})

// Envelope of all assets in this morph so wide marks (arrows) aren't squished
// into a tiny square and native sheet scale stays intact.
const envelope = computed(() => {
  let names = [props.name]
  if (props.cycle.length > 0) {
    names = props.cycle
  }
  let maxW = 0
  let maxH = 0
  for (const n of names) {
    const a = findHandDrawnAsset(n)
    if (!a) continue
    if (a.w > maxW) maxW = a.w
    if (a.h > maxH) maxH = a.h
  }
  if (!maxW || !maxH) return { w: 40, h: 40, boxW: 100, boxH: 100 }
  const ratio = maxW / maxH
  const boxH = 100
  const boxW = Math.round(boxH * ratio)
  return { w: maxW, h: maxH, boxW, boxH }
})

const viewBoxAttr = computed(
  () => `0 0 ${envelope.value.boxW} ${envelope.value.boxH}`
)

const hasExplicitSize = computed(() => {
  return props.size !== '' && props.size !== null && props.size !== undefined
})

const boxStyle = computed(() => {
  if (hasExplicitSize.value) {
    let hCss = props.size
    if (typeof props.size === 'number') {
      hCss = `${props.size}px`
    }
    const ratio = envelope.value.boxW / envelope.value.boxH
    return {
      height: hCss,
      width: `calc(${hCss} * ${ratio.toFixed(3)})`,
    }
  }
  const factor = HAND_DRAWN_SCALE * props.scale
  return {
    width: `${(envelope.value.w * factor).toFixed(1)}px`,
    height: `${(envelope.value.h * factor).toFixed(1)}px`,
  }
})

const roleAttr = computed(() => {
  if (props.title) return 'img'
  return 'presentation'
})

const ariaHiddenAttr = computed(() => {
  if (props.title) return undefined
  return 'true'
})

const interactive = computed(() => {
  return props.trigger === 'click' && props.cycle.length > 1
})

const wrapperRole = computed(() => {
  if (interactive.value) return 'button'
  return undefined
})

const wrapperTabindex = computed(() => {
  if (interactive.value) return 0
  return undefined
})

const wrapperLabel = computed(() => {
  if (!interactive.value) return undefined
  if (props.title) return props.title
  return `Morph mark: ${activeName.value}`
})

let activeAnim = null
let unmounted = false

function sampleFor(name) {
  return extractNormalizedPathD(name, envelope.value.boxW, envelope.value.boxH)
}

async function initPath() {
  if (!activeName.value) return
  await ensureHandDrawnSprite()
  if (unmounted) return
  const d = sampleFor(activeName.value)
  if (!d) {
    ready.value = false
    return
  }
  currentD.value = d
  ready.value = true
}

async function morphToName(nextName) {
  if (!nextName) return
  await ensureHandDrawnSprite()
  if (unmounted) return
  const nextD = sampleFor(nextName)
  if (!nextD) {
    ready.value = false
    return
  }

  if (!ready.value || !pathRef.value || !targetRef.value) {
    currentD.value = nextD
    ready.value = true
    return
  }

  if (prefersReducedMotion()) {
    currentD.value = nextD
    pathRef.value.setAttribute('d', nextD)
    return
  }

  if (activeAnim) {
    activeAnim.pause()
    activeAnim = null
  }

  targetRef.value.setAttribute('d', nextD)
  await nextTick()
  if (unmounted || !pathRef.value || !targetRef.value) return

  const { animate, svg } = await import('animejs')
  if (unmounted || !pathRef.value || !targetRef.value) return

  activeAnim = animate(pathRef.value, {
    d: svg.morphTo(targetRef.value, 0),
    duration: props.duration,
    ease: props.ease,
    onComplete: () => {
      currentD.value = nextD
      activeAnim = null
    },
  })
}

function handleMouseEnter() {
  if (props.trigger !== 'hover' || props.cycle.length < 2) return
  cycleIndex.value = 1
  emit('change', activeName.value)
}

function handleMouseLeave() {
  if (props.trigger !== 'hover' || props.cycle.length < 2) return
  cycleIndex.value = 0
  emit('change', activeName.value)
}

function handleClick() {
  if (props.trigger !== 'click' || props.cycle.length < 2) return
  cycleIndex.value = (cycleIndex.value + 1) % props.cycle.length
  emit('change', activeName.value)
}

function step() {
  if (props.cycle.length < 2) return
  cycleIndex.value = (cycleIndex.value + 1) % props.cycle.length
  emit('change', activeName.value)
}

watch(activeName, (nextName, prevName) => {
  if (!nextName || nextName === prevName) return
  morphToName(nextName)
})

onMounted(() => {
  initPath()
})

onBeforeUnmount(() => {
  unmounted = true
  if (activeAnim) {
    activeAnim.pause()
    activeAnim = null
  }
})

defineExpose({ step })
</script>

<template>
  <span
    class="hd-morph"
    :class="{ 'hd-morph--clickable': interactive }"
    :role="wrapperRole"
    :tabindex="wrapperTabindex"
    :aria-label="wrapperLabel"
    @mouseenter="handleMouseEnter"
    @mouseleave="handleMouseLeave"
    @click="handleClick"
    @keydown.enter.prevent="handleClick"
    @keydown.space.prevent="handleClick"
  >
    <svg
      v-if="ready"
      class="hd-morph__svg"
      :viewBox="viewBoxAttr"
      :style="boxStyle"
      :role="roleAttr"
      :aria-label="title || undefined"
      :aria-hidden="ariaHiddenAttr"
    >
      <path ref="pathRef" :d="currentD" fill="currentColor" />
      <path ref="targetRef" d="" fill="none" class="hidden" />
    </svg>
    <HandDrawn
      v-else-if="activeName"
      :name="activeName"
      :size="size"
      :scale="scale"
      :title="title"
    />
  </span>
</template>

<style scoped>
.hd-morph {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  vertical-align: -0.18em;
}
.hd-morph--clickable {
  cursor: pointer;
}
.hd-morph__svg {
  display: block;
  overflow: visible;
}
</style>
