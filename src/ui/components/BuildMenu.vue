<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import type { BuildingsView } from '@/views/types'
import { useGameStore } from '../stores/game'

/** Le menu « Bâtir » d'un village : quelques places, quatre bâtiments au choix. */
defineProps<{ campId: number; buildings: BuildingsView }>()
const game = useGameStore()
const open = ref(false)

/** Un clic ailleurs (la carte, un autre bouton) referme le menu. */
const root = ref<HTMLElement | null>(null)
const closeOutside = (event: Event) => {
  if (!root.value?.contains(event.target as Node)) open.value = false
}
watch(open, (on) => {
  if (on) document.addEventListener('pointerdown', closeOutside, true)
  else document.removeEventListener('pointerdown', closeOutside, true)
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', closeOutside, true))
</script>

<template>
  <span ref="root" class="usage" @keydown.esc="open = false">
    <button
      class="ink-button"
      :class="{ on: open }"
      :aria-expanded="open"
      data-testid="open-build"
      title="Bâtir : grenier, atelier, palissade ou sanctuaire"
      @click="open = !open"
    >
      Bâtir {{ buildings.used }}/{{ buildings.places }} ▾
    </button>
    <div v-if="open" class="menu parchment" data-testid="build-menu">
      <button
        v-for="b in buildings.options"
        :key="b.id"
        class="ink-button choice"
        :class="{ on: b.built }"
        :disabled="b.built || b.blocked !== null"
        :data-testid="`build-${b.id}`"
        @click="game.construct(campId, b.id)"
      >
        <b>{{ b.built ? '✓ ' : '' }}{{ b.name }}</b>
        <span>{{ b.description }}</span>
        <span v-if="!b.built">{{ b.cost }}{{ b.blocked ? ` · ${b.blocked}` : '' }}</span>
      </button>
      <p class="note">
        Un village a 2 places, une cité 3 : ce qu’on bâtit reste. Les ouvrages n’en prennent pas.
      </p>
    </div>
  </span>
</template>

<style scoped>
.usage {
  position: relative;
}
.usage > .ink-button {
  font-size: 13px;
  padding: 1px 8px;
}
.menu {
  position: absolute;
  bottom: calc(100% + 10px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 5;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 280px;
  padding: 8px;
  border-radius: 4px;
  white-space: normal;
}
.choice {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
  font-size: 12px;
  line-height: 1.3;
}
.menu .choice b {
  font-family: var(--serif);
  font-size: 15px;
  font-weight: normal;
}
.menu .choice.on b {
  color: inherit;
}
.choice:disabled {
  opacity: 0.55;
  cursor: default;
}
.note {
  margin: 0;
  font-size: 12px;
  color: var(--ink-soft);
}
</style>
