/**
 * Caractères des peuples voisins : données pures. Chaque peuple en a un, déduit de la graine
 * du monde (rien à sauvegarder). Ce sont des multiplicateurs sur les règles communes.
 */
export type PersonalityKind = 'pacifique' | 'expansionniste' | 'marchand' | 'belliqueux'

export interface Personality {
  name: string
  /** Ce qu'on en remarque, pour le joueur. */
  hint: string
  /** Chance de partir piller. */
  raid: number
  /** Rancune pour des campements trop proches. */
  tension: number
  /** Relation gagnée par un présent. */
  gift: number
  /** Ajouté à la relation qu'il exige pour échanger. */
  tradeMin: number
  /** Vivres qu'il donne contre du silex. */
  trade: number
}

export const PERSONALITIES: Readonly<Record<PersonalityKind, Personality>> = {
  pacifique: {
    name: 'Pacifique',
    hint: 'Pille rarement et pardonne vite.',
    raid: 0.4,
    tension: 0.75,
    gift: 1.3,
    tradeMin: 0,
    trade: 1,
  },
  expansionniste: {
    name: 'Jaloux de ses terres',
    hint: 'Supporte mal vos campements près des siens.',
    raid: 1,
    tension: 2,
    gift: 1,
    tradeMin: 0,
    trade: 1,
  },
  marchand: {
    name: 'Marchand',
    hint: 'Échange volontiers, et donne plus.',
    raid: 0.6,
    tension: 1,
    gift: 1,
    tradeMin: -15,
    trade: 1.4,
  },
  belliqueux: {
    name: 'Belliqueux',
    hint: 'Pille souvent ; les présents le calment moins.',
    raid: 1.8,
    tension: 1,
    gift: 0.7,
    tradeMin: 10,
    trade: 1,
  },
}

export const PERSONALITY_KINDS = Object.keys(PERSONALITIES) as PersonalityKind[]
