/** Les épidémies : foyer, morts, contagion et réponses du joueur. */
import { EPIDEMIC_RULES, type EpidemicResponse } from '../content/epidemics'
import {
  careCost,
  densityOf,
  monthlyToll,
  outbreakChance,
  spreadChance,
  type Epidemic,
} from '../epidemics/epidemics'
import { PLAYER } from '../territory/territory'
import type { CommandResult } from '../commands'
import { loseMember, syncMembers } from './camps'
import { changeStocks, storedFood } from './larders'
import { emit } from './news'
import type { Camp, CommandOf, GameState } from './state'

const villagesOf = (state: GameState): Camp[] =>
  state.camps.filter((c) => c.owner === PLAYER && c.village)

const density = (camp: Camp): number =>
  densityOf(camp.members ?? 0, camp.works?.includes('aqueduc'))

/** Le mois d'une épidémie : un foyer peut naître, ou le mal tue et gagne du terrain. */
export function tickEpidemic(state: GameState): void {
  const current = state.epidemics.current
  if (current) spreadAndKill(state, current)
  else maybeOutbreak(state)
}

/** Aucune épidémie en mode paisible, ni sans les coups du sort. */
function maybeOutbreak(state: GameState): void {
  if (state.options.peaceful || state.options.rareEvents === false) return
  if (state.tribe.population < EPIDEMIC_RULES.minPopulation) return
  const { last } = state.epidemics
  if (last !== null && state.clock.tick - last < EPIDEMIC_RULES.cooldownMonths) return
  let origin: Camp | null = null
  for (const camp of villagesOf(state))
    if (
      (camp.members ?? 0) >= EPIDEMIC_RULES.minCrowd &&
      (!origin || density(camp) > density(origin))
    )
      origin = camp
  if (!origin) return
  const chance = outbreakChance(state.tribe.population, density(origin))
  if (state.eventRng.next() < chance) startEpidemic(state, origin)
}

/** Un foyer éclate dans ce village. */
export function startEpidemic(state: GameState, origin: Camp): void {
  state.epidemics.current = {
    since: state.clock.tick,
    sick: [{ campId: origin.id, months: EPIDEMIC_RULES.months }],
    immune: [],
    killed: 0,
    cared: false,
    isolated: false,
  }
  emit(state, { type: 'epidemicStarted', place: origin.name ?? 'un village' }, origin)
}

function spreadAndKill(state: GameState, epidemic: Epidemic): void {
  const villages = villagesOf(state)
  const byId = new Map(villages.map((c) => [c.id, c]))
  // Un village disparu (raid, déménagement) emporte son foyer.
  const sick = epidemic.sick.filter((s) => byId.has(s.campId))
  const touched = new Set([...epidemic.immune, ...sick.map((s) => s.campId)])
  const caught: Camp[] = []
  for (const entry of sick) {
    const source = byId.get(entry.campId)!
    for (const camp of villages) {
      if (touched.has(camp.id)) continue
      if (Math.hypot(camp.x - source.x, camp.y - source.y) > EPIDEMIC_RULES.spreadRange) continue
      if (state.eventRng.next() < spreadChance(density(camp), epidemic.isolated)) {
        touched.add(camp.id)
        caught.push(camp)
      }
    }
    const toll = monthlyToll(
      source.members ?? 0,
      density(source),
      epidemic.cared,
      state.eventRng.next(),
    )
    for (let i = 0; i < toll; i++) loseMember(state, source)
    epidemic.killed += toll
    entry.months--
  }
  epidemic.immune.push(...sick.filter((s) => s.months <= 0).map((s) => s.campId))
  epidemic.sick = [
    ...sick.filter((s) => s.months > 0),
    ...caught.map((c) => ({ campId: c.id, months: EPIDEMIC_RULES.months })),
  ]
  syncMembers(state)
  if (epidemic.sick.length > 0) return
  state.epidemics = { current: null, last: state.clock.tick }
  emit(state, { type: 'epidemicEnded', killed: epidemic.killed, places: epidemic.immune.length })
}

/** Pourquoi cette réponse n'est pas possible maintenant, ou null. */
export function cannotFightEpidemic(state: GameState, response: EpidemicResponse): string | null {
  const current = state.epidemics.current
  if (!current) return 'Aucune épidémie'
  if (response === 'isoler') return current.isolated ? 'Les chemins sont déjà fermés' : null
  // Une commande venue d'ailleurs pourrait nommer n'importe quoi.
  if (response !== 'soigner') return 'Réponse inconnue'
  if (current.cared) return 'Les malades sont déjà soignés'
  const cost = careCost(state.tribe.population)
  return storedFood(state) < cost ? `Il faut ${cost} rations en réserve` : null
}

/** Commande « fightEpidemic ». */
export function fightEpidemic(
  state: GameState,
  command: CommandOf<'fightEpidemic'>,
): CommandResult {
  const reason = cannotFightEpidemic(state, command.response)
  if (reason) return { ok: false, reason }
  const current = state.epidemics.current!
  if (command.response === 'isoler') current.isolated = true
  else {
    const cost = careCost(state.tribe.population)
    // Un prix en rations se prend sur chaque réserve, à proportion de ce qu'elle tient.
    changeStocks(state, -Math.min(1, cost / Math.max(1, storedFood(state))), 'stock')
    current.cared = true
  }
  return { ok: true }
}
