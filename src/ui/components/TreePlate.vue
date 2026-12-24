<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { cssColor, inkOn, RANK_COLORS } from '@/render'
import type { InventionView, RankLetter, TreeEraView } from '@/views/types'
import { useGameStore } from '../stores/game'
import { branchInk, layoutTree, nodeState, TREE_LAYOUT as L } from '../tree'

/**
 * Planche de l'arbre des savoirs : les ères en colonnes, les branches en bandes, comme une
 * planche d'atlas. Un clic choisit un savoir (un second clic le relâche) ; un double-clic le
 * cherche, prérequis compris. Tout passe par le client (commandes `inventPath` et `unqueue`).
 */
const game = useGameStore()
/** Mouvement réduit demandé par le système : les bandes de la recherche restent immobiles. */
const reducedMotion =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches
const selected = ref<string | null>(null)

const inventions = computed(() => game.view?.inventions ?? [])
const tree = computed(() => game.view?.tree ?? null)
const layout = computed(() => (tree.value ? layoutTree(inventions.value, tree.value) : null))
const byKind = computed(() => new Map(inventions.value.map((i) => [i.kind, i])))
const busy = computed(() => inventions.value.some((i) => i.progress !== null))
const queued = computed(() => inventions.value.filter((i) => i.queued !== null).length)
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
/** Étapes que prendrait la recherche du savoir choisi : numérotées sur la planche. */
const planned = computed(() => {
  const inv = chosen.value
  const steps = inv && !inv.path.blocked && inv.path.steps.length > 1 ? inv.path.steps : []
  return new Map(steps.map((k, i) => [k, i + 1]))
})

function rankStyle(rank: RankLetter) {
  return { fill: cssColor(RANK_COLORS[rank]), color: cssColor(inkOn(RANK_COLORS[rank])) }
}

function nameOf(kind: string): string {
  return byKind.value.get(kind)?.name ?? kind
}

/** Libellé du bouton d'action du savoir choisi, ou null s'il n'y en a pas. */
const action = computed(() => {
  const inv = chosen.value
  if (!inv || inv.progress !== null || inv.rank === 'S') return null
  if (inv.queued !== null) return 'Retirer de la file'
  if (inv.secret) return 'Encore secret'
  const before = inv.path.steps.length - 1
  if (before > 0) return `Chercher avec ${before} prérequis`
  if (busy.value) return 'Mettre en file'
  return inv.rank ? 'Perfectionner' : 'Inventer'
})

const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 })

/** « 2 dés (la pratique pleine) : B ou mieux 31 % », pour le prochain tirage du rang. */
function diceLabel(inv: InventionView): string {
  const word = inv.dice > 1 ? 'dés' : 'dé'
  const why = inv.diceReasons.length ? ` (${inv.diceReasons.join(', ')})` : ''
  return `${inv.dice} ${word}${why}, on garde le meilleur`
}

/** Cherche le savoir, prérequis compris (ou le retire de la file). */
function act() {
  const inv = chosen.value
  if (!inv) return
  if (inv.queued !== null) void game.unqueue(inv.kind)
  else void game.inventPath(inv.kind)
}

/** Clic : choisit le savoir, ou le relâche s'il l'était. Le second clic d'un double est ignoré. */
function onClick(kind: string, event?: MouseEvent) {
  if ((event?.detail ?? 1) > 1) return
  selected.value = selected.value === kind ? null : kind
}

/**
 * Clic ailleurs sur la planche (hors d'un savoir, de la fiche et des boutons) : relâche le
 * savoir choisi.
 */
function onPlateClick(event: MouseEvent) {
  const target = event.target as Element | null
  if (target?.closest('.node, .detail, button')) return
  selected.value = null
}

/**
 * Double-clic : choisit le savoir et en fait la nouvelle recherche. La file actuelle est
 * remplacée par son chemin ; la recherche en cours continue. Rien sur un savoir en cours ou
 * déjà en file (pas de retrait par mégarde). Le moteur refuse ce qui ne se peut pas.
 */
