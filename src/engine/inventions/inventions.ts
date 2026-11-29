import { ERA_GATE, ERAS, eraIndex, eraWith, type EraId } from '../content/eras'
import type { Rank } from '../content/rarity'
import {
  INVENTION_KINDS,
  INVENTION_RULES,
  INVENTION_WORK,
  type InventionKind,
} from '../content/inventions'
import {
  DISCOVERY_RULES,
  PRACTICE_KINDS,
  PRACTICE_PACE,
  PRACTICE_RULES,
  type PracticeKind,
} from '../content/practice'
import { RESOURCE_RULES, type ResourceKind } from '../content/resources'
import type { Rng } from '../core/random'
import { bestRank, rollRankWithDice, statAt, type RankedStat } from '../rarity/rarity'

export interface InventionsState {
  /** Meilleur rang obtenu pour chaque invention faite. */
  ranks: Partial<Record<InventionKind, Rank>>
  /** Nombre de fois qu'une invention a été faite (renchérit la suivante). */
  attempts: Partial<Record<InventionKind, number>>
  /** Recherche en cours, une à la fois. */
  current: { kind: InventionKind; progress: number; work: number } | null
  /** Recherches prévues après celle en cours, dans l'ordre (au plus `INVENTION_WORK.queue`). */
  queue: InventionKind[]
  /** Niveau de chaque pratique (0 à 1), qui suit ce que fait la tribu mois après mois. */
  practice: Partial<Record<PracticeKind, number>>
  /** Travail déjà fait par la pratique, pour les savoirs pas encore lancés ni faits. */
  practiced: Partial<Record<InventionKind, number>>
  /** Semaines de marche des bandes ce mois-ci (mesure de la pratique « marche »). */
  walked: number
  /** Savoirs secrets déjà découverts (voir `DISCOVERY_RULES`). */
  discovered: Partial<Record<InventionKind, true>>
  /** Mois de rumeur écoulés pour les savoirs secrets à portée. */
  rumor: Partial<Record<InventionKind, number>>
}

export function createInventions(): InventionsState {
  return {
    ranks: {},
    attempts: {},
    current: null,
    queue: [],
    practice: {},
    practiced: {},
    walked: 0,
    discovered: {},
    rumor: {},
  }
}

/** Le savoir peut-il être secret ? Ceux liés à une pratique, hors savoirs clés. */
export function canBeSecret(kind: InventionKind): boolean {
  const rules = INVENTION_RULES[kind]
  return rules.practice !== undefined && rules.key !== true
}

/** Le savoir est-il encore secret pour la tribu ? */
export function isSecret(state: InventionsState, kind: InventionKind): boolean {
  return canBeSecret(kind) && state.discovered[kind] !== true && state.ranks[kind] === undefined
}

/** Tous les savoirs qui peuvent être secrets, découverts (vieilles sauvegardes, tests). */
export function allDiscovered(): Partial<Record<InventionKind, true>> {
  return Object.fromEntries(INVENTION_KINDS.filter(canBeSecret).map((k) => [k, true]))
}

/** Comment un savoir a été découvert : par sa pratique, ou par la rumeur. */
export type DiscoveryWay = 'pratique' | 'rumeur'

/**
 * Un mois de découvertes, après la mesure des pratiques : un savoir secret dont la pratique
 * atteint `DISCOVERY_RULES.practiceLevel` se révèle ; sinon, s'il est à portée (prérequis
 * faits, ère atteinte, palier), sa rumeur avance et le révèle au bout de `rumorMonths`.
 * Rend les savoirs découverts ce mois-ci.
 */
export function tickDiscoveries(
  state: InventionsState,
): { kind: InventionKind; way: DiscoveryWay }[] {
  const found: { kind: InventionKind; way: DiscoveryWay }[] = []
  for (const kind of INVENTION_KINDS) {
    if (!isSecret(state, kind)) continue
    const practice = INVENTION_RULES[kind].practice!
    let way: DiscoveryWay | null = null
    if (practiceLevel(state, practice) >= DISCOVERY_RULES.practiceLevel) way = 'pratique'
    else if (knowledgeBlock(state, kind, []) === null) {
      const months = (state.rumor[kind] ?? 0) + 1
      if (months >= DISCOVERY_RULES.rumorMonths) way = 'rumeur'
      else state.rumor[kind] = months
    }
    if (way === null) continue
    state.discovered[kind] = true
    delete state.rumor[kind]
    found.push({ kind, way })
  }
  return found
}

