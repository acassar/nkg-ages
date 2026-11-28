import { RANK_RULES, RANKS, type Rank } from '../content/rarity'
import type { Rng } from '../core/random'

const TOTAL_WEIGHT = RANKS.reduce((sum, r) => sum + RANK_RULES[r].weight, 0)

/** Tire un rang selon les poids de rareté. */
export function rollRank(rng: Rng): Rank {
  let roll = rng.next() * TOTAL_WEIGHT
  for (const rank of RANKS) {
    roll -= RANK_RULES[rank].weight
    if (roll < 0) return rank
  }
  return RANKS[0]
}

/** Statistique dynamique : une moyenne et un écart, tirée à chaque usage. */
export interface RankedStat {
  mean: number
  spread: number
}

/** Bornes d'une statistique : sa valeur au rang E et au rang S. */
export interface StatRange {
  e: RankedStat
  s: RankedStat
}

/** Statistique d'un rang, interpolée entre les rangs E et S. */
export function statAt(range: StatRange, rank: Rank): RankedStat {
  const t = RANKS.indexOf(rank) / (RANKS.length - 1)
  return {
    mean: range.e.mean + (range.s.mean - range.e.mean) * t,
    spread: range.e.spread + (range.s.spread - range.e.spread) * t,
  }
}

/** Un tirage de la statistique : uniforme dans [moyenne - écart, moyenne + écart]. */
export function rollStat(stat: RankedStat, rng: Rng): number {
  return stat.mean + rng.range(-stat.spread, stat.spread)
}

/** Le meilleur de deux rangs. */
export function bestRank(a: Rank, b: Rank): Rank {
  return RANKS.indexOf(a) >= RANKS.indexOf(b) ? a : b
}

/**
 * Tire un rang avec avantage : `dice` tirages (au moins un), on garde le meilleur. Avec un
 * seul dé, c'est `rollRank` (même suite de l'aléa).
 */
export function rollRankWithDice(rng: Rng, dice: number): Rank {
  let best = rollRank(rng)
  for (let i = 1; i < dice; i++) best = bestRank(best, rollRank(rng))
  return best
}

/**
 * Chance exacte de chaque rang avec `dice` dés (on garde le meilleur) : la chance de ne pas
 * dépasser un rang est celle d'un dé, à la puissance du nombre de dés.
 */
export function rankOdds(dice: number): Record<Rank, number> {
  const k = Math.max(1, Math.floor(dice))
  const odds = {} as Record<Rank, number>
  let below = 0
  let previous = 0
  for (const rank of RANKS) {
    below += RANK_RULES[rank].weight / TOTAL_WEIGHT
    const atMost = Math.min(1, below) ** k
    odds[rank] = atMost - previous
    previous = atMost
  }
  return odds
}
