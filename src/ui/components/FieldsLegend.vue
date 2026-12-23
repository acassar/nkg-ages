<script setup lang="ts">
import { computed } from 'vue'
import { useGameStore } from '../stores/game'
import { cropsMax } from '../yields'

/** Légende du lavis des moissons, montré quand on cherche où s'installer. */
const game = useGameStore()
const amount = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })
const max = computed(() =>
  game.world && game.mapWash === 'champs' ? amount.format(cropsMax(game.world)) : null,
)
</script>

<template>
  <div v-if="max" class="fields parchment" data-testid="fields-legend">
    <span>Où cultiver</span>
    <span>0</span>
    <span class="ramp" />
    <span>{{ max }} rations par mois de moisson, par cellule</span>
  </div>
</template>

<style scoped>
.fields {
  position: absolute;
  left: 50%;
  /* Au-dessus de la barre de la bande choisie, qui occupe le bas à droite. */
  bottom: 100px;
  transform: translateX(-50%);
  padding: 4px 8px;
  border-radius: 4px;
  font-size: 13px;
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
