<script setup lang="ts">
import { computed } from 'vue'
import { useGameStore } from '../stores/game'

const game = useGameStore()
const epidemic = computed(() => game.view?.epidemic ?? null)
</script>

<template>
  <aside v-if="epidemic" class="epidemic parchment" data-testid="epidemic">
    <h2>Épidémie</h2>
    <p>
      <strong>{{ epidemic.places }}</strong>
      {{ epidemic.places > 1 ? 'villages atteints' : 'village atteint' }},
      <strong>{{ epidemic.killed }}</strong> {{ epidemic.killed > 1 ? 'morts' : 'mort' }}.
    </p>
    <div v-for="r in epidemic.responses" :key="r.id" class="response">
      <button
        class="ink-button"
        :data-testid="`epidemic-${r.id}`"
        :disabled="r.blocked !== null"
        :title="r.blocked ?? r.effect"
        @click="game.send({ type: 'fightEpidemic', response: r.id })"
      >
        {{ r.done ? `✓ ${r.id === 'soigner' ? 'Malades soignés' : 'Chemins fermés'}` : r.label }}
      </button>
      <span class="effect">{{ r.effect }}</span>
    </div>
    <div class="actions">
      <button
        class="ink-button"
        data-testid="epidemic-show"
        @click="game.focusOn(epidemic.target.x, epidemic.target.y)"
      >
        Voir
      </button>
    </div>
    <p class="help">
      Les petits villages et ceux qui ont un aqueduc tombent moins malades et perdent moins de
      monde.
    </p>
  </aside>
</template>

<style scoped>
.epidemic {
  width: 200px;
  padding: 8px 10px;
  border-radius: 4px;
  border-color: var(--ink-red);
  font-size: 13px;
}
h2 {
  margin: 0 0 4px;
  font-family: var(--serif);
  font-size: 15px;
  font-weight: 400;
  color: var(--ink-red);
}
p {
  margin: 0 0 4px;
  line-height: 1.3;
}
.response {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  margin: 6px 0;
}
.effect,
.help {
  color: var(--ink-soft);
  font-size: 12px;
  line-height: 1.3;
}
.actions {
  margin: 6px 0;
}
</style>
