<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { PostureView } from '@/views/types'
import { useGameStore } from '../stores/game'

/** Le menu « Posture » de la barre : un choix pour tout le peuple, et le coût de l'étalement. */
const props = defineProps<{ posture: PostureView }>()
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

const current = computed(() => props.posture.options.find((o) => o.current)!)
const stretched = computed(() => props.posture.settlements > props.posture.capacity)
</script>

<template>
  <span ref="root" class="usage" @keydown.esc="open = false">
    <button
      class="ink-button"
      :class="{ on: open, stretched }"
      :aria-expanded="open"
      data-testid="open-posture"
      :title="
        stretched
          ? 'Le peuple est trop étalé : voir ce que cela coûte'
          : 'Posture du peuple : prospérer, apprendre, se défendre'
      "
      @click="open = !open"
    >
      {{ current.id === 'equilibre' ? 'Posture' : current.name }}{{ stretched ? ' !' : '' }} ▾
    </button>
    <div v-if="open" class="menu parchment" data-testid="posture-menu">
      <button
        v-for="o in posture.options"
        :key="o.id"
        class="ink-button choice"
        :class="{ on: o.current }"
        :aria-pressed="o.current"
        :disabled="!o.current && posture.blocked !== null"
        :data-testid="`posture-${o.id}`"
        @click="game.setPosture(o.id)"
      >
        <b>{{ o.name }}</b>
        <span>{{ o.gain }}</span>
      </button>
      <p v-if="posture.blocked" class="note">{{ posture.blocked }}.</p>
      <p class="note" :class="{ warning: stretched }" data-testid="spread">
        Villages et cités : {{ posture.settlements }} pour {{ posture.capacity }} que le peuple
        administre sans peine.
        <template v-if="stretched">
          Étalement : naissances −{{ posture.birthsLost }} %, recherches −{{ posture.researchLost }}
          %.
        </template>
        Les cités et les lois repoussent la limite.
      </p>
    </div>
  </span>
</template>

<style scoped>
.usage {
  position: relative;
}
.stretched {
  border-color: var(--ink-red);
  color: var(--ink-red);
}
.ink-button.on.stretched {
  background: var(--ink-red);
  color: var(--paper);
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
.note.warning {
  color: var(--ink-red);
}
</style>
