/** Événements rares et questions posées à la tribu. */
import { pickEvent, scriptedEvent } from '../events/events'
import { knowledgeEra } from '../inventions/inventions'
import { EVENT_RULES, EVENT_RULES_GLOBAL } from '../content/events'
import { PLAYER } from '../territory/territory'
import {
  CHOICE_RULES,
  DILEMMAS,
  type ChoiceId,
  type ChoiceRules,
  type DilemmaRules,
} from '../content/choices'
import type { Rank } from '../content/rarity'
import { bestRank, rollRank } from '../rarity/rarity'
import { MATERIAL_CAP } from '../content/resources'
import { ANIMAL_RULES, type AnimalKind } from '../content/fauna'
import type { CommandResult } from '../commands'
import { addMaterial } from '../tribe/tribe'
import type { Herd } from '../fauna/fauna'
import { inBounds } from '../world/world'
import { isPassable } from '../units/units'
import { syncMembers } from './camps'
import { campCapacity, changeStocks, storedFood } from './larders'
import { emit } from './news'
import { answerRequest, cannotAnswer } from './requests'
import { advanceResearch } from './research'
import type { Camp, ChoiceEffects, GameState } from './state'

/** Le sort du mois : au plus un événement rare, appliqué tout de suite ou posé en question. */
export function fortune(state: GameState): void {
  const { tribe } = state
  if (tribe.population <= 0 || state.options.rareEvents === false) return
  const tick = state.clock.tick
  expireDilemma(state)
  const drawn = pickEvent(
    {
      month: tick % 12,
      era: knowledgeEra(state.inventions),
      years: tick / 12,
      researching: state.inventions.current !== null,
      pending: state.dilemma !== null || state.request !== null,
    },
    state.eventRng,
  )
  // La question du début passe avant le tirage (qui a lieu quand même).
  const kind = (state.dilemma || state.request ? null : scriptedEvent(tick)) ?? drawn
  if (!kind) return
  const rules = EVENT_RULES[kind]
  const camp = state.camps.find((c) => c.owner === PLAYER)
  // Posée il y a moins de dix ans : on ne redemande pas, et rien ne se passe (hors troupeau).
  const last = state.asked[kind]
  const recent = last !== undefined && tick - last < CHOICE_RULES.spacingMonths
  if (DILEMMAS[kind] && !recent && worthAsking(state, DILEMMAS[kind])) {
    state.asked[kind] = tick
    state.dilemma = { event: kind, since: tick }
    emit(state, { type: 'dilemma', event: kind }, camp ?? null)
    return
  }
  let amount = 0
  let rank: Rank | undefined
  let at: { x: number; y: number } | null = camp ?? null
  const usual = DILEMMAS[kind]?.choices.find((c) => c.id === DILEMMAS[kind]!.fallback)
  if (usual?.herd && camp) {
    const herd = arrivingHerd(state, camp, usual.herd.kind, usual.herd.sizeFactor)
    if (!herd) return
    state.herds.push(herd)
    amount = herd.size
    at = herd
  } else if (rules.food !== undefined) {
    amount = Math.round(changeStocks(state, rules.food, 'capacity'))
    // Réserve déjà pleine : rien à annoncer.
    if (amount === 0) return
  } else if (rules.deposit) {
    const spot = heldSpot(state)
    if (!spot) return
    rank = bestRank(rollRank(state.eventRng), rules.deposit.minRank)
    const id = state.deposits.reduce((m, d) => Math.max(m, d.id), 0) + 1
    state.deposits.push({ id, kind: rules.deposit.kind, ...spot, rank })
    at = { x: spot.x + 0.5, y: spot.y + 0.5 }
  } else if (rules.invention !== undefined && state.inventions.current) {
    advanceResearch(state, rules.invention)
    amount = rules.invention
    at = null
  } else return
  emit(state, { type: 'rare', event: kind, amount, ...(rank ? { rank } : {}) }, at)
}

