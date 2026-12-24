/**
 * Usages des matériaux : données pures. Une consigne dit à quoi passent le silex (et le métal
 * une fois le bronze connu) qui s'entassent : à des outils, à des armes, ou à rien (on garde
 * pour bâtir et troquer). Ils s'usent chaque mois, selon le nombre d'habitants. La grande
 * fête, elle, dépense d'un coup des matériaux et des vivres.
 */
import type { ResourceKind } from './resources'

export type MaterialUse = 'garder' | 'outils' | 'armes'

export interface UseRules {
  name: string
  /** Ce qu'elle apporte, en une phrase (à pleine dotation, en silex). */
  description: string
}

export const USE_RULES: Readonly<Record<MaterialUse, UseRules>> = {
  garder: {
    name: 'Garder',
    description: 'Rien ne s’use : la réserve sert aux savoirs, aux ouvrages et au troc.',
  },
  outils: {
    name: 'Outils',
    description: 'Cueillette et champs +12 %, les savoirs avancent 12 % plus vite.',
  },
  armes: {
    name: 'Armes',
    description: 'Les campements se défendent 40 % mieux contre les pillards.',
  },
}

export const MATERIAL_USES = Object.keys(USE_RULES) as MaterialUse[]

export const USAGE_RULES = {
  /** Habitants qu'une unité de matériau équipe pour un mois. */
  peoplePerUnit: { silex: 40, cuivre: 200, etain: 400 },
  /** Le bronze (cuivre et étain) ne sert aux outils et aux armes qu'après ce savoir. */
  bronze: 'bronze',
  /** On ne touche jamais à ce fond de réserve : de quoi lancer un savoir. */
  keep: { silex: 30, cuivre: 20, etain: 10 } as Partial<Record<ResourceKind, number>>,
  /** Bonus à pleine dotation de silex, puis ce que le bronze ajoute. */
  tools: { silex: 0.12, bronze: 0.08 },
  arms: { silex: 0.4, bronze: 0.3 },
} as const

export const FEAST_RULES = {
  /** Silex offerts : un pour tant d'habitants, au moins `silexMin`. */
  peoplePerSilex: 4,
  silexMin: 40,
  /** Rations mangées par habitant. */
  foodPerPerson: 1,
  /** Mois avant une nouvelle fête. */
  cooldown: 60,
  /** Part de la tribu qui la rejoint, attirée par la fête. */
  newcomers: 0.04,
  /** Relation gagnée avec chaque voisin rencontré. */
  relation: 15,
} as const
