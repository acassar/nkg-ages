import type { EraId } from './eras'
import type { Rank } from './rarity'
import type { ResourceKind } from './resources'

/**
 * Événements rares : données pures. Chaque mois, au plus un événement se produit ;
 * son rang dit sa rareté (E courant, S exceptionnel) et la force de son effet. Ceux qui
 * sont dans `DILEMMAS` (content/choices) demandent à la tribu de choisir.
 */
export type EventKind =
  | 'abondance'
  | 'tempete'
  | 'maladie'
  | 'nouveauxVenus'
  | 'migration'
  | 'filon'
  | 'etoile'
  | 'pierres'
  | 'ruche'
  | 'rongeurs'
  | 'querelle'
  | 'colporteur'
  | 'traces'
  | 'ancienne'
  | 'paroi'

export interface EventRules {
  name: string
  rank: Rank
  /** Chance par an ; tirée mois par mois. */
  chancePerYear: number
  /**
   * Question du début : posée ce mois de la partie, sans tirage (l'événement peut aussi être
   * tiré plus tard s'il a une chance par an). Elles espacent les décisions des premières
   * années, où la recherche est seule à en offrir.
   */
  atMonth?: number
  /** Ère à partir de laquelle il peut survenir (la première si absente). */
  era?: EraId
  /** Mois où il peut survenir (0 = janvier) ; tous si absent. */
  months?: readonly number[]
  /** Vrai : un coup du sort, épargné à la tribu pendant ses premières années. */
  harmful?: boolean
  /** Part de la réserve maximale gagnée (positive) ou de la réserve perdue (négative). */
  food?: number
  /** Gisement qui affleure sur le territoire, au moins de ce rang. */
  deposit?: { kind: ResourceKind; minRank: Rank }
  /** Part du travail de l'invention en cours accomplie d'un coup (il en faut une). */
  invention?: number
}

export const EVENT_KINDS: readonly EventKind[] = [
  'etoile',
  'filon',
  'migration',
  'nouveauxVenus',
  'maladie',
  'tempete',
  'abondance',
  'pierres',
  'ruche',
  'rongeurs',
  'querelle',
  'colporteur',
  'traces',
  'ancienne',
  'paroi',
]

export const EVENT_RULES: Readonly<Record<EventKind, EventRules>> = {
  abondance: {
    name: 'Abondance',
    rank: 'E',
    chancePerYear: 0.25,
    months: [4, 5, 6, 7, 8],
    food: 0.25,
  },
  tempete: {
    name: 'Tempête',
    rank: 'D',
    chancePerYear: 0.2,
    months: [9, 10, 11, 0, 1],
    harmful: true,
  },
  maladie: { name: 'Maladie', rank: 'C', chancePerYear: 0.1, harmful: true },
  nouveauxVenus: {
    name: 'Nouveaux venus',
    rank: 'C',
    chancePerYear: 0.08,
    months: [3, 4, 5, 6, 7, 8],
    atMonth: 28,
  },
  migration: {
    name: 'Grande migration',
    rank: 'B',
    chancePerYear: 0.06,
    months: [2, 3, 8, 9],
  },
  filon: {
    name: 'Filon',
    rank: 'A',
    chancePerYear: 0.03,
    deposit: { kind: 'silex', minRank: 'B' },
  },
  etoile: { name: 'Étoile filante', rank: 'S', chancePerYear: 0.01, invention: 0.5 },
  // Les questions du début (une par mois donné) : on a tout de suite quelque chose à trancher.
  pierres: { name: 'Des pierres qui coupent', rank: 'E', chancePerYear: 0, atMonth: 3 },
  ruche: { name: 'Le chêne aux abeilles', rank: 'E', chancePerYear: 0, atMonth: 40 },
  traces: { name: 'Des traces fraîches', rank: 'E', chancePerYear: 0, atMonth: 44 },
  ancienne: { name: 'Les gestes de l’ancienne', rank: 'E', chancePerYear: 0, atMonth: 64 },
  paroi: { name: 'La paroi blanche', rank: 'E', chancePerYear: 0, atMonth: 84 },
  // Les soucis des villages.
  rongeurs: {
    name: 'Rongeurs aux greniers',
    rank: 'D',
    chancePerYear: 0.12,
    harmful: true,
    era: 'neolithique',
  },
  querelle: { name: 'Querelle de champs', rank: 'D', chancePerYear: 0.1, era: 'neolithique' },
  colporteur: { name: 'Le colporteur', rank: 'C', chancePerYear: 0.1, era: 'neolithique' },
}

export const EVENT_RULES_GLOBAL = {
  /** Années de grâce : pas de coup du sort avant. */
  graceYears: 2,
  /** Distance au camp (cellules) où arrive un troupeau migrateur. */
  herdDistance: { min: 6, max: 12 },
} as const
