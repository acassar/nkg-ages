/**
 * Bâtiments de village : données pures. Un village n'a que quelques places : ce qu'on y bâtit
 * dit à quoi il sert. On les paie en vivres (le travail) et en silex, village par village.
 * Les grands ouvrages (content/works) ne prennent pas de place.
 */
import type { ResourceKind } from './resources'

export type BuildingKind = 'grenier' | 'atelier' | 'palissade' | 'sanctuaire'

export interface BuildingRules {
  name: string
  /** Ce qu'il apporte, en une phrase. */
  description: string
  /** Rations prises dans la réserve du village. */
  food: number
  /** Matériaux pris à la tribu. */
  cost: Partial<Record<ResourceKind, number>>
}

export const BUILDING_EFFECTS = {
  /** Mois de réserve en plus dans ce village. */
  grenierMonths: 4,
  /** Part de la gâte qui reste avec un grenier. */
  grenierSpoilage: 0.5,
  /** Travail d'invention en plus par atelier (0,02 = +2 %), et son plafond pour la tribu. */
  atelierWork: 0.02,
  atelierWorkMax: 0.2,
  /** Multiplicateur de la défense d'un village à palissade (les remparts la remplacent). */
  palissadeDefense: 1.3,
  /** Naissances en plus dans ce village. */
  sanctuaireBirths: 0.15,
} as const

export const BUILDING_RULES: Readonly<Record<BuildingKind, BuildingRules>> = {
  grenier: {
    name: 'Grenier',
    description: 'La réserve tient 4 mois de plus et se gâte deux fois moins.',
    food: 80,
    cost: {},
  },
  atelier: {
    name: 'Atelier',
    description: 'Les inventions avancent de 2 % de plus (20 % au mieux pour la tribu).',
    food: 40,
    cost: { silex: 40 },
  },
  palissade: {
    name: 'Palissade',
    description: 'Le village se défend mieux (+30 %). Des remparts la remplaceront.',
    food: 40,
    cost: { silex: 30 },
  },
  sanctuaire: {
    name: 'Sanctuaire',
    description: 'On s’y rassemble : 15 % de naissances en plus dans ce village.',
    food: 120,
    cost: {},
  },
}

export const BUILDING_KINDS = Object.keys(BUILDING_RULES) as BuildingKind[]

/** Places à bâtir selon le foyer. */
export const BUILDING_PLACES = { village: 2, city: 3 } as const
