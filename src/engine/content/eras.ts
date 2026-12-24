/**
 * Ères du jeu. Chacune a un objectif : la tribu les vise l'un après l'autre, et la partie
 * continue après chaque bilan (la victoire, elle, vient des voies : content/victories). On entre dans une ère en faisant leur savoir clé (voir `key` dans les
 * inventions), après assez de savoirs de l'ère d'avant (`ERA_GATE`).
 */
export interface EraGoal {
  /** Habitants, campements et inventions à réunir pour passer à l'ère suivante. */
  population: number
  camps: number
  inventions: number
  villages?: number
  cities?: number
}

export type EraId = 'paleolithique' | 'neolithique' | 'metaux' | 'antiquite'

export interface EraRules {
  id: EraId
  name: string
  /** Ce qui la caractérise, en quelques mots (sous le nom, sur la planche des savoirs). */
  sub: string
  /** Article devant le nom : « le Néolithique », « l’Antiquité ». */
  article: 'le' | 'l’'
  /** Année de départ (historique, négative avant notre ère). */
  startYear: number
  /**
   * Années historiques qui passent par an de jeu tant que la tribu est dans cette ère :
   * calées pour qu'une partie au rythme médian de la sonde suive l'histoire (le Néolithique,
   * court en jeu mais long dans l'histoire, file donc vite).
   */
  yearsPerYear: number
  /**
   * Année à partir de laquelle une tribu encore dans cette ère a pris du retard : le temps
   * ralentit alors, sans jamais atteindre `horizonYear`. La date ne file pas dans le futur.
   */
  slowFrom: number
  horizonYear: number
  /** Ce que la tribu vise dans cette ère. */
  goal: EraGoal
}

export const ERAS: readonly EraRules[] = [
  {
    id: 'paleolithique',
    name: 'Paléolithique',
    sub: 'bandes nomades',
    article: 'le',
    startYear: -12000,
    // Agriculture vers l'an 19 de jeu : 3 000 ans d'histoire.
    yearsPerYear: 160,
    slowFrom: -9000,
    horizonYear: -7000,
    goal: { population: 40, camps: 3, inventions: 6 },
  },
  {
    id: 'neolithique',
    name: 'Néolithique',
    sub: 'villages',
    article: 'le',
    startYear: -9000,
    // Métallurgie vers l'an 26 : 4 000 ans en 7 ans de jeu.
    yearsPerYear: 570,
    slowFrom: -5000,
    horizonYear: -3500,
    goal: { population: 150, camps: 5, villages: 4, inventions: 13 },
  },
  {
    id: 'metaux',
    name: 'Âge des métaux',
    sub: 'cuivre et bronze',
    article: 'l’',
    startYear: -5000,
    // Écriture vers l'an 35 : 2 000 ans en 9 ans de jeu.
    yearsPerYear: 220,
    slowFrom: -3000,
    horizonYear: -1200,
    goal: { population: 500, camps: 7, villages: 6, inventions: 18 },
  },
  {
    id: 'antiquite',
    name: 'Antiquité',
    sub: 'cités',
    article: 'l’',
    startYear: -3000,
    // Dernière ère pour l'instant : le temps ralentit vers le rythme des chroniques.
    yearsPerYear: 50,
    slowFrom: -500,
    horizonYear: 476,
    goal: { population: 1500, camps: 8, cities: 3, inventions: 29 },
  },
]

export const FIRST_ERA = ERAS[0]!

/** « du Néolithique », « de l’Antiquité » ; « dans le Néolithique », « dans l’Antiquité ». */
export function eraWith(era: EraRules, word: 'de' | 'dans'): string {
  const name = era.article === 'le' ? `le ${era.name}` : `l’${era.name}`
  if (word === 'dans') return `dans ${name}`
  return era.article === 'le' ? `du ${era.name}` : `de ${name}`
}

/** Rang d'une ère dans la frise (0 pour la première). */
export function eraIndex(id: EraId): number {
  return ERAS.findIndex((e) => e.id === id)
}

/**
 * Palier d'ère : pour faire le savoir clé d'une ère, il faut ce nombre de savoirs de l'ère
 * d'avant. On passe donc d'ère avant d'avoir tout fait : c'est là qu'est le choix. Tant
 * qu'une ère en compte moins (contenu à venir), il les faut tous.
 */
export const ERA_GATE = { previous: 4 } as const

/** Points du score : ce que vaut chaque élément de la partie. */
export const SCORE_RULES = {
  perPerson: 2,
  /** Pour dix cellules de territoire. */
  perTenCells: 1,
  perCamp: 50,
  /** Pour une invention, multiplié par la puissance de son rang (E = 1 … S = 4,5). */
  perInvention: 20,
  perYear: 1,
  /** Pour chaque objectif d'ère atteint, et chaque défi relevé. */
  perEraGoal: 300,
  perChallenge: 50,
  /** Bonus de victoire, qui s'amenuise avec les années (on gagne plus en gagnant vite). */
  victory: 1000,
  victoryHalfLifeYears: 100,
} as const
