<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CampView } from '@/views/types'
import { useGameStore } from '../stores/game'

/** La liste des campements du joueur : habitants, réserve, état ; un clic y mène. */
const game = useGameStore()

const signed = new Intl.NumberFormat('fr-FR', {
  signDisplay: 'exceptZero',
  maximumFractionDigits: 1,
})

/** Ce qu'il y a à savoir d'un campement, le plus grave d'abord. */
function stateOf(camp: CampView): { text: string; level: 'danger' | 'warning' | 'calm' } {
  if (camp.larder?.starving) return { text: 'famine', level: 'danger' }
  if (game.view?.raids.some((r) => r.targetId === camp.id))
    return { text: 'pillards en vue', level: 'danger' }
  if (camp.idle) return { text: 'attend un ordre', level: 'warning' }
  if ((camp.larder?.balance ?? 0) < 0) return { text: 'réserve en baisse', level: 'warning' }
  if (camp.band?.target) return { text: 'en marche', level: 'calm' }
  return { text: 'va bien', level: 'calm' }
}

const rows = computed(() =>
  (game.view?.camps ?? [])
    .filter((c) => c.mine)
    .sort((a, b) => a.id - b.id)
    .map((camp) => ({ camp, state: stateOf(camp) })),
)
const troubled = computed(() => rows.value.filter((r) => r.state.level !== 'calm').length)

// Déplié ou non : une préférence de ce navigateur.
const KEY = 'nkg-ages.camps-deplies'
function readOpen(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}
const open = ref(readOpen())
watch(open, (value) => {
  try {
    localStorage.setItem(KEY, value ? '1' : '0')
  } catch {
    // Stockage indisponible (navigation privée) : la préférence ne dure que la session.
  }
})

function show(camp: CampView) {
  game.selectCamp(camp.id)
  game.focusOn(camp.x, camp.y)
}
</script>

<template>
  <aside v-if="game.view" class="camps parchment" data-testid="camp-list">
    <button class="head" :aria-expanded="open" data-testid="camp-list-toggle" @click="open = !open">
      <span class="title">Campements</span>
      <span
        class="count"
        :class="{ urgent: troubled > 0 }"
        :title="troubled > 0 ? `${troubled} à voir` : undefined"
        >{{ rows.length }}</span
      >
      <span class="fold" aria-hidden="true">{{ open ? '▾' : '▸' }}</span>
    </button>
    <ul v-if="open">
      <li v-for="{ camp, state } in rows" :key="camp.id">
        <button
          class="row"
          :class="{ on: game.selectedCamp === camp.id }"
          :aria-pressed="game.selectedCamp === camp.id"
          data-testid="camp-row"
          title="Choisir et montrer sur la carte"
          @click="show(camp)"
        >
          <span class="name">{{ camp.name }}</span>
          <span class="members" title="Habitants">{{ camp.members }}</span>
          <span class="food" title="Vivres en réserve et bilan du mois"
            >{{ camp.larder?.food }} / {{ camp.larder?.capacity }} ·
            {{ signed.format(camp.larder?.balance ?? 0) }}</span
          >
          <span class="state" :class="state.level">{{ state.text }}</span>
        </button>
      </li>
    </ul>
  </aside>
</template>

<style scoped>
.camps {
  width: 200px;
  padding: 6px 10px 8px;
  border-radius: 4px;
  font-size: 13px;
}
.head {
  display: flex;
  align-items: baseline;
  gap: 6px;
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
  font-size: 15px;
}
.count {
  min-width: 18px;
  padding: 0 4px;
  border-radius: 8px;
  text-align: center;
  background: var(--ink-soft);
  color: var(--paper);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.count.urgent {
  background: var(--ink-red);
}
.fold {
  margin-left: auto;
  color: var(--ink-soft);
}
ul {
  list-style: none;
  margin: 4px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.row {
  display: grid;
  grid-template-columns: 1fr auto;
  width: 100%;
  padding: 2px 4px;
  border: 1px solid transparent;
  border-radius: 3px;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.row:hover,
.row.on {
  border-color: var(--ink-soft);
}
.name {
  font-family: var(--serif);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.members,
.food,
.state {
  font-variant-numeric: tabular-nums;
  font-size: 12px;
}
.members,
.state {
  text-align: right;
}
.food {
  color: var(--ink-soft);
}
.state.calm {
  color: var(--ink-soft);
}
.state.warning {
  color: #8a621a;
}
.state.danger {
  color: var(--ink-red);
}
</style>
