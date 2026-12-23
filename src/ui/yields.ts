import type { WorldSnapshot } from '@/client'

const amount = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })

/** Rations par mois de moisson d'une cellule au plus vert du lavis, pour sa légende. */
export function cropsMax(world: WorldSnapshot): number {
  return world.yieldScale.crops
}

/**
 * Ce qu'une cellule offre, pour l'infobulle du terrain : vivres à cueillir et moisson d'un
 * champ ; null sur l'eau ou hors carte. `abundance` : abondance sur 0..255 (255 : intacte).
 */
export function describeYield(world: WorldSnapshot, i: number, abundance = 255): string | null {
  if (i < 0 || i >= world.food.length) return null
  const intact = (world.food[i]! / 255) * world.yieldScale.food
  const crops = (world.crops[i]! / 255) * world.yieldScale.crops
  if (intact <= 0 && crops <= 0) return null
  const now = (intact * abundance) / 255
  const worn = abundance < 250 ? ` (intacte : ${amount.format(intact)})` : ''
  const fields =
    crops > 0 ? `moisson : ${amount.format(crops)} par mois de récolte` : 'rien à cultiver'
  return `Cueillette : ${amount.format(now)} ration par mois${worn} · ${fields}`
}
