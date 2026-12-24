import { CLIMATE_ACTS, type ClimatePhase } from '../content/climateActs'
import { createRng } from '../core/random'

/** Phase du climat à cette année historique. */
export function climatePhase(year: number): ClimatePhase {
  if (year >= CLIMATE_ACTS.warmYear) return 'chaud'
  return year >= CLIMATE_ACTS.coldYear ? 'froid' : 'repit'
}

/** Force des actes du climat dans une partie : toujours la même pour la même graine. */
export function climateStrength(seed: string): number {
  // Lue pour chaque campement à chaque mois : gardée de côté, elle ne dépend que de la graine.
  if (last?.seed !== seed) {
    const { min, max } = CLIMATE_ACTS.strength
    last = { seed, value: createRng(`actes:${seed}`).range(min, max) }
  }
  return last.value
}

let last: { seed: string; value: number } | null = null

/** Multiplicateur de cueillette et de moisson à cette année (1 : le climat du début). */
export function climateYield(year: number, strength: number): number {
  const cold = 1 - CLIMATE_ACTS.coldLoss * strength
  const phase = climatePhase(year)
  if (phase === 'repit') return 1
  if (phase === 'froid') return cold
  const warm = 1 + CLIMATE_ACTS.warmGain * strength
  const t = Math.min(1, (year - CLIMATE_ACTS.warmYear) / CLIMATE_ACTS.rampYears)
  return cold + (warm - cold) * t
}

/** Amplitude des saisons, creusée par le froid ou adoucie par le réchauffement. */
export function climateSwing(amplitude: number, year: number, strength: number): number {
  const phase = climatePhase(year)
  if (phase === 'repit') return amplitude
  const shift = phase === 'froid' ? CLIMATE_ACTS.coldAmplitude : CLIMATE_ACTS.warmAmplitude
  return Math.min(CLIMATE_ACTS.maxAmplitude, Math.max(0, amplitude + shift * strength))
}
