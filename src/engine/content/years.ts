/**
 * Bonnes et mauvaises années : données pures. Chaque année, la cueillette et la moisson
 * s'écartent de la normale, par régions (une sécheresse ne frappe pas toute la carte). Les
 * terres froides ou sèches y sont plus exposées ; l'eau amortit l'écart (pêche, berges) :
 * c'est ce qui rend les vivres d'un peuple « garantis ».
 */
export const YEAR_RULES = {
  /**
   * Écart d'une année extrême, multiplié par l'exposition de la terre : ±35 % pour une
   * exposition de 1, jusqu'à ±45 % sur la plus exposée (glaciale et aride, 1,3).
   */
  spread: 0.35,
  /** Taille des régions qui vivent la même année, en cellules. */
  regionSize: 40,
  /** Exposition d'une terre tempérée et humide, loin de l'eau (1 : l'écart entier). */
  baseExposure: 0.7,
  /** Exposition en plus d'une terre glaciale, et d'une terre aride. */
  coldExposure: 0.3,
  dryExposure: 0.3,
  /** Part de l'écart qu'amortit une terre au bord d'un fleuve ou de la mer. */
  waterShield: 0.6,
  /** Écart à partir duquel on annonce une bonne ou une mauvaise année (0,08 : 8 %). */
  noticeAt: 0.08,
} as const

export type YearRules = typeof YEAR_RULES
