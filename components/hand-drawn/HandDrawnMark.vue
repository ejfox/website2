<!--
  @file HandDrawnMark.vue
  @description Inline hand-drawn ring around (or scribble under) a word in
    prose. Long phrases need extra room at both ends of the loop.
-->
<script>
import { computed, ref, onMounted } from 'vue'
import { useElementSize } from '@vueuse/core'
import { handDrawnRing } from '~/utils/handDrawn'

// Keep this counter in the plain script. Setup would restart it for every mark.
let _seq = 0
const nextSeq = () => _seq++
</script>

<script setup>
const props = defineProps({
  placement: { type: String, default: 'around' },
  inkClass: { type: String, default: 'hd-ink' },
  draw: Boolean,
  drawDelay: { type: Number, default: 0 },
})

const root = ref(null)
const markRef = ref(null)
const { width } = useElementSize(root)
const seq = ref(0)
onMounted(() => {
  seq.value = nextSeq()
})

const mark = computed(() => {
  if (props.placement === 'under') return { name: 'scribble' }
  return handDrawnRing(width.value || 90, seq.value)
})

const markVars = computed(() => {
  if (props.placement === 'around') return { '--hd-reach': mark.value.reach }
  const h = Math.min(0.4, width.value / 700 + 0.26)
  return { '--hd-under-h': `${h.toFixed(3)}em` }
})

function replay() {
  markRef.value?.replay()
}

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
      :style="{ transform: mark.transform }"
      aria-hidden="true"
    >
      <HandDrawn
        ref="markRef"
        :name="mark.name"
        stretch
        :erode="mark.erode"
        :draw="draw"
        :draw-duration="700"
        :draw-delay="drawDelay"
      />
    </span>
  </span>
</template>