async function onDoubleClick(kind: string) {
  selected.value = kind
  const inv = byKind.value.get(kind)
  if (!inv || inv.queued !== null || inv.progress !== null || inv.secret) return
  const before = inventions.value
    .filter((i) => i.queued !== null)
    .sort((a, b) => a.queued! - b.queued!)
    .map((i) => i.kind)
  if (!(await game.inventPath(kind, true))) return
  // La file d'avant est remplacée : on le dit, avec ce qui en est sorti.
  const kept = new Set(inventions.value.filter((i) => i.queued !== null).map((i) => i.kind))
  const dropped = before.filter((k) => !kept.has(k))
  if (dropped.length > 0)
    flash(
      `File remplacée : ${dropped.map(nameOf).join(', ')} retiré${dropped.length > 1 ? 's' : ''}.`,
    )
}

/** Court message en bas de la planche (file remplacée), qui s'efface seul. */
const toast = ref<string | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null
function flash(message: string) {
  if (toastTimer) clearTimeout(toastTimer)
  toast.value = message
  toastTimer = setTimeout(() => (toast.value = null), 3500)
}

/**
 * Sous le nom d'un savoir : sa place dans la file, fait, l'indice d'un savoir secret, étapes
 * manquantes ou savoir clé.
 */
function subOf(inv: InventionView): string {
  if (inv.queued !== null) return `en file (${inv.queued})`
  if (inv.rank) return 'fait'
  if (inv.secret) return inv.practice?.short ?? ''
  if (inv.path.blocked) return inv.key ? 'savoir clé' : ''
  const before = inv.path.steps.length - 1
  if (before > 0) return `${before} avant${inv.key ? ' · clé' : ''}`
  return inv.key ? 'savoir clé' : ''
}

/** Durée de rumeur lisible : « 3 ans », « 8 mois ». */
function yearsOf(months: number): string {
  if (months < 12) return `${months} mois`
  const years = Math.ceil(months / 12)
  return `${years} an${years > 1 ? 's' : ''}`
}

/** État d'un prérequis dans la fiche : fait, prévu (en cours ou en file) ou à faire. */
function reqState(kind: string): 'done' | 'planned' | 'missing' {
  const inv = byKind.value.get(kind)
  if (!inv) return 'missing'
  if (inv.rank) return 'done'
  return inv.progress !== null || inv.queued !== null ? 'planned' : 'missing'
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
function branchName(id: string): string {
  return tree.value?.branches.find((b) => b.id === id)?.name ?? id
}

function close() {
  game.toggleTree(false)
}
function onKey(event: KeyboardEvent) {
  if (game.treeOpen && event.code === 'Escape') close()
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  if (toastTimer) clearTimeout(toastTimer)
})
</script>