/**
 * Une question ne se pose que si elle en est une : des réserves pleines ne laissent rien à
 * rapporter d'une battue (moins d'un mois de repas), le troupeau s'installe alors sans rien
 * demander.
 */
function worthAsking(state: GameState, rules: DilemmaRules): boolean {
  return rules.choices.every((c) => {
    if (c.capacityGain !== undefined) return choiceEffects(state, c).food >= state.tribe.population
    // Une réponse qui ne ferait qu'avancer une recherche, sans recherche, ne dit rien.
    const onlyResearch = c.research !== undefined && !c.materials && c.population === undefined
    return !onlyResearch || state.inventions.current !== null
  })
}

/** La réponse de ce nom à l'événement en attente. */
function choiceOf(state: GameState, id: ChoiceId): ChoiceRules | undefined {
  const event = state.dilemma?.event
  return event ? DILEMMAS[event]?.choices.find((c) => c.id === id) : undefined
}

/**
 * Ce que donnerait ce choix maintenant : les mêmes nombres que s'il était fait (le sort des
 * chasseurs mis à part). Sans effet sur la partie.
 */
/** Matériaux qu'un choix fait vraiment entrer : rien de plus que la place en réserve. */
function materialGain(state: GameState, choice: ChoiceRules): number {
  if (!choice.materials) return 0
  const { kind, amount } = choice.materials
  const room = (MATERIAL_CAP[kind] ?? Infinity) - (state.tribe.materials[kind] ?? 0)
  return Math.min(amount, Math.max(0, Math.floor(room)))
}

export function choiceEffects(state: GameState, choice: ChoiceRules): ChoiceEffects {
  const population = state.tribe.population
  const stored = storedFood(state)
  let people = 0
  if (choice.population !== undefined) {
    const count = Math.max(
      choice.minPeople ?? 0,
      Math.min(choice.maxPeople ?? Infinity, Math.round(Math.abs(choice.population) * population)),
    )
    // Un choix n'emporte jamais toute la tribu.
    people = choice.population < 0 ? -Math.min(count, Math.max(0, population - 1)) : count
  }
  let food = 0
  if (choice.stockLoss !== undefined) food -= choice.stockLoss * stored
  if (choice.rationsPerPerson !== undefined) food -= choice.rationsPerPerson * population
  if (choice.rationsPerNewcomer !== undefined)
    food -= Math.min(stored, choice.rationsPerNewcomer * Math.max(0, people))
  if (choice.capacityGain !== undefined) {
    for (const c of state.camps) {
      if (c.owner !== PLAYER) continue
      const capacity = campCapacity(state, c)
      const room = Math.max(0, capacity - (c.larder?.food ?? 0))
      food += Math.min(room, choice.capacityGain * capacity)
    }
  }
  return {
    food: Math.round(food) || 0,
    people,
    silex: materialGain(state, choice),
    research: state.inventions.current ? (choice.research ?? 0) : 0,
    herd: choice.herd
      ? Math.round(ANIMAL_RULES[choice.herd.kind].herdSize * choice.herd.sizeFactor)
      : 0,
  }
}

/** Pourquoi ce choix n'est pas possible maintenant, ou null. */
export function cannotChoose(state: GameState, id: ChoiceId): string | null {
  if (!state.dilemma && state.request) return cannotAnswer(state, id)
  const choice = choiceOf(state, id)
  if (!choice) return 'Aucune décision de ce genre n’est attendue'
  const cost = (choice.rationsPerPerson ?? 0) * state.tribe.population
  if (storedFood(state) < cost) return `Il faut ${Math.ceil(cost)} rations en réserve`
  return null
}

export function choose(state: GameState, id: ChoiceId): CommandResult {
  const reason = cannotChoose(state, id)
  if (reason) return { ok: false, reason }
  if (!state.dilemma && state.request) answerRequest(state, id === 'accorder', false)
  else resolveDilemma(state, choiceOf(state, id)!, false)
  return { ok: true }
}

