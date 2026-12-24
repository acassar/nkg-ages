/** Usure des outils et des armes : règles pures, le moteur les applique chaque mois. */
import type { ResourceKind } from '../content/resources'
import { FEAST_RULES, USAGE_RULES, type MaterialUse } from '../content/usages'

export interface UsageState {
  use: MaterialUse
  /** Part de la tribu équipée de silex au dernier mois (0 à 1). */
  power: number
  /** Part équipée de bronze en plus (0 à 1). */
  bronze: number
  /** Mois de la dernière grande fête, ou null. */
  feastAt: number | null
}

export const createUsage = (): UsageState => ({
  use: 'garder',
  power: 0,
  bronze: 0,
  feastAt: null,
})

type Materials = Partial<Record<ResourceKind, number>>

/** Ce que la tribu peut prendre d'un matériau sans entamer son fond de réserve. */
const spare = (materials: Materials, kind: ResourceKind): number =>
  Math.max(0, (materials[kind] ?? 0) - (USAGE_RULES.keep[kind] ?? 0))

/** Unités usées en un mois pour équiper toute la tribu. */
export const monthlyNeed = (kind: 'silex' | 'cuivre' | 'etain', population: number): number =>
  population / USAGE_RULES.peoplePerUnit[kind]

/**
 * Un mois d'usure : la tribu prend ce qu'il lui faut (ou ce qu'elle peut) et l'on note la
 * part de ses gens équipée. Le cuivre et l'étain ne partent qu'ensemble, en proportion.
 */
export function wearOut(
  usage: UsageState,
  materials: Materials,
  population: number,
  bronzeKnown: boolean,
): void {
  usage.power = 0
  usage.bronze = 0
  if (usage.use === 'garder' || population <= 0) return
  const take = (kind: 'silex' | 'cuivre' | 'etain', share: number) => {
    if (share > 0) materials[kind] = materials[kind]! - monthlyNeed(kind, population) * share
  }
  const covered = (kind: 'silex' | 'cuivre' | 'etain') =>
    Math.min(1, spare(materials, kind) / monthlyNeed(kind, population))
  usage.power = covered('silex')
  take('silex', usage.power)
  if (!bronzeKnown) return
  usage.bronze = Math.min(covered('cuivre'), covered('etain'))
  take('cuivre', usage.bronze)
  take('etain', usage.bronze)
}

/** Bonus des outils (0,12 = +12 %) : cueillette, champs et savoirs. */
export const toolsBonus = (usage: UsageState): number =>
  usage.use === 'outils'
    ? usage.power * USAGE_RULES.tools.silex + usage.bronze * USAGE_RULES.tools.bronze
    : 0

/** Bonus des armes (0,4 = +40 %) : défense contre les pillards. */
export const armsBonus = (usage: UsageState): number =>
  usage.use === 'armes'
    ? usage.power * USAGE_RULES.arms.silex + usage.bronze * USAGE_RULES.arms.bronze
    : 0

/** Ce que coûte une grande fête à une tribu de cette taille. */
export const feastCost = (population: number): { silex: number; food: number } => ({
  silex: Math.max(FEAST_RULES.silexMin, Math.ceil(population / FEAST_RULES.peoplePerSilex)),
  food: Math.ceil(population * FEAST_RULES.foodPerPerson),
})
