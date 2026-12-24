<script setup lang="ts">
import { computed } from 'vue'
import { useGameStore } from '../stores/game'

/** La fiche « Pourquoi ? » du campement choisi : d'où viennent ses vivres et ses naissances. */
const game = useGameStore()

const camp = computed(
  () => game.view?.camps.find((c) => c.mine && c.id === game.selectedCamp) ?? null,
)
const why = computed(() => (game.whyOpen ? (camp.value?.why ?? null) : null))
const signed = new Intl.NumberFormat('fr-FR', {
  signDisplay: 'exceptZero',
  maximumFractionDigits: 1,
})
const plain = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })
</script>

<template>
  <aside v-if="camp && why" class="sheet parchment" data-testid="camp-sheet">
    <h2>
      {{ camp.name }}
      <button class="close" aria-label="Fermer" @click="game.toggleWhy(false)">×</button>
    </h2>

    <h3>Le mois dernier</h3>
    <dl>
      <template v-for="f in why.flows" :key="f.id">
        <dt>{{ f.label }}</dt>
        <dd :class="{ loss: f.amount < 0 }">{{ signed.format(f.amount) }}</dd>
      </template>
      <dt class="total">Bilan</dt>
      <dd class="total" :class="{ loss: why.balance < 0 }" data-testid="sheet-balance">
        {{ signed.format(why.balance) }}
      </dd>
    </dl>
    <p class="soft" data-testid="sheet-reserve">
      {{ camp.larder?.food }} / {{ camp.larder?.capacity }} vivres, soit
      {{ plain.format(why.reserveMonths) }} mois de repas.
      <span v-if="why.emptyIn !== null" class="loss"
        >À ce rythme, vide dans {{ why.emptyIn }} mois.</span
      >
    </p>

    <h3>La cueillette ce mois-ci</h3>
    <dl v-if="why.factors.length">
      <template v-for="f in why.factors" :key="f.id">
        <dt>{{ f.label }}</dt>
        <dd :class="{ loss: f.percent < 0 }">{{ signed.format(f.percent) }} %</dd>
      </template>
    </dl>
    <p v-else class="soft">Rien ne la gêne ni ne l'aide.</p>

    <h3>Naissances</h3>
    <p data-testid="sheet-births">{{ why.births }}</p>
    <p class="soft small">Hors échanges, partages entre camps proches et pillages.</p>
  </aside>
</template>

<style scoped>
.sheet {
  position: absolute;
  /* À gauche : la colonne de droite et la question en cours, au centre, restent libres. */
  left: 12px;
  bottom: var(--bas, 96px);
  width: 270px;
  max-height: calc(100% - var(--sous-barre, 84px) - var(--bas, 96px) - 130px);
  overflow-y: auto;
  padding: 8px 12px;
  border-radius: 4px;
  font-size: 13px;
}
h2 {
  display: flex;
  justify-content: space-between;
  margin: 0;
  font-family: var(--serif);
  font-size: 17px;
  font-weight: 400;
}
h3 {
  margin: 8px 0 3px;
  font-family: var(--serif);
  font-size: 14px;
  font-weight: 400;
  color: var(--ink-soft);
}
dl {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 1px 12px;
  margin: 0;
}
dd {
  margin: 0;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.total {
  border-top: 1px solid var(--ink-soft);
  font-weight: bold;
}
p {
  margin: 4px 0 0;
  line-height: 1.35;
}
.soft {
  color: var(--ink-soft);
}
.small {
  font-size: 11px;
}
.loss {
  color: var(--ink-red);
}
.close {
  border: 0;
  background: none;
  font-size: 18px;
  cursor: pointer;
  color: inherit;
}
@media (max-width: 700px) {
  .sheet {
    right: 8px;
    left: 8px;
    width: auto;
    max-height: 45%;
  }
}
</style>
