<!-- One traced box around a callout. Leave room for its uneven edges. -->
<script setup>
import { ref } from 'vue'

defineProps({
  draw: Boolean,
  drawDelay: { type: Number, default: 0 },
})

const box = ref(null)
defineExpose({ replay: () => box.value?.replay() })
</script>

<template>
  <div class="hd-frame relative px-4 sm:px-10 py-8">
    <HandDrawn
      ref="box"
      name="box-xl"
      :erode="0.8"
      :draw="draw"
      :draw-duration="800"
      :draw-delay="drawDelay"
      stretch
      class="hd-ink absolute inset-0 pointer-events-none"
    />
    <div class="relative"><slot /></div>
  </div>
</template>
