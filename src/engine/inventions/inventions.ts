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
import { MATERIAL_CAP, RESOURCE_RULES, type ResourceKind } from '../content/resources'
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
  /** Avancée vers la découverte des savoirs secrets à portée, en mois de rumeur. */
  rumor: Partial<Record<InventionKind, number>>
  /** Tick d'entrée dans chaque ère (la première au tick 0) : il règle la date historique. */
  entered: Partial<Record<EraId, number>>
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
    entered: { [ERAS[0]!.id]: 0 },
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
 * Ce qu'un mois apporte à la découverte d'un savoir, en mois de rumeur : 1, ou davantage si
 * la tribu pratique assez (voir `DISCOVERY_RULES`).
 */
function discoveryPace(state: InventionsState, kind: InventionKind): number {
  const { practiceLevel: min, rumorMonths } = DISCOVERY_RULES
  const practiceMonths = DISCOVERY_RULES.practiceMonths[INVENTION_RULES[kind].era]
  const level = practiceLevel(state, INVENTION_RULES[kind].practice!)
  return level >= min ? Math.max(1, (level * rumorMonths) / practiceMonths) : 1
}

/**
 * Un mois de découvertes, après la mesure des pratiques : chaque savoir secret à portée
 * (prérequis faits, ère atteinte, palier) avance, vite s'il est pratiqué, au rythme de la
 * rumeur sinon, et se révèle au bout de `rumorMonths`. Rend les savoirs découverts.
 */
export function tickDiscoveries(
  state: InventionsState,
): { kind: InventionKind; way: DiscoveryWay }[] {
  const found: { kind: InventionKind; way: DiscoveryWay }[] = []
  for (const kind of INVENTION_KINDS) {
    if (!isSecret(state, kind) || knowledgeBlock(state, kind, []) !== null) continue
    const pace = discoveryPace(state, kind)
    const months = (state.rumor[kind] ?? 0) + pace
    if (months < DISCOVERY_RULES.rumorMonths) {
      state.rumor[kind] = months
      continue
    }
    state.discovered[kind] = true
    delete state.rumor[kind]
    found.push({ kind, way: pace > 1 ? 'pratique' : 'rumeur' })
  }
  return found
}

/**
 * Découverte d'un savoir secret à portée : part déjà faite (0 à 1) et mois restants au rythme
 * de la pratique du moment. Null s'il n'est pas secret ou pas encore à portée.
 */
export function discoveryOf(
  state: InventionsState,
  kind: InventionKind,
): { progress: number; monthsLeft: number } | null {
  if (!isSecret(state, kind) || knowledgeBlock(state, kind, []) !== null) return null
  const done = state.rumor[kind] ?? 0
  const { rumorMonths } = DISCOVERY_RULES
  return {
    progress: done / rumorMonths,
    monthsLeft: Math.ceil((rumorMonths - done) / discoveryPace(state, kind)),
  }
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
  const attempts = state.attempts[kind] ?? 0
  const factor = INVENTION_WORK.retryFactor ** attempts
  const rules = INVENTION_RULES[kind]
  const materials: Partial<Record<ResourceKind, number>> = {}
  for (const [k, v] of Object.entries(rules.cost) as [ResourceKind, number][])
    materials[k] = Math.min(Math.ceil(v * factor), MATERIAL_CAP[k] ?? Infinity)
  const work = attempts === 0 ? (rules.firstWork ?? rules.work) : Math.ceil(rules.work * factor)
  return { work, materials }
}

/** Raison donnée pour un savoir encore secret. */
export const SECRET_BLOCK = 'Savoir encore secret'
/** Raison donnée quand le chemin vers un savoir passe par un savoir encore secret. */
export const SECRET_PATH_BLOCK = 'Il faut d’abord découvrir un savoir secret'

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
  const { base, peoplePerPoint, crowd, crowdPeoplePerPoint } = INVENTION_WORK
  return (
    base +
    Math.min(population, crowd) / peoplePerPoint +
    Math.max(0, population - crowd) / crowdPeoplePerPoint
  )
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

/**
 * Chemin vers un savoir : les savoirs à chercher d'abord (prérequis manquants, savoir clé de
 * son ère, savoirs du palier), dans un ordre où chacun est possible après les précédents, puis
 * le savoir lui-même. Ce qui est fait, en cours ou en file compte comme acquis. Pour un palier
 * incomplet, on prend les savoirs de l'ère d'avant les plus rapides à obtenir. Rend une liste
 * vide si le savoir est déjà prévu ou au rang S.
 */
