<!--
  @file HandDrawnAnnotation.vue
  @description Absolutely-positioned HandDrawn mark + optional label for
    annotating a chart. Usage notes in the script block below; examples on
    pages/hand-drawn.vue.
  @props x, y, name, size, stretch, anchor, rotate, flipX, flipY, label,
    labelSide
-->
<script setup>
import { computed } from 'vue'

/**
 * Drop a hand-drawn mark (arrow, circle, bracket…) + optional label onto any chart.
 * Place it inside a position:relative wrapper around your viz (SVG or canvas) and
 * give x/y in that wrapper's space. Rotate to aim arrows; circle an outlier with
 * name="circle-md"; bracket a range, etc.
 *
 *   <div class="relative">
 *     <MyChart />
 *     <HandDrawnAnnotation :x="320" :y="64" name="arrow-bend-down-right" label="peak" />
 *     <HandDrawnAnnotation x="58%" y="40%" name="circle-md" size="3rem" class="text-rose-500" />
 *   </div>
 */
const props = defineProps({
  // position within the positioned ancestor; number => px, string => any CSS length (e.g. "60%")
  x: { type: [Number, String], default: 0 },
  y: { type: [Number, String], default: 0 },
  name: { type: String, default: 'arrow-bend-down-right' },
  size: { type: [Number, String], default: '' },
  scale: { type: Number, default: 1 },
  stretch: { type: Boolean, default: false },
  // how (x,y) maps to the mark: 'center' | 'tip' (top-left) | 'tail' (bottom-right)
  anchor: { type: String, default: 'center' },
  rotate: { type: Number, default: 0 },
  flipX: { type: Boolean, default: false },
  flipY: { type: Boolean, default: false },
  label: { type: String, default: '' },
  // which side of the mark the label sits on: 'right' | 'left' | 'top' | 'bottom'
  labelSide: { type: String, default: 'right' },
  // animate the mark being drawn in on scroll via anime.js
  draw: { type: [Boolean, String], default: false },
  drawDuration: { type: Number, default: 650 },
  drawDelay: { type: Number, default: 0 },
})

const len = (v) => (typeof v === 'number' ? `${v}px` : v)

const posStyle = computed(() => {
  // translate() shifts the mark so (x, y) lands on its centre, its top-left
  // ('tip') or its bottom-right ('tail').
  const t =
    { center: '-50%, -50%', tip: '0, 0', tail: '-100%, -100%' }[props.anchor] ||
    '-50%, -50%'
  return { left: len(props.x), top: len(props.y), transform: `translate(${t})` }
})

const markStyle = computed(() => {
  const parts = []
  if (props.rotate) parts.push(`rotate(${props.rotate}deg)`)
  if (props.flipX) parts.push('scaleX(-1)')
  if (props.flipY) parts.push('scaleY(-1)')
  return parts.length ? { transform: parts.join(' ') } : {}
})

const labelFirst = computed(
  () => props.labelSide === 'left' || props.labelSide === 'top'
)
const labelStyle = computed(() => ({
  display:
    props.labelSide === 'top' || props.labelSide === 'bottom'
      ? 'block'
      : 'inline',
}))
</script>

<template>
  <div class="hd-annotation" :style="posStyle">
    <span
      v-if="label && labelFirst"
      class="hd-annotation__label"
      :style="labelStyle"
    >
      {{ label }}
    </span>
    <HandDrawn
      :name="name"
      :size="size"
      :scale="scale"
      :stretch="stretch"
      :title="label || undefined"
      :draw="draw"
      :draw-duration="drawDuration"
      :draw-delay="drawDelay"
      class="hd-annotation__mark"
      :style="markStyle"
    />
    <span
      v-if="label && !labelFirst"
      class="hd-annotation__label"
      :style="labelStyle"
    >
      {{ label }}
    </span>
  </div>
</template>

<style scoped>
.hd-annotation {
  position: absolute;
  display: inline-flex;
  align-items: center;
  gap: 0.4em;
  pointer-events: none;
  white-space: nowrap;
  /* no `color: inherit` here — its scoped [data-v] specificity would beat a
     `text-rose-500` utility passed via class and silently ink the accent. */
}
.hd-annotation__mark {
  transform-origin: center;
}
.hd-annotation__label {
  font-family: var(--hd-annotation-font, ui-sans-serif, system-ui, sans-serif);
  font-size: 0.8rem;
  font-weight: 500;
  line-height: 1.1;
}
</style>
