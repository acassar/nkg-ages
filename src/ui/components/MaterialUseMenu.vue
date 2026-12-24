<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { UsageView } from '@/views/types'
import { useGameStore } from '../stores/game'

/** Le menu « Usage » de la barre : à quoi passent les matériaux, et la grande fête. */
const props = defineProps<{ usage: UsageView }>()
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
const current = computed(() => props.usage.options.find((o) => o.current)!)
/** En service : la part équipée, pour voir si la réserve suit. */
const equipped = computed(() => {
  if (current.value.id === 'garder') return null
  const metal = props.usage.bronze === null ? '' : `, ${props.usage.bronze} % en bronze`
  return `Équipés au dernier mois : ${props.usage.equipped} % de la tribu${metal}.`
})
</script>

<template>
  <span ref="root" class="usage" @keydown.esc="open = false">
    <button
      class="ink-button"
      :class="{ on: open }"
      :aria-expanded="open"
      data-testid="open-usage"
      title="Usage des matériaux : outils, armes, grande fête"
      @click="open = !open"
    >
      {{ current.id === 'garder' ? 'Usage' : current.name }} ▾
    </button>
    <div v-if="open" class="menu parchment" data-testid="usage-menu">
      <button
        v-for="o in usage.options"
        :key="o.id"
        class="ink-button choice"
        :class="{ on: o.current }"
        :aria-pressed="o.current"
        :data-testid="`use-${o.id}`"
        @click="game.setMaterialUse(o.id)"
      >
        <b>{{ o.name }}</b>
        <span>{{ o.description }}</span>
      </button>
      <p class="note">
        Outils et armes s’usent : {{ usage.monthly }} par mois. Une petite réserve reste toujours de
        côté.
        <template v-if="usage.bronze !== null">
          Le bronze (cuivre et étain) ajoute 8 % aux outils et 30 % aux armes.
        </template>
        <template v-if="equipped"><br />{{ equipped }}</template>
      </p>
      <button
        class="ink-button choice"
        data-testid="feast"
        :disabled="usage.feast.blocked !== null"
        @click="game.feast()"
      >
        <b>Grande fête</b>
        <span>{{ usage.feast.cost }} : {{ usage.feast.gain }}.</span>
        <span v-if="usage.feast.blocked" class="blocked">{{ usage.feast.blocked }}</span>
      </button>
    </div>
  </span>
</template>

<style scoped>
.usage {
  position: relative;
}
.menu {
  position: absolute;
  top: calc(100% + 10px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 5;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 300px;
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
.blocked {
  color: var(--ink-red);
}
.note {
  margin: 0;
  font-size: 12px;
  color: var(--ink-soft);
}
</style>