<template>
  <div v-if="game.treeOpen && layout && tree" class="backdrop" @click.self="close">
    <section
      class="plate parchment"
      role="dialog"
      aria-modal="true"
      aria-label="Arbre des savoirs"
      data-testid="tree"
      @click="onPlateClick"
    >
      <header class="top">
        <h2>Arbre des savoirs</h2>
        <p class="soft">
          Clic : voir un savoir · second clic ou clic dans le vide : le relâcher · double-clic : en
          faire la nouvelle recherche, prérequis compris (la file est remplacée). File :
          {{ queued }} / {{ tree.queueSize }}.
        </p>
        <ul class="legend" aria-label="Légende">
          <li><span class="swatch s-open" />possible maintenant</li>
          <li><span class="swatch s-locked" />il manque quelque chose</li>
          <li><span class="swatch s-done" />fait</li>
          <li><span class="swatch s-current" />en cours ou en file</li>
          <li><span class="swatch s-secret" />secret : pas encore entrevu</li>
        </ul>
        <button class="close" aria-label="Fermer" data-testid="close-tree" @click="close">×</button>
      </header>
      <p v-if="toast" class="toast" role="status" data-testid="tree-toast">{{ toast }}</p>
      <div class="scroll">
        <svg
          :viewBox="`0 0 ${layout.width} ${layout.height}`"
          :width="layout.width"
          :height="layout.height"
          role="img"
          aria-label="Savoirs, par ère et par branche"
        >
          <defs>
            <!-- Bandes bleues qui défilent sur le savoir en cours (et, plus pâles, sur la file). -->
            <pattern
              id="busy-stripes"
              width="16"
              height="16"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(-35)"
            >
              <rect width="7" height="16" class="busy-band" />
              <animateTransform
                v-if="!reducedMotion"
                attributeName="patternTransform"
                type="translate"
                additive="sum"
                from="0 0"
                to="16 0"
                dur="1.1s"
                repeatCount="indefinite"
              />
            </pattern>
            <!-- Hachures des savoirs secrets : un pli scellé sur le parchemin. -->
            <pattern
              id="secret-hatch"
              width="8"
              height="8"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="8" height="8" class="hatch-bg" />
              <rect width="4" height="8" class="hatch-line" />
            </pattern>
          </defs>
          <g
            v-for="(band, i) in layout.bands"
            :key="band.id"
            :style="{ color: branchInk(band.id) }"
          >
            <rect
              :x="0"
              :y="band.y"
              :width="layout.width"
              :height="band.height"
              :class="['band', `band-${i % 2}`]"
            />
            <rect :x="0" :y="band.y" width="5" :height="band.height" class="band-edge" />
            <text :x="16" :y="band.y + band.height / 2 + 5" class="band-label">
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
            :style="{ stroke: branchInk(byKind.get(link.from)!.branch) }"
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
              nodeState(byKind.get(node.kind)!),
              {
                key: byKind.get(node.kind)!.key,
                sel: node.kind === selected,
                dim: selected !== null && !lineage.has(node.kind) && !planned.has(node.kind),
              },
            ]"
            :style="{ color: branchInk(byKind.get(node.kind)!.branch) }"
            :transform="`translate(${node.x - L.nodeWidth / 2},${node.y - L.nodeHeight / 2})`"
            tabindex="0"
            role="button"
            :aria-label="byKind.get(node.kind)!.name"
            :aria-pressed="node.kind === selected"
            :data-testid="`tree-${node.kind}`"
            :data-state="nodeState(byKind.get(node.kind)!)"
            @click="onClick(node.kind, $event)"
            @dblclick="onDoubleClick(node.kind)"
            @keydown.enter.prevent="onDoubleClick(node.kind)"
            @keydown.space.prevent="onClick(node.kind)"
          >
            <rect
              v-if="byKind.get(node.kind)!.key"
              class="outer"
              x="-4"
              y="-4"
              :width="L.nodeWidth + 8"
              :height="L.nodeHeight + 8"
              rx="7"
            />
            <rect class="box" x="0" y="0" :width="L.nodeWidth" :height="L.nodeHeight" rx="5" />
            <rect
              v-if="
                byKind.get(node.kind)!.progress !== null || byKind.get(node.kind)!.queued !== null
              "
              class="busy"
              x="0"
              y="0"
              :width="L.nodeWidth"
              :height="L.nodeHeight"
              rx="5"
              :data-testid="`tree-busy-${node.kind}`"
            />
            <path
              class="stripe"
              :d="`M6,0 V${L.nodeHeight} H5 A5,5 0 0 1 0,${L.nodeHeight - 5} V5 A5,5 0 0 1 5,0 Z`"
            />
            <text
              :x="L.nodeWidth / 2 + 3"
              :y="
                subOf(byKind.get(node.kind)!) || byKind.get(node.kind)!.progress !== null ? 17 : 25
              "
              text-anchor="middle"
              class="name"
            >
              {{ byKind.get(node.kind)!.secret ? '?' : byKind.get(node.kind)!.name }}
            </text>
            <rect
              v-if="byKind.get(node.kind)!.progress !== null"
              class="bar"
              x="12"
              :y="L.nodeHeight - 10"
              :width="(L.nodeWidth - 22) * byKind.get(node.kind)!.progress!"
              height="4"
              rx="2"
            />
            <text v-else :x="L.nodeWidth / 2 + 3" y="32" text-anchor="middle" class="sub">
              {{ subOf(byKind.get(node.kind)!) }}
            </text>
            <rect
              v-if="
                byKind.get(node.kind)!.progress === null &&
                !byKind.get(node.kind)!.secret &&
                byKind.get(node.kind)!.practiced > 0
              "
              class="head"
              x="12"
              :y="L.nodeHeight - 4"
              :width="(L.nodeWidth - 22) * byKind.get(node.kind)!.practiced"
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
            <g
              v-if="planned.has(node.kind)"
              class="step"
              :transform="`translate(-6,-6)`"
              :data-testid="`tree-step-${node.kind}`"
            >
              <circle r="9" cx="0" cy="0" />
              <text x="0" y="4" text-anchor="middle">{{ planned.get(node.kind) }}</text>
            </g>
          </g>
        </svg>
      </div>
      <aside
        class="detail"
        aria-live="polite"
        data-testid="tree-detail"
        :style="chosen ? { '--branch': branchInk(chosen.branch) } : undefined"
      >
        <template v-if="chosen">
          <div class="card-main">
            <p class="kicker">
              <span class="chip-branch">{{ branchName(chosen.branch) }}</span>
              {{ eraName(chosen.era) }}
              <span v-if="chosen.key" class="tag">savoir clé</span>
            </p>
            <h3>
              {{ chosen.name }}
              <span
                v-if="chosen.rank"
                class="rank-badge"
                :style="{
                  background: rankStyle(chosen.rank).fill,
                  color: rankStyle(chosen.rank).color,
                }"
                >{{ chosen.rank }}</span
              >
            </h3>
            <p v-if="chosen.stat" class="stat">{{ chosen.stat }}</p>
            <p v-if="chosen.property" class="stat" data-testid="property">{{ chosen.property }}</p>
            <p class="desc">{{ chosen.description }}</p>
          </div>
          <dl class="card-facts">
            <dt>Prérequis</dt>
            <dd>
              <span v-if="chosen.requires.length === 0" class="soft">aucun</span>
              <span
                v-for="r in chosen.requires"
                :key="r"
                :class="['req', reqState(r)]"
                :data-testid="`tree-req-${r}`"
                >{{ reqState(r) === 'done' ? '✓ ' : '' }}{{ nameOf(r) }}</span
              >
            </dd>
            <template v-if="chosen.cost.length && !chosen.secret">
              <dt>Coût</dt>
              <dd>
                <span v-for="c in chosen.cost" :key="c" class="cost">{{ c }}</span>
              </dd>
            </template>
            <template v-if="chosen.secret && chosen.practice">
              <dt>Le découvrir</dt>
              <dd data-testid="tree-discover">
                <span class="meter" :title="percent.format(chosen.practice.level)">
                  <span
                    :style="{
                      width: `${Math.min(1, chosen.practice.level / chosen.discoverAt) * 100}%`,
                    }"
                  />
                </span>
                {{ chosen.practice.name }} : il se révélera quand la tribu s’y sera essayée ({{
                  percent.format(Math.min(1, chosen.practice.level / chosen.discoverAt))
                }}).
                <template v-if="chosen.rumorMonths !== null">
                  Sinon, la rumeur l’apportera dans {{ yearsOf(chosen.rumorMonths) }}.
                </template>
              </dd>
            </template>
            <template v-else-if="chosen.practice">
              <dt>Pratique</dt>
              <dd data-testid="tree-practice">
                <span class="meter" :title="percent.format(chosen.practice.level)">
                  <span :style="{ width: `${chosen.practice.level * 100}%` }" />
                </span>
                Pratique : {{ chosen.practice.name.toLowerCase() }},
                {{ percent.format(chosen.practice.level)
                }}{{ chosen.practice.full ? ' (pleine)' : '' }}.
                <template v-if="chosen.practiced > 0">
                  Déjà {{ percent.format(chosen.practiced) }} du travail fait.
                </template>
              </dd>
            </template>
            <template v-if="chosen.rank !== 'S' && !chosen.secret">
              <dt>Rang</dt>
              <dd data-testid="tree-dice">
                Tiré avec {{ diceLabel(chosen) }} :
                <strong>B ou mieux {{ percent.format(chosen.goodOdds) }}</strong>
              </dd>
            </template>
          </dl>
          <div class="card-act">
            <p v-if="chosen.progress !== null" class="soft">
              En cours, encore {{ chosen.monthsLeft }} mois.
            </p>
            <button
              v-if="action"
              class="ink-button primary"
              data-testid="tree-action"
              :disabled="chosen.queued === null && chosen.path.blocked !== null"
              :title="(chosen.queued === null && chosen.path.blocked) || undefined"
              @click="act"
            >
              {{ action }}
            </button>
            <p
              v-if="action && chosen.queued === null && chosen.path.blocked"
              class="why"
              data-testid="tree-why"
            >
              {{ chosen.path.blocked }}
            </p>
            <template v-else-if="action && chosen.queued === null">
              <ol v-if="chosen.path.steps.length > 1" class="steps" data-testid="tree-path">
                <li
                  v-for="(k, i) in chosen.path.steps"
                  :key="k"
                  :class="{ later: i >= chosen.path.fits }"
                >
                  {{ nameOf(k) }}
                </li>
              </ol>
              <p
                v-if="chosen.path.fits < chosen.path.steps.length"
                class="why"
                data-testid="tree-overflow"
              >
                La file ne tient pas tout : {{ chosen.path.fits }} étape{{
                  chosen.path.fits > 1 ? 's' : ''
                }}
                sur {{ chosen.path.steps.length }} partent maintenant, relancez ensuite.
              </p>
              <p v-else-if="busy" class="soft">
                Après la recherche en cours (les matériaux sont pris au lancement).
              </p>
              <p class="hint">
                Double-clic sur le savoir : nouvelle recherche, la file actuelle est remplacée.
              </p>
            </template>
          </div>
        </template>
        <p v-else class="soft empty">
          Choisissez un savoir sur la planche pour voir ce qu’il apporte.
        </p>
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
  width: fit-content;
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
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
  font-size: 12px;
  color: var(--ink-soft);
}
.legend li {
  display: flex;
  align-items: center;
  gap: 5px;
}
.swatch {
  display: inline-block;
  width: 22px;
  height: 12px;
  border-radius: 3px;
  border: 1.5px solid var(--ink);
  background: var(--paper);
}
.s-open {
  box-shadow: 0 1px 3px rgba(40, 25, 10, 0.35);
  border-width: 2px;
}
.s-locked {
  border-style: dashed;
  border-color: var(--ink-soft);
  opacity: 0.6;
}
.s-done {
  background: #d9c8a0;
}
.s-secret {
  border-style: dotted;
  border-color: var(--ink-soft);
  background: repeating-linear-gradient(45deg, #ddcba3 0 3px, #d4c096 3px 6px);
}
.s-current {
  border-color: var(--ink-red);
  border-width: 2px;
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
.toast {
  position: absolute;
  left: 50%;
  bottom: 200px;
  z-index: 2;
  transform: translateX(-50%);
  margin: 0;
  padding: 5px 14px;
  border-radius: 4px;
  background: var(--leather);
  color: var(--paper);
  font-size: 14px;
  box-shadow: var(--shadow);
  pointer-events: none;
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
.band {
  fill: currentColor;
}
.band-0 {
  opacity: 0.09;
}
.band-1 {
  opacity: 0.04;
}
.band-edge {
  fill: currentColor;
  opacity: 0.8;
}
.band-label {
  font-family: var(--serif);
  font-size: 16px;
  fill: currentColor;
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
  stroke-width: 1.6;
  stroke-linejoin: round;
  opacity: 0.6;
}
.link.faint {
  opacity: 0.15;
}
.link.hot {
  stroke-width: 2.6;
  opacity: 1;
}
.node {
  cursor: pointer;
  outline: none;
  transition: opacity 0.12s;
}
.node:focus-visible .box {
  stroke: var(--ink-red);
  stroke-width: 3;
}
.node .box {
  fill: var(--paper);
  stroke: var(--ink);
  stroke-width: 1.4;
}
.node .stripe {
  fill: currentColor;
}
.node .outer {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-dasharray: 1 0;
}
.node .name {
  fill: var(--ink);
  font-size: 14px;
  font-weight: 600;
}
.node .sub {
  fill: var(--ink-soft);
  font-size: 11px;
}
/* Possible maintenant : net, en relief, liseré plein. */
.node.open .box {
  stroke-width: 2;
  filter: drop-shadow(0 1.5px 2px rgba(40, 25, 10, 0.35));
}
.node.open:hover .box {
  fill: #f6edd6;
}
/* Il manque quelque chose : effacé, pointillé, liseré pâle. */
.node.locked .box {
  fill: rgba(238, 226, 196, 0.55);
  stroke: var(--ink-soft);
  stroke-dasharray: 4 3;
}
.node.locked .stripe {
  opacity: 0.35;
}
.node.locked .name {
  fill: var(--ink-soft);
  font-weight: 500;
}
.node.locked:hover .box {
  fill: rgba(246, 237, 214, 0.8);
}
/* Secret : pli scellé, hachuré, liseré pointillé ; seul un « ? » et l'indice se lisent. */
.node.secret .box {
  fill: url(#secret-hatch);
  stroke: var(--ink-soft);
  stroke-dasharray: 1.5 2.5;
}
.node.secret .stripe {
  opacity: 0.25;
}
.node.secret .name {
  fill: var(--ink-soft);
  font-size: 17px;
}
.node.secret .sub {
  font-style: italic;
}
.hatch-bg {
  fill: #ddcba3;
}
.hatch-line {
  fill: #d4c096;
}
/* Fait : lavis de la couleur de la branche. */
.node.done .box {
  fill: color-mix(in srgb, currentColor 16%, var(--paper));
}
.node .busy {
  fill: url(#busy-stripes);
  pointer-events: none;
}
.node.current .busy {
  opacity: 0.32;
}
.node.queued .busy {
  opacity: 0.13;
}
.busy-band {
  fill: #2e6a99;
}
.node.current .box,
.node.queued .box {
  stroke: var(--ink-red);
  stroke-width: 2.2;
}
.node.sel .box {
  stroke: var(--ink);
  stroke-width: 3.2;
  stroke-dasharray: none;
}
.node.dim {
  opacity: 0.4;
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
.node .step circle {
  fill: var(--ink-red);
  stroke: var(--paper);
  stroke-width: 1.5;
}
.node .step text {
  fill: var(--paper);
  font-size: 11px;
  font-weight: 700;
}
.detail {
  --branch: var(--ink-soft);
  /* La fiche suit la largeur de la planche sans l'élargir. */
  width: 0;
  min-width: 100%;
  display: grid;
  grid-template-columns: minmax(220px, 1.2fr) minmax(240px, 1.5fr) minmax(200px, 1fr);
  gap: 6px 24px;
  align-items: start;
  /* Hauteur fixe : choisir un savoir ne doit pas faire bouger la planche (le double-clic
     tomberait à côté). */
  height: 180px;
  overflow-y: auto;
  padding: 10px 14px 10px 18px;
  border: 1px solid var(--paper-edge);
  border-left: 5px solid var(--branch);
  border-radius: 3px;
  background: rgba(255, 250, 235, 0.45);
  font-size: 14px;
}
.detail p {
  margin: 0;
}
.empty {
  grid-column: 1 / -1;
  align-self: center;
}
.kicker {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--ink-soft);
}
.chip-branch {
  color: var(--branch);
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.detail h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 2px 0;
  font-family: var(--serif);
  font-weight: normal;
  font-size: 23px;
}
.rank-badge {
  font-family: var(--serif);
  font-weight: bold;
  font-size: 14px;
  padding: 0 6px;
  border-radius: 3px;
}
.stat {
  font-weight: 700;
}
.desc {
  color: var(--ink-soft);
}
.card-facts {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 5px 12px;
  margin: 0;
}
.card-facts dt {
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--ink-soft);
  padding-top: 2px;
}
.card-facts dd {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}
.req,
.cost {
  padding: 0 7px;
  border-radius: 10px;
  border: 1px solid var(--paper-edge);
  background: var(--paper);
  font-size: 13px;
}
.req.done {
  border-color: #6f8a4a;
  color: #46612a;
}
.req.planned {
  border-color: var(--ink-red);
  color: var(--ink-red);
}
.req.missing {
  border-style: dashed;
  color: var(--ink-soft);
}
.meter {
  display: inline-block;
  width: 60px;
  height: 6px;
  border-radius: 3px;
  background: rgba(58, 44, 30, 0.15);
  overflow: hidden;
}
.meter span {
  display: block;
  height: 100%;
  background: var(--branch);
}
.card-act {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
}
.steps {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 4px;
  margin: 0;
  padding: 0;
  list-style: none;
  counter-reset: step;
  font-size: 13px;
}
.steps li {
  counter-increment: step;
}
.steps li::before {
  content: counter(step);
  display: inline-block;
  min-width: 16px;
  margin-right: 3px;
  border-radius: 8px;
  background: var(--ink-red);
  color: var(--paper);
  font-size: 11px;
  font-weight: 700;
  text-align: center;
}
.steps li:not(:last-child)::after {
  content: '→';
  margin-left: 4px;
  color: var(--ink-soft);
}
.steps li.later {
  opacity: 0.5;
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
}
.soft {
  color: var(--ink-soft);
}
.why {
  font-style: italic;
  color: var(--ink-soft);
}
.hint {
  font-size: 12px;
  color: var(--ink-soft);
}
.ink-button {
  font-size: 14px;
  padding: 2px 10px;
}
.ink-button.primary {
  font-size: 15px;
  padding: 4px 14px;
}
.ink-button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
@media (max-width: 900px) {
  .detail {
    grid-template-columns: 1fr;
  }
}
</style>
