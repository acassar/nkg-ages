/**
 * L'identité du peuple du joueur : son nom, sa couleur, son emblème, et les noms que portent
 * ses bandes et ses villages. Données pures.
 */

/** Encres au choix. Le bleu d'ardoise est laissé aux peuples voisins. */
export const PEOPLE_COLORS = {
  vermillon: { name: 'Vermillon', hex: '#8c2f1c' },
  pourpre: { name: 'Pourpre', hex: '#6d2560' },
  sapin: { name: 'Sapin', hex: '#24573a' },
  ocre: { name: 'Ocre', hex: '#95560a' },
  lagune: { name: 'Lagune', hex: '#0b6470' },
  charbon: { name: 'Charbon', hex: '#26201c' },
} as const

export type PeopleColor = keyof typeof PEOPLE_COLORS

/** Emblèmes : un tracé SVG plein dans un carré de 24 sur 24. */
export const EMBLEMS = {
  soleil: {
    name: 'Soleil',
    path: 'M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10zM11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM3.5 4.9l1.4-1.4l2.8 2.8l-1.4 1.4zM16.3 17.7l1.4-1.4l2.8 2.8l-1.4 1.4zM16.3 6.3l2.8-2.8l1.4 1.4l-2.8 2.8zM3.5 19.1l2.8-2.8l1.4 1.4l-2.8 2.8z',
  },
  lune: { name: 'Lune', path: 'M14 2a10 10 0 1 0 8 15a8 8 0 0 1-8-15z' },
  feu: {
    name: 'Feu',
    path: 'M13 1c1 4-2 5-3 8c-1-1-1.500-2-1.500-3C6 8 4 11 4 15a8 8 0 0 0 16 0c0-6-4-9-7-14zM12 21a3 3 0 0 1-3-3c0-2 2-3 3-5c1 2 3 3 3 5a3 3 0 0 1-3 3z',
  },
  montagne: { name: 'Montagne', path: 'M1 21L9 5l4 8l3-4l7 12z' },
  vague: {
    name: 'Vague',
    path: 'M1 9c3-4 6-4 8 0s5 4 8 0l5-1v4c-4 5-9 5-12 1c-2-3-5-3-9 1zM1 17c3-4 6-4 8 0s5 4 8 0l5-1v4c-4 5-9 5-12 1c-2-3-5-3-9 1z',
  },
  arbre: { name: 'Arbre', path: 'M12 1l7 9h-4l6 8h-7v5h-4v-5H3l6-8H5z' },
} as const

export type Emblem = keyof typeof EMBLEMS

export const IDENTITY_RULES = {
  /** Longueur maximale du nom du peuple. */
  maxName: 28,
} as const

/** Noms proposés à l'écran de départ (aucun n'est pris par un peuple voisin). */
export const PEOPLE_NAME_IDEAS: readonly string[] = [
  'Peuple de l’Aube',
  'Peuple du Grand Cerf',
  'Peuple des Deux Rives',
  'Peuple de la Braise',
  'Peuple du Vent',
  'Peuple de la Pierre Levée',
  'Peuple du Loup Gris',
  'Peuple des Hautes Herbes',
]

/** Une bande porte le nom d'un animal ou d'un signe : « Bande du Renard ». */
export const BAND_NAMES: readonly string[] = [
  'du Renard',
  'du Loup',
  'du Cerf',
  'du Lynx',
  'du Corbeau',
  'de la Loutre',
  'du Blaireau',
  'de la Chouette',
  'du Sanglier',
  'de l’Aigle',
  'du Lièvre',
  'du Castor',
  'de la Vipère',
  'du Bison',
  'de la Grue',
  'du Brochet',
  'de l’Aurochs',
  'du Chamois',
  'de la Martre',
  'du Faucon',
  'du Silex',
  'de la Braise',
  'de l’Aube',
  'de l’Orage',
]

/** Noms des villages (et des cités qu'ils deviennent). Sans article en tête : « de … » suit. */
export const VILLAGE_NAMES: readonly string[] = [
  'Pierrefeu',
  'Gué-aux-Saules',
  'Hauterive',
  'Clairval',
  'Roche-Grise',
  'Source-Vive',
  'Val-des-Aulnes',
  'Fort-Silex',
  'Belle-Berge',
  'Trois-Chênes',
  'Combe-Noire',
  'Pré-du-Cerf',
  'Mont-Cendré',
  'Bois-Joli',
  'Anse-aux-Hérons',
  'Terres-Blondes',
  'Croix-des-Vents',
  'Pont-de-Jonc',
  'Font-Claire',
  'Puy-du-Feu',
  'Longue-Lande',
  'Ormeval',
  'Grand-Foyer',
  'Vieux-Tertre',
]
