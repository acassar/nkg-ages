/**
 * Posture de tout le peuple et coût de l'étalement : données pures. La posture est le choix
 * de fin de partie (une décision pour tous les foyers, plutôt qu'une par village) ; on en
 * change à volonté, mais pas avant que la précédente ait eu le temps de porter.
 */
export type PostureId = 'equilibre' | 'prosperer' | 'apprendre' | 'defendre'

export type PostureEffect = 'harvest' | 'growth' | 'research' | 'defense'

export interface PostureRules {
  id: PostureId
  name: string
  /** Ce qu'elle apporte et ce qu'elle coûte, en clair. */
  gain: string
  effects: Partial<Record<PostureEffect, number>>
}

export const POSTURES: readonly PostureRules[] = [
  {
    id: 'equilibre',
    name: 'L’équilibre',
    gain: 'Ni gain ni perte',
    effects: {},
  },
  {
    id: 'prosperer',
    name: 'Prospérer',
    gain: 'Naissances +30 %, cueillette et champs +10 % ; recherches −25 %',
    effects: { growth: 0.3, harvest: 0.1, research: -0.25 },
  },
  {
    id: 'apprendre',
    name: 'Apprendre',
    gain: 'Recherches +35 % ; naissances −25 %',
    effects: { research: 0.35, growth: -0.25 },
  },
  {
    id: 'defendre',
    name: 'Se défendre',
    gain: 'Défense +75 % ; naissances −15 %, recherches −15 %',
    effects: { defense: 0.75, growth: -0.15, research: -0.15 },
  },
]

export const POSTURE_RULES = {
  /** Villages (cités comprises) qu'il faut pour que le peuple prenne une posture. */
  minVillages: 3,
  /** Mois avant de pouvoir en changer. */
  cooldownMonths: 24,
} as const

/**
 * Étalement : le peuple n'administre bien qu'un certain nombre de villages et de cités.
 * Chaque foyer de plus freine les naissances et les savoirs de tous. Les cités et les lois
 * repoussent la limite : grandir sur place vaut mieux que s'éparpiller.
 */
export const SPREAD_RULES = {
  freeSettlements: 8,
  /** Foyers administrés en plus par cité (arrondi en dessous : deux cités, un foyer). */
  perCity: 0.5,
  /** En plus, une fois les lois écrites. */
  lawsBonus: 4,
  birthsPerExtra: 0.025,
  researchPerExtra: 0.02,
  /** Part de la natalité et du travail qui reste, au pire. */
  birthsFloor: 0.4,
  researchFloor: 0.5,
} as const

export function postureRules(id: PostureId): PostureRules | undefined {
  return POSTURES.find((p) => p.id === id)
}
