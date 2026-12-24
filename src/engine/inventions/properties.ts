import { INVENTION_KINDS, type InventionKind } from '../content/inventions'
import {
  PROPERTIES,
  PROPERTY_RANK,
  type Property,
  type PropertyEffect,
} from '../content/properties'
import { RANKS, type Rank } from '../content/rarity'
import { createRng } from '../core/random'

/**
 * Propriété d'un savoir à ce rang, ou null sous le rang A. Tirée de la graine et du savoir
 * seuls : elle ne change pas d'un essai à l'autre, et n'a rien à sauvegarder.
 */
export function propertyOf(seed: string, kind: InventionKind, rank?: Rank): Property | null {
  if (!rank || RANKS.indexOf(rank) < RANKS.indexOf(PROPERTY_RANK)) return null
  // Lue à chaque pas pour chaque savoir : le tirage ne dépend que de la graine et du savoir.
  if (cache.seed !== seed) cache = { seed, byKind: new Map() }
  let property = cache.byKind.get(kind)
  if (!property) {
    property = createRng(`propriete:${seed}:${kind}`).pick(PROPERTIES[kind])
    cache.byKind.set(kind, property)
  }
  return property
}

let cache: { seed: string; byKind: Map<InventionKind, Property> } = { seed: '', byKind: new Map() }

/** Somme d'un effet sur les propriétés des savoirs faits. */
export function propertyBonus(
  seed: string,
  ranks: Partial<Record<InventionKind, Rank>>,
  effect: PropertyEffect,
): number {
  let sum = 0
  for (const kind of INVENTION_KINDS) {
    if (!ranks[kind]) continue
    const property = propertyOf(seed, kind, ranks[kind])
    if (property?.effect === effect) sum += property.value
  }
  return sum
}
