/**
 * Épidémies : données pures. Quand la tribu est nombreuse et serrée, un mal naît dans le
 * village le plus entassé, tue mois après mois et gagne les villages voisins. On y répond en
 * soignant (cela coûte des vivres) ou en fermant les chemins (cela coûte des récoltes) ;
 * on le prévient en essaimant et en bâtissant des aqueducs.
 * En mode paisible (option de départ), aucune épidémie.
 */
export const EPIDEMIC_RULES = {
  /** Sous tant d'habitants, la tribu est trop dispersée pour nourrir une épidémie. */
  minPopulation: 500,
  /** Il faut un village d'au moins tant de gens pour qu'un foyer naisse. */
  minCrowd: 80,
  /** Chance par mois, par millier d'habitants, à un village de `density.reference` habitants. */
  chancePerThousand: 0.006,
  maxChance: 0.02,
  /** Mois de répit après une épidémie. */
  cooldownMonths: 180,
  /** Mois que dure le mal dans un village atteint ; il n'y revient pas. */
  months: 10,
  /** Part des gens d'un village atteint qui meurt chaque mois, à un village de `density.reference` habitants. */
  mortality: 0.02,
  /**
   * L'entassement multiplie le risque et la mortalité : les habitants du village rapportés à
   * `reference`, divisés par deux avec un aqueduc, dans ces bornes. Devenir une cité loge
   * plus de monde mais ne protège pas du mal.
   */
  density: { reference: 100, aqueduct: 0.5, min: 0.4, max: 2 },
  /** Portée de la contagion (cellules) et chance par mois d'atteindre un village à portée. */
  spreadRange: 40,
  spreadChance: 0.12,
  /** Soigner : rations par habitant de la tribu, payées une fois ; la mortalité en reste là. */
  care: { rationsPerPerson: 1, mortality: 0.4 },
  /** Fermer les chemins : la contagion et les récoltes, tant que dure le mal. */
  isolation: { spread: 0.25, harvest: 0.75 },
} as const

export type EpidemicResponse = 'soigner' | 'isoler'
