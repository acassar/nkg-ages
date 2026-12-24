/** Calendrier et climat : saisons, années, actes du climat. */
import { FIRST_ERA } from '../content/eras'
import { drawYear, yearFactor } from '../climate/years'
import { inventionMean } from '../inventions/inventions'
import { PLAYER } from '../territory/territory'
import { climateAmplitude } from '../climate/seasons'
import { historicalYear } from '../history/history'
import { CLIMATE_ACTS, type ClimatePhase } from '../content/climateActs'
import { climatePhase, climateStrength, climateSwing, climateYield } from '../climate/acts'
import { Biome } from '../content/biomes'
import { createRng } from '../core/random'
import { placeHerds } from '../fauna/fauna'
import { cellOf } from './grid'
import { emit } from './news'
import type { Camp, GameState } from './state'

export function startYear(): number {
  return FIRST_ERA.startYear
}

/** Tire l'année en cours quand le calendrier change d'année (au premier mois, au chargement). */
export function refreshYear(state: GameState): void {
  const index = Math.floor(state.clock.tick / 12)
  if (state.year.index !== index) state.year = drawYear(state.world, index)
}

/** Multiplicateur de cueillette de l'année en ce point (1 : année normale). Lecture seule. */
export function yearAt(state: GameState, x: number, y: number): number {
  return yearFactor(state.year, state.exposure, state.world, x, y)
}

/**
 * Multiplicateur de l'année pour le joueur : le calendrier amortit les mauvaises années
 * (il ne change rien aux bonnes).
 */
export function playerYearAt(state: GameState, x: number, y: number): number {
  const year = yearAt(state, x, y)
  if (year >= 1) return year
  const shield = Math.min(
    1,
    -(
      inventionMean(state.inventions, 'calendrier') + inventionMean(state.inventions, 'astronomie')
    ) / 100,
  )
  return 1 - (1 - year) * (1 - shield)
}

/** Année de la tribu : moyenne des multiplicateurs de ses campements (1 sans campement). */
export function tribeYear(state: GameState): number {
  const camps = state.camps.filter((c) => c.owner === PLAYER)
  if (camps.length === 0) return 1
  return camps.reduce((sum, c) => sum + playerYearAt(state, c.x, c.y), 0) / camps.length
}

/** Amplitude des saisons au campement : les terres froides ont des hivers plus durs. */
export function campClimate(state: GameState, camp: Camp): number {
  return swung(state, climateAmplitude(state.world.temperature[cellOf(state, camp.x, camp.y)]!))
}

/** Année historique de la partie. */
export function yearOfHistory(state: GameState, tick: number = state.clock.tick): number {
  return historicalYear(tick, state.inventions.entered)
}

/** Phase du climat de la partie, ou null si elle n'a pas d'actes. */
export function climatePhaseOf(state: GameState): ClimatePhase | null {
  return state.options.climateActs === false ? null : climatePhase(yearOfHistory(state))
}

/** Ce que le climat du moment fait à la cueillette et aux moissons (1 : rien). */
export function climateFactor(state: GameState): number {
  if (state.options.climateActs === false) return 1
  return climateYield(yearOfHistory(state), climateStrength(state.world.seed))
}

export function swung(state: GameState, amplitude: number): number {
  if (state.options.climateActs === false) return amplitude
  return climateSwing(amplitude, yearOfHistory(state), climateStrength(state.world.seed))
}

/**
 * Amplitude des saisons pour la tribu : climat moyen de ses campements.
 * Une tribu des terres froides a des hivers plus durs qu'une tribu des tropiques.
 */
export function climateOf(state: GameState): number {
  const camps = state.camps.filter((c) => c.owner === PLAYER)
  if (camps.length === 0) return swung(state, climateAmplitude(0.5))
  let sum = 0
  for (const c of camps) {
    const i = Math.floor(c.y) * state.world.width + Math.floor(c.x)
    sum += state.world.temperature[i]!
  }
  return swung(state, climateAmplitude(sum / camps.length))
}

/**
 * Le climat bascule au mois où l'année historique passe un seuil. Au réchauffement, les
 * mammouths des plaines se retirent vers le froid et d'autres troupeaux arrivent.
 */
export function turnClimate(state: GameState): void {
  if (state.options.climateActs === false) return
  const phase = climatePhase(yearOfHistory(state))
  if (phase === climatePhase(yearOfHistory(state, state.clock.tick - 1))) return
  emit(state, { type: 'climate', phase })
  if (phase !== 'chaud') return
  const { world } = state
  state.herds = state.herds.filter((h) => {
    if (h.kind !== 'mammouth') return true
    const biome = world.biome[cellOf(state, h.x, h.y)]
    return biome === Biome.Tundra || biome === Biome.Ice
  })
  const rng = createRng(`rechauffement:${world.seed}`)
  let id = state.herds.reduce((m, h) => Math.max(m, h.id), 0) + 1
  for (const herd of placeHerds(world, rng))
    if (herd.kind !== 'mammouth' && rng.next() < CLIMATE_ACTS.newHerds)
      state.herds.push({ ...herd, id: id++ })
}
