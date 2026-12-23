<script setup lang="ts">
/** Un emblème de peuple : son tracé SVG, à la couleur du texte qui l'entoure. */
defineProps<{ path: string }>()
</script>

<template>
  <svg class="emblem" viewBox="0 0 24 24" aria-hidden="true">
    <path :d="path" fill="currentColor" />
  </svg>
</template>

<style scoped>
.emblem {
  width: 1.1em;
  height: 1.1em;
  flex-shrink: 0;
}
</style>
