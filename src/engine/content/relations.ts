/**
 * Relations avec les peuples voisins : données pures. Une relation va de -100 (hostile)
 * à 100 (allié) ; elle revient doucement vers 0 si on la néglige.
 */
export const RELATION_RULES = {
  min: -100,
  max: 100,
  /** Retour vers 0, chaque mois. */
  driftPerMonth: 0.5,
  /** Présent : rations données et relation gagnée. */
  giftFood: 30,
  giftRelation: 15,
  /** Échange : silex donnés contre rations reçues, relation minimale et gagnée. */
  tradeSilex: 10,
  tradeFood: 25,
  tradeMinRelation: 10,
  tradeRelation: 3,
  /**
   * Achat (avec la monnaie) : tant de rations pour tant de cuivre ou d'étain, que le voisin
   * tire de ses terres. La monnaie rend les échanges plus avantageux (voir `tradeRate`).
   */
  buyFood: 40,
  buyAmount: 4,
  /** Un peuple n'échange que s'il garde au moins tant de mois de vivres après l'échange. */
  tradeReserveMonths: 1,
  /** Deux campements (le leur, le nôtre) plus proches que ça créent des tensions. */
  tensionDistance: 32,
  /** Relation perdue chaque mois, par paire de campements trop proches… */
  tensionPerMonth: 1,
  /**
   * … sans dépasser ce plafond : la brouille est entre deux peuples, pas entre chaque couple
   * de campements. Sans lui, un grand peuple fâchait ses voisins plus vite qu'aucun présent
   * ne pouvait réparer.
   */
  tensionMaxPerMonth: 1.5,
  /** En dessous de ce seuil, le peuple est hostile : il pille bien plus souvent (content/raids). */
  raidBelow: -40,
  /** Mois à attendre entre deux présents ou échanges avec un même peuple. */
  dealMonths: 1,
} as const

/**
 * Alliance et inimitié : ce que la relation change sur la carte. L'alliance se noue à `from`
 * et tient tant que la relation reste au moins à `keep` (un cadeau n'est pas à refaire chaque
 * mois). Un allié montre ses terres et vient défendre ; un ennemi qui pille emporte aussi les
 * matériaux.
 */
export const ALLY_RULES = {
  from: 60,
  keep: 20,
  /** Portée de ce qu'on voit autour de leurs campements, en cellules. */
  sight: 10,
  /** Part de leur population qui accourt, en guerriers, à un campement assailli… */
  support: 0.1,
  /** … s'ils ont un campement à cette distance, au plus. */
  supportRange: 80,
  /** Matériaux qu'emporte, par pillard, un peuple hostile dont l'assaut réussit. */
  lootPerRaider: { silex: 1, cuivre: 0.25, etain: 0.25 },
} as const

/** Humeurs, de la pire à la meilleure : la première dont le seuil est atteint s'applique. */
export const MOODS: readonly { from: number; name: string }[] = [
  { from: 60, name: 'Allié' },
  { from: 20, name: 'Amical' },
  { from: 0, name: 'Neutre' },
  { from: -40, name: 'Méfiant' },
  { from: -Infinity, name: 'Hostile' },
]

/** Ce qu'on peut acheter aux voisins avec la monnaie : les métaux qu'on ne tient pas toujours. */
export const BUYABLE_KINDS = ['cuivre', 'etain'] as const
export type BuyableKind = (typeof BUYABLE_KINDS)[number]
