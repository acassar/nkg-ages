<script setup lang="ts">
import { ref } from 'vue'
import {
  EMBLEMS,
  GAME_SETUP,
  IDENTITY_RULES,
  PEOPLE_COLORS,
  PEOPLE_NAME_IDEAS,
  WORLD_SIZES,
  type Emblem,
  type PeopleColor,
  type WorldSize,
} from '@/client'
import { useGameStore } from '../stores/game'
import EmblemIcon from './EmblemIcon.vue'

const game = useGameStore()
const seed = ref(randomSeed())
const randomStart = ref(true)
const size = ref<WorldSize>(GAME_SETUP.defaultSize)
const peoples = ref<number>(GAME_SETUP.defaultPeoples)
const rareEvents = ref(true)
const secrets = ref(true)
const spectator = ref(false)
const peopleName = ref(randomName())
const color = ref<PeopleColor>('vermillon')
const emblem = ref<Emblem>('soleil')
const colors = Object.entries(PEOPLE_COLORS) as [PeopleColor, (typeof PEOPLE_COLORS)[PeopleColor]][]
const emblems = Object.entries(EMBLEMS) as [Emblem, (typeof EMBLEMS)[Emblem]][]
const peaceful = ref(false)
const sizes = Object.entries(WORLD_SIZES) as [WorldSize, (typeof WORLD_SIZES)[WorldSize]][]
const peopleChoices = Array.from(
  { length: GAME_SETUP.maxPeoples - GAME_SETUP.minPeoples + 1 },
  (_, i) => GAME_SETUP.minPeoples + i,
)

function randomSeed(): string {
  return Math.random().toString(36).slice(2, 8)
}

/** Une idée de nom, différente de celle qui est là. */
function randomName(current = ''): string {
  const others = PEOPLE_NAME_IDEAS.filter((n) => n !== current)
  return others[Math.floor(Math.random() * others.length)]!
}

function start() {
  const { width, height } = WORLD_SIZES[size.value]
  void game.newGame({
    seed: seed.value.trim() || randomSeed(),
    randomStart: randomStart.value,
    width,
    height,
    peoples: Number(peoples.value),
    rareEvents: rareEvents.value,
    secrets: secrets.value,
    spectator: spectator.value,
    identity: { name: peopleName.value, color: color.value, emblem: emblem.value },
    peaceful: peaceful.value,
  })
}
</script>

