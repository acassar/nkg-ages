import type { InventionKind } from './inventions'

/**
 * Missions : données pures. Un petit groupe se détache d'un campement (bande, village ou
 * cité), marche jusqu'à un lieu, y fait ce qu'on lui demande et rentre. Pendant ce temps ses
 * gens ne cueillent ni ne chassent au camp, et la route a ses dangers.
 */
export type MissionKind = 'reconnaitre' | 'chasser' | 'exploiter' | 'present'

export interface MissionText {
  name: string
  /** Ce qu'on demande au groupe, dit au joueur. */
  goal: string
}

export const MISSIONS: Readonly<Record<MissionKind, MissionText>> = {
  reconnaitre: {
    name: 'Reconnaître',
    goal: 'Voir au loin : le groupe découvre le pays autour du point visé et rentre.',
  },
  chasser: {
    name: 'Chasser au loin',
    goal: 'Rapporter de la viande des troupeaux trouvés autour du point visé.',
  },
  exploiter: {
    name: 'Exploiter un gisement',
    goal: 'Rapporter les matériaux du gisement visé (silex, cuivre, étain), qui reste ensuite dix ans sans rien donner.',
  },
  present: {
    name: 'Porter un présent',
    goal: 'Porter des vivres au camp d’un peuple rencontré : il s’en souvient mieux (une fois par an et par peuple).',
  },
}

export const MISSION_KINDS = Object.keys(MISSIONS) as MissionKind[]

export const MISSION_RULES = {
  /** Le savoir sans lequel aucun groupe ne part si loin : des sacs et des sangles. */
  requires: 'portage' as InventionKind,
  /** Personnes d'un groupe. */
  size: 5,
  /** Personnes qu'il faut au campement pour en détacher un. */
  minCamp: 12,
  /** Groupes en route à la fois, pour toute la tribu (un seul par campement). */
  max: 4,
  /** Cellules par pas (une semaine) en plaine : un petit groupe va deux fois plus vite. */
  speed: 3,
  /** Longueur d'aller au plus, en coût de marche. */
  maxCost: 120,
  /** Vivres emportés, par personne et par mois de route (aller et retour). */
  provisions: 0.5,
  /** Chance par personne et par mois de ne pas revenir ; le chien la réduit. */
  lossPerMonth: 0.006,
  /** Vue en plus de celle d'une bande, pour les éclaireurs. */
  scoutSight: 10,
  /** Rations qu'une personne peut rapporter de la chasse. */
  meatPerPerson: 18,
  /** Mois de rendement d'un gisement que le groupe rapporte d'une expédition. */
  depositMonths: 24,
  /** Mois avant qu'un gisement visité redonne de quoi justifier le voyage. */
  depositRest: 120,
  /** Écart, en cellules, entre le point visé et le gisement ou le camp qu'on veut atteindre. */
  aimRadius: 6,
  /** Ce que vaut un présent porté en personne, face à un présent ordinaire. */
  presentRelation: 1.5,
  /** Mois avant qu'un même peuple accueille de nouveau un présent porté en personne. */
  presentEvery: 12,
} as const
