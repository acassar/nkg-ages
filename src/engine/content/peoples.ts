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

/**
 * Les voisins progressent aussi : d'une époque à l'autre, leurs villages tirent mieux leurs
 * terres, les naissances sont plus nombreuses et ils peuvent en fonder davantage. Sans cela,
 * ils restaient quatre ou cinq fois plus petits que le joueur à l'Antiquité (sonde).
 * `gather` : part de récolte en plus ; `growth` : natalité en plus. La dernière ligne dont
 * l'année est atteinte s'applique ; elle ne compte qu'une fois le peuple sédentaire.
 */
export const PEOPLE_PROGRESS: readonly PeopleStage[] = [
  { fromYear: 0, maxVillages: 4, gather: 0, growth: 0 },
  { fromYear: 28, maxVillages: 6, gather: 0.25, growth: 0.3 },
  { fromYear: 38, maxVillages: 9, gather: 0.5, growth: 0.6 },
  { fromYear: 48, maxVillages: 12, gather: 0.7, growth: 0.8 },
]

export interface PeopleStage {
  fromYear: number
  maxVillages: number
  gather: number
  growth: number
}

/** L'étape de progrès d'un peuple au mois `tick`. */
export function peopleStage(tick: number): PeopleStage {
  let stage = PEOPLE_PROGRESS[0]!
  for (const s of PEOPLE_PROGRESS) if (tick >= s.fromYear * 12) stage = s
  return stage
}

/** Noms des peuples, dans l'ordre où ils sont placés. */
export const PEOPLE_NAMES: readonly string[] = [
  'Peuple du Héron',
  'Peuple de l’Ours',
  'Peuple des Falaises',
  'Peuple du Saumon',
  'Peuple des Cendres',
]
