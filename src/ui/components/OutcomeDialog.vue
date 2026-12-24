<script setup lang="ts">
import { computed } from 'vue'
import { keyMoments } from '../chronicle'
import { useGameStore } from '../stores/game'
import type { AnnalView } from '@/views/types'

const game = useGameStore()
/**
 * La fin de partie : la défaite reste à l'écran, la victoire se ferme pour continuer. Elle passe
 * avant le bilan d'une ère (voir `report`).
 */
const ending = computed(() => {
  const outcome = game.view?.outcome
  return outcome && !outcome.closed ? outcome : null
})
const report = computed(() => (ending.value ? null : (game.view?.report ?? null)))
/** Les moments qui ont fait l'histoire du peuple. */
const moments = computed(() => keyMoments(game.chronicle, 6))

const CURVES = [
  { label: 'Habitants', of: 'population' },
  { label: 'Territoire', of: 'territory' },
  { label: 'Savoirs', of: 'inventions' },
] as const satisfies readonly { label: string; of: keyof AnnalView }[]
/** Courbes au fil des ans, dans un cadre de 100 sur 40. */
const curves = computed(() => {
  const annals = ending.value?.annals ?? []
  if (annals.length < 2) return []
  const first = annals[0]!.year
  const span = annals.at(-1)!.year - first
  return CURVES.map(({ label, of }) => {
    const top = Math.max(1, ...annals.map((a) => a[of]))
    const points = annals
      .map((a) => {
        const x = (100 * (a.year - first)) / span
        return `${x.toFixed(1)},${(39 - (38 * a[of]) / top).toFixed(1)}`
      })
      .join(' ')
    return { label, points, end: annals.at(-1)![of], top }
  })
})
</script>

<template>
  <div v-if="ending" class="backdrop">
    <section
      class="dialog ending parchment"
      role="dialog"
      aria-modal="true"
      :aria-label="ending.type === 'victory' ? 'Victoire' : 'Défaite'"
      data-testid="outcome"
    >
      <p class="soft">
        {{ ending.type === 'victory' ? 'Victoire, vers' : 'Vers' }} {{ ending.dateLabel }}
      </p>
      <h2>{{ ending.title }}</h2>
      <p>{{ ending.text }}</p>
      <img
        v-if="game.finalMap"
        class="map-image"
        :src="game.finalMap"
        alt="Le pays connu à la fin de la partie"
        data-testid="final-map"
      />
      <div v-if="curves.length" class="curves" data-testid="curves">
        <figure v-for="c in curves" :key="c.label">
          <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
            <polyline :points="c.points" />
          </svg>
          <figcaption :title="`Au plus haut : ${c.top}`">{{ c.label }} : {{ c.end }}</figcaption>
        </figure>
      </div>
      <ul v-if="moments.length" class="remembered" data-testid="remembered">
        <li v-for="e in moments" :key="e.id">Vers {{ e.year }} : {{ e.story!.text }}</li>
      </ul>
      <p class="score">
        Score <b>{{ ending.score }}</b>
      </p>
      <div class="actions">
        <button
          v-if="ending.type === 'victory'"
          class="ink-button"
          data-testid="keep-playing"
          @click="game.closeEnding()"
        >
          Continuer à jouer
        </button>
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
  grid-template-rows: minmax(0, 1fr);
  z-index: 6;
  background: rgba(40, 30, 20, 0.35);
  padding: 16px;
}
.dialog {
  box-sizing: border-box;
  max-width: 420px;
  padding: 18px 22px;
  border-radius: 4px;
  text-align: center;
}
/* L'écran de fin raconte la partie : plus large, et il défile s'il le faut. */
.dialog.ending {
  max-width: 640px;
  max-height: 100%;
  overflow-y: auto;
}
/* Les boutons restent à l'écran quand le récit défile. */
.ending .actions {
  position: sticky;
  bottom: -18px;
  margin: 0 -22px -18px;
  padding: 8px 22px 14px;
  background: var(--paper);
}
.ending .remembered {
  margin: 8px 0;
  font-size: 14px;
}
.ending .score {
  margin: 6px 0;
}
.soft {
  margin: 0;
  color: var(--ink-soft);
}
.map-image {
  display: block;
  max-width: 100%;
  max-height: 30vh;
  margin: 0 auto;
  border: 1px solid var(--ink-soft);
}
.curves {
  display: flex;
  gap: 10px;
  margin-top: 8px;
}
.curves figure {
  flex: 1;
  margin: 0;
}
.curves svg {
  display: block;
  width: 100%;
  height: 48px;
  border-bottom: 1px solid var(--ink-soft);
}
.curves polyline {
  fill: none;
  stroke: var(--ink);
  stroke-width: 1.5;
  vector-effect: non-scaling-stroke;
}
.curves figcaption {
  font-size: 13px;
  color: var(--ink-soft);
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
