<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { cssColor, RARITY_STARS } from '@/render'
import { useGameStore } from '../stores/game'
import { useSoundStore } from '../stores/sound'
import AlertsPanel from './AlertsPanel.vue'
import CampList from './CampList.vue'
import CampSheet from './CampSheet.vue'
import DilemmaPanel from './DilemmaPanel.vue'
import EpidemicPanel from './EpidemicPanel.vue'
import EraPlate from './EraPlate.vue'
import GoalsPanel from './GoalsPanel.vue'
import HintBox from './HintBox.vue'
import InventionsPanel from './InventionsPanel.vue'
import FieldsLegend from './FieldsLegend.vue'
import JournalPanel from './JournalPanel.vue'
import MapView from './MapView.vue'
import OutcomeDialog from './OutcomeDialog.vue'
import PeoplesPanel from './PeoplesPanel.vue'
import RaidPanel from './RaidPanel.vue'
import SelectionBar from './SelectionBar.vue'
import TopBar from './TopBar.vue'
import TreePlate from './TreePlate.vue'

const game = useGameStore()

/**
 * Le bas de l'écran change de hauteur (bande choisie, conseil, retours à la ligne) : ce qui
 * s'y trouve s'empile, et les panneaux s'arrêtent au-dessus, à la variable CSS `--bas`.
 */
const dock = ref<HTMLElement | null>(null)
let observer: ResizeObserver | null = null
watch(dock, (element) => {
  observer?.disconnect()
  if (!element || typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(() => {
    const parent = element.parentElement
    if (!parent) return
    const height = parent.clientHeight - element.offsetTop
    parent.style.setProperty('--bas', `${height + 8}px`)
  })
  observer.observe(element)
})
onBeforeUnmount(() => observer?.disconnect())

// L'onglet passe en arrière-plan (ou se ferme) : on range la partie sans attendre le prochain tour.
function onHidden() {
  if (document.visibilityState === 'hidden') void game.saveNow()
}
onMounted(() => document.addEventListener('visibilitychange', onHidden))
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onHidden))

// Les événements importants se font entendre (le son n'écoute que les vues).
const sound = useSoundStore()
let stopSound: (() => void) | null = null
onMounted(() => {
  sound.restart()
  stopSound = game.onView((view) => sound.hear(view))
})
onBeforeUnmount(() => stopSound?.())

defineProps<{ benchmark?: boolean }>()

const KEYS =
  'Clic : choisir une bande · clic droit : l’y envoyer · glisser ou ZQSD : carte · molette : zoom · Espace : pause · 1 à 5 : vitesse · N : prochain événement · T : savoirs · J : journal · Tab : camp suivant · I : camp en attente'

/** Légende de la rareté : les étoiles que la carte pose au-dessus des gisements. */
const ranks = (['E', 'D', 'C', 'B', 'A', 'S'] as const).map((rank) => ({
  rank,
  stars: '★'.repeat(RARITY_STARS[rank].count),
  color: cssColor(RARITY_STARS[rank].color),
}))
</script>

<template>
  <div class="game">
    <MapView :benchmark="benchmark" />
    <TopBar />
    <InventionsPanel />
    <CampSheet />
    <div class="side">
      <RaidPanel />
      <EpidemicPanel />
      <GoalsPanel />
      <AlertsPanel />
      <CampList />
      <PeoplesPanel />
    </div>
    <DilemmaPanel />
    <JournalPanel />
    <div class="notices" role="status">
      <p v-if="game.error" class="notice refusal parchment" role="alert" data-testid="notice">
        {{ game.error }}
        <button class="close" aria-label="Fermer" @click="game.dismissError()">×</button>
      </p>
      <p v-for="t in game.toasts" :key="t.id" class="notice parchment" data-testid="notice">
        <button class="open" title="Ouvrir le journal (J)" @click="game.toggleJournal(true)">
          {{ t.text }}
        </button>
        <button class="close" aria-label="Fermer" @click="game.dismissToast(t.id)">×</button>
      </p>
    </div>
    <div ref="dock" class="dock" data-testid="dock">
      <FieldsLegend />
      <div class="dock-row">
        <HintBox />
        <SelectionBar />
      </div>
      <p class="help parchment">
        <span class="keys">{{ KEYS }} · </span>
        <span class="keys-short" :title="KEYS">Commandes (survoler) · </span>
        <span class="legend" data-testid="rarity-legend" title="Rareté des gisements, de E à S"
          >rareté
          <span v-for="r in ranks" :key="r.rank" class="rank"
            >{{ r.rank }} <span class="stars" :style="{ color: r.color }">{{ r.stars }}</span></span
          ></span
        >
      </p>
    </div>
    <TreePlate />
    <EraPlate />
    <OutcomeDialog />
  </div>
</template>

<style scoped>
.game {
  position: relative;
  height: 100%;
  overflow: hidden;
}
/* Colonne de droite : objectif, alertes, peuples, empilés sans se chevaucher. */
.side {
  position: absolute;
  top: var(--sous-barre, 84px);
  right: 12px;
  bottom: var(--bas, 110px);
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
  pointer-events: none;
}
.side > * {
  pointer-events: auto;
  flex-shrink: 0;
}
.notices {
  position: absolute;
  top: var(--sous-barre, 72px);
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: max-content;
  max-width: min(640px, calc(100% - 32px));
  pointer-events: none;
}
.notice {
  position: relative;
  margin: 0;
  padding: 6px 32px 6px 14px;
  border-radius: 3px;
  pointer-events: auto;
}
.notice.refusal {
  border-color: var(--ink-red);
  color: var(--ink-red);
}
.open {
  border: 0;
  background: none;
  padding: 0;
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.close {
  position: absolute;
  top: 2px;
  right: 6px;
  border: 0;
  background: none;
  font-size: 18px;
  cursor: pointer;
  color: inherit;
}
/* Le bas de l'écran : légende, puis conseil et bande choisie, puis l'aide. Rien ne se couvre. */
.dock {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  pointer-events: none;
}
.dock :deep(.parchment) {
  pointer-events: auto;
}
.dock-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 6px 8px;
}
.help {
  align-self: flex-start;
  margin: 0;
  padding: 6px 10px;
  font-size: 13px;
  color: var(--ink-soft);
  border-radius: 3px;
}
.keys-short {
  display: none;
}
/* Écran étroit : la liste des commandes passe dans une infobulle, pour laisser voir la carte. */
@media (max-width: 1180px) {
  .keys {
    display: none;
  }
  .keys-short {
    display: inline;
    cursor: help;
  }
}
.legend {
  white-space: nowrap;
}
.rank {
  margin-left: 7px;
  font-weight: bold;
}
.stars {
  -webkit-text-stroke: 0.6px var(--ink);
  font-size: 14px;
}
</style>