/** Mois de rumeur restants avant qu'un savoir secret apparaisse, ou null s'il n'est pas à portée. */
export function rumorMonthsLeft(state: InventionsState, kind: InventionKind): number | null {
  if (!isSecret(state, kind) || knowledgeBlock(state, kind, []) !== null) return null
  return DISCOVERY_RULES.rumorMonths - (state.rumor[kind] ?? 0)
}

/** Le savoir clé qui fait entrer dans cette ère, ou undefined pour la première. */
export function keyOf(era: EraId): InventionKind | undefined {
  return INVENTION_KINDS.find((k) => INVENTION_RULES[k].key && INVENTION_RULES[k].era === era)
}

/** Savoirs faits (ou supposés faits) : ceux qui ont un rang, plus `planned`. */
function doneWith(state: InventionsState, planned: readonly InventionKind[]): Set<InventionKind> {
  const done = new Set(INVENTION_KINDS.filter((k) => state.ranks[k] !== undefined))
  for (const k of planned) done.add(k)
  return done
}

/** On est entré dans l'ère : c'est la première, ou son savoir clé est fait. */
export function eraReached(state: InventionsState, era: EraId): boolean {
  const key = keyOf(era)
  return key === undefined || state.ranks[key] !== undefined
}

/** La dernière ère où la tribu est entrée par ses savoirs. */
export function knowledgeEra(state: InventionsState): EraId {
  let era = ERAS[0]!.id
  for (const e of ERAS) if (eraReached(state, e.id)) era = e.id
  return era
}

/**
 * Palier pour entrer dans une ère : savoirs de l'ère d'avant faits, et combien il en faut
 * (`ERA_GATE.previous`, ou tous si l'ère d'avant en compte moins). Null pour la première.
 */
export function eraGate(
  state: InventionsState,
  era: EraId,
  planned: readonly InventionKind[] = [],
): { have: number; need: number } | null {
  const index = eraIndex(era)
  if (index <= 0) return null
  const previous = ERAS[index - 1]!.id
  const kinds = INVENTION_KINDS.filter((k) => INVENTION_RULES[k].era === previous)
  const done = doneWith(state, planned)
  return {
    have: kinds.filter((k) => done.has(k)).length,
    need: Math.min(ERA_GATE.previous, kinds.length),
  }
}

/**
 * Ce qui empêche de chercher ce savoir, hors matériaux et recherche en cours : rang S,
 * prérequis, ère pas encore atteinte, palier. `planned` : savoirs qu'on suppose faits
 * (celui en cours et la file, pour prévoir la suite).
 */
function knowledgeBlock(
  state: InventionsState,
  kind: InventionKind,
  planned: readonly InventionKind[],
): string | null {
  if (state.ranks[kind] === 'S') return 'Déjà au meilleur rang'
  const rules = INVENTION_RULES[kind]
  const done = doneWith(state, planned)
  const missing = (rules.requires ?? []).filter((k) => !done.has(k))
  if (missing.length > 0)
    return `Il faut d'abord : ${missing.map((k) => (isSecret(state, k) ? 'un savoir secret' : INVENTION_RULES[k].name)).join(', ')}`
  const era = ERAS[eraIndex(rules.era)]!
  if (rules.key) {
    const gate = eraGate(state, rules.era, planned)
    if (gate && gate.have < gate.need) {
      const previous = ERAS[eraIndex(rules.era) - 1]!
      return `Il faut ${gate.need} savoirs ${eraWith(previous, 'de')} (${gate.have} faits)`
    }
    return null
  }
  const key = keyOf(rules.era)
  if (key && !done.has(key))
    return `Il faut d'abord entrer ${eraWith(era, 'dans')} (${INVENTION_RULES[key].name})`
  return null
}

/** Les matériaux manquent pour le prochain essai : lequel, ou null. */
function materialsBlock(
  state: InventionsState,
  kind: InventionKind,
  stock: Partial<Record<ResourceKind, number>>,
): string | null {
  const { materials } = nextCost(state, kind)
  for (const [k, need] of Object.entries(materials) as [ResourceKind, number][])
    if ((stock[k] ?? 0) < need) return `Il faut ${need} ${RESOURCE_RULES[k].name.toLowerCase()}`
  return null
}

