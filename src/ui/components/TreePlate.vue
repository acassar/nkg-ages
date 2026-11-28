<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { cssColor, inkOn, RANK_COLORS } from '@/render'
import type { InventionView, RankLetter, TreeEraView } from '@/views/types'
import { useGameStore } from '../stores/game'
import { layoutTree, TREE_LAYOUT as L } from '../tree'

/**
 * Planche de l'arbre des savoirs : les ères en colonnes, les branches en bandes, comme une
 * planche d'atlas. Un clic choisit un savoir ; le détail permet de le lancer ou de le mettre
 * en file. Tout passe par le client (commandes `invent` et `unqueue`).
 */
const game = useGameStore()
const selected = ref<string | null>(null)

const inventions = computed(() => game.view?.inventions ?? [])
const tree = computed(() => game.view?.tree ?? null)
const layout = computed(() => (tree.value ? layoutTree(inventions.value, tree.value) : null))
const byKind = computed(() => new Map(inventions.value.map((i) => [i.kind, i])))
const busy = computed(() => inventions.value.some((i) => i.progress !== null))
const queueFull = computed(
  () =>
    tree.value !== null &&
    inventions.value.filter((i) => i.queued !== null).length >= tree.value.queueSize,
)
const chosen = computed(() => (selected.value ? (byKind.value.get(selected.value) ?? null) : null))
/** Les liens, ceux de la lignée choisie en dernier pour passer par-dessus les autres. */
const links = computed(() => {
  const all = layout.value?.links ?? []
  const hot = (l: (typeof all)[number]) => lineage.value.has(l.from) && lineage.value.has(l.to)
  return [...all.filter((l) => !hot(l)), ...all.filter(hot)]
})
/** Le savoir choisi et tous ses prérequis, pour les faire ressortir. */
const lineage = computed(() => {
  const out = new Set<string>()
  const visit = (kind: string) => {
    if (out.has(kind)) return
    out.add(kind)
    for (const r of byKind.value.get(kind)?.requires ?? []) visit(r)
  }
  if (selected.value) visit(selected.value)
  return out
})

function stateOf(inv: InventionView): string {
  if (inv.progress !== null) return 'current'
  if (inv.queued !== null) return 'queued'
  if (inv.rank) return 'done'
  return inv.blocked === null ? 'open' : 'locked'
}

function rankStyle(rank: RankLetter) {
  return { fill: cssColor(RANK_COLORS[rank]), color: cssColor(inkOn(RANK_COLORS[rank])) }
}

function names(kinds: readonly string[]): string {
  return kinds.length ? kinds.map((k) => byKind.value.get(k)?.name ?? k).join(', ') : 'aucun'
}

/** Libellé du bouton d'action du savoir choisi, ou null s'il n'y en a pas. */
const action = computed(() => {
  const inv = chosen.value
  if (!inv || inv.progress !== null || inv.rank === 'S') return null
  if (inv.queued !== null) return 'Retirer de la file'
  if (busy.value) return 'Mettre en file'
  return inv.rank ? 'Perfectionner' : 'Inventer'
})

const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 })

/** « 2 dés (la pratique pleine) : B ou mieux 31 % », pour le prochain tirage du rang. */
function diceLabel(inv: InventionView): string {
  const word = inv.dice > 1 ? 'dés' : 'dé'
  const why = inv.diceReasons.length ? ` (${inv.diceReasons.join(', ')})` : ''
  return `Rang tiré avec ${inv.dice} ${word}${why}, on garde le meilleur : B ou mieux ${percent.format(inv.goodOdds)}.`
}

function act() {
  const inv = chosen.value
  if (!inv) return
  if (inv.queued !== null) void game.unqueue(inv.kind)
  else void game.invent(inv.kind)
}

/** Sous le nom d'un savoir : sa place dans la file, fait, ou savoir clé. */
function subOf(inv: InventionView): string {
  if (inv.queued !== null) return `en file (${inv.queued})`
  if (inv.rank) return 'fait'
  return inv.key ? 'savoir clé' : ''
}

