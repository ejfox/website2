<!--
  @file case-study/morning-radio.vue
  @description /case-study/morning-radio: showcase for the Morning Radio project.
    All content lives in components/case-study/MorningRadioShowcase.vue and
    data/morning-radio.ts.
-->
<script setup lang="ts">
usePageSeo({
  title: 'Morning Radio · EJ Fox',
  description:
    'An AI-written, AI-voiced morning show for the Hudson Valley. 176 episodes, nine voices, about thirty cents each, and what it taught me about systems that fail quietly.',
})
</script>

<template>
  <div data-page-main class="container-main pt-8">
    <CaseStudyMorningRadioShowcase />
  </div>
</template>
