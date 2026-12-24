<script setup lang="ts">
import { computed } from 'vue'
import { useGameStore } from '../stores/game'

const game = useGameStore()
const achievements = computed(() => game.view?.achievements ?? [])
const won = computed(() => achievements.value.filter((a) => a.done).length)
/** Liste des succès pour l'infobulle : gagnés cochés, les autres avec leur condition. */
const list = computed(() =>
  achievements.value.map((a) => `${a.done ? '✓' : '·'} ${a.name} : ${a.description}`).join('\n'),
)
</script>

<template>
  <aside v-if="game.view" class="goals parchment" data-testid="goals">
    <div class="head">
      <span
        class="title"
        :title="
          game.view.goalLate
            ? 'Vous avez changé d’ère avant de remplir cet objectif : il reste à atteindre.'
            : undefined
        "
        >{{
          game.view.goalEra
            ? `${game.view.goalLate ? 'Reste' : 'Objectif'} ${game.view.goalEra}`
            : 'Objectifs atteints'
        }}</span
      >
      <span class="score" title="Score de la partie"
        >Score <b data-testid="score">{{ game.view.score }}</b></span
      >
    </div>
    <ul>
      <li v-for="g in game.view.goal" :key="g.label" :class="{ done: g.done }">
        <span>{{ g.label }}</span>
        <span class="count">{{ Math.min(g.have, g.need) }} / {{ g.need }}</span>
      </li>
    </ul>
    <template v-if="game.view.victories.length">
      <div class="heading" title="La partie est gagnée par la première voie tenue assez d’années.">
        Voies de victoire
      </div>
      <ul class="victories" data-testid="victories">
        <li
          v-for="v in game.view.victories"
          :key="v.id"
          :class="{ met: v.met }"
          :title="
            [
              `À réunir pendant ${v.years} ans de suite :`,
              ...v.steps.map((s) => `${s.done ? '✓' : '·'} ${s.label} : ${s.have} / ${s.need}`),
            ].join('\n')
          "
        >
          <span>{{ v.name }}</span>
          <span v-if="v.met" class="count">{{ v.held }} / {{ v.years }} ans</span>
          <span v-else class="count"
            >{{ v.steps.filter((s) => s.done).length }} / {{ v.steps.length }} conditions</span
          >
        </li>
      </ul>
    </template>
    <div v-if="game.view.challenges.length" class="heading">Défis</div>
    <ul v-if="game.view.challenges.length" class="challenges" data-testid="challenges">
      <li
        v-for="c in game.view.challenges"
        :key="c.id"
        :title="`${c.description} Récompense : ${c.reward}.`"
      >
        <span>{{ c.name }}</span>
        <span class="count">{{ c.have }} / {{ c.need }}</span>
      </li>
    </ul>
    <div
      v-if="game.view.orientations.length"
      class="achievements"
      data-testid="ways"
      :title="game.view.orientations.map((o) => `${o.name} : ${o.gain}`).join('\n')"
    >
      Voies <b>{{ game.view.orientations.map((o) => o.name.replace('Les ', '')).join(', ') }}</b>
    </div>
    <div class="achievements" :title="list">
      Succès <b data-testid="achievements">{{ won }}</b> / {{ achievements.length }}
    </div>
  </aside>
</template>

<style scoped>
.goals {
  width: 200px;
  padding: 6px 10px 8px;
  border-radius: 4px;
  font-size: 13px;
}
.head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
}
.title {
  font-family: var(--serif);
  font-size: 15px;
}
.score {
  color: var(--ink-soft);
}
.score b {
  font-family: var(--serif);
  font-weight: normal;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
ul {
  list-style: none;
  margin: 4px 0 0;
  padding: 0;
}
li {
  display: flex;
  justify-content: space-between;
  font-variant-numeric: tabular-nums;
}
.achievements {
  margin-top: 4px;
  color: var(--ink-soft);
  cursor: help;
}
.achievements b {
  font-weight: normal;
  color: var(--ink);
}
.victories {
  margin-top: 0;
  cursor: help;
}
.victories li.met {
  color: var(--ink-red);
}
.challenges {
  margin-top: 0;
  color: var(--ink-soft);
  cursor: help;
}
.heading {
  margin-top: 3px;
  border-top: 1px dotted var(--ink-soft);
  padding-top: 3px;
  font-family: var(--serif);
}
li.done {
  color: var(--ink-soft);
  text-decoration: line-through;
}
@media (max-width: 560px) {
  .goals {
    display: none;
  }
}
</style>
