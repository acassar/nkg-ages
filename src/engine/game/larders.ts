/** Les réserves de vivres des campements. */
import { PLAYER } from '../territory/territory'
import { createLarder, storageCapacity, type Larder } from '../tribe/tribe'
import { BAND_RULES } from '../content/bands'
import { inventionMean } from '../inventions/inventions'
import { storageBonus } from './bonuses'
import { larderOf } from './camps'
import type { Camp, GameState } from './state'

/**
 * Change les réserves de tous les campements du joueur : de `share` de leur capacité, ou de
 * ce qu'elles tiennent. Rend les rations gagnées (négatif : perdues).
 */
export function changeStocks(state: GameState, share: number, of: 'capacity' | 'stock'): number {
  let change = 0
  for (const c of state.camps) {
    if (c.owner !== PLAYER) continue
    const larder = larderOf(c)
    const capacity = campCapacity(state, c)
    const before = larder.food
    const gain = share * (of === 'capacity' ? capacity : larder.food)
    larder.food = Math.max(0, larder.food + gain)
    // Un gain s'arrête à la capacité ; une réserve déjà au-delà n'est pas rabotée.
    if (gain > 0) larder.food = Math.max(before, Math.min(capacity, larder.food))
    change += larder.food - before
  }
  return change
}

/** Rations en réserve dans tous les campements du joueur. */
export function storedFood(state: GameState): number {
  let food = 0
  for (const c of state.camps) if (c.owner === PLAYER) food += c.larder?.food ?? 0
  return food
}

/** Réserve maximale d'un campement du joueur, conservation et greniers compris. */
export function campCapacity(state: GameState, camp: Camp): number {
  return storageCapacity(camp.members ?? 0, storageBonus(state, camp))
}

/** Réserve maximale de la tribu : la somme de celles de ses campements. */
export function foodCapacity(state: GameState): number {
  let sum = 0
  for (const c of state.camps) if (c.owner === PLAYER) sum += campCapacity(state, c)
  return sum
}

/** Vivres de toute la tribu : la somme des réserves de ses campements. */
export function foodOf(state: GameState): number {
  let sum = 0
  for (const c of state.camps) if (c.owner === PLAYER) sum += larderOf(c).food
  return sum
}

/**
 * Bilan de toutes les réserves du joueur, pour l'affichage : sommes des vivres et des
 * mouvements du dernier mois ; `starvingMonths` est celui du campement le plus affamé.
 */
export function tribeLarder(state: GameState): Larder {
  const total = createLarder(0)
  for (const c of state.camps) {
    if (c.owner !== PLAYER) continue
    const l = larderOf(c)
    total.food += l.food
    total.growth += l.growth
    total.starvingMonths = Math.max(total.starvingMonths, l.starvingMonths)
    total.lastProduction += l.lastProduction
    total.lastConsumption += l.lastConsumption
    total.lastSpoiled += l.lastSpoiled
    total.lastCrops += l.lastCrops
    total.lastMeat += l.lastMeat
  }
  return total
}

/** Le campement du joueur le mieux pourvu (il fait les présents). */
export function richestCamp(state: GameState): Camp | undefined {
  let best: Camp | undefined
  for (const c of state.camps)
    if (c.owner === PLAYER && (!best || larderOf(c).food > larderOf(best).food)) best = c
  return best
}

/** Le campement du joueur qui a le plus de place dans sa réserve (il reçoit les échanges). */
export function roomiestCamp(state: GameState): Camp | undefined {
  let best: Camp | undefined
  let bestRoom = -Infinity
  for (const c of state.camps) {
    if (c.owner !== PLAYER) continue
    const room = campCapacity(state, c) - larderOf(c).food
    if (room > bestRoom) {
      best = c
      bestRoom = room
    }
  }
  return best
}

/** Distance sous laquelle deux campements mettent leurs vivres en commun : la roue l'allonge. */
export function shareDistance(state: GameState): number {
  return BAND_RULES.shareDistance + inventionMean(state.inventions, 'roue')
}

/**
 * Les campements proches se retrouvent et mettent leurs vivres en commun : chacun en garde
 * selon la place de sa réserve. Loin des autres, un campement vit de ce qu'il a.
 */
export function poolLarders(state: GameState): void {
  const camps = state.camps.filter((c) => c.owner === PLAYER)
  const reach = shareDistance(state)
  // Avec les lois, villages et cités se secourent où qu'ils soient.
  const lawful = state.inventions.ranks.lois !== undefined
  const near = (a: Camp, b: Camp) =>
    (lawful && a.village && b.village) || Math.hypot(a.x - b.x, a.y - b.y) < reach
  const seen = new Set<Camp>()
  for (const start of camps) {
    if (seen.has(start)) continue
    seen.add(start)
    const group = [start]
    for (let k = 0; k < group.length; k++)
      for (const c of camps)
        if (!seen.has(c) && near(c, group[k]!)) {
          seen.add(c)
          group.push(c)
        }
    if (group.length < 2) continue
    const food = group.reduce((sum, c) => sum + larderOf(c).food, 0)
    const room = group.map((c) => campCapacity(state, c))
    const total = room.reduce((a, b) => a + b, 0)
    group.forEach((c, i) => (larderOf(c).food = (food * room[i]!) / total))
  }
}
