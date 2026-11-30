/**
 * Peuples voisins : données pures. Ils vivent sous le brouillard, cueillent sur leurs
 * terres et fondent des campements quand ils grandissent. Le joueur les découvre en explorant.
 */
export const PEOPLE_RULES = {
  /** Peuples voisins au plus, selon la place qu'offre le monde. */
  count: 3,
  /** Distance minimale entre deux départs de peuples (joueur compris), en cellules. */
  spacing: 40,
  /** Population au départ. */
  startPopulation: 12,
  /** Bandes au plus tant qu'il est nomade. */
  maxBands: 4,
  /** Villages au plus une fois sédentaire (ses villages lèvent des colons, content/villages). */
  maxVillages: 4,
  /** Des colons fondent leur village à cette distance du leur. */
  campDistance: { min: 16, max: 24 },
  /** Essais pour trouver un emplacement de campement, chaque mois. */
  campAttempts: 8,
  /**
   * Comme le joueur, un peuple commence en bandes nomades (mêmes règles : content/bands).
   * Il se sédentarise à une année tirée dans cet intervalle (le joueur trouve l'agriculture
   * vers l'an 22) : ses bandes deviennent des villages, dont les terres s'étendent.
   */
  settleYears: { min: 20, max: 28 },
  /** Une bande se scinde au-delà de tant de personnes (le confort d'une bande : 25). */
  splitAbove: 30,
} as const

/** Noms des peuples, dans l'ordre où ils sont placés. */
export const PEOPLE_NAMES: readonly string[] = [
  'Peuple du Héron',
  'Peuple de l’Ours',
  'Peuple des Falaises',
  'Peuple du Saumon',
  'Peuple des Cendres',
]
