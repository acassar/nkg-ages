/**
 * Richesse des terres : données pures. Au-delà de son biome, une terre nourrit mieux près de
 * l'eau (pêche, gibier qui vient boire, limons) et aux lisières, où deux milieux se mêlent.
 * Les bonus décroissent avec la distance, jusqu'à s'éteindre au-delà de leur portée.
 */
export const RICHNESS_RULES = {
  /** Nourriture en plus sur une cellule de fleuve (berges, pêche), et portée en cellules. */
  river: 0.35,
  riverReach: 3,
  /** Nourriture en plus d'une terre au bord de la mer (coquillages, pêche à pied), et portée. */
  coast: 0.3,
  coastReach: 2,
  /** Nourriture en plus d'une lisière : une terre qui touche un autre milieu nourricier. */
  edge: 0.1,
  /** Un milieu compte pour une lisière à partir de cette nourriture (pas le désert, ni la glace). */
  edgeMinFood: 0.3,
  /** Fertilité en plus au bord d'un fleuve (limons) ; elle décroît sur `riverReach`. */
  riverFertility: 0.5,
  /** Haut de l'échelle du filtre de carte, en nourriture par cellule. */
  viewMax: 1.6,
} as const

export type RichnessRules = typeof RICHNESS_RULES
