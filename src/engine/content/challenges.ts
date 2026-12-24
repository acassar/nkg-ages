/**
 * Défis : données pures. De petits buts en cours d'ère, chacun récompensé une fois. Ceux
 * d'une ère s'ouvrent quand la tribu y entre.
 */
import type { EraId } from './eras'
import type { ResourceKind } from './resources'

export type ChallengeFact =
  | 'camps'
  | 'peoplesMet'
  | 'calmWinters'
  | 'depositsHeld'
  | 'villages'
  | 'metalsHeld'
  | 'wonders'
  | 'cities'
  | 'allies'

export interface ChallengeRules {
  id: string
  era: EraId
  name: string
  description: string
  fact: ChallengeFact
  atLeast: number
  /** Vivres reçus, en part de la capacité des réserves. */
  food?: number
  materials?: { kind: ResourceKind; amount: number }
}

export const CHALLENGES: readonly ChallengeRules[] = [
  {
    id: 'essaim',
    era: 'paleolithique',
    name: 'Quatre bandes',
    description: 'Compter quatre campements.',
    fact: 'camps',
    atLeast: 4,
    food: 0.3,
  },
  {
    id: 'voisins',
    era: 'paleolithique',
    name: 'Deux peuples',
    description: 'Rencontrer deux peuples voisins.',
    fact: 'peoplesMet',
    atLeast: 2,
    materials: { kind: 'silex', amount: 15 },
  },
  {
    id: 'hivers',
    era: 'paleolithique',
    name: 'Dix hivers',
    description: 'Passer dix hivers de suite sans famine.',
    fact: 'calmWinters',
    atLeast: 10,
    materials: { kind: 'silex', amount: 10 },
  },
  {
    id: 'gisements',
    era: 'neolithique',
    name: 'Riches terres',
    description: 'Tenir huit gisements.',
    fact: 'depositsHeld',
    atLeast: 8,
    food: 0.3,
  },
  {
    id: 'hameaux',
    era: 'neolithique',
    name: 'Quatre villages',
    description: 'Tenir quatre villages.',
    fact: 'villages',
    atLeast: 4,
    materials: { kind: 'silex', amount: 30 },
  },
  {
    id: 'greniers',
    era: 'neolithique',
    name: 'Greniers sûrs',
    description: 'Passer vingt-cinq hivers de suite sans famine.',
    fact: 'calmWinters',
    atLeast: 25,
    food: 0.4,
  },
  {
    id: 'metaux',
    era: 'metaux',
    name: 'Cuivre et étain',
    description: 'Tenir des gisements des deux métaux.',
    fact: 'metalsHeld',
    atLeast: 2,
    materials: { kind: 'cuivre', amount: 10 },
  },
  {
    id: 'sacre',
    era: 'metaux',
    name: 'Terre sacrée',
    description: 'Tenir une merveille.',
    fact: 'wonders',
    atLeast: 1,
    food: 0.4,
  },
  {
    id: 'cites',
    era: 'antiquite',
    name: 'Deux cités',
    description: 'Tenir deux cités.',
    fact: 'cities',
    atLeast: 2,
    materials: { kind: 'cuivre', amount: 15 },
  },
  {
    id: 'allie',
    era: 'antiquite',
    name: 'Une alliance',
    description: 'Gagner un peuple allié.',
    fact: 'allies',
    atLeast: 1,
    food: 0.5,
  },
]
