import type { MapFilter, WorldSnapshot } from '@/client'

/** Filtres de carte, dans l'ordre où la touche R les fait défiler. */
export const MAP_FILTERS: readonly { id: MapFilter; label: string; title: string }[] = [
  { id: 'aucun', label: 'Carte', title: 'Le terrain seul' },
  {
    id: 'vivres',
    label: 'Vivres',
    title: 'Vivres qu’offrent les terres chaque mois, usure comprise',
  },
  { id: 'champs', label: 'Champs', title: 'Moisson d’un champ à chaque mois de récolte' },
]

export function nextFilter(filter: MapFilter): MapFilter {
  const k = MAP_FILTERS.findIndex((f) => f.id === filter)
  return MAP_FILTERS[(k + 1) % MAP_FILTERS.length]!.id
}

const amount = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })

/** Haut de l'échelle du filtre, en rations, pour la légende. */
export function filterMax(world: WorldSnapshot, filter: MapFilter): number {
  return filter === 'champs' ? world.yieldScale.crops : world.yieldScale.food
}

/**
 * Rendement d'une cellule pour l'infobulle du filtre, ou null (pas de filtre, eau, hors carte).
 * `abundance` : abondance de la cellule sur 0..255 (255 : intacte).
 */
export function describeYield(
  world: WorldSnapshot,
  filter: MapFilter,
  i: number,
  abundance = 255,
): string | null {
  if (filter === 'aucun' || i < 0 || i >= world.food.length) return null
  if (filter === 'champs') {
    const crops = (world.crops[i]! / 255) * world.yieldScale.crops
    return crops > 0
      ? `Champs : ${amount.format(crops)} rations par mois de moisson`
      : 'Champs : rien ne pousse ici'
  }
  const intact = (world.food[i]! / 255) * world.yieldScale.food
  if (intact <= 0) return null
  const now = (intact * abundance) / 255
  const worn = abundance < 250 ? ` (intactes : ${amount.format(intact)})` : ''
  return `Vivres : ${amount.format(now)} ration par mois${worn}`
}
