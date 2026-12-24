<script setup lang="ts">
import BuildMenu from './BuildMenu.vue'
import { computed } from 'vue'
import { useGameStore } from '../stores/game'

const game = useGameStore()

const camp = computed(
  () => game.view?.camps.find((c) => c.mine && c.id === game.selectedCamp) ?? null,
)
const campName = computed(() => {
  const c = camp.value
  if (!c) return ''
  const name = c.name ?? (c.city ? 'Cité' : c.village ? 'Village' : 'Bande')
  const members = c.members ?? 0
  const where = c.band?.convoy
    ? `${c.band.convoy === 'city' ? 'Cité' : 'Village'} en route`
    : c.city
      ? 'Cité'
      : c.village
        ? 'Village'
        : null
  return `${name} · ${where ? `${where}, ` : ''}${members} personnes`
})
/** « efficacité 85 % · terres en baisse » : ce qui pèse sur la cueillette de la bande. */
const bandState = computed(() => {
  const band = camp.value?.band
  if (!band) return null
  const parts = [`terres ${band.land}`]
  if (band.efficiency < 1) parts.unshift(`efficacité ${Math.round(band.efficiency * 100)} %`)
  if (band.target) parts.push('en marche')
  return parts.join(' · ')
})
const signed = new Intl.NumberFormat('fr-FR', {
  signDisplay: 'exceptZero',
  maximumFractionDigits: 1,
})
/** « 120 / 150 vivres · +3/mois » : la réserve propre au campement. */
const larderState = computed(() => {
  const l = camp.value?.larder
  if (!l) return null
  return `${l.food} / ${l.capacity} vivres · ${signed.format(l.balance)}/mois`
})
const larderTitle = computed(() => {
  const l = camp.value?.larder
  if (!l) return ''
  const spoiled = l.spoiled > 0 ? `, ${l.spoiled} gâtées` : ''
  return `Sa propre réserve (proche d'un autre campement, elle est mise en commun). Le mois dernier : ${l.gathered} rations cueillies, ${l.meat} de viande${spoiled}.`
})
/** « 9 cueillent · 3 chassent » : la bande répartit seule ses gens. */
const workState = computed(() => {
  const l = camp.value?.larder
  if (!l) return null
  const work =
    l.hunters > 0 ? `${l.gatherers} cueillent · ${l.hunters} chassent` : `${l.gatherers} cueillent`
  return l.resting ? `${work} · réserve pleine` : work
})

/** Ce que l'on risque et ce que l'on gagne à attaquer le mammouth. */
const mammothTitle = computed(() => {
  const m = camp.value?.mammoth
  if (!m) return ''
  if (m.blocked) return m.blocked
  const range = m.low === m.high ? '' : ` (de ${m.low} à ${m.high} % selon le coup de lance)`
  const room = m.room < m.meat ? `, mais la réserve n'a de place que pour ${m.room}` : ''
  return `${m.hunters} chasseurs, ${m.chance} % de réussite${range}. Réussite : ${m.meat} rations et des naissances${room} ; morts à craindre : ${signed.format(m.deathsSuccess).replace('+', '')}. Échec : ${signed.format(m.deathsFailure).replace('+', '')}.`
})

const upgradeLabel = computed(() => {
  if (camp.value?.band?.convoy) return 'S’installer ici'
  return camp.value?.upgrade?.to === 'city' ? 'Faire une cité' : 'Fonder un village'
})

/** Le village choisi attend son nouveau site : un clic droit sur la carte le donne. */
const choosingSite = computed(() => camp.value !== null && game.relocating === camp.value.id)
const relocationTitle = computed(() => {
  const r = camp.value?.relocation
  if (!r) return ''
  return (
    r.blocked ??
    `Déménager (${r.cost}) : le village lève le camp, abandonne ses terres et ses ouvrages, et ne récolte plus jusqu’à sa réinstallation, à ${r.reach} cases au plus et à ${r.spacing} cases de tout autre village. Il se réinstalle seul à l’arrivée.`
  )
})

function upgrade() {
  const c = camp.value
  if (!c?.upgrade) return
  if (c.upgrade.to === 'village') void game.buildVillage(c.id)
  else void game.buildCity(c.id)
}
</script>