/** « clé : Agriculture + 4 savoirs (2/4) », au pied de la frontière d'une ère. */
function gateLabel(era: TreeEraView): string {
  const gate = era.gate
  if (!gate) return ''
  const word = gate.need > 1 ? 'savoirs' : 'savoir'
  return `clé : ${gate.keyName} + ${gate.need} ${word} (${Math.min(gate.have, gate.need)}/${gate.need})`
}

function eraName(id: string): string {
  return tree.value?.eras.find((e) => e.id === id)?.name ?? id
}

function close() {
  game.toggleTree(false)
}
function onKey(event: KeyboardEvent) {
  if (game.treeOpen && event.code === 'Escape') close()
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div v-if="game.treeOpen && layout && tree" class="backdrop" @click.self="close">
    <section
      class="plate parchment"
      role="dialog"
      aria-modal="true"
      aria-label="Arbre des savoirs"
      data-testid="tree"
    >
      <header class="top">
        <h2>Arbre des savoirs</h2>
        <p class="soft">
          Pour entrer dans une ère, il faut son savoir clé et des savoirs de l’ère d’avant. Ce que
          fait la tribu fait avancer seuls les savoirs liés (trait gris), jusqu’à moitié. File :
          {{ inventions.filter((i) => i.queued !== null).length }} / {{ tree.queueSize }}.
        </p>
        <button class="close" aria-label="Fermer" data-testid="close-tree" @click="close">×</button>
      </header>
      <div class="scroll">
        <svg
          :viewBox="`0 0 ${layout.width} ${layout.height}`"
          :width="layout.width"
          :height="layout.height"
          role="img"
          aria-label="Savoirs, par ère et par branche"
        >
          <g v-for="(band, i) in layout.bands" :key="band.id">
            <rect
              :x="0"
              :y="band.y"
              :width="layout.width"
              :height="band.height"
              :class="['band', `band-${i % 2}`]"
            />
            <text :x="12" :y="band.y + band.height / 2 + 5" class="band-label">
              {{ band.name }}
            </text>
          </g>
          <g v-for="(col, i) in layout.eras" :key="col.id">
            <rect
              v-if="!tree.eras[i]!.reached"
              :x="col.x"
              :y="L.headerHeight"
              :width="col.width"
              :height="layout.height - L.headerHeight"
              class="unreached"
            />
            <text
              :x="col.x + col.width / 2"
              y="26"
              text-anchor="middle"
              :class="['era-label', { now: tree.eras[i]!.current }]"
              :data-testid="`era-${col.id}`"
            >
              {{ tree.eras[i]!.name }}
            </text>
            <text :x="col.x + col.width / 2" y="46" text-anchor="middle" class="era-sub">
              {{ tree.eras[i]!.sub }}
            </text>
            <template v-if="tree.eras[i]!.gate">
              <line
                :x1="col.x"
                :x2="col.x"
                :y1="L.headerHeight - 8"
                :y2="layout.height"
                :class="['gate', { open: tree.eras[i]!.reached }]"
              />
              <text
                :x="col.x + 6"
                :y="layout.height - 8"
                class="gate-label"
                :data-testid="`gate-${col.id}`"
              >
                {{ gateLabel(tree.eras[i]!) }}
              </text>
            </template>
          </g>
          <path
            v-for="link in links"
            :key="`${link.from}-${link.to}`"
            :d="link.d"
            :class="[
              'link',
              {
                hot: lineage.has(link.to) && lineage.has(link.from),
                faint: selected !== null && !(lineage.has(link.to) && lineage.has(link.from)),
              },
            ]"
          />
          <g
            v-for="node in layout.nodes"
            :key="node.kind"
            :class="[
              'node',
              stateOf(byKind.get(node.kind)!),
              {
                key: byKind.get(node.kind)!.key,
                sel: node.kind === selected,
                dim: selected !== null && !lineage.has(node.kind),
              },
            ]"
            :transform="`translate(${node.x - L.nodeWidth / 2},${node.y - L.nodeHeight / 2})`"
            tabindex="0"
            role="button"
            :aria-label="byKind.get(node.kind)!.name"
            :data-testid="`tree-${node.kind}`"
            @click="selected = node.kind"
            @keydown.enter.prevent="selected = node.kind"
            @keydown.space.prevent="selected = node.kind"
          >
            <rect
              v-if="byKind.get(node.kind)!.key"
              class="outer"
              x="-4"
              y="-4"
              :width="L.nodeWidth + 8"
              :height="L.nodeHeight + 8"
              rx="5"
            />
            <rect class="box" x="0" y="0" :width="L.nodeWidth" :height="L.nodeHeight" rx="3" />
            <text
              :x="L.nodeWidth / 2"
              :y="
                subOf(byKind.get(node.kind)!) || byKind.get(node.kind)!.progress !== null ? 17 : 25
              "
              text-anchor="middle"
            >
              {{ byKind.get(node.kind)!.name }}
            </text>
            <rect
              v-if="byKind.get(node.kind)!.progress !== null"
              class="bar"
              x="8"
              :y="L.nodeHeight - 9"
              :width="(L.nodeWidth - 16) * byKind.get(node.kind)!.progress!"
              height="4"
            />
            <text v-else :x="L.nodeWidth / 2" y="32" text-anchor="middle" class="sub">
              {{ subOf(byKind.get(node.kind)!) }}
            </text>
            <rect
              v-if="
                byKind.get(node.kind)!.progress === null && byKind.get(node.kind)!.practiced > 0
              "
              class="head"
              x="8"
              :y="L.nodeHeight - 4"
              :width="(L.nodeWidth - 16) * byKind.get(node.kind)!.practiced"
              height="2"
              :data-testid="`tree-head-${node.kind}`"
            />
            <g v-if="byKind.get(node.kind)!.rank" :transform="`translate(${L.nodeWidth - 20},-7)`">
              <rect
                width="22"
                height="16"
                rx="3"
                :style="{ fill: rankStyle(byKind.get(node.kind)!.rank!).fill }"
              />
              <text
                x="11"
                y="12"
                text-anchor="middle"
                class="rank"
                :style="{ fill: rankStyle(byKind.get(node.kind)!.rank!).color }"
              >
                {{ byKind.get(node.kind)!.rank }}
              </text>
            </g>
          </g>
        </svg>
      </div>
      <aside class="detail" aria-live="polite" data-testid="tree-detail">
        <template v-if="chosen">
          <h3>
            {{ chosen.name }}
            <span v-if="chosen.key" class="tag">savoir clé</span>
          </h3>
          <p>{{ chosen.stat ?? chosen.description }}</p>
          <p v-if="chosen.stat" class="soft">{{ chosen.description }}</p>
          <p class="soft">
            {{ eraName(chosen.era) }} · prérequis : {{ names(chosen.requires) }}
            <template v-if="chosen.cost.length"> · {{ chosen.cost.join(', ') }}</template>
          </p>
          <div v-if="chosen.progress !== null" class="soft">
            En cours, encore {{ chosen.monthsLeft }} mois.
          </div>
          <p v-if="chosen.practice" class="soft" data-testid="tree-practice">
            Pratique : {{ chosen.practice.name.toLowerCase() }},
            {{ percent.format(chosen.practice.level)
            }}{{ chosen.practice.full ? ' (pleine)' : '' }}.
            <template v-if="chosen.practiced > 0">
              Déjà {{ percent.format(chosen.practiced) }} du travail fait par la pratique.
            </template>
          </p>
          <p v-if="chosen.rank !== 'S'" class="soft" data-testid="tree-dice">
            {{ diceLabel(chosen) }}
          </p>
          <button
            v-if="action"
            class="ink-button"
            data-testid="tree-action"
            :disabled="chosen.queued === null && chosen.blocked !== null"
            :title="(chosen.queued === null && chosen.blocked) || undefined"
            @click="act"
          >
            {{ action }}
          </button>
          <p v-if="chosen.queued === null && chosen.blocked" class="why" data-testid="tree-why">
            {{ chosen.blocked }}
          </p>
          <p v-else-if="action === 'Mettre en file' && !queueFull" class="soft">
            Elle sera lancée après la recherche en cours (les matériaux sont pris au lancement).
          </p>
        </template>
        <p v-else class="soft">Choisissez un savoir sur la planche.</p>
      </aside>
    </section>
  </div>
