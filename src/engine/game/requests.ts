/** Les demandes des peuples voisins. */
import { REQUESTS, REQUEST_RULES, type RequestKind } from '../content/requests'
import type { ChoiceId } from '../content/choices'
import { RELATION_RULES } from '../content/relations'
import { CONTEST_RULES } from '../content/victories'
import { createRng } from '../core/random'
import { changeStocks, storedFood } from './larders'
import { campOf, emit } from './news'
import { shiftRelation } from './relations'
import type { GameState, People, PeopleRequest } from './state'
import { contestedPath, reachablePeoples } from './victory'

/** Ce qu'accorder la demande en attente coûterait maintenant. */
export function requestCost(
  state: GameState,
  request: PeopleRequest | null = state.request,
): { food: number; silex: number } {
  const people = request && state.peoples.find((p) => p.owner === request.owner)
  if (!request || !people) return { food: 0, silex: 0 }
  const rules = REQUESTS[request.kind]
  let food = 0
  if (rules.rationsPerTheirPerson !== undefined)
    food = Math.min(
      rules.maxRations ?? Infinity,
      Math.max(rules.minRations ?? 0, rules.rationsPerTheirPerson * people.tribe.population),
    )
  if (rules.stockShare !== undefined) food = rules.stockShare * storedFood(state)
  return { food: Math.round(food), silex: rules.silex ?? 0 }
}

export function cannotAnswer(state: GameState, id: ChoiceId): string | null {
  if (id === 'refuser') return null
  if (id !== 'accorder') return 'Aucune décision de ce genre n’est attendue'
  const { food, silex } = requestCost(state)
  if (storedFood(state) < food) return `Il faut ${food} rations en réserve`
  if ((state.tribe.materials.silex ?? 0) < silex) return `Il faut ${silex} silex`
  return null
}

export function answerRequest(state: GameState, granted: boolean, expired: boolean): void {
  const request = state.request!
  state.request = null
  const people = state.peoples.find((p) => p.owner === request.owner)
  if (!people || people.tribe.population <= 0) return
  const rules = REQUESTS[request.kind]
  if (granted) {
    const { food, silex } = requestCost(state, request)
    const stored = storedFood(state)
    if (food > 0 && stored > 0) changeStocks(state, -Math.min(1, food / stored), 'stock')
    people.tribe.food += food
    if (silex > 0) {
      state.tribe.materials.silex = (state.tribe.materials.silex ?? 0) - silex
      people.tribe.materials.silex = (people.tribe.materials.silex ?? 0) + silex
    }
    shiftRelation(people, rules.granted)
    if (request.kind === 'exigence')
      people.truceUntil = state.clock.tick + CONTEST_RULES.truceMonths
  } else {
    shiftRelation(people, -refusedCost(state, people, request.kind))
    // Éconduits, ils n'attendent plus pour venir se servir.
    if (request.kind === 'exigence') delete people.lastRaid
  }
  emit(
    state,
    { type: 'requestAnswered', name: people.name, kind: request.kind, granted, expired },
    campOf(state, people.owner) ?? null,
  )
}

/** Relation perdue en refusant : davantage pour un allié qui éprouve la concorde. */
export function refusedCost(state: GameState, people: People, kind: RequestKind): number {
  const test = people.ally && contestedPath(state) === 'concorde'
  return REQUESTS[kind].refused * (test ? CONTEST_RULES.allies.refusedFactor : 1)
}

/** Les peuples non alliés exigent un tribut quand une voie est disputée ; vrai si l'un vient. */
function demandTribute(state: GameState): boolean {
  if (state.options.peaceful || !contestedPath(state)) return false
  const tick = state.clock.tick
  const people = reachablePeoples(state).find(
    (p) =>
      p.met &&
      !p.ally &&
      (p.truceUntil === undefined || tick >= p.truceUntil) &&
      (p.lastDemand === undefined || tick - p.lastDemand >= CONTEST_RULES.demandSpacingMonths) &&
      !state.raids.some((r) => r.owner === p.owner),
  )
  if (!people) return false
  people.lastDemand = tick
  ask(state, people, 'exigence')
  return true
}

function ask(state: GameState, people: People, kind: RequestKind): void {
  state.request = { owner: people.owner, kind, since: state.clock.tick }
  people.lastRequest = state.clock.tick
  emit(state, { type: 'request', name: people.name, kind }, campOf(state, people.owner) ?? null)
}

/**
 * Les voisins viennent à nous : un peuple rencontré, qui n'est pas hostile, demande parfois
 * quelque chose. Le tirage dépend du monde, du peuple et du mois (rien à sauvegarder).
 */
export function diplomacy(state: GameState): void {
  const tick = state.clock.tick
  const pending = state.request
  if (pending) {
    const gone = !state.peoples.some((p) => p.owner === pending.owner && p.tribe.population > 0)
    if (gone) state.request = null
    else if (tick - pending.since >= REQUEST_RULES.months) answerRequest(state, false, true)
    return
  }
  if (state.dilemma || tick < REQUEST_RULES.graceYears * 12) return
  if (state.tribe.population < REQUEST_RULES.minPopulation) return
  if (demandTribute(state)) return
  const testing = contestedPath(state) === 'concorde'
  for (const people of state.peoples) {
    if (!people.met || people.tribe.population <= 0) continue
    if (people.relation <= RELATION_RULES.raidBelow) continue
    const test = testing && people.ally
    const spacing = test ? CONTEST_RULES.allies.spacingMonths : REQUEST_RULES.spacingMonths
    if (people.lastRequest !== undefined && tick - people.lastRequest < spacing) continue
    if (state.raids.some((r) => r.owner === people.owner)) continue
    const rng = createRng(`demande:${state.world.seed}:${people.owner}:${tick}`)
    if (rng.next() >= (test ? CONTEST_RULES.allies.chance : REQUEST_RULES.chance)) continue
    // Ils ne demandent pas de silex à qui n'en a pas.
    const kinds = (Object.keys(REQUESTS) as RequestKind[]).filter(
      (k) => k !== 'exigence' && (state.tribe.materials.silex ?? 0) >= (REQUESTS[k].silex ?? 0),
    )
    const kind = kinds[Math.floor(rng.next() * kinds.length)]!
    ask(state, people, kind)
    return
  }
}
