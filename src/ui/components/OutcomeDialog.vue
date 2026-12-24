<script setup lang="ts">
import { computed } from 'vue'
import { highlights } from '../chronicle'
import { useGameStore } from '../stores/game'

const game = useGameStore()
/** La défaite reste à l'écran. Les objectifs atteints ont leur bilan (voir `report`). */
const defeat = computed(() => (game.view?.outcome?.type === 'defeat' ? game.view.outcome : null))
const report = computed(() => (defeat.value ? null : (game.view?.report ?? null)))
/** Ce qu'on retiendra d'un peuple disparu. */
const remembered = computed(() => highlights(game.chronicle, 4))
</script>

<template>
  <div v-if="defeat" class="backdrop">
    <section
      class="dialog parchment"
      role="dialog"
      aria-modal="true"
      aria-label="Défaite"
      data-testid="outcome"
    >
      <h2>Défaite</h2>
      <p>
        Vers {{ defeat.dateLabel }}, le dernier membre du {{ game.view?.identity.name }} s'est
        éteint.
      </p>
      <ul v-if="remembered.length" class="remembered" data-testid="remembered">
        <li v-for="e in remembered" :key="e.id">Vers {{ e.year }} : {{ e.story!.text }}</li>
      </ul>
      <p class="score">
        Score <b>{{ defeat.score }}</b>
      </p>
      <div class="actions">
        <button class="ink-button" @click="game.quit()">Menu</button>
      </div>
    </section>
  </div>
  <div v-else-if="report" class="backdrop">
    <section
      class="dialog parchment"
      role="dialog"
      aria-modal="true"
      aria-label="Bilan de l’ère"
      data-testid="report"
    >
      <h2>Objectif {{ report.era }} atteint</h2>
      <p>
        Vers {{ report.dateLabel }}, le {{ game.view?.identity.name }} compte
        {{ report.population }} habitants et {{ report.inventions }} savoirs.
      </p>
      <p v-if="game.view?.goalEra">Prochain objectif : celui {{ game.view.goalEra }}.</p>
      <p class="score">
        Score <b>{{ report.score }}</b>
      </p>
      <div class="actions">
        <button class="ink-button" data-testid="keep-playing" @click="game.closeReport()">
          Continuer
        </button>
        <button class="ink-button" @click="game.quit()">Menu</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.backdrop {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(40, 30, 20, 0.35);
  padding: 16px;
}
.dialog {
  max-width: 420px;
  padding: 18px 22px;
  border-radius: 4px;
  text-align: center;
}
h2 {
  margin: 0 0 8px;
  font-family: var(--serif);
  font-weight: normal;
  font-size: 28px;
}
.remembered {
  text-align: left;
  font-family: var(--serif);
  padding-left: 18px;
}
.score b {
  font-family: var(--serif);
  font-size: 22px;
  font-weight: normal;
}
.actions {
  display: flex;
  gap: 10px;
  justify-content: center;
}
</style>
