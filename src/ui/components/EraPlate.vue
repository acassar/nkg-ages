<script setup lang="ts">
import { computed } from 'vue'
import { highlights } from '../chronicle'
import { useGameStore } from '../stores/game'

/** La planche du passage d'ère : une gravure, ce qu'on laisse, ce qui s'ouvre. */
const game = useGameStore()
/** Le bilan d'un objectif passe d'abord. */
const passage = computed(() =>
  game.view?.report || (game.view?.outcome && !game.view.outcome.closed) ? null : game.passage,
)
const remembered = computed(() =>
  passage.value ? highlights(game.chronicle, 4, passage.value.previous) : [],
)
/** La voie prise, lue sur la vue à jour (la planche, elle, est figée). */
const chosen = computed(() => game.view?.passage?.chosen ?? null)
const gap = computed(() => {
  const years = passage.value?.historyGap ?? 0
  if (years === 0) return null
  const count = Math.abs(years).toLocaleString('fr-FR')
  return `${count} ans ${years > 0 ? 'd’avance' : 'de retard'} sur l’histoire`
})

/** Gravures au trait, dans un cadre de 240 sur 100. */
const DRAWINGS = {
  // Une maison, des épis et le soleil.
  neolithique:
    'M10 85H230M30 85V55L55 35L80 55V85M48 85V66H62V85M90 85V62L108 47L126 62V85M140 85V60M140 66l-7-7M140 66l7-7M140 74l-7-7M140 74l7-7M165 85V55M165 61l-7-7M165 61l7-7M165 69l-7-7M165 69l7-7M190 85V60M190 66l-7-7M190 66l7-7M190 74l-7-7M190 74l7-7M215 85V55M215 61l-7-7M215 61l7-7M215 69l-7-7M215 69l7-7M196 22a10 10 0 1 0 .1 0',
  // Un four qui fume, une enclume et des lingots.
  metaux:
    'M10 85H230M35 85L45 45H75L85 85M52 85V70a8 8 0 0 1 16 0V85M58 36c-8-8 8-10 0-20M68 38c-6-8 8-10 2-20M105 55H150L140 65H134L138 85H112L118 65H112ZM125 55l18-24M137 25l14 11M170 85l6-12h22l6 12M200 85l6-12h22l4 12M185 73l6-12h22l6 12',
  // Un temple à colonnes sur ses marches.
  antiquite:
    'M10 90H230M35 90V83H205V90M45 83V77H195V83M60 77V40M70 77V40M92 77V40M102 77V40M138 77V40M148 77V40M170 77V40M180 77V40M50 40H190V32H50ZM50 32L120 10L190 32',
} as const
</script>

<template>
  <div v-if="passage" class="backdrop">
    <section
      class="plate parchment"
      role="dialog"
      aria-modal="true"
      :aria-label="`Nouvelle ère : ${passage.name}`"
      data-testid="era-plate"
    >
      <p class="soft">Vers {{ passage.dateLabel }}, une ère nouvelle</p>
      <h2>{{ passage.name }}</h2>
      <p class="soft">{{ passage.sub }}</p>
      <svg viewBox="0 0 240 100" aria-hidden="true">
        <path :d="DRAWINGS[passage.era]" />
      </svg>
      <p>
        Le {{ game.view?.identity.name }} compte {{ passage.population }} habitants et
        {{ passage.inventions }} savoirs<template v-if="gap">, avec {{ gap }}</template
        >.
      </p>
      <div v-if="remembered.length" class="block">
        <h3>Ce qu’on retiendra : {{ passage.previous }}</h3>
        <ul>
          <li v-for="e in remembered" :key="e.id">{{ e.story!.text }}</li>
        </ul>
      </div>
      <div v-if="passage.opens.length" class="block">
        <h3>Ce qui s’ouvre</h3>
        <p>{{ passage.opens.join(' · ') }}</p>
      </div>
      <div class="block" data-testid="era-orientations">
        <h3>{{ chosen ? 'La voie choisie' : 'Choisissez la voie de votre peuple' }}</h3>
        <div class="ways">
          <button
            v-for="way in passage.choices"
            :key="way.id"
            class="way"
            :class="{ taken: chosen === way.id }"
            :disabled="chosen !== null"
            :aria-pressed="chosen === way.id"
            :data-testid="`orient-${way.id}`"
            @click="game.orient(way.id)"
          >
            <b>{{ way.name }}</b>
            <span>{{ way.gain }}</span>
          </button>
        </div>
      </div>
      <div class="actions">
        <button
          class="ink-button"
          data-testid="era-continue"
          :disabled="!chosen"
          @click="game.closePassage()"
        >
          Continuer
        </button>
        <button
          class="ink-button"
          data-testid="era-chronicle"
          :disabled="!chosen"
          @click="game.closePassage(true)"
        >
          Lire la chronique
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.backdrop {
  position: absolute;
  inset: 0;
  z-index: 3;
  display: grid;
  place-items: center;
  background: rgba(40, 30, 20, 0.45);
  padding: 16px;
}
.plate {
  box-sizing: border-box;
  width: min(480px, 100%);
  max-height: 100%;
  overflow-y: auto;
  padding: 16px 24px 18px;
  border-radius: 4px;
  text-align: center;
  outline: 1px solid var(--ink-soft);
  outline-offset: -7px;
}
p {
  margin: 4px 0;
}
.soft {
  color: var(--ink-soft);
  font-style: italic;
}
h2 {
  margin: 0;
  font-family: var(--serif);
  font-weight: normal;
  font-size: 34px;
}
h3 {
  margin: 0 0 2px;
  font-family: var(--serif);
  font-weight: normal;
  font-size: 17px;
}
svg {
  width: 100%;
  max-width: 340px;
  margin: 4px 0;
  fill: none;
  stroke: var(--ink);
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.block {
  margin-top: 10px;
  text-align: left;
}
ul {
  margin: 0;
  padding-left: 18px;
}
.ways {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-top: 4px;
}
.way {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 6px;
  border: 1px solid var(--ink-soft);
  border-radius: 3px;
  background: transparent;
  color: var(--ink);
  font: inherit;
  cursor: pointer;
}
.way:hover:enabled,
.way:focus-visible {
  background: rgba(90, 60, 30, 0.1);
}
.way:disabled {
  cursor: default;
  opacity: 0.45;
}
.way.taken {
  opacity: 1;
  border: 2px solid var(--ink);
  background: rgba(90, 60, 30, 0.14);
}
.way b {
  font-family: var(--serif);
  font-weight: normal;
  font-size: 16px;
}
.way span {
  font-size: 13px;
  color: var(--ink-soft);
}
@media (max-width: 480px) {
  .ways {
    grid-template-columns: 1fr;
  }
}
.actions .ink-button:disabled {
  opacity: 0.4;
  cursor: default;
}
.actions {
  display: flex;
  gap: 10px;
  justify-content: center;
  margin-top: 14px;
}
</style>