<template>
  <div v-if="game.view && camp" class="selection parchment" data-testid="camp-selection">
    <span class="who">{{ campName }}</span>
    <span
      v-if="bandState"
      class="why"
      data-testid="band-state"
      :class="{ alarm: camp.band!.efficiency < 1 || camp.band!.land === 'épuisées' }"
      :title="`Au-delà de ${camp.band!.comfortSize} personnes, une bande cueille moins bien`"
      >{{ bandState }}</span
    >
    <span
      v-if="larderState"
      class="why"
      data-testid="camp-larder"
      :class="{ alarm: camp.larder!.starving }"
      :title="larderTitle"
      >{{ larderState }}</span
    >
    <span
      v-if="workState"
      class="why"
      data-testid="camp-work"
      title="La bande cueille et chasse à la fois : quand ses terres ne suffisent pas, plus de gens partent chasser le gibier qu'elle voit. Réserve pleine, les chasseurs se reposent et la cueillette ne fait que remplacer les repas : la bande use moins ses terres."
      >{{ workState }}</span
    >
    <button
      v-if="camp.why"
      class="ink-button"
      data-testid="camp-why-sheet"
      :class="{ on: game.whyOpen }"
      :aria-pressed="game.whyOpen"
      title="D’où viennent ses vivres, et ce qui décide de ses naissances"
      @click="game.toggleWhy()"
    >
      Pourquoi ?
    </button>
    <template v-if="camp.mammoth">
      <button
        class="ink-button hunt"
        data-testid="hunt-mammoth"
        :disabled="camp.mammoth.blocked !== null"
        :title="mammothTitle"
        @click="game.huntMammoth(camp.id)"
      >
        Chasser le mammouth · {{ camp.mammoth.chance }} %
      </button>
      <span v-if="camp.mammoth.blocked" class="why" data-testid="mammoth-why">{{
        camp.mammoth.blocked
      }}</span>
    </template>
    <template v-if="camp.band">
      <button
        class="ink-button"
        data-testid="band-split"
        :disabled="camp.band.splitBlocked !== null"
        :title="camp.band.splitBlocked ?? 'La moitié des gens part former une autre bande'"
        @click="game.splitBand(camp.id)"
      >
        Scinder
      </button>
      <button
        class="ink-button"
        data-testid="band-roaming"
        :class="{ on: camp.band.roaming }"
        :aria-pressed="camp.band.roaming"
        title="Migrer seule vers des terres plus riches quand les siennes s'épuisent (clic droit : l'envoyer vous-même)"
        @click="game.setRoaming(camp.id, !camp.band.roaming)"
      >
        Migrer seule
      </button>
    </template>
    <button
      v-if="camp.colonists"
      class="ink-button"
      data-testid="raise-colonists"
      :disabled="camp.colonists.blocked !== null"
      :title="
        camp.colonists.blocked ??
        `Lever des colons (${camp.colonists.cost}) : ils partent fonder un village plus loin`
      "
      @click="game.raiseColonists(camp.id)"
    >
      Lever des colons
    </button>
    <template v-if="camp.relocation">
      <span v-if="choosingSite" class="why alarm" data-testid="relocation-hint"
        >Clic droit : nouveau site · Échap : annuler</span
      >
      <button
        class="ink-button"
        data-testid="relocate"
        :class="{ on: choosingSite }"
        :aria-pressed="choosingSite"
        :disabled="!choosingSite && camp.relocation.blocked !== null"
        :title="relocationTitle"
        @click="game.startRelocation(choosingSite ? null : camp.id)"
      >
        {{ choosingSite ? 'Annuler' : 'Déménager' }}
      </button>
    </template>
    <BuildMenu
      v-if="camp.buildings"
      :key="camp.id"
      :camp-id="camp.id"
      :buildings="camp.buildings"
    />
    <template v-for="w in camp.works ?? []" :key="w.id">
      <span v-if="w.built" class="why" :title="w.description" :data-testid="`work-built-${w.id}`"
        >✓ {{ w.name }}</span
      >
      <button
        v-else
        class="ink-button"
        :data-testid="`work-${w.id}`"
        :disabled="w.blocked !== null"
        :title="`${w.description} Coût : ${w.cost}.${w.blocked ? ` ${w.blocked}.` : ''}`"
        @click="game.buildWork(camp.id, w.id)"
      >
        {{ w.name }}
      </button>
    </template>
    <template v-if="camp.missions">
      <template v-if="camp.missions.active">
        <span class="why" data-testid="mission-active">{{ camp.missions.active.label }}</span>
        <button
          v-if="camp.missions.active.recallable"
          class="ink-button"
          data-testid="mission-recall"
          title="Le groupe rentre sans finir sa mission"
          @click="game.recallMission(camp.missions.active.id)"
        >
          Rappeler
        </button>
      </template>
      <template v-else>
        <span v-if="game.aiming" class="why alarm" data-testid="mission-hint"
          >Clic droit : le point visé · Échap : annuler</span
        >
        <span v-else class="why">Mission :</span>
        <button
          v-for="m in camp.missions.options"
          :key="m.kind"
          class="ink-button"
          :data-testid="`mission-${m.kind}`"
          :class="{ on: game.aiming?.kind === m.kind }"
          :aria-pressed="game.aiming?.kind === m.kind"
          :disabled="m.blocked !== null"
          :title="m.blocked ? `${m.hint} ${m.blocked}.` : m.hint"
          @click="game.aimMission(game.aiming?.kind === m.kind ? null : m.kind)"
        >
          {{ m.name }}
        </button>
      </template>
    </template>
    <button
      v-if="camp.upgrade"
      class="ink-button"
      data-testid="camp-upgrade"
      :disabled="camp.upgrade.blocked !== null"
      :title="camp.upgrade.blocked ?? `${upgradeLabel} (${camp.upgrade.cost})`"
      @click="upgrade()"
    >
      {{ upgradeLabel }}
    </button>
    <span v-if="camp.upgrade?.blocked" class="why" data-testid="camp-why">{{
      camp.upgrade.blocked
    }}</span>
  </div>
</template>

<style scoped>
.selection {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  border-radius: 4px;
  font-size: 13px;
  flex-wrap: wrap;
  justify-content: flex-end;
  max-width: 100%;
}
.who {
  font-family: var(--serif);
  font-size: 15px;
}
.why {
  color: var(--ink-soft);
}
.why.alarm {
  color: var(--ink-red);
}
.ink-button {
  font-size: 13px;
  padding: 1px 8px;
}
.ink-button.on {
  background: var(--ink);
  color: var(--paper);
}
</style>