</template>

<style scoped>
.backdrop {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  place-items: center;
  background: rgba(40, 30, 20, 0.35);
  padding: 16px;
  z-index: 5;
}
.plate {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: min(1400px, 100%);
  max-height: 100%;
  padding: 12px 16px 14px;
  border-radius: 4px;
}
.top {
  padding-right: 28px;
}
h2 {
  margin: 0;
  font-family: var(--serif);
  font-weight: normal;
  font-size: 26px;
}
.top p {
  margin: 2px 0 0;
  font-size: 14px;
}
.close {
  position: absolute;
  top: 6px;
  right: 10px;
  border: 0;
  background: none;
  font-size: 22px;
  cursor: pointer;
  color: var(--ink);
}
.scroll {
  overflow: auto;
  min-height: 0;
  border: 1px solid var(--paper-edge);
  border-radius: 3px;
  background: var(--paper-dark);
}
svg {
  display: block;
  font-family: var(--sans);
}
.band-0 {
  fill: rgba(150, 110, 60, 0.1);
}
.band-1 {
  fill: rgba(150, 110, 60, 0.03);
}
.band-label {
  font-family: var(--serif);
  font-size: 16px;
  fill: var(--ink);
}
.unreached {
  fill: rgba(58, 44, 30, 0.07);
}
.era-label {
  font-family: var(--serif);
  font-size: 19px;
  fill: var(--ink-soft);
}
.era-label.now {
  fill: var(--ink-red);
}
.era-sub {
  font-size: 12px;
  fill: var(--ink-soft);
}
.gate {
  stroke: var(--ink-red);
  stroke-width: 1.4;
  stroke-dasharray: 2 4;
}
.gate.open {
  opacity: 0.4;
}
.gate-label {
  font-size: 11px;
  fill: var(--ink-red);
}
.link {
  fill: none;
  stroke: var(--ink);
  stroke-width: 1.4;
  stroke-linejoin: round;
  opacity: 0.55;
}
.link.faint {
  opacity: 0.18;
}
.link.hot {
  stroke: var(--ink-red);
  stroke-width: 2.2;
  opacity: 1;
}
.node {
  cursor: pointer;
}
.node:focus-visible {
  outline: 2px solid var(--ink-red);
}
.node .box {
  fill: var(--paper);
  stroke: var(--ink);
  stroke-width: 1.5;
}
.node .outer {
  fill: none;
  stroke: var(--ink-red);
  stroke-width: 1.2;
}
.node.locked .box {
  stroke-dasharray: 5 3;
  stroke: var(--ink-soft);
}
.node.open .box {
  stroke-width: 2;
}
.node.done .box {
  fill: var(--paper-dark);
}
.node.current .box,
.node.queued .box {
  stroke: var(--ink-red);
  stroke-width: 2.2;
}
.node.sel .box {
  stroke-width: 3.2;
}
.node.dim {
  opacity: 0.45;
}
.node text {
  fill: var(--ink);
  font-size: 14px;
  font-weight: 500;
}
.node .sub {
  fill: var(--ink-soft);
  font-size: 11px;
}
.node .bar {
  fill: var(--ink-red);
}
.node .head {
  fill: var(--ink-soft);
  opacity: 0.7;
}
.node .rank {
  font-family: var(--serif);
  font-weight: bold;
  font-size: 12px;
}
.detail {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-height: 64px;
  font-size: 14px;
}
.detail h3 {
  margin: 0;
  font-family: var(--serif);
  font-weight: normal;
  font-size: 20px;
}
.detail p {
  margin: 0;
}
.tag {
  font-family: var(--sans);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--ink-red);
  border: 1.5px solid currentColor;
  border-radius: 2px;
  padding: 0 5px;
  vertical-align: middle;
}
.soft {
  color: var(--ink-soft);
}
.why {
  font-style: italic;
  color: var(--ink-soft);
}
.ink-button {
  font-size: 14px;
  padding: 2px 10px;
}
.ink-button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
