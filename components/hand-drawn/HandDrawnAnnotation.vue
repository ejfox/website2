<!-- Center a mark and optional label on a chart coordinate. -->
<script setup>
defineProps({
  x: { type: String, required: true },
  y: { type: String, required: true },
  name: { type: String, required: true },
  size: { type: String, default: '' },
  scale: { type: Number, default: 1 },
  label: { type: String, default: '' },
  labelSide: { type: String, default: 'right' },
  draw: Boolean,
})
</script>

<template>
  <div
    class="hd-annotation absolute inline-flex items-center pointer-events-none whitespace-nowrap"
    :class="{ 'flex-row-reverse': labelSide === 'left' }"
    :style="{ left: x, top: y }"
  >
    <HandDrawn :name="name" :size="size" :scale="scale" :draw="draw" />
    <span v-if="label" class="text-2xs font-medium leading-tight">{{
      label
    }}</span>
  </div>
</template>

<style scoped>
.hd-annotation {
  transform: translate(-50%, -50%);
  gap: 0.4em;
  font-family: ui-sans-serif, system-ui, sans-serif;
}
</style>