<template>
  <main class="start">
    <form class="card parchment" @submit.prevent="start">
      <h1>nkg-ages</h1>
      <p class="tagline">De la première tribu aux âges à venir.</p>
      <fieldset class="identity">
        <legend>Votre peuple</legend>
        <span class="seed-row">
          <input
            v-model="peopleName"
            name="peopleName"
            aria-label="Nom de votre peuple"
            :maxlength="IDENTITY_RULES.maxName"
            autocomplete="off"
          />
          <button type="button" class="ink-button" @click="peopleName = randomName(peopleName)">
            Autre
          </button>
        </span>
        <span class="choices" role="radiogroup" aria-label="Couleur">
          <label v-for="[id, c] in colors" :key="id" class="swatch" :title="c.name">
            <input v-model="color" type="radio" name="color" :value="id" :aria-label="c.name" />
            <span :style="{ background: c.hex }"></span>
          </label>
        </span>
        <span class="choices" role="radiogroup" aria-label="Emblème">
          <label
            v-for="[id, e] in emblems"
            :key="id"
            class="crest"
            :title="e.name"
            :style="{ color: PEOPLE_COLORS[color].hex }"
          >
            <input v-model="emblem" type="radio" name="emblem" :value="id" :aria-label="e.name" />
            <span><EmblemIcon :path="e.path" /></span>
          </label>
        </span>
      </fieldset>
      <label class="field">
        <span>Graine du monde</span>
        <span class="seed-row">
          <input v-model="seed" name="seed" maxlength="32" autocomplete="off" />
          <button type="button" class="ink-button" @click="seed = randomSeed()">Autre</button>
        </span>
      </label>
      <label class="check">
        <input v-model="randomStart" type="checkbox" name="randomStart" />
        <span>Placement aléatoire dans le monde</span>
      </label>
      <div class="options">
        <label class="field">
          <span>Taille du monde</span>
          <select v-model="size" name="size">
            <option v-for="[id, s] in sizes" :key="id" :value="id">
              {{ s.name }} ({{ s.width }} × {{ s.height }})
            </option>
          </select>
        </label>
        <label class="field">
          <span>Peuples voisins</span>
          <select v-model.number="peoples" name="peoples">
            <option v-for="n in peopleChoices" :key="n" :value="n">
              {{ n === 0 ? 'Aucun' : n }}
            </option>
          </select>
        </label>
      </div>
      <label class="check">
        <input v-model="rareEvents" type="checkbox" name="rareEvents" />
        <span>Événements rares (abondance, tempêtes, filons…)</span>
      </label>
      <label class="check">
        <input v-model="peaceful" type="checkbox" name="peaceful" />
        <span>Mode paisible (les voisins ne lancent jamais de raid)</span>
      </label>
      <label class="check">
        <input v-model="secrets" type="checkbox" name="secrets" />
        <span>Savoirs secrets (révélés par ce que fait la tribu)</span>
      </label>
      <label class="check">
        <input v-model="spectator" type="checkbox" name="spectator" />
        <span>Mode spectateur (une partie jouée seulement par des IA, toute la carte en vue)</span>
      </label>
      <button type="submit" class="ink-button primary" :disabled="game.loading">
        {{ game.loading ? 'Le monde se dessine…' : 'Nouvelle partie' }}
      </button>
      <button
        v-if="game.savedGame"
        type="button"
        class="ink-button resume"
        data-testid="resume"
        :disabled="game.loading"
        @click="game.resume()"
      >
        Reprendre la partie « {{ game.savedGame.seed }} » · {{ game.savedGame.dateLabel }}
      </button>
      <p v-if="game.error" class="error" role="alert">{{ game.error }}</p>
    </form>
  </main>
</template>

<style scoped>
.start {
  height: 100%;
  overflow: auto;
  display: grid;
  place-items: safe center;
  padding: 16px;
}
.card {
  width: min(420px, 100%);
  padding: 20px 32px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
h1 {
  margin: 0;
  font-family: var(--serif);
  font-size: 42px;
  font-weight: 400;
  letter-spacing: 0.02em;
}
.tagline {
  margin: -10px 0 4px;
  color: var(--ink-soft);
  font-style: italic;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.seed-row {
  display: flex;
  gap: 8px;
}
.options {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
select {
  background: rgba(255, 252, 240, 0.6);
  border: 1px solid var(--ink-soft);
  border-radius: 3px;
  padding: 6px 8px;
  font: inherit;
  color: var(--ink);
}
.identity {
  border: 1px solid var(--ink-soft);
  border-radius: 3px;
  margin: 0;
  padding: 6px 10px 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.choices {
  display: flex;
  gap: 8px;
}
.choices label {
  position: relative;
  cursor: pointer;
}
.choices input {
  position: absolute;
  inset: 0;
  opacity: 0;
  margin: 0;
  cursor: pointer;
}
.swatch span,
.crest span {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 2px solid transparent;
}
.crest span {
  font-size: 18px;
}
.choices input:checked + span {
  border-color: var(--ink);
  box-shadow: 0 0 0 2px rgba(255, 252, 240, 0.9) inset;
}
.choices input:focus-visible + span {
  outline: 2px dashed var(--ink);
  outline-offset: 2px;
}
input[name='peopleName'],
input[name='seed'] {
  flex: 1;
  min-width: 0;
  background: rgba(255, 252, 240, 0.6);
  border: 1px solid var(--ink-soft);
  border-radius: 3px;
  padding: 6px 8px;
  font: inherit;
  color: var(--ink);
}
.check {
  display: flex;
  gap: 8px;
  align-items: center;
}
.resume {
  overflow-wrap: anywhere;
}
.error {
  color: var(--ink-red);
  margin: 0;
}
</style>