export function pathTo(state: InventionsState, kind: InventionKind): InventionKind[] {
  const planned = plannedOf(state)
  if (planned.includes(kind) || state.ranks[kind] === 'S') return []
  const acquired = doneWith(state, planned)
  const steps: InventionKind[] = []
  /** Savoirs à faire pour obtenir `k` (sans les ajouter), pour comparer des candidats. */
  const missingFor = (k: InventionKind, seen = new Set<InventionKind>()): number => {
    if (acquired.has(k) || steps.includes(k) || seen.has(k)) return 0
    seen.add(k)
    let n = 1
    for (const r of INVENTION_RULES[k].requires ?? []) n += missingFor(r, seen)
    const key = INVENTION_RULES[k].key ? undefined : keyOf(INVENTION_RULES[k].era)
    if (key) n += missingFor(key, seen)
    return n
  }
  const visiting = new Set<InventionKind>()
  const need = (k: InventionKind, target = false): void => {
    if (!target && (acquired.has(k) || steps.includes(k))) return
    // Un cycle (contenu erroné) ne doit pas boucler : on le coupe.
    if (visiting.has(k)) return
    visiting.add(k)
    const rules = INVENTION_RULES[k]
    for (const r of rules.requires ?? []) need(r)
    if (rules.key) {
      const index = eraIndex(rules.era)
      if (index > 0) {
        const previous = ERAS[index - 1]!.id
        const kinds = INVENTION_KINDS.filter((p) => INVENTION_RULES[p].era === previous)
        const gateNeed = Math.min(ERA_GATE.previous, kinds.length)
        const count = () => kinds.filter((p) => acquired.has(p) || steps.includes(p)).length
        while (count() < gateNeed) {
          // Un savoir encore secret ne peut pas servir au palier : on ne le connaît pas.
          const options = kinds.filter(
            (p) => !acquired.has(p) && !steps.includes(p) && p !== k && !isSecret(state, p),
          )
          if (options.length === 0) break
          const before = steps.length
          // Le moins de savoirs à faire, puis le moins de travail, puis l'ordre des données.
          options.sort(
            (a, b) =>
              missingFor(a) - missingFor(b) || INVENTION_RULES[a].work - INVENTION_RULES[b].work,
          )
          need(options[0]!)
          if (steps.length === before) break
        }
      }
    } else {
      const key = keyOf(rules.era)
      if (key) need(key)
    }
    visiting.delete(k)
    steps.push(k)
  }
  need(kind, true)
  return steps
}

/**
 * Ce que ferait la recherche d'un savoir avec ses prérequis : les étapes du chemin
 * (`pathTo`), combien entrent maintenant (la recherche en cours, s'il n'y en a pas, puis les
 * places libres de la file) et, si rien ne peut se faire, pourquoi.
 */
export function planPath(
  state: InventionsState,
  kind: InventionKind,
  stock: Partial<Record<ResourceKind, number>>,
  /** Nouvelle recherche : la file actuelle serait vidée d'abord (la recherche en cours reste). */
  replace = false,
): { steps: InventionKind[]; fits: number; blocked: string | null } {
  if (replace) state = { ...state, queue: [] }
  const steps = pathTo(state, kind)
  if (isSecret(state, kind)) return { steps, fits: 0, blocked: SECRET_BLOCK }
  // Un prérequis encore secret arrête le chemin (la vue ne nomme pas les savoirs secrets).
  if (steps.some((k) => isSecret(state, k))) return { steps, fits: 0, blocked: SECRET_PATH_BLOCK }
  if (steps.length === 0) {
    const blocked = state.ranks[kind] === 'S' ? 'Déjà au meilleur rang' : 'Déjà prévue'
    return { steps, fits: 0, blocked }
  }
  // Le chemin doit être possible pas à pas (ce qui le bloquerait : contenu incohérent).
  const planned = plannedOf(state)
  for (const [i, step] of steps.entries()) {
    const reason = knowledgeBlock(state, step, [...planned, ...steps.slice(0, i)])
    if (reason) return { steps, fits: 0, blocked: reason }
  }
  const free = INVENTION_WORK.queue - state.queue.length + (state.current ? 0 : 1)
  if (free <= 0)
    return { steps, fits: 0, blocked: `La file est pleine (${INVENTION_WORK.queue} recherches)` }
  if (!state.current) {
    const reason = materialsBlock(state, steps[0]!, stock)
    if (reason) return { steps, fits: 0, blocked: reason }
  }
  return { steps, fits: Math.min(free, steps.length), blocked: null }
}

/**
 * Cherche un savoir avec ses prérequis : lance la première étape s'il n'y a pas de recherche
 * en cours, met les suivantes en file tant qu'il y a de la place. À n'appeler que si
 * `planPath` ne rend pas de blocage. Avec `replace`, la file actuelle est d'abord vidée : la
 * recherche en cours continue (son travail n'est pas perdu), la nouvelle passe juste après.
 * Rend les savoirs lancés ou mis en file.
 */
export function followPath(
  state: InventionsState,
  kind: InventionKind,
  stock: Partial<Record<ResourceKind, number>>,
  replace = false,
): InventionKind[] {
  const { steps, fits } = planPath(state, kind, stock, replace)
  if (replace) state.queue = []
  const taken = steps.slice(0, fits)
  for (const step of taken) {
    if (!state.current) startInvention(state, step, stock)
    else queueInvention(state, step)
  }
  return taken
}
