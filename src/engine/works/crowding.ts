/** Calculs de l'entassement : purs, sans état. */
import { CROWDING_RULES } from '../content/works'

/** Habitants qu'un campement loge à l'aise. `water` : bonus de l'aqueduc (0,1 = +10 %). */
export function comfortOf(
  camp: { village?: boolean; city?: boolean; works?: readonly string[] },
  water = 0,
): number {
  const base = camp.city ? CROWDING_RULES.city : CROWDING_RULES.village
  const added = camp.works?.includes('aqueduc') ? CROWDING_RULES.aqueduct * (1 + water) : 0
  return Math.round(base + added)
}

/** Part de la natalité qui reste (1 : personne n'est à l'étroit). */
export function crowdingFactor(members: number, comfort: number): number {
  if (members <= comfort) return 1
  return Math.max(CROWDING_RULES.floor, 1 - (members - comfort) / comfort)
}

/** Part de la natalité que laissent les fièvres d'une tribu de cette taille. */
export function feverFactor(population: number, aqueducts = 0): number {
  const comfort = CROWDING_RULES.feverAbove + aqueducts * CROWDING_RULES.feverPerAqueduct
  if (population <= comfort) return 1
  return Math.max(CROWDING_RULES.floor, (comfort / population) ** CROWDING_RULES.feverPower)
}
