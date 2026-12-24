import { Biome, BIOMES, isWater, type BiomeId } from '../content/biomes'
import { INVENTION_EFFECTS } from '../content/inventions'
import { RICHNESS_RULES, type RichnessRules } from '../content/richness'
import { FERTILITY } from '../content/villages'
import type { World } from './world'

const AROUND = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const

/**
 * Distance de chaque cellule de terre à la plus proche des sources, en pas (diagonales
 * comprises), jusqu'à `reach` ; au-delà, ou sur l'eau, Infinity.
 */
export function distanceFrom(
  world: World,
  sources: readonly number[],
  reach: number,
): Float32Array {
  const { width, height } = world
  const out = new Float32Array(width * height).fill(Infinity)
  let front = [...sources]
  for (const i of front) out[i] = 0
  for (let d = 1; d <= reach && front.length > 0; d++) {
    const next: number[] = []
    for (const i of front) {
      const x = i % width
      const y = (i - x) / width
      for (const [dx, dy] of AROUND) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
        const n = ny * width + nx
        if (out[n]! <= d || isWater(world.biome[n]!)) continue
        out[n] = d
        next.push(n)
      }
    }
    front = next
  }
  return out
}

/** Part d'un bonus à cette distance de sa source : 1 sur place, puis moins, 0 au-delà de `reach`. */
export function falloff(distance: number, reach: number): number {
  return distance > reach ? 0 : 1 - distance / (reach + 1)
}

/** Cellules de terre traversées par un fleuve. */
function riverCells(world: World): number[] {
  const out: number[] = []
  for (let i = 0; i < world.river.length; i++)
    if (world.river[i] && !isWater(world.biome[i]!)) out.push(i)
  return out
}

/** Cellules de terre qui touchent la mer. */
function shoreCells(world: World): number[] {
  const { width, height } = world
  const out: number[] = []
  for (let i = 0; i < world.biome.length; i++) {
    if (isWater(world.biome[i]!)) continue
    const x = i % width
    const y = (i - x) / width
    const wet = AROUND.some(([dx, dy]) => {
      const nx = x + dx
      const ny = y + dy
      return (
        nx >= 0 && ny >= 0 && nx < width && ny < height && isWater(world.biome[ny * width + nx]!)
      )
    })
    if (wet) out.push(i)
  }
  return out
}

/** Une lisière : la cellule touche un autre milieu nourricier qu'elle-même. */
function isEdge(world: World, i: number, rules: RichnessRules): boolean {
  const own = world.biome[i]! as BiomeId
  if (BIOMES[own].food < rules.edgeMinFood) return false
  const { width, height } = world
  const x = i % width
  const y = (i - x) / width
  return AROUND.some(([dx, dy]) => {
    const nx = x + dx
    const ny = y + dy
    if (nx < 0 || ny < 0 || nx >= width || ny >= height) return false
    const b = world.biome[ny * width + nx]! as BiomeId
    return b !== own && !isWater(b) && BIOMES[b].food >= rules.edgeMinFood
  })
}

/** Proximité d'un fleuve (1 sur le fleuve, 0 au-delà de la portée), pour chaque cellule. */
export function riverProximity(world: World, rules: RichnessRules = RICHNESS_RULES): Float32Array {
  const distance = distanceFrom(world, riverCells(world), rules.riverReach)
  return distance.map((d) => falloff(d, rules.riverReach))
}

/** Proximité de l'eau (fleuve ou rivage : 1 au bord, 0 au-delà des portées), par cellule. */
export function waterProximity(world: World, rules: RichnessRules = RICHNESS_RULES): Float32Array {
  const river = riverProximity(world, rules)
  const shore = distanceFrom(world, shoreCells(world), rules.coastReach)
  return river.map((r, i) => Math.max(r, falloff(shore[i]!, rules.coastReach)))
}

/**
 * Part de la nourriture d'une cellule qui vient de l'eau : pêche et berges d'un fleuve,
 * rivage de la mer (bonus qui décroissent avec la distance). 0 sur l'eau elle-même.
 */
export function waterFood(world: World, rules: RichnessRules = RICHNESS_RULES): Float32Array {
  const river = riverProximity(world, rules)
  const shore = distanceFrom(world, shoreCells(world), rules.coastReach)
  const out = new Float32Array(world.biome.length)
  for (let i = 0; i < out.length; i++) {
    if (isWater(world.biome[i]!)) continue
    out[i] = rules.river * river[i]! + rules.coast * falloff(shore[i]!, rules.coastReach)
  }
  return out
}

/**
 * Nourriture qu'offre chaque cellule, avant épuisement : celle de son biome, plus les bonus
 * du fleuve et du rivage (ils décroissent avec la distance) et de la lisière. 0 sur l'eau.
 */
export function foodRichness(
  world: World,
  rules: RichnessRules = RICHNESS_RULES,
  water: Float32Array = waterFood(world, rules),
): Float32Array {
  const out = new Float32Array(world.biome.length)
  for (let i = 0; i < out.length; i++) {
    const b = world.biome[i]! as BiomeId
    if (isWater(b)) continue
    out[i] = BIOMES[b].food + water[i]! + (isEdge(world, i, rules) ? rules.edge : 0)
  }
  return out
}

/** Cellules de terre qui touchent la mer : 1, les autres 0. */
export function shoreMask(world: World): Uint8Array {
  const out = new Uint8Array(world.biome.length)
  for (const i of shoreCells(world)) out[i] = 1
  return out
}

/**
 * Fertilité de chaque cellule pour les champs : celle du biome, plus les limons d'un fleuve.
 * L'irrigation (`irrigation` cases en plus) porte les limons plus loin, et rend cultivables
 * les terres sèches (désert) qu'elle atteint. L'araire (`plough`) laboure les collines
 * comme la plaine. Le fer (`iron`) défriche la forêt et la jungle.
 */
export function fertilityOf(
  world: World,
  rules: RichnessRules = RICHNESS_RULES,
  irrigation = 0,
  plough = false,
  iron = false,
): Float32Array {
  const reach = rules.riverReach + Math.max(0, irrigation)
  const distance = distanceFrom(world, riverCells(world), reach)
  const out = new Float32Array(world.biome.length)
  for (let i = 0; i < out.length; i++) {
    const biome = world.biome[i]! as BiomeId
    const wet = falloff(distance[i]!, reach)
    let base = FERTILITY[biome]
    if (plough && biome === Biome.Hills)
      base = Math.max(base, INVENTION_EFFECTS.araire.hillFertility)
    if (iron && (biome === Biome.Forest || biome === Biome.Jungle))
      base = Math.max(base, INVENTION_EFFECTS.fer.clearedFertility)
    if (base <= 0 && irrigation > 0 && biome === Biome.Desert && wet > 0)
      base = INVENTION_EFFECTS.irrigation.dryFertility
    if (base > 0) out[i] = base + rules.riverFertility * wet
  }
  return out
}
