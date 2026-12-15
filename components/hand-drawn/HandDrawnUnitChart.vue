<!--
  @file HandDrawnUnitChart.vue
  @description Isotype unit chart built from notebook stipple dots
    (stipple-1..12 via HandDrawn). One dot per unit, ten per row.
-->
<script setup>
import { computed } from 'vue'
import { stippleMark } from '~/utils/handDrawn'

const props = defineProps({
  value: { type: Number, required: true }, // how many dots are "on"
  total: { type: Number, default: 100 }, // dots in the grid
  size: { type: String, default: '0.75rem' }, // dot height
  gap: { type: String, default: '0.5rem' },
})

const cells = computed(() =>
  // max(): if value overshoots total, grow the grid instead of hiding dots.
  Array.from({ length: Math.max(props.total, props.value) }, (_, idx) => {
    const i = idx + 1
    const dot = stippleMark(i)
    return {
      name: dot.name,
      style: {
        transform: `rotate(${dot.rot}deg) scale(${dot.scale})`,
      },
    }
  })
)
</script>

<template>
  <div
    class="grid grid-cols-10 w-fit place-items-center"
    :style="{ gap }"
    role="img"
    :aria-label="`${value} of ${total}`"
  >
    <HandDrawn
      v-for="(cell, i) in cells"
      :key="i"
      :name="cell.name"
      :size="size"
      :class="{ 'text-rose-500': i < value, 'opacity-[0.16]': i >= value }"
      :style="cell.style"
    />
  </div>
</template>