/** Coût du prochain essai d'une invention : travail et matériaux. */
export function nextCost(
  state: InventionsState,
  kind: InventionKind,
): { work: number; materials: Partial<Record<ResourceKind, number>> } {
  const factor = INVENTION_WORK.retryFactor ** (state.attempts[kind] ?? 0)
  const rules = INVENTION_RULES[kind]
  const materials: Partial<Record<ResourceKind, number>> = {}
  for (const [k, v] of Object.entries(rules.cost) as [ResourceKind, number][])
    materials[k] = Math.ceil(v * factor)
  return { work: Math.ceil(rules.work * factor), materials }
}

/** Raison donnée pour un savoir encore secret. */
export const SECRET_BLOCK = 'Savoir encore secret'

/** Pourquoi l'invention ne peut pas être lancée, ou null si elle le peut. */
export function cannotStart(
  state: InventionsState,
  kind: InventionKind,
  stock: Partial<Record<ResourceKind, number>>,
): string | null {
  if (state.current) return 'Une invention est déjà en cours'
  if (isSecret(state, kind)) return SECRET_BLOCK
  return knowledgeBlock(state, kind, []) ?? materialsBlock(state, kind, stock)
}

/** Savoirs déjà prévus : celui en cours puis la file. */
function plannedOf(state: InventionsState): InventionKind[] {
  return state.current ? [state.current.kind, ...state.queue] : [...state.queue]
}

/**
 * Pourquoi l'invention ne peut pas être mise en file, ou null si elle le peut. Ses prérequis
 * peuvent être en cours ou plus tôt dans la file ; les matériaux ne sont pris qu'au lancement.
 */
export function cannotQueue(state: InventionsState, kind: InventionKind): string | null {
  if (isSecret(state, kind)) return SECRET_BLOCK
  const planned = plannedOf(state)
  if (planned.includes(kind)) return 'Déjà prévue'
  if (state.queue.length >= INVENTION_WORK.queue)
    return `La file est pleine (${INVENTION_WORK.queue} recherches)`
  return knowledgeBlock(state, kind, planned)
}

/** Met une invention en file. À n'appeler que si cannotQueue rend null. */
export function queueInvention(state: InventionsState, kind: InventionKind): void {
  state.queue.push(kind)
}

/**
 * Retire une invention de la file. Celles qui la suivaient et en avaient besoin (prérequis,
 * palier d'ère) partent aussi. Rend les savoirs retirés.
 */
export function unqueueInvention(state: InventionsState, kind: InventionKind): InventionKind[] {
  if (!state.queue.includes(kind)) return []
  const removed = [kind]
  const kept: InventionKind[] = []
  for (const k of state.queue) {
    if (k === kind) continue
    const planned = [...(state.current ? [state.current.kind] : []), ...kept]
    if (knowledgeBlock(state, k, planned) === null) kept.push(k)
    else removed.push(k)
  }
  state.queue = kept
  return removed
}

/**
 * Sans recherche en cours, lance la première de la file si on a ses matériaux (sinon elle
 * attend). Une invention de la file devenue impossible (ce qui ne devrait pas arriver) est
 * retirée. Rend l'invention lancée, ou null.
 */
export function startQueued(
  state: InventionsState,
  stock: Partial<Record<ResourceKind, number>>,
): InventionKind | null {
  while (!state.current && state.queue.length > 0) {
    const head = state.queue[0]!
    if (knowledgeBlock(state, head, []) !== null) {
      state.queue.shift()
      continue
    }
    if (materialsBlock(state, head, stock) !== null) return null
    state.queue.shift()
    startInvention(state, head, stock)
    return head
  }
  return null
}

/** Lance une invention : prélève les matériaux. À n'appeler que si cannotStart rend null. */
export function startInvention(
  state: InventionsState,
  kind: InventionKind,
  stock: Partial<Record<ResourceKind, number>>,
): void {
  const { work, materials } = nextCost(state, kind)
  for (const [k, need] of Object.entries(materials) as [ResourceKind, number][])
    stock[k] = (stock[k] ?? 0) - need
  // Ce que la pratique avait déjà fait compte d'emblée.
  const head = Math.min(work * PRACTICE_PACE.passiveCap, state.practiced[kind] ?? 0)
  delete state.practiced[kind]
  state.current = { kind, progress: head, work }
}

/** Points de travail produits en un mois par la tribu. */
export function workPerMonth(population: number): number {
  if (population <= 0) return 0
  return INVENTION_WORK.base + population / INVENTION_WORK.peoplePerPoint
}

