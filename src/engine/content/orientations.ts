/**
 * Orientations : à chaque nouvelle ère (après la première), le peuple choisit une voie parmi
 * trois. Données pures. Le choix est définitif, et les voies des ères passées restent : leurs
 * effets s'ajoutent.
 */
import type { EraId } from './eras'

export type OrientationEffect =
  /** Cueillette et champs (0,1 = +10 %). */
  | 'harvest'
  /** Naissances. */
  | 'growth'
  /** Défense des campements. */
  | 'defense'
  /** Travail d'invention. */
  | 'research'
  /** Vivres reçus à chaque échange. */
  | 'trade'
  /** Mois de réserves en plus. */
  | 'storage'

export type OrientationId =
  | 'semeurs'
  | 'familles'
  | 'guetteurs'
  | 'forgerons'
  | 'guerriers'
  | 'marchands'
  | 'batisseurs'
  | 'lettres'
  | 'legions'

export interface OrientationRules {
  id: OrientationId
  era: EraId
  name: string
  /** Pour la phrase « le peuple suit la voie … ». */
  way: string
  /** Ce qu'elle apporte, en clair (sur la planche et dans les objectifs). */
  gain: string
  effects: Partial<Record<OrientationEffect, number>>
}

export const ORIENTATIONS: readonly OrientationRules[] = [
  {
    id: 'semeurs',
    era: 'neolithique',
    name: 'Les semeurs',
    way: 'des semeurs',
    gain: 'Cueillette et champs +15 %',
    effects: { harvest: 0.15 },
  },
  {
    id: 'familles',
    era: 'neolithique',
    name: 'Les grandes familles',
    way: 'des grandes familles',
    gain: 'Naissances +15 %',
    effects: { growth: 0.15 },
  },
  {
    id: 'guetteurs',
    era: 'neolithique',
    name: 'Les guetteurs',
    way: 'des guetteurs',
    gain: 'Défense +40 %',
    effects: { defense: 0.4 },
  },
  {
    id: 'forgerons',
    era: 'metaux',
    name: 'Les maîtres du feu',
    way: 'des maîtres du feu',
    gain: 'Recherches +15 %',
    effects: { research: 0.15 },
  },
  {
    id: 'guerriers',
    era: 'metaux',
    name: 'Les guerriers',
    way: 'des guerriers',
    gain: 'Défense +50 %',
    effects: { defense: 0.5 },
  },
  {
    id: 'marchands',
    era: 'metaux',
    name: 'Les marchands',
    way: 'des marchands',
    gain: 'Échanges +50 %, un mois de réserves en plus',
    effects: { trade: 0.5, storage: 1 },
  },
  {
    id: 'batisseurs',
    era: 'antiquite',
    name: 'Les bâtisseurs',
    way: 'des bâtisseurs',
    gain: 'Trois mois de réserves en plus, champs +5 %',
    effects: { storage: 3, harvest: 0.05 },
  },
  {
    id: 'lettres',
    era: 'antiquite',
    name: 'Les lettrés',
    way: 'des lettrés',
    gain: 'Recherches +20 %',
    effects: { research: 0.2 },
  },
  {
    id: 'legions',
    era: 'antiquite',
    name: 'Les légions',
    way: 'des légions',
    gain: 'Défense +60 %, naissances +10 %',
    effects: { defense: 0.6, growth: 0.1 },
  },
]

export function orientationRules(id: OrientationId): OrientationRules | undefined {
  return ORIENTATIONS.find((o) => o.id === id)
}
