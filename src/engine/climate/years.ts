import { isWater } from '../content/biomes'
import { YEAR_RULES, type YearRules } from '../content/years'
import { createRng } from '../core/random'
import { waterProximity } from '../world/richness'
import type { World } from '../world/world'

/** L'année d'une partie : un écart par nœud d'une grille grossière, de -1 (maigre) à 1 (faste). */
export interface YearGrid {
  /** Numéro de l'année depuis le début de la partie. */
  index: number
  cols: number
  rows: number
  values: Float32Array
}

/**
 * Exposition de chaque cellule aux écarts d'une année : plus forte au froid et au sec,
 * amortie près de l'eau. 0 sur l'eau.
 */
export function yearExposure(world: World, rules: YearRules = YEAR_RULES): Float32Array {
  const water = waterProximity(world)
  const out = new Float32Array(world.biome.length)
  for (let i = 0; i < out.length; i++) {
    if (isWater(world.biome[i]!)) continue
    const cold = 1 - Math.min(1, Math.max(0, world.temperature[i]!))
    const dry = 1 - Math.min(1, Math.max(0, world.moisture[i]!))
    const exposure = rules.baseExposure + rules.coldExposure * cold + rules.dryExposure * dry
    out[i] = exposure * (1 - rules.waterShield * water[i]!)
  }
  return out
}

/**
 * Tire l'année `index` d'un monde : toujours la même pour la même graine. Chaque écart est
 * la moyenne de deux tirages, pour que les années extrêmes restent rares.
 */
export function drawYear(world: World, index: number, rules: YearRules = YEAR_RULES): YearGrid {
  const rng = createRng(`annees:${world.seed}:${index}`)
  const cols = Math.ceil(world.width / rules.regionSize) + 2
  const rows = Math.ceil(world.height / rules.regionSize) + 2
  const values = new Float32Array(cols * rows)
  for (let i = 0; i < values.length; i++) values[i] = rng.next() + rng.next() - 1
  return { index, cols, rows, values }
}

/** Écart de l'année en un point (de -1 à 1), lissé entre les nœuds de la grille. */
export function yearAnomaly(
  year: YearGrid,
  x: number,
  y: number,
  rules: YearRules = YEAR_RULES,
): number {
  const gx = Math.min(year.cols - 1.001, Math.max(0, x / rules.regionSize))
  const gy = Math.min(year.rows - 1.001, Math.max(0, y / rules.regionSize))
  const x0 = Math.floor(gx)
  const y0 = Math.floor(gy)
  const fx = gx - x0
  const fy = gy - y0
  const at = (cx: number, cy: number) => year.values[cy * year.cols + cx]!
  const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx
  const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx
  return top * (1 - fy) + bottom * fy
}

/**
 * Multiplicateur de cueillette et de moisson de l'année en un point : 1 en année normale,
 * plus ou moins selon l'écart de la région et l'exposition de la terre.
 */
export function yearFactor(
  year: YearGrid,
  exposure: Float32Array,
  world: Pick<World, 'width' | 'height'>,
  x: number,
  y: number,
  rules: YearRules = YEAR_RULES,
): number {
  const cx = Math.min(world.width - 1, Math.max(0, Math.floor(x)))
  const cy = Math.min(world.height - 1, Math.max(0, Math.floor(y)))
  const e = exposure[cy * world.width + cx]!
  return Math.max(0, 1 + rules.spread * e * yearAnomaly(year, x, y, rules))
}
