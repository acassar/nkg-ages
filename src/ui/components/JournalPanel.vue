<script setup lang="ts">
import { computed, ref } from 'vue'
import type { JournalCategory, JournalEntryView } from '@/views/types'
import { AUTO_PAUSE, type AutoPauseId } from '../autoPause'
import { chaptersOf } from '../chronicle'
import { useGameStore } from '../stores/game'

/** Le journal de la partie (touche J) : ce qui s'est passé, quand, et où d'un clic. */
const game = useGameStore()

const FILTERS: readonly { id: JournalCategory | 'tout'; label: string }[] = [
  { id: 'tout', label: 'Tout' },
  { id: 'danger', label: 'Dangers' },
  { id: 'savoir', label: 'Savoirs' },
  { id: 'tribu', label: 'Tribu' },
  { id: 'monde', label: 'Monde' },
]
const filter = ref<JournalCategory | 'tout'>('tout')
/** Du plus récent au plus ancien. */
const entries = computed(() =>
  game.journal.filter((e) => filter.value === 'tout' || e.category === filter.value).reverse(),
)

const chapters = computed(() => (game.view ? chaptersOf(game.view.origin, game.chronicle) : []))

const TABS = [
  { id: 'journal', label: 'Journal' },
  { id: 'chronique', label: 'Chronique' },
] as const

function show(entry: JournalEntryView) {
  if (entry.target) game.focusOn(entry.target.x, entry.target.y)
}

function toggle(id: AutoPauseId, on: boolean) {
  game.setAutoPause({ ...game.autoPause, [id]: on })
}
</script>

<template>
  <section
    v-if="game.view && game.journalOpen"
    class="journal parchment"
    data-testid="journal"
    aria-label="Journal"
    @wheel.stop
  >
    <header>
      <div class="tabs" role="tablist">
        <button
          v-for="t in TABS"
          :key="t.id"
          type="button"
          role="tab"
          class="title"
          :aria-selected="game.journalTab === t.id"
          :class="{ active: game.journalTab === t.id }"
          :data-testid="`journal-tab-${t.id}`"
          @click="game.journalTab = t.id"
        >
          {{ t.label }}
        </button>
      </div>
      <button class="close" aria-label="Fermer le journal" @click="game.toggleJournal(false)">
        ×
      </button>
    </header>
    <div v-if="game.journalTab === 'chronique'" class="story" data-testid="chronicle">
      <p class="intro">L’histoire du {{ game.view.identity.name }}</p>
      <section v-for="(c, i) in chapters" :key="i">
        <h3>{{ c.name }}</h3>
        <p v-for="l in c.lines" :key="l.id" :class="{ major: l.major }">
          <span class="date">Vers {{ l.year }}</span>
          {{ l.text }}
        </p>
      </section>
    </div>
    <template v-else>
      <div class="filters" role="radiogroup" aria-label="Filtrer le journal">
        <button
          v-for="f in FILTERS"
          :key="f.id"
          type="button"
          role="radio"
          :aria-checked="filter === f.id"
          :class="{ active: filter === f.id }"
          :data-testid="`journal-filter-${f.id}`"
          @click="filter = f.id"
        >
          {{ f.label }}
        </button>
      </div>
      <ul>
        <li v-if="entries.length === 0" class="empty">Rien pour l’instant.</li>
        <li v-for="e in entries" :key="e.id" :class="e.category" data-testid="journal-entry">
          <component
            :is="e.target ? 'button' : 'div'"
            class="entry"
            :class="{ link: e.target }"
            :title="e.target ? 'Montrer sur la carte' : undefined"
            @click="show(e)"
          >
            <span class="date">{{ e.date }}<template v-if="e.target"> · voir</template></span>
            <span>{{ e.text }}</span>
          </component>
        </li>
      </ul>
      <fieldset class="pause">
        <legend>Mettre en pause pour</legend>
        <label v-for="a in AUTO_PAUSE" :key="a.id">
          <input
            type="checkbox"
            :checked="game.autoPause[a.id]"
            :data-testid="`autopause-${a.id}`"
            @change="toggle(a.id, ($event.target as HTMLInputElement).checked)"
          />
          {{ a.label }}
        </label>
      </fieldset>
    </template>
  </section>
</template>

<style scoped>
.journal {
  position: absolute;
  top: var(--sous-barre, 84px);
  right: 12px;
  bottom: var(--bas, 56px);
  z-index: 2;
  width: 320px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 4px;
  font-size: 13px;
  box-shadow: 0 4px 18px rgb(58 44 30 / 30%);
}
header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
}
.tabs {
  display: flex;
  gap: 10px;
}
.title {
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  padding: 0;
  font-family: var(--serif);
  font-size: 17px;
  color: var(--ink-soft);
  cursor: pointer;
}
.title.active {
  border-color: var(--ink);
  color: inherit;
}
.story {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  font-family: var(--serif);
  font-size: 14px;
  line-height: 1.4;
}
.story h3 {
  margin: 10px 0 4px;
  font-weight: normal;
  font-size: 18px;
  text-align: center;
  border-bottom: 1px solid var(--ink-soft);
}
.story p {
  margin: 0 0 6px;
}
.story .major {
  font-size: 15px;
}
.story .date {
  display: block;
  font-size: 11px;
  color: var(--ink-soft);
}
.intro {
  font-style: italic;
  text-align: center;
}
.close,
.filters button,
.entry {
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
}
.close {
  font-size: 18px;
  cursor: pointer;
}
.filters {
  display: flex;
  gap: 2px;
}
.filters button {
  border: 1px solid transparent;
  border-radius: 3px;
  padding: 1px 7px;
  cursor: pointer;
  color: var(--ink-soft);
}
.filters button.active {
  border-color: var(--ink-soft);
  color: inherit;
  font-weight: bold;
}
ul {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
li {
  border-left: 3px solid var(--ink-soft);
  padding-left: 8px;
  line-height: 1.3;
}
li.danger {
  border-color: var(--ink-red);
}
li.savoir {
  border-color: #2f6fae;
}
li.monde {
  border-color: #b8862a;
}
.entry {
  display: block;
  width: 100%;
  padding: 0;
  text-align: left;
}
.entry span {
  display: block;
}
.date {
  font-size: 11px;
  color: var(--ink-soft);
}
.entry.link {
  cursor: pointer;
}
.entry.link:hover {
  text-decoration: underline;
}
.empty {
  border: 0;
  color: var(--ink-soft);
}
.pause {
  border: 0;
  border-top: 1px solid var(--ink-soft);
  margin: 0;
  padding: 4px 0 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px 8px;
}
.pause legend {
  color: var(--ink-soft);
  padding: 0 4px 0 0;
}
.pause label {
  display: flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}
</style>
