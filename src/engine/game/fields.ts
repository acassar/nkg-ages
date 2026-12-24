/** Ce que donnent les terres : moissons, cueillette durable, pêche. */
import { VILLAGE_RULES } from '../content/villages'
import { inventionMean, inventionStat } from '../inventions/inventions'
import { INVENTION_EFFECTS } from '../content/inventions'
import { fertilityOf } from '../world/richness'
import { RICHNESS_RULES } from '../content/richness'
import { PLAYER } from '../territory/territory'
import { perk } from './bonuses'
import { bandsOwnedBy } from './camps'
import type { Camp, GameState } from './state'

/**
 * Pour chaque peuple sédentaire (indice = propriétaire), ce que ses villages tirent
 * durablement de leurs terres, comme villageForage, d'après les sommes que tient le territoire.
 */
export function peopleForages(state: GameState): number[] {
  const out: number[] = []
  const { ownerWeight, ownerWater } = state.territory
  for (const p of state.peoples) {
    if (p.tribe.population <= 0 || bandsOwnedBy(state, p.owner).length > 0) continue
    const water = ownerWater[p.owner] ?? 0
    const land = (ownerWeight[p.owner] ?? 0) - water
    out[p.owner] = land * VILLAGE_RULES.landYield + water * VILLAGE_RULES.waterYield
  }
  return out
}

/**
 * Ce qu'un village tire durablement de ses terres, avant le rendement par cellule : une part
 * de leur nourriture intacte, plus grande pour celle qui vient de l'eau.
 */
export function villageForage(state: GameState, cells: readonly number[]): number {
  const weights = state.territory.weights
  if (!weights) return 0
  let sum = 0
  for (const i of cells) {
    const water = state.waterFood[i]!
    sum += (weights[i]! - water) * VILLAGE_RULES.landYield + water * VILLAGE_RULES.waterYield
  }
  return sum
}

/**
 * Pêche côtière du mois sur ces cellules : avec la pirogue, chaque terre tenue au bord de la
 * mer nourrit, selon le rang de la pirogue. 0 sans elle.
 */
export function seaFoodOf(state: GameState, cells: readonly number[]): number {
  const boat = inventionStat(state.inventions, 'pirogue')
  if (!boat) return 0
  let shore = 0
  for (const i of cells) shore += state.shore[i]!
  const sail = inventionMean(state.inventions, 'voile')
  return shore * INVENTION_EFFECTS.pirogue.seaFoodPerShoreCell * (1 + (boat.mean + sail) / 100)
}

/** Fertilité des champs selon l'irrigation : à recalculer quand elle est faite ou améliorée. */
export function refreshFertility(state: GameState): void {
  state.fertility = fertilityOf(
    state.world,
    RICHNESS_RULES,
    inventionMean(state.inventions, 'irrigation'),
    state.inventions.ranks.araire !== undefined,
    state.inventions.ranks.fer !== undefined,
  )
}

/** Indice, dans `camps`, du campement le plus proche de ce point. */
export function nearestCamp(camps: readonly Camp[], x: number, y: number): number {
  // Appelée pour chaque terre chaque mois : une simple boucle, sans fermeture.
  let best = 0
  let bestDistance = Infinity
  for (let k = 0; k < camps.length; k++) {
    const c = camps[k]!
    const dx = c.x - x
    const dy = c.y - y
    const d = dx * dx + dy * dy
    if (d < bestDistance) {
      best = k
      bestDistance = d
    }
  }
  return best
}

/**
 * Comme `nearestCamp`, pour des milliers de cellules : par bloc, on ne compare que les camps
 * qui peuvent être les plus proches d'une de ses cellules (inégalité triangulaire).
 */
export function nearestCampByCell(camps: readonly Camp[], width: number): (cell: number) => number {
  const size = 8
  const reach = size * Math.SQRT2
  const blocks = new Map<number, number[]>()
  return (cell) => {
    const x = cell % width
    const y = (cell - x) / width
    const bx = Math.floor(x / size)
    const by = Math.floor(y / size)
    const key = by * width + bx
    let near = blocks.get(key)
    if (!near) {
      const cx = (bx + 0.5) * size
      const cy = (by + 0.5) * size
      const d = camps.map((c) => Math.hypot(c.x - cx, c.y - cy))
      const limit = Math.min(...d) + reach
      // Dans l'ordre des camps : à égale distance, le premier l'emporte, comme `nearestCamp`.
      near = d.flatMap((v, k) => (v <= limit ? [k] : []))
      blocks.set(key, near)
    }
    let best = 0
    let bestDistance = Infinity
    for (const k of near) {
      const c = camps[k]!
      const dx = c.x - (x + 0.5)
      const dy = c.y - (y + 0.5)
      const d = dx * dx + dy * dy
      if (d < bestDistance) {
        best = k
        bestDistance = d
      }
    }
    return best
  }
}

/**
 * Récolte des champs du mois : chaque terre tenue près d'un village donne selon sa
 * fertilité, aux seuls mois de moisson. Une terre entre deux villages ne compte qu'une fois.
 */
export function cropsOf(state: GameState, month: number): number {
  let sum = 0
  for (const crops of fieldsOf(state, month).values()) sum += crops
  return sum
}

/** Moisson du mois de chaque village : une terre entre deux villages va au premier. */
export function fieldsOf(
  state: GameState,
  month: number,
  self: number = PLAYER,
): Map<Camp, number> {
  const out = new Map<Camp, number>()
  if (!VILLAGE_RULES.harvestMonths.includes(month)) return out
  const villages = state.camps.filter((c) => c.owner === self && c.village)
  if (villages.length === 0) return out
  const { world } = state
  const { owner } = state.territory
  const r = VILLAGE_RULES.fieldRadius
  const counted = new Set<number>()
  // Les savoirs sont ceux du joueur : les peuples voisins cultivent sans eux.
  const skill = self === PLAYER ? inventionMean(state.inventions, 'agriculture') / 100 : 0
  const tools = self === PLAYER ? inventionMean(state.inventions, 'bronze') / 100 : 0
  const plough = self === PLAYER ? inventionMean(state.inventions, 'araire') / 100 : 0
  const iron = self === PLAYER ? inventionMean(state.inventions, 'fer') / 100 : 0
  const survey = self === PLAYER ? inventionMean(state.inventions, 'mathematiques') / 100 : 0
  const gifts = self === PLAYER ? perk(state, 'crops') : 0
  for (const v of villages) {
    let fertility = 0
    for (let y = Math.max(0, Math.floor(v.y - r)); y <= Math.min(world.height - 1, v.y + r); y++) {
      for (let x = Math.max(0, Math.floor(v.x - r)); x <= Math.min(world.width - 1, v.x + r); x++) {
        const i = y * world.width + x
        if (owner[i] !== self || counted.has(i)) continue
        if (Math.hypot(x + 0.5 - v.x, y + 0.5 - v.y) > r) continue
        counted.add(i)
        fertility += state.fertility[i]!
      }
    }
    out.set(
      v,
      fertility *
        VILLAGE_RULES.cropPerCell *
        (1 + skill) *
        (1 + tools) *
        (1 + plough) *
        (1 + iron) *
        (1 + survey) *
        (1 + gifts),
    )
  }
  return out
}
