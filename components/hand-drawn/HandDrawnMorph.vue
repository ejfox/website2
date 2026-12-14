<!-- Click to advance. Keep the original sprite for SSR and multi-path marks. -->
<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  ensureHandDrawnSprite,
  extractNormalizedPathD,
  findHandDrawnAsset,
  handDrawnDims,
  prefersReducedMotion,
} from '~/utils/handDrawn'

const props = defineProps({
  cycle: { type: Array, required: true },
  size: { type: [Number, String], default: '' },
  scale: { type: Number, default: 1 },
})
const emit = defineEmits(['change'])
const index = ref(0)
const name = computed(() => props.cycle[index.value])
const path = ref(null)
const target = ref(null)
const d = ref('')
let animation

// Keep a fixed envelope so wider shapes never move the surrounding text.
const envelope = computed(() => {
  const assets = props.cycle.map(findHandDrawnAsset).filter(Boolean)
  const w = Math.max(1, ...assets.map((a) => a.w))
  const h = Math.max(1, ...assets.map((a) => a.h))
  const boxW = Math.round((100 * w) / h)
  return { boxW, style: handDrawnDims({ w, h }, props.size, props.scale) }
})

function sample() {
  return extractNormalizedPathD(name.value, envelope.value.boxW)
}

onMounted(async () => {
  await ensureHandDrawnSprite()
  d.value = sample()
})

async function step() {
  animation?.pause()
  index.value = (index.value + 1) % props.cycle.length
  emit('change', name.value)
  const next = sample()
  if (!next || !path.value || prefersReducedMotion()) {
    d.value = next
    return
  }
  const { animate, svg } = await import('animejs')
  if (!path.value || next !== sample()) return
  target.value.setAttribute('d', next)
  animation = animate(path.value, {
    d: svg.morphTo(target.value, 0),
    duration: 520,
    ease: 'outBack(1.1)',
    onComplete: () => {
      d.value = next
      animation = null
    },
  })
}

onBeforeUnmount(() => animation?.pause())
defineExpose({ step })
</script>

<template>
  <button
    type="button"
    class="hd-morph inline-flex items-center justify-center"
    :aria-label="`Morph mark: ${name}`"
    @click="step"
  >
    <svg
      v-if="d"
      class="block overflow-visible"
      :viewBox="`0 0 ${envelope.boxW} 100`"
      :style="envelope.style"
      aria-hidden="true"
    >
      <path ref="path" :d="d" fill="currentColor" />
      <path ref="target" fill="none" class="hidden" />
    </svg>
    <HandDrawn v-else :name="name" :size="size" :scale="scale" />
  </button>
</template>