/**
 * Un mois de recherche. Rend l'invention achevée et son rang tiré (le meilleur est
 * gardé), ou null. `dice` : dés du tirage pour une invention (voir `inventionDice`).
 */
export function tickInventions(
  state: InventionsState,
  population: number,
  rng: Rng,
  /** Travail en plus (0,2 = +20 %) : écriture, cités. */
  boost = 0,
  dice: (kind: InventionKind) => number = () => 1,
): { kind: InventionKind; rank: Rank } | null {
  const current = state.current
  if (!current) return null
  current.progress += workPerMonth(population) * (1 + boost)
  if (current.progress < current.work) return null
  const rank = rollRankWithDice(rng, dice(current.kind))
  const kind = current.kind
  const previous = state.ranks[kind]
  state.ranks[kind] = previous ? bestRank(previous, rank) : rank
  state.attempts[kind] = (state.attempts[kind] ?? 0) + 1
  state.current = null
  return { kind, rank }
}

/** Statistique de l'invention au rang obtenu, ou null si elle n'est pas faite. */
export function inventionStat(state: InventionsState, kind: InventionKind): RankedStat | null {
  const rank = state.ranks[kind]
  return rank ? statAt(INVENTION_RULES[kind].range, rank) : null
}

/** Moyenne de la statistique au rang obtenu, 0 si l'invention n'est pas faite. */
export function inventionMean(state: InventionsState, kind: InventionKind): number {
  return inventionStat(state, kind)?.mean ?? 0
}

/** Niveau d'une pratique, de 0 à 1. */
export function practiceLevel(state: InventionsState, kind: PracticeKind): number {
  return state.practice[kind] ?? 0
}

/** La pratique liée au savoir est-elle pleine (un dé de plus) ? Faux sans pratique liée. */
export function practiceFull(state: InventionsState, kind: InventionKind): boolean {
  const practice = INVENTION_RULES[kind].practice
  return practice !== undefined && practiceLevel(state, practice) >= PRACTICE_PACE.fullAt
}

/**
 * Le mois de la tribu se mesure : chaque activité, rapportée à ce qui fait une pratique
 * pleine, tire son niveau vers elle (moyenne glissante sur `PRACTICE_PACE.memory` mois).
 */
export function tickPractice(
  state: InventionsState,
  measures: Partial<Record<PracticeKind, number>>,
): void {
  const pull = 1 / PRACTICE_PACE.memory
  for (const kind of PRACTICE_KINDS) {
    const { from = 0, full } = PRACTICE_RULES[kind]
    const target = Math.min(1, Math.max(0, ((measures[kind] ?? 0) - from) / (full - from)))
    const level = practiceLevel(state, kind)
    const next = level + (target - level) * pull
    // Une pratique oubliée s'efface de l'état plutôt que d'y traîner des miettes.
    if (next < 1e-4) delete state.practice[kind]
    else state.practice[kind] = next
  }
}

/**
 * La pratique fait avancer seuls les savoirs qu'elle nourrit et qu'on pourrait chercher (ère
 * atteinte, prérequis faits), jamais faits encore : jusqu'à `PRACTICE_PACE.passiveCap` de leur
 * travail, au rythme de `PRACTICE_PACE.passivePerMonth` pour une pratique pleine. La recherche
 * en cours en profite aussi, sous ce même plafond.
 */
export function advanceByPractice(state: InventionsState): void {
  for (const kind of INVENTION_KINDS) {
    const practice = INVENTION_RULES[kind].practice
    if (practice === undefined || state.ranks[kind] !== undefined) continue
    const level = practiceLevel(state, practice)
    if (level <= 0) continue
    const work = INVENTION_RULES[kind].work
    const cap = work * PRACTICE_PACE.passiveCap
    const gain = work * PRACTICE_PACE.passivePerMonth * level
    const current = state.current
    if (current?.kind === kind) {
      if (current.progress < cap) current.progress = Math.min(cap, current.progress + gain)
      continue
    }
    if (knowledgeBlock(state, kind, []) !== null) continue
    const head = state.practiced[kind] ?? 0
    if (head < cap) state.practiced[kind] = Math.min(cap, head + gain)
  }
}

/** Part du travail d'un savoir déjà faite par la pratique (0 à `passiveCap`). */
export function practicedShare(state: InventionsState, kind: InventionKind): number {
  return (state.practiced[kind] ?? 0) / INVENTION_RULES[kind].work
}
