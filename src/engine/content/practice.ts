/**
 * Pratiques : ce que fait la tribu, mois après mois, et qui fait naître ses savoirs. Données
 * pures. Chaque mois, le moteur mesure chaque activité (chasseurs partis, rations cueillies,
 * silex tiré…) ; rapportée à `full`, elle donne un niveau de 0 à 1, que la tribu retient sur
 * environ `PRACTICE_PACE.memory` mois. Un savoir lié à une pratique avance seul, jusqu'à
 * `PRACTICE_PACE.passiveCap` de son travail, et une pratique pleine donne un dé de plus.
 */
export type PracticeKind =
  | 'chasse'
  | 'cueillette'
  | 'peche'
  | 'fleuve'
  | 'silex'
  | 'marche'
  | 'troupeaux'
  | 'fertile'
  | 'relief'
  | 'metal'
  | 'villages'

export interface PracticeRules {
  /** Nom de l'activité, pour l'arbre (« Chasser »). */
  name: string
  /** Indice court sous un savoir secret de la planche (« pêcher »). */
  short: string
  /** Mesure du mois qui fait une pratique pleine (unité selon l'activité). */
  full: number
  /** Mesure sous laquelle la pratique est nulle (0 par défaut). */
  from?: number
}

/**
 * Les mesures sont des parts quand la taille de la tribu les gonflerait (une grande tribu ne
 * pratique pas tout) : c'est le pays et les gestes qui comptent, pas le nombre.
 */
export const PRACTICE_RULES: Readonly<Record<PracticeKind, PracticeRules>> = {
  // Part des gens partis chasser ce mois-ci (on ne chasse pas tous les mois).
  chasse: { name: 'Chasser', short: 'chasser', full: 0.06 },
  // Rations cueillies par personne.
  cueillette: { name: 'Cueillir', short: 'cueillir', full: 1 },
  // Part de la nourriture des terres tenues qui vient de l'eau (pêcheries comprises).
  peche: { name: 'Pêcher', short: 'pêcher', full: 0.25 },
  // Part des terres tenues au bord d'un fleuve (argile des berges, eau des champs).
  fleuve: { name: 'Vivre au bord d’un fleuve', short: 'bord d’un fleuve', full: 0.3 },
  // Silex tiré par mois des gisements tenus.
  silex: { name: 'Tenir un gisement de silex', short: 'silex', full: 1 },
  // Part des semaines où les bandes marchent.
  marche: { name: 'Migrer', short: 'migrer', full: 0.3 },
  // Troupeaux en vue des campements.
  troupeaux: { name: 'Suivre des troupeaux', short: 'troupeaux', full: 2 },
  // Fertilité moyenne des terres tenues (les limons des fleuves surtout).
  fertile: {
    name: 'Cueillir sur des terres fertiles',
    short: 'terres fertiles',
    from: 0.6,
    full: 1.1,
  },
  // Part des terres tenues en collines ou en montagnes.
  relief: { name: 'Tenir des collines', short: 'collines', full: 0.2 },
  // Cuivre et étain tirés par mois des gisements tenus.
  metal: { name: 'Tenir cuivre et étain', short: 'cuivre et étain', full: 0.5 },
  // Villages tenus : leurs récoltes, leurs comptes, leurs chemins.
  villages: { name: 'Vivre en villages', short: 'villages', full: 3 },
}

export const PRACTICE_KINDS = Object.keys(PRACTICE_RULES) as PracticeKind[]

export const PRACTICE_PACE = {
  /** Mois de mémoire : le niveau suit l'activité à ce rythme (moyenne glissante). */
  memory: 12,
  /** Au-delà de ce niveau, la pratique est pleine : un dé de plus au tirage du rang. */
  fullAt: 0.75,
  /** Part du travail qu'une pratique pleine fait avancer par mois. */
  passivePerMonth: 0.02,
  /** La pratique seule ne mène pas plus loin que cette part du travail. */
  passiveCap: 0.5,
} as const

/**
 * Savoirs secrets : un savoir lié à une pratique reste caché tant que la tribu ne l'a pas
 * longuement exercée (on n'imagine pas le harpon sans avoir vu beaucoup de poisson). Feu et
 * savoirs clés sont toujours visibles. Rien ne se révèle avant d'être à portée (prérequis
 * faits, ère atteinte, palier). Chaque mois à portée compte alors pour un mois de rumeur, et
 * bien davantage si la tribu pratique : faute de pratique, la rumeur finit par l'apporter
 * (aucune partie ne reste bloquée faute de cuivre ou de fleuve). Un savoir découvert le reste.
 */
export const DISCOVERY_RULES = {
  /** Niveau de pratique en deçà duquel elle n'apprend rien de plus que la rumeur. */
  practiceLevel: 0.15,
  /**
   * Mois de pratique pleine qui révèlent le savoir (le double à demi-niveau), selon son ère.
   * Plus courts au Paléolithique : au début il n'y a presque rien d'autre à chercher.
   */
  practiceMonths: { paleolithique: 9, neolithique: 18, metaux: 18, antiquite: 18 },
  /** Mois de rumeur avant qu'un savoir à portée apparaisse sans pratique. */
  rumorMonths: 20 * 12,
} as const

/**
 * Tirage du rang avec avantage : on lance un dé de plus pour chaque atout et l'on garde le
 * meilleur. Un gisement de ce rang (ou mieux) d'un matériau du savoir en donne un.
 */
export const DICE_RULES = {
  materialRank: 'B',
} as const