/** Faute de réponse à temps, la tribu fait ce qu'elle aurait fait seule. */
function expireDilemma(state: GameState): void {
  const pending = state.dilemma
  if (!pending || state.clock.tick - pending.since < CHOICE_RULES.months) return
  const rules = DILEMMAS[pending.event]
  if (!rules) state.dilemma = null
  else resolveDilemma(state, choiceOf(state, rules.fallback)!, true)
}

function resolveDilemma(state: GameState, choice: ChoiceRules, expired: boolean): void {
  const event = state.dilemma!.event
  const effects = choiceEffects(state, choice)
  const camp = state.camps.find((c) => c.owner === PLAYER)
  let at: { x: number; y: number } | null = camp ?? null
  state.dilemma = null

  if (choice.stockLoss !== undefined) changeStocks(state, -choice.stockLoss, 'stock')
  if (choice.capacityGain !== undefined) changeStocks(state, choice.capacityGain, 'capacity')
  // Un prix en rations se prend sur chaque réserve, à proportion de ce qu'elle tient.
  const spent = (choice.rationsPerPerson ?? choice.rationsPerNewcomer) ? -effects.food : 0
  const stored = storedFood(state)
  if (spent > 0 && stored > 0) changeStocks(state, -Math.min(1, spent / stored), 'stock')
  if (choice.hunterRisk !== undefined && state.eventRng.next() < choice.hunterRisk) {
    effects.people = -Math.min(1, state.tribe.population - 1) || 0
  }
  state.tribe.population += effects.people
  if (effects.silex > 0 && choice.materials) {
    const { kind } = choice.materials
    addMaterial(state.tribe.materials, kind, effects.silex)
  }
  if (effects.research > 0) advanceResearch(state, effects.research)
  if (choice.herd && camp) {
    const herd = arrivingHerd(state, camp, choice.herd.kind, choice.herd.sizeFactor)
    if (herd) {
      state.herds.push(herd)
      at = herd
    } else effects.herd = 0
  }
  syncMembers(state)
  emit(state, { type: 'chosen', event, choice: choice.id, expired, ...effects }, at)
}

/** Un troupeau arrive sur la terre ferme, à quelques jours de marche du camp. */
function arrivingHerd(
  state: GameState,
  camp: Camp,
  kind: AnimalKind,
  sizeFactor: number,
): Herd | null {
  const { min, max } = EVENT_RULES_GLOBAL.herdDistance
  for (let attempt = 0; attempt < 24; attempt++) {
    const angle = state.eventRng.range(0, Math.PI * 2)
    const dist = state.eventRng.range(min, max)
    const x = Math.floor(camp.x + Math.cos(angle) * dist) + 0.5
    const y = Math.floor(camp.y + Math.sin(angle) * dist) + 0.5
    if (!inBounds(state.world, Math.floor(x), Math.floor(y))) continue
    if (!isPassable(state.world, Math.floor(x), Math.floor(y))) continue
    const size = Math.round(ANIMAL_RULES[kind].herdSize * sizeFactor)
    // Les troupeaux ont leur propre suite d'identifiants (voir placeHerds).
    const id = state.herds.reduce((m, h) => Math.max(m, h.id), 0) + 1
    return { id, kind, x, y, size, goal: { x, y } }
  }
  return null
}

/** Une cellule du territoire du joueur sans gisement, tirée au sort. */
function heldSpot(state: GameState): { x: number; y: number } | null {
  const { owner, width } = state.territory
  const taken = new Set(state.deposits.map((d) => d.y * width + d.x))
  const spots: number[] = []
  for (let i = 0; i < owner.length; i++) if (owner[i] === PLAYER && !taken.has(i)) spots.push(i)
  if (spots.length === 0) return null
  const i = state.eventRng.pick(spots)
  return { x: i % width, y: Math.floor(i / width) }
}
