<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { SPEED_VALUES } from '@/client'
import { useGameStore } from '../stores/game'
import { useSoundStore } from '../stores/sound'
import EmblemIcon from './EmblemIcon.vue'
import MaterialUseMenu from './MaterialUseMenu.vue'
import PostureMenu from './PostureMenu.vue'

const game = useGameStore()
const sound = useSoundStore()

/**
 * La barre change de hauteur (lignes de la date, retour à la ligne sur un écran étroit) :
 * les panneaux se rangent sous son bas, donné par la variable CSS `--sous-barre`.
 */
const bar = ref<HTMLElement | null>(null)
let observer: ResizeObserver | null = null
watch(bar, (element) => {
  observer?.disconnect()
  if (!element || typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(() => {
    const bottom = element.offsetTop + element.offsetHeight
    element.parentElement?.style.setProperty('--sous-barre', `${bottom + 8}px`)
  })
  observer.observe(element)
})
onBeforeUnmount(() => observer?.disconnect())
/** Dangers inscrits au journal depuis sa dernière lecture. */
const unread = computed(
  () => game.journal.filter((e) => e.id > game.journalRead && e.category === 'danger').length,
)
</script>

<template>
  <header v-if="game.view" ref="bar" class="topbar parchment">
    <div class="date">
      <span class="people" data-testid="people-name" :style="{ color: game.view.identity.color }"
        ><EmblemIcon :path="game.view.identity.emblem" />{{ game.view.identity.name }}</span
      >
      <span class="era">{{ game.view.eraName }}</span>
      <span class="day" data-testid="date">vers {{ game.view.dateLabel }}</span>
      <span
        v-if="game.view.historyGap !== 0"
        class="history"
        :class="game.view.historyGap > 0 ? 'ahead' : 'late'"
        data-testid="history-gap"
        :title="
          game.view.historyGap > 0
            ? 'La tribu est entrée dans son ère avant l’histoire. Le temps file au rythme de son ère.'
            : 'L’histoire est déjà passée à l’ère suivante. Le temps file au rythme de l’ère de la tribu.'
        "
        >{{
          game.view.historyGap > 0
            ? `en avance de ${game.view.historyGap.toLocaleString('fr-FR')} ans`
            : `en retard de ${(-game.view.historyGap).toLocaleString('fr-FR')} ans`
        }}</span
      >
      <span
        class="season"
        :class="game.view.season.kind"
        data-testid="season"
        :title="`Cueillette ce mois-ci : ${game.view.season.gather} % de la normale (saison et année ; l'année seule : ${game.view.season.year} %)`"
        ><span
          v-if="game.view.season.climate"
          class="climate"
          data-testid="climate"
          :title="game.view.season.climate.note"
          >{{ game.view.season.climate.name }} · </span
        >{{ game.view.season.name }} · {{ game.view.season.gather }} %<template
          v-if="game.view.season.yearLabel"
        >
          ·
          <span class="year" :class="{ lean: game.view.season.year < 100 }" data-testid="year">{{
            game.view.season.yearLabel
          }}</span></template
        ></span
      >
    </div>
    <div class="tribe" :class="{ starving: game.view.tribe.starving }">
      <span title="Population de la tribu">
        <span class="label">Tribu</span>
        <b data-testid="population">{{ game.view.tribe.population }}</b>
      </span>
      <span
        v-if="game.view.tribe.villages > 0 || game.view.tribe.farming"
        :title="
          game.view.tribe.crops > 0
            ? `Villages : moisson de ${game.view.tribe.crops} rations ce mois-ci`
            : 'Villages tenus (champs moissonnés d’août à octobre). Vos bandes sont des colons : menez-les où fonder un village ; un village assez grand lève de nouveaux colons, plus chers à mesure que vous vous étendez.'
        "
      >
        <span class="label">Villages</span>
        <b data-testid="villages">{{ game.view.tribe.villages }}</b>
        <button
          class="ink-button recruit"
          data-testid="build-village"
          :disabled="game.view.tribe.villageBlocked !== null"
          :title="
            game.view.tribe.villageBlocked ??
            `Fixer une bande de colons en village (${game.view.tribe.villageCost} rations)`
          "
          @click="game.buildVillage()"
        >
          +
        </button>
      </span>
      <span
        v-if="game.view.tribe.cities > 0 || game.view.tribe.maxCities > 0"
        title="Cités tenues / que la tribu peut tenir (portée, réserves et savoir en plus)"
      >
        <span class="label">Cités</span>
        <b data-testid="cities">{{ game.view.tribe.cities }}</b>
        <span class="soft">/ {{ game.view.tribe.maxCities }}</span>
        <button
          class="ink-button recruit"
          data-testid="build-city"
          :disabled="game.view.tribe.cityBlocked !== null"
          :title="
            game.view.tribe.cityBlocked ??
            `Faire d’un village une cité (${game.view.tribe.cityCost})`
          "
          @click="game.buildCity()"
        >
          +
        </button>
      </span>
      <span
        v-for="m in game.view.tribe.materials"
        :key="m.kind"
        :title="m.cap ? `${m.name} en réserve (au plus ${m.cap})` : `${m.name} en réserve`"
      >
        <span class="label">{{ m.name }}</span>
        <b :data-testid="`material-${m.kind}`">{{ m.amount }}</b>
      </span>
      <MaterialUseMenu v-if="game.view.tribe.usage" :usage="game.view.tribe.usage" />
      <PostureMenu v-if="game.view.tribe.posture" :posture="game.view.tribe.posture" />
    </div>
    <div class="speeds" role="group" aria-label="Vitesse du temps">
      <button
        class="ink-button"
        :class="{ on: game.view.paused }"
        :aria-pressed="game.view.paused"
        data-testid="pause"
        title="Pause (Espace)"
        @click="game.togglePause()"
      >
        {{ game.view.paused ? '▶' : '❚❚' }}
      </button>
      <button
        v-for="speed in SPEED_VALUES"
        :key="speed"
        class="ink-button speed"
        :class="{ on: game.view.speed === speed }"
        :aria-pressed="game.view.speed === speed"
        :data-testid="`speed-${speed}`"
        :title="`Vitesse ${speed} (touche ${speed})`"
        @click="game.setSpeed(speed)"
      >
        {{ speed }}
      </button>
      <button
        class="ink-button"
        :class="{ on: game.view.skipping }"
        :aria-pressed="game.view.skipping"
        data-testid="skip"
        title="Avancer jusqu’au prochain événement (N)"
        @click="game.skipAhead()"
      >
        ⏭
      </button>
    </div>
    <div class="sound" role="group" aria-label="Son">
      <button
        class="ink-button"
        :class="{ on: sound.muted }"
        :aria-pressed="sound.muted"
        data-testid="mute"
        :title="sound.muted ? 'Rétablir le son' : 'Couper le son'"
        @click="sound.toggleMute()"
      >
        {{ sound.muted || sound.volume === 0 ? '🔇' : '🔊' }}
      </button>
      <input
        type="range"
        min="0"
        max="100"
        step="5"
        aria-label="Volume"
        data-testid="volume"
        :title="`Volume : ${Math.round(sound.volume * 100)} %`"
        :value="Math.round(sound.volume * 100)"
        @input="sound.setVolume(Number(($event.target as HTMLInputElement).value) / 100)"
      />
    </div>
    <button
      class="ink-button journal-button"
      :class="{ on: game.journalOpen }"
      :aria-pressed="game.journalOpen"
      data-testid="open-journal"
      title="Journal de la partie (J)"
      @click="game.toggleJournal()"
    >
      Journal<span v-if="unread" class="unread" data-testid="journal-unread">{{ unread }}</span>
    </button>
    <button class="ink-button quit" @click="game.quit()">Menu</button>
  </header>
</template>

<style scoped>
.journal-button {
  white-space: nowrap;
}
.unread {
  display: inline-block;
  min-width: 16px;
  margin-left: 5px;
  padding: 0 3px;
  border-radius: 8px;
  background: var(--ink-red);
  color: var(--paper);
  font-size: 11px;
}
.sound {
  display: flex;
  align-items: center;
  gap: 4px;
}
.sound input {
  width: 64px;
  accent-color: var(--ink-soft);
}
.topbar {
  position: absolute;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
  /* Ses menus déroulants passent devant les messages, qui sinon couvrent les choix. */
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 6px 12px;
  border-radius: 4px;
  /* `max-content` : sinon le centrage ne laisse que la moitié de l'écran à la barre. */
  width: max-content;
  max-width: calc(100% - 32px);
  /* Dernier recours : rien ne sort de l'écran, la suite passe à la ligne. */
  flex-wrap: wrap;
  justify-content: center;
  row-gap: 4px;
}
.date {
  display: flex;
  flex-direction: column;
  line-height: 1.1;
  min-width: 170px;
}
.people {
  display: flex;
  align-items: center;
  gap: 5px;
  font-family: var(--serif);
  font-size: 15px;
  white-space: nowrap;
}
.era {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--ink-soft);
}
.day {
  white-space: nowrap;
  font-family: var(--serif);
  font-size: 18px;
  font-variant-numeric: tabular-nums;
}
.season {
  font-size: 12px;
  color: var(--ink-soft);
  white-space: nowrap;
}
.history {
  font-size: 12px;
  white-space: nowrap;
}
.history.ahead {
  color: var(--ink-soft);
  font-style: italic;
}
.season.hiver,
.year.lean,
.history.late {
  color: var(--ink-red);
}
.tribe {
  display: flex;
  gap: 14px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.tribe .label {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--ink-soft);
  margin-right: 4px;
}
.tribe b {
  font-family: var(--serif);
  font-size: 18px;
  font-weight: normal;
}
.tribe .soft {
  color: var(--ink-soft);
  font-size: 13px;
  margin-left: 3px;
}
.tribe.starving b {
  color: var(--ink-red);
}
.recruit {
  margin-left: 5px;
  padding: 0 6px;
  line-height: 1.2;
}
.recruit:disabled {
  opacity: 0.4;
  cursor: default;
}
.speeds {
  display: flex;
  gap: 4px;
}
.speeds .ink-button {
  padding: 2px 9px;
  min-width: 34px;
}
.ink-button.on {
  background: var(--ink);
  color: var(--paper);
}
/* Écran d'ordinateur courant : on resserre, le volume se règle avec le seul bouton muet. */
@media (max-width: 1500px) {
  .topbar {
    gap: 10px;
    padding: 6px 10px;
  }
  .tribe {
    gap: 10px;
    align-items: center;
  }
  /* Le nom au-dessus du nombre : la barre tient sur une ligne même en fin de partie. */
  .tribe > span:not(.usage) {
    display: grid;
    grid-template-columns: repeat(3, auto);
    justify-content: center;
    align-items: baseline;
    text-align: center;
    line-height: 1.15;
  }
  .tribe .label {
    grid-column: 1 / -1;
    letter-spacing: 0;
    margin-right: 0;
  }
  .sound input {
    display: none;
  }
  .speeds .ink-button {
    padding: 2px 6px;
    min-width: 28px;
  }
}
/* Plus étroit : la tribu prend sa propre ligne, les commandes restent en haut. */
@media (max-width: 1180px) {
  .tribe {
    order: 3;
    flex-basis: 100%;
    justify-content: center;
  }
}
@media (max-width: 560px) {
  .date {
    min-width: 0;
  }
  .quit {
    display: none;
  }
  .sound input {
    display: inline;
  }
  .tribe .soft {
    display: none;
  }
}
</style>
