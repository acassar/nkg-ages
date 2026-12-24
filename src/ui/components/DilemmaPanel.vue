<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useGameStore } from '../stores/game'

const game = useGameStore()
// Caché sous le bilan d'ère et après la défaite ; l'objectif du Paléolithique une fois atteint
// (`outcome` reste « victory »), les questions continuent.
const dilemma = computed(() =>
  game.view?.outcome?.type === 'defeat' || game.view?.report ? null : (game.view?.dilemma ?? null),
)

/** Replié pour regarder la carte : une nouvelle question se rouvre. */
const folded = ref(false)
watch(
  () => dilemma.value?.id,
  () => (folded.value = false),
)
</script>

<template>
  <section
    v-if="dilemma"
    class="dilemma parchment"
    role="dialog"
    :aria-label="dilemma.title"
    data-testid="dilemma"
  >
    <button
      class="head"
      :aria-expanded="!folded"
      data-testid="dilemma-toggle"
      @click="folded = !folded"
    >
      <span class="title">{{ dilemma.title }}</span>
      <span v-if="dilemma.rank" class="rank">rang {{ dilemma.rank }}</span>
      <span class="fold" aria-hidden="true">{{ folded ? '▸' : '▾' }}</span>
    </button>
    <template v-if="!folded">
      <p class="story">{{ dilemma.story }}</p>
      <div class="choices">
        <button
          v-for="c in dilemma.choices"
          :key="c.id"
          class="ink-button choice"
          :disabled="c.blocked !== null"
          :data-testid="`choice-${c.id}`"
          @click="game.choose(c.id)"
        >
          <b>{{ c.label }}</b>
          <span v-for="e in c.effects" :key="e">{{ e }}</span>
          <em v-if="c.blocked">{{ c.blocked }}</em>
        </button>
      </div>
      <p class="later">
        Sans réponse dans {{ dilemma.monthsLeft }} mois : {{ dilemma.fallback.toLowerCase() }}.
      </p>
    </template>
  </section>
</template>

<style scoped>
.dilemma {
  position: absolute;
  bottom: var(--bas, 112px);
  left: 50%;
  transform: translateX(-50%);
  width: min(460px, calc(100% - 32px));
  padding: 10px 16px 12px;
  border-radius: 4px;
  border-width: 2px;
  z-index: 2;
}
.head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
  text-align: left;
}
.title {
  font-family: var(--serif);
  font-size: 22px;
}
.rank {
  font-size: 13px;
  color: var(--ink-soft);
}
.fold {
  margin-left: auto;
  color: var(--ink-soft);
}
.story {
  margin: 4px 0 10px;
}
.choices {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.choice {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  gap: 2px;
  padding: 8px;
  text-align: center;
  font-size: 13px;
}
.choice b {
  font-size: 15px;
  margin-bottom: 4px;
}
.choice em {
  color: var(--ink-red);
}
.later {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--ink-soft);
}
</style>
