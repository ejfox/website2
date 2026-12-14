<!--
  @file HandDrawnFrame.vue
  @description Wraps a callout, quote, or card in one of the traced notebook
    boxes (defaults to box-xl, the cleanest thin-walled rectangle). Generous
    padding keeps content well clear of the hand-drawn perimeter strokes.
  @props name ('box-xl'), inkClass ('hd-ink'), erode (0.8), padding ('px-10 py-8'),
    draw (false), drawDuration (800), drawDelay (0)
  @slot framed content
-->
<script setup>
import { ref } from 'vue'

defineProps({
  name: { type: String, default: 'box-xl' },
  inkClass: { type: String, default: 'hd-ink' },
  erode: { type: Number, default: 0.8 },
  padding: { type: String, default: 'px-10 py-8' },
  draw: { type: [Boolean, String], default: false },
  drawDuration: { type: Number, default: 800 },
  drawDelay: { type: Number, default: 0 },
})

const boxRef = ref(null)

function replay() {
  boxRef.value?.replay()
}

defineExpose({ replay })
</script>

<template>
  <div class="hd-frame" :class="padding">
    <HandDrawn
      ref="boxRef"
      :name="name"
      :erode="erode"
      :draw="draw"
      :draw-duration="drawDuration"
      :draw-delay="drawDelay"
      stretch
      class="hd-frame__box"
      :class="inkClass"
    />
    <div class="hd-frame__body">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.hd-frame {
  position: relative;
}
.hd-frame__box {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;
}
.hd-frame__body {
  position: relative;
  z-index: 1;
}
</style>
