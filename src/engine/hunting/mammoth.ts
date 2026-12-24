/** La grande chasse : ses chances et ses dangers. Calculs purs, sans la partie. */
import { HUNT_RULES, MAMMOTH_HUNT } from '../content/fauna'
import { INVENTION_EFFECTS, INVENTION_WORK } from '../content/inventions'
import { inventionMean, inventionStat, type InventionsState } from '../inventions/inventions'

/** Chasseurs qu'un campement de tant de gens envoie contre les mammouths. */
export function mammothHunters(members: number): number {
  return Math.floor(members * HUNT_RULES.maxShare + 1e-9)
}

/**
 * Puissance d'un chasseur, mains nues = 1 : la lance (ses dégâts), l'arc et le chien.
 * `spear` : dégâts de ce coup-ci ; `bow` : ce que l'arc ajoute ce coup-ci, en %.
 */
export function hunterPower(inventions: InventionsState, spear: number, bow: number): number {
  const dogs = inventionMean(inventions, 'chien') / 100
  return (Math.max(0, spear) / INVENTION_WORK.bareDamage.mean) * (1 + bow / 100) * (1 + dogs)
}

/** Chance d'abattre la bête avec tant de chasseurs de cette puissance. */
export function mammothChance(hunters: number, power: number): number {
  const strength = (hunters * power) ** 2
  const even = MAMMOTH_HUNT.evenStrength ** 2
  const { minChance, maxChance } = MAMMOTH_HUNT
  return Math.min(maxChance, Math.max(minChance, strength / (strength + even)))
}

export interface MammothOdds {
  hunters: number
  /** Chance avec des armes moyennes, et les bornes d'un mauvais et d'un bon jour. */
  chance: number
  low: number
  high: number
}

/** Ce qu'on peut annoncer avant de partir : la lance d'un rang élevé varie beaucoup. */
export function mammothOdds(inventions: InventionsState, members: number): MammothOdds {
  const hunters = mammothHunters(members)
  const spear = inventionStat(inventions, 'lance') ?? INVENTION_WORK.bareDamage
  const bow = inventionStat(inventions, 'arc') ?? { mean: 0, spread: 0 }
  const at = (sign: number) =>
    mammothChance(
      hunters,
      hunterPower(inventions, spear.mean + sign * spear.spread, bow.mean + sign * bow.spread),
    )
  return { hunters, chance: at(0), low: at(-1), high: at(1) }
}

/** Part du danger évitée : le propulseur éloigne le chasseur, le chien le prévient. */
export function huntSafety(inventions: InventionsState, thrower: number): number {
  const far = Math.min(1, Math.max(0, -thrower / 100))
  const dog = inventions.ranks.chien ? INVENTION_EFFECTS.chien.huntSafety : 0
  return 1 - (1 - far) * (1 - dog)
}
