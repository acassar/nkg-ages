<script setup lang="ts">
import { computed } from 'vue'
import type { RaidView } from '@/views/types'
import { useGameStore } from '../stores/game'

const game = useGameStore()
const raids = computed(() => game.view?.raids ?? [])

function show(raid: RaidView) {
  game.focusOn(raid.x, raid.y)
}

const deaths = (n: number) => (n === 0 ? 'aucun mort' : n === 1 ? '1 mort' : `${n} morts`)

/** Choisit la bande visée : un clic droit sur la carte la met à l'abri. */
function flee(raid: RaidView) {
  game.selectCamp(raid.targetId)
  game.focusOn(raid.target.x, raid.target.y)
}
</script>

<template>
  <aside v-for="r in raids" :key="r.id" class="raid parchment" data-testid="raid">
    <h2>Pillards en marche</h2>
    <p>
      <strong>{{ r.size }}</strong> guerriers du {{ r.people }}, assaut dans
      <strong>{{ r.months }} mois</strong>.
    </p>
    <p v-if="r.aim" class="aim" data-testid="raid-aim">
      Ils en veulent à votre voie « {{ r.aim }} ».
    </p>
    <p>
      Votre défense : <strong>{{ r.defense }}</strong
      >, {{ r.odds }} % de les repousser.
    </p>
    <ul class="forecast" data-testid="raid-forecast">
      <li>Repoussés : {{ deaths(r.ifRepelled.killed) }}.</li>
      <li v-if="r.odds < 100">
        Débordés : {{ deaths(r.ifOverrun.killed) }}, {{ r.ifOverrun.stolen }} rations volées<span
          v-if="r.ifOverrun.sacked"
          >, la cité redevient un village</span
        ><span v-if="r.ifOverrun.burned">, {{ r.ifOverrun.burned.toLowerCase() }} en cendres</span>.
      </li>
    </ul>
    <div class="actions">
      <button
        v-for="t in r.tributes"
        :key="t.kind"
        class="ink-button"
        :data-testid="t.kind === 'vivres' ? 'raid-pay' : `raid-pay-${t.kind}`"
        :disabled="t.blocked !== null"
        :title="t.blocked ?? 'Ils rentrent chez eux'"
        @click="game.send({ type: 'payRaid', raidId: r.id, with: t.kind })"
      >
        Payer {{ t.cost }}
      </button>
      <button
        v-if="r.canFlee"
        class="ink-button"
        data-testid="raid-flee"
        title="Choisir la bande visée, puis clic droit là où elle doit fuir"
        @click="flee(r)"
      >
        Fuir
      </button>
      <button class="ink-button" data-testid="raid-show" @click="show(r)">Voir</button>
    </div>
    <p class="help">
      Sans ordre, vos gens se battent sur place (les campements voisins viennent aider).
    </p>
  </aside>
</template>

<style scoped>
.aim {
  color: var(--ink-red);
}
.raid {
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
.forecast {
  margin: 0;
  padding-left: 14px;
  line-height: 1.3;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 6px 0;
}
.help {
  color: var(--ink-soft);
  font-size: 12px;
}
</style>
