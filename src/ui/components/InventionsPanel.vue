<script setup lang="ts">
import { computed } from 'vue'
import { useGameStore } from '../stores/game'

/**
 * Résumé des savoirs : la recherche en cours et la file. Le choix se fait sur la planche de
 * l'arbre (touche T), qui remplace l'ancienne liste.
 */
const game = useGameStore()
const current = computed(() => game.view?.inventions.find((i) => i.progress !== null) ?? null)
const queue = computed(() =>
  (game.view?.inventions ?? [])
    .filter((i) => i.queued !== null)
    .sort((a, b) => a.queued! - b.queued!),
)
/** Rien en cours alors qu'on pourrait chercher : le panneau le fait remarquer. */
const stalled = computed(() => game.view?.alerts.some((a) => a.id === 'recherche') ?? false)
const era = computed(() => game.view?.tree.eras.find((e) => e.current) ?? null)
</script>

<template>
  <aside
    v-if="game.view"
    class="inventions parchment"
    :class="{ stalled }"
    data-testid="inventions"
  >
    <div class="head">
      <span class="title">Savoirs</span>
      <span v-if="era" class="era" data-testid="knowledge-era">{{ era.name }}</span>
    </div>
    <div v-if="current" class="current" data-testid="research-current">
      <div class="line">
        <span class="name">{{ current.name }}</span>
        <span class="soft">{{ current.monthsLeft }} mois</span>
      </div>
      <div class="progress" :title="`${current.monthsLeft} mois restants`">
        <span :style="{ width: `${Math.round(current.progress! * 100)}%` }" />
      </div>
    </div>
    <p v-else class="soft idle" :class="{ call: stalled }">Aucune recherche en cours.</p>
    <ol v-if="queue.length" class="queue" data-testid="research-queue">
      <li v-for="inv in queue" :key="inv.kind">
        <span>{{ inv.name }}</span>
        <button
          class="remove"
          :aria-label="`Retirer ${inv.name} de la file`"
          :data-testid="`unqueue-${inv.kind}`"
          @click="game.unqueue(inv.kind)"
        >
          ×
        </button>
      </li>
    </ol>
    <button class="ink-button open" data-testid="open-tree" @click="game.toggleTree(true)">
      Arbre des savoirs <span class="soft">(T)</span>
    </button>
  </aside>
</template>

<style scoped>
.inventions {
  position: absolute;
  top: var(--sous-barre, 84px);
  left: 12px;
  width: 230px;
  padding: 6px 10px 8px;
  border-radius: 4px;
  font-size: 13px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.inventions.stalled {
  animation: call 1.6s ease-in-out infinite;
}
.idle.call {
  color: var(--ink-red);
}
@keyframes call {
  50% {
    box-shadow: 0 0 0 4px rgb(140 47 28 / 55%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .inventions.stalled {
    animation: none;
    box-shadow: 0 0 0 3px rgb(140 47 28 / 55%);
  }
}
.head,
.line {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
}
.title {
  font-family: var(--serif);
  font-size: 16px;
}
.era,
.soft {
  color: var(--ink-soft);
}
.name {
  font-family: var(--serif);
  font-size: 15px;
}
.idle {
  margin: 0;
  font-style: italic;
}
.progress {
  height: 6px;
  margin-top: 2px;
  border: 1px solid var(--ink-soft);
  border-radius: 3px;
  overflow: hidden;
}
.progress span {
  display: block;
  height: 100%;
  background: var(--ink);
}
.queue {
  margin: 0;
  padding-left: 20px;
  color: var(--ink-soft);
}
.queue li {
  display: flex;
  justify-content: space-between;
}
.remove {
  border: 0;
  background: none;
  padding: 0 2px;
  font-size: 15px;
  line-height: 1;
  color: inherit;
  cursor: pointer;
}
.open {
  font-size: 13px;
  padding: 2px 8px;
}
</style>
