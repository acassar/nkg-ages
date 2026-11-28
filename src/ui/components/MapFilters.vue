<script setup lang="ts">
import { computed } from 'vue'
import { filterMax, MAP_FILTERS } from '../mapFilter'
import { useGameStore } from '../stores/game'

const game = useGameStore()
const amount = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })

/** Haut de la légende, en rations, pour le filtre choisi. */
const max = computed(() =>
  game.world && game.mapFilter !== 'aucun'
    ? amount.format(filterMax(game.world, game.mapFilter))
    : null,
)
const unit = computed(() => (game.mapFilter === 'champs' ? 'par mois de moisson' : 'par mois'))
</script>

<template>
  <div class="filters parchment" data-testid="map-filters">
    <div class="buttons" role="radiogroup" aria-label="Filtre de carte (touche R)">
      <button
        v-for="f in MAP_FILTERS"
        :key="f.id"
        type="button"
        role="radio"
        :aria-checked="game.mapFilter === f.id"
        :class="{ active: game.mapFilter === f.id }"
        :title="f.title"
        :data-testid="`filter-${f.id}`"
        @click="game.setMapFilter(f.id)"
      >
        {{ f.label }}
      </button>
    </div>
    <div v-if="max" class="legend" data-testid="filter-legend">
      <span>0</span>
      <span class="ramp" />
      <span>{{ max }} rations {{ unit }}, par cellule</span>
    </div>
  </div>
</template>

<style scoped>
.filters {
  position: absolute;
  left: 50%;
  /* Au-dessus de la barre de la bande choisie, qui occupe le bas à droite. */
  bottom: 100px;
  transform: translateX(-50%);
  padding: 4px 6px;
  border-radius: 4px;
  font-size: 13px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.buttons {
  display: flex;
  gap: 2px;
}
button {
  border: 1px solid transparent;
  background: none;
  font: inherit;
  padding: 2px 8px;
  border-radius: 3px;
  cursor: pointer;
  color: var(--ink-soft);
}
button.active {
  border-color: var(--ink-soft);
  color: inherit;
  font-weight: bold;
}
.legend {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--ink-soft);
  white-space: nowrap;
}
/* Mêmes teintes que le lavis du shader : papier pâle, ocre, vert, vert profond. */
.ramp {
  width: 110px;
  height: 8px;
  border-radius: 2px;
  background: linear-gradient(90deg, #f5ebcc, #d9c759 33%, #6b9e40 62%, #1a5c33);
}
</style>
