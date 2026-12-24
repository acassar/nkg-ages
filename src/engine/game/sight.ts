/** Ce que voit la tribu : brouillard, rencontres et signes. */
import { Visibility, updateFog } from '../fog/fog'
import { pathBlocked } from '../units/path'
import { bandSight } from '../bands/sight'
import { PLAYER } from '../territory/territory'
import { ALLY_RULES } from '../content/relations'
import { directionTo, smokeSpot, type Point } from '../signs/signs'
import { SIGN_RULES } from '../content/signs'
import { MISSION_RULES } from '../content/missions'
import { bandsOf } from './camps'
import { replanBand } from './movement'
import { campOf, emit } from './news'
import type { Camp, GameState, People } from './state'

/** Met le brouillard à jour ; le terrain découvert peut couper un chemin prévu. */
export function see(state: GameState): void {
  updateFog(state.fog, viewersOf(state))
  for (const band of bandsOf(state)) {
    if (!band.target || band.plannedFog === state.fog.version) continue
    band.plannedFog = state.fog.version
    if (pathBlocked(state.world, state.fog, band, band.path ?? [])) replanBand(state, band)
  }
}

/** Ce qui voit pour la tribu : ses campements seuls, bandes et villages. */
export function viewersOf(state: GameState) {
  const sight = bandSight(state.inventions)
  const allies = new Set(state.peoples.filter((p) => p.ally).map((p) => p.owner))
  const viewers = state.camps
    .filter((c) => c.owner === PLAYER || allies.has(c.owner))
    .map((c) => ({ x: c.x, y: c.y, sight: c.owner === PLAYER ? sight : ALLY_RULES.sight }))
  // Les groupes en mission voient aussi ; les éclaireurs, plus loin.
  for (const party of state.missions)
    viewers.push({
      x: party.x,
      y: party.y,
      sight: sight + (party.kind === 'reconnaitre' ? MISSION_RULES.scoutSight : 0),
    })
  return viewers
}

/**
 * Le joueur rencontre un peuple dès qu'une de ses terres est en vue : on ne regarde que
 * dans le champ de vision des observateurs, quelques centaines de cellules.
 */
export function meetPeoples(state: GameState): void {
  if (!state.peoples.some((p) => !p.met)) return
  const { width, height } = state.world
  const { owner } = state.territory
  for (const v of viewersOf(state)) {
    const r = Math.ceil(v.sight)
    for (let y = Math.max(0, Math.floor(v.y) - r); y <= Math.min(height - 1, v.y + r); y++) {
      for (let x = Math.max(0, Math.floor(v.x) - r); x <= Math.min(width - 1, v.x + r); x++) {
        const o = owner[y * width + x]!
        if (o <= PLAYER || (x + 0.5 - v.x) ** 2 + (y + 0.5 - v.y) ** 2 > v.sight * v.sight) continue
        const people = state.peoples.find((p) => p.owner === o)
        if (!people || people.met) continue
        people.met = true
        // On montre leur camp, ou à défaut la terre aperçue.
        emit(
          state,
          { type: 'peopleMet', name: people.name },
          campOf(state, people.owner) ?? { x: x + 0.5, y: y + 0.5 },
        )
      }
    }
  }
}

/**
 * Les signes d'une présence : les camps abandonnés que la tribu a reconnus, et les fumées
 * d'un peuple pas encore rencontré (annoncées une fois).
 */
export function lookForSigns(state: GameState): void {
  const first = state.peoples[0]
  if (!first) return
  const { width } = state.world
  state.traces.forEach((t, i) => {
    if (first.traces?.includes(i)) return
    if (state.fog.cells[Math.floor(t.y) * width + Math.floor(t.x)] === Visibility.Unknown) return
    first.traces = [...(first.traces ?? []), i]
    const camp = campOf(state, first.owner)
    if (camp && !first.met)
      emit(state, { type: 'abandonedCamp', direction: directionTo(t, camp) }, t)
  })
  for (const people of state.peoples) {
    if (people.met || people.smoke || people.tribe.population <= 0) continue
    const smoke = smokeOf(state, people)
    if (!smoke) continue
    people.smoke = true
    emit(state, { type: 'smoke', direction: directionTo(smoke.from, smoke.at) }, smoke.at)
  }
}

/**
 * La fumée d'un peuple pas encore rencontré, vue du campement du joueur le plus proche, ou
 * null s'ils sont trop loin les uns des autres.
 */
export function smokeOf(state: GameState, people: People): { from: Point; at: Point } | null {
  if (people.met || people.tribe.population <= 0) return null
  let best: { from: Camp; camp: Camp } | null = null
  let bestDistance: number = SIGN_RULES.smokeRadius
  for (const camp of state.camps) {
    if (camp.owner !== people.owner) continue
    for (const from of state.camps) {
      if (from.owner !== PLAYER) continue
      const d = Math.hypot(from.x - camp.x, from.y - camp.y)
      if (d <= bestDistance) {
        bestDistance = d
        best = { from, camp }
      }
    }
  }
  return best && { from: best.from, at: smokeSpot(best.camp) }
}
