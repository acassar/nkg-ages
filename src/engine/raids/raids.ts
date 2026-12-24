/** Calculs des raids : purs, sans état. L'intégration à la partie est dans `game/raids.ts`. */
import { INVENTION_EFFECTS } from '../content/inventions'
import { RAID_RULES, type TributeKind } from '../content/raids'
import { inventionMean, type InventionsState } from '../inventions/inventions'

/** Chance par mois qu'un peuple de cette relation parte piller. */
export function raidChance(relation: number, hostileBelow: number): number {
  if (relation >= RAID_RULES.friendlyFrom) return 0
  if (relation <= hostileBelow) return RAID_RULES.chance.hostile
  return relation < 0 ? RAID_RULES.chance.wary : RAID_RULES.chance.neutral
}

/** Pillards que ce peuple ose envoyer par combattant adverse : sa rancune les grossit. */
export function raidRatio(relation: number, hostileBelow: number): number {
  if (relation <= hostileBelow) return RAID_RULES.perFighter.hostile
  return relation < 0 ? RAID_RULES.perFighter.wary : RAID_RULES.perFighter.neutral
}

/**
 * Taille de la troupe qu'envoie un peuple : une part des siens, sans dépasser `perFighter`
 * fois les `fighters` qu'elle trouvera en face.
 */
export function raidSize(
  population: number,
  fighters = Infinity,
  perFighter: number = RAID_RULES.perFighter.hostile,
): number {
  const size = Math.min(Math.round(population * RAID_RULES.share), Math.ceil(fighters * perFighter))
  return Math.max(RAID_RULES.minSize, Math.min(RAID_RULES.maxSize, size))
}

/** Combattants d'un campement, à mains nues. */
export function fightersOf(camp: { members?: number }): number {
  return (camp.members ?? 0) * RAID_RULES.fighterShare
}

/** Force de défense d'un campement. */
export function defenseOf(camp: { members?: number; village?: boolean; city?: boolean }): number {
  const bonus = camp.city ? RAID_RULES.cityDefense : camp.village ? RAID_RULES.villageDefense : 1
  return fightersOf(camp) * bonus
}

/** Ce que les savoirs ajoutent à la défense : l'arc tient à distance, le chien prévient. */
export function armedDefense(inventions: InventionsState, defense: number): number {
  const bow = 1 + inventionMean(inventions, 'arc') / 100
  const guard = inventions.ranks.chien ? 1 + INVENTION_EFFECTS.chien.guard : 1
  return defense * bow * guard
}

/** Chance de repousser l'assaut : moitié-moitié à forces égales. */
export function repelOdds(defense: number, raiders: number): number {
  if (defense <= 0) return 0
  return (defense * defense) / (defense * defense + raiders * raiders)
}

export interface Assault {
  repelled: boolean
  /** Rations emportées, et celles que la défense a sauvées. */
  stolen: number
  saved: number
  /** Gens du campement tués. */
  killed: number
  /** Pillards qui ne rentrent pas. */
  losses: number
}

/** Issue d'un assaut. `roll` (dans [0, 1[) décide : sous la chance de repousser, ils fuient. */
export function assault(
  members: number,
  defense: number,
  raiders: number,
  food: number,
  roll: number,
): Assault {
  const odds = repelOdds(defense, raiders)
  const wanted = Math.floor(Math.min(raiders * RAID_RULES.carry, food * RAID_RULES.maxFoodShare))
  if (roll < odds)
    return {
      repelled: true,
      stolen: 0,
      saved: wanted,
      killed: Math.min(members, Math.round(members * RAID_RULES.repelledKillShare * (1 - odds))),
      losses: Math.ceil(raiders * RAID_RULES.repelledLosses),
    }
  const stolen = Math.floor(wanted * (1 - odds / 2))
  // Des vies en plus du butin ; au moins une quand il n'y a presque rien à prendre.
  const blood = Math.round(members * RAID_RULES.maxKillShare * (1 - odds))
  const killed = Math.min(members, Math.max(blood, stolen < raiders / 2 ? 1 : 0))
  return { repelled: false, stolen, saved: wanted - stolen, killed, losses: 0 }
}

/** Ce qu'il faut donner (rations ou matériaux) pour que la troupe rentre chez elle. */
export function tributeFor(raiders: number, kind: TributeKind = 'vivres'): number {
  return Math.ceil(raiders * RAID_RULES.tributePerRaider[kind])
}
