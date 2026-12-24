import type { StatRange } from '../rarity/rarity'
import type { EraId } from './eras'
import type { PracticeKind } from './practice'
import type { ResourceKind } from './resources'

/**
 * Inventions : données pures. À chaque invention, un rang (E à S) est tiré ; il fixe la
 * statistique de l'objet, une moyenne et un écart tirés à chaque usage. On peut perfectionner
 * un savoir pour tenter un meilleur rang (on garde le meilleur, avec un dé de plus), à un coût
 * qui grandit. Un savoir naît aussi de sa pratique (voir `practice` et content/practice.ts).
 *
 * Chaque savoir a une ère et une branche : c'est l'arbre des savoirs.
 */
export type InventionKind =
  | 'lance'
  | 'panier'
  | 'fumage'
  | 'feu'
  | 'peaux'
  | 'pistage'
  | 'propulseur'
  | 'arc'
  | 'chien'
  | 'taille'
  | 'harpon'
  | 'portage'
  | 'agriculture'
  | 'poterie'
  | 'pirogue'
  | 'irrigation'
  | 'calendrier'
  | 'elevage'
  | 'metallurgie'
  | 'bronze'
  | 'roue'
  | 'araire'
  | 'ecriture'
  | 'monnaie'
  | 'routes'
  | 'voile'
  | 'brique'
  | 'fer'
  | 'alphabet'
  | 'lois'
  | 'mathematiques'
  | 'astronomie'
  | 'aqueduc'

/** Branches de l'arbre des savoirs : les grandes familles de gestes de la tribu. */
export type BranchId = 'feu' | 'chasse' | 'eau' | 'terre' | 'savoir'

export const BRANCHES: readonly { id: BranchId; name: string }[] = [
  { id: 'feu', name: 'Feu et matière' },
  { id: 'chasse', name: 'Chasse' },
  { id: 'eau', name: 'Eau' },
  { id: 'terre', name: 'Cueillette et terre' },
  { id: 'savoir', name: 'Société et savoir' },
]

export interface InventionRules {
  name: string
  description: string
  /** Ère du savoir : avant d'y être entré (son savoir clé), on ne peut pas le chercher. */
  era: EraId
  branch: BranchId
  /**
   * Savoir clé : le faire fait entrer dans son ère. Il demande, en plus de ses prérequis,
   * assez de savoirs de l'ère d'avant (voir `ERA_GATE`). Un seul par ère, sauf la première.
   */
  key?: true
  /** Nom de la statistique et son unité d'affichage. */
  stat: string
  unit: '' | '%' | 'mois' | 'cases'
  /** Statistique au rang E et au rang S (valeurs intermédiaires interpolées). */
  range: StatRange
  /** Travail nécessaire, en points (la tribu en produit chaque mois selon sa taille). */
  work: number
  /** Travail du tout premier essai, s'il diffère (perfectionner part de `work`). */
  firstWork?: number
  /** Matériaux consommés au lancement. */
  cost: Partial<Record<ResourceKind, number>>
  /** Inventions à faire d'abord. */
  requires?: readonly InventionKind[]
  /**
   * Ce que fait la tribu qui fait naître ce savoir : il avance seul tant qu'elle le pratique
   * (jusqu'à la moitié du travail), et une pratique pleine donne un dé de plus pour son rang.
   */
  practice?: PracticeKind
  /**
   * Ressources que la tribu ne reconnaît (et n'exploite) qu'après cette invention : leurs
   * gisements existent dès le départ, mais restent invisibles sur la carte jusque-là.
   */
  reveals?: readonly ResourceKind[]
}

export const INVENTION_RULES: Readonly<Record<InventionKind, InventionRules>> = {
  lance: {
    name: 'Lance',
    era: 'paleolithique',
    branch: 'chasse',
    description: 'Les chasseurs abattent plus souvent leurs proies, selon les dégâts.',
    stat: 'Dégâts',
    unit: '',
    range: { e: { mean: 4, spread: 0.3 }, s: { mean: 7, spread: 3 } },
    work: 120,
    cost: { silex: 15 },
    practice: 'chasse',
  },
  panier: {
    name: 'Panier',
    era: 'paleolithique',
    branch: 'terre',
    description: 'La cueillette rapporte davantage.',
    stat: 'Cueillette',
    unit: '%',
    range: { e: { mean: 10, spread: 2 }, s: { mean: 45, spread: 15 } },
    work: 90,
    cost: {},
    practice: 'cueillette',
  },
  fumage: {
    name: 'Fumage',
    era: 'paleolithique',
    branch: 'feu',
    description: 'La viande et les baies se conservent plus longtemps.',
    stat: 'Conservation',
    unit: 'mois',
    // Sans écart : la réserve ne varie pas d'un mois à l'autre, seul le rang compte.
    range: { e: { mean: 2, spread: 0 }, s: { mean: 8, spread: 0 } },
    work: 160,
    cost: {},
    practice: 'chasse',
    // On ne fume pas sans foyer.
    requires: ['feu'],
  },
  // Les effets durables n'ont pas d'écart (seul le rang compte) ; ceux qui jouent à chaque
  // geste (lance, propulseur) varient d'un coup à l'autre.
  feu: {
    name: 'Feu maîtrisé',
    era: 'paleolithique',
    branch: 'feu',
    description: 'Foyers et nourriture cuite : la tribu grandit plus vite.',
    stat: 'Natalité',
    unit: '%',
    range: { e: { mean: 10, spread: 0 }, s: { mean: 50, spread: 0 } },
    work: 140,
    // La première question de la partie : le feu vient vers l'an 1,5.
    firstWork: 38,
    cost: {},
  },
  peaux: {
    name: 'Vêtements de peau',
    era: 'paleolithique',
    branch: 'chasse',
    description: 'Mieux protégée, la tribu perd moins des siens en temps de famine.',
    stat: 'Pertes de famine',
    unit: '%',
    range: { e: { mean: -15, spread: 0 }, s: { mean: -60, spread: 0 } },
    work: 130,
    cost: {},
    practice: 'chasse',
    requires: ['feu'],
  },
  pistage: {
    name: 'Pistage',
    era: 'paleolithique',
    branch: 'chasse',
    description: 'Les chasseurs lisent les traces : les bandes voient plus loin.',
    stat: 'Vue des bandes',
    unit: 'cases',
    range: { e: { mean: 1, spread: 0 }, s: { mean: 5, spread: 0 } },
    work: 100,
    cost: {},
    practice: 'troupeaux',
  },
  propulseur: {
    name: 'Propulseur',
    era: 'paleolithique',
    branch: 'chasse',
    description: 'On frappe de plus loin : la chasse devient moins dangereuse.',
    stat: 'Danger',
    unit: '%',
    range: { e: { mean: -20, spread: 5 }, s: { mean: -70, spread: 15 } },
    work: 150,
    cost: { silex: 10 },
    practice: 'chasse',
    requires: ['lance'],
  },
  arc: {
    name: 'Arc',
    era: 'paleolithique',
    branch: 'chasse',
    description:
      'La flèche part de loin : les chasseurs manquent moins, et le camp se défend mieux des pillards.',
    stat: 'Prises et défense',
    unit: '%',
    range: { e: { mean: 15, spread: 5 }, s: { mean: 60, spread: 30 } },
    work: 180,
    cost: { silex: 10 },
    practice: 'chasse',
    // On lançait des sagaies au propulseur avant de bander un arc.
    requires: ['propulseur'],
  },
  chien: {
    name: 'Chien',
    era: 'paleolithique',
    branch: 'chasse',
    description:
      'Des loups familiers : ils rabattent le gibier, préviennent des dangers à la chasse et gardent le camp.',
    stat: 'Gibier rabattu',
    unit: '%',
    range: { e: { mean: 10, spread: 0 }, s: { mean: 45, spread: 0 } },
    work: 150,
    cost: {},
    // On n'apprivoise le loup qu'à force de vivre à ses côtés, sur la piste du gibier.
    practice: 'troupeaux',
    requires: ['pistage'],
  },
  taille: {
    name: 'Taille du silex',
    era: 'paleolithique',
    branch: 'feu',
    description: 'Des éclats mieux détachés : chaque gisement de silex rend davantage.',
    stat: 'Silex',
    unit: '%',
    range: { e: { mean: 20, spread: 0 }, s: { mean: 100, spread: 0 } },
    work: 110,
    cost: { silex: 5 },
    practice: 'silex',
  },
  harpon: {
    name: 'Harpon',
    era: 'paleolithique',
    branch: 'eau',
    description: 'Une pointe barbelée : les pêcheries nourrissent davantage.',
    stat: 'Pêche',
    unit: '%',
    range: { e: { mean: 20, spread: 0 }, s: { mean: 90, spread: 0 } },
    work: 130,
    cost: { silex: 8 },
    practice: 'peche',
    requires: ['lance'],
  },
  portage: {
    name: 'Portage',
    era: 'paleolithique',
    branch: 'terre',
    description: 'Sacs et sangles : les bandes marchent plus vite.',
    stat: 'Vitesse',
    unit: '%',
    range: { e: { mean: 8, spread: 0 }, s: { mean: 35, spread: 0 } },
    work: 120,
    cost: {},
    practice: 'marche',
    requires: ['panier'],
  },
  agriculture: {
    name: 'Agriculture',
    era: 'neolithique',
    branch: 'terre',
    key: true,
    description:
      'Les campements peuvent devenir des villages, dont les champs donnent une récolte à la fin de l’été.',
    stat: 'Récolte',
    unit: '%',
    range: { e: { mean: 0, spread: 0 }, s: { mean: 60, spread: 0 } },
    work: 300,
    cost: { silex: 10 },
    practice: 'fertile',
    requires: ['panier', 'taille'],
  },
  // Néolithique : savoirs qui débloquent plutôt qu'ils n'ajoutent un pourcentage (effets
  // détaillés dans `INVENTION_EFFECTS`).
  poterie: {
    name: 'Poterie',
    era: 'neolithique',
    branch: 'feu',
    description:
      'Jarres et greniers d’argile cuite : la réserve tient plus de mois et se gâte moins. Ses fours ouvrent la voie au métal.',
    stat: 'Greniers',
    unit: 'mois',
    range: { e: { mean: 1, spread: 0 }, s: { mean: 4, spread: 0 } },
    work: 200,
    cost: {},
    practice: 'fleuve',
    requires: ['feu'],
  },
  pirogue: {
    name: 'Pirogue',
    era: 'neolithique',
    branch: 'eau',
    description:
      'Un tronc creusé : les bandes passent les fleuves sans chercher de gué, et la mer côtière nourrit les terres du rivage.',
    stat: 'Pêche en mer',
    unit: '%',
    range: { e: { mean: 10, spread: 0 }, s: { mean: 50, spread: 0 } },
    work: 220,
    cost: {},
    practice: 'peche',
    requires: ['harpon', 'taille'],
  },
  irrigation: {
    name: 'Irrigation',
    era: 'neolithique',
    branch: 'eau',
    description:
      'Des rigoles depuis le fleuve : ses limons portent plus loin, et les terres sèches de ses rives deviennent des champs.',
    stat: 'Portée du fleuve',
    unit: 'cases',
    range: { e: { mean: 1, spread: 0 }, s: { mean: 4, spread: 0 } },
    work: 240,
    cost: {},
    practice: 'fleuve',
    requires: ['agriculture'],
  },
  calendrier: {
    name: 'Calendrier',
    era: 'neolithique',
    branch: 'savoir',
    description:
      'On compte les lunes et l’on sème au bon moment : les mauvaises années frappent moins fort.',
    stat: 'Mauvaises années',
    unit: '%',
    range: { e: { mean: -10, spread: 0 }, s: { mean: -50, spread: 0 } },
    work: 220,
    cost: {},
    practice: 'villages',
    requires: ['agriculture'],
  },
  elevage: {
    name: 'Élevage',
    era: 'neolithique',
    branch: 'chasse',
    description:
      'Chaque village apprivoise un troupeau qu’il voit : les bêtes paissent autour de lui et donnent de la viande sans chasse.',
    stat: 'Viande par bête',
    unit: '',
    // Rations par mois et par bête du troupeau apprivoisé (voir `INVENTION_EFFECTS.elevage`).
    range: { e: { mean: 1, spread: 0 }, s: { mean: 3, spread: 0 } },
    work: 220,
    cost: {},
    // On n'apprivoise que des bêtes qu'on a longtemps suivies.
    practice: 'troupeaux',
    requires: ['agriculture'],
  },
  metallurgie: {
    name: 'Métallurgie du cuivre',
    era: 'metaux',
    branch: 'feu',
    key: true,
    description:
      'On reconnaît le minerai et on le fond : les gisements de cuivre et d’étain apparaissent sur la carte et rendent davantage.',
    stat: 'Métal',
    unit: '%',
    range: { e: { mean: 0, spread: 0 }, s: { mean: 60, spread: 0 } },
    work: 240,
    cost: { silex: 10 },
    practice: 'relief',
    // Les fours de potier montent assez haut pour fondre le cuivre.
    requires: ['agriculture', 'poterie'],
    // Le cuivre n'est travaillé que vers -7000, bien après le silex et les débuts des champs.
    reveals: ['cuivre', 'etain'],
  },
  bronze: {
    name: 'Bronze',
    era: 'metaux',
    branch: 'feu',
    description:
      'Cuivre et étain fondus ensemble : haches et faucilles, la cueillette et les champs rendent davantage.',
    stat: 'Rendement',
    unit: '%',
    range: { e: { mean: 15, spread: 0 }, s: { mean: 50, spread: 0 } },
    work: 360,
    cost: { cuivre: 12, etain: 6 },
    practice: 'metal',
    requires: ['metallurgie'],
  },
  roue: {
    name: 'Roue',
    era: 'metaux',
    branch: 'terre',
    description:
      'Chariots et charrettes : les campements mettent leurs vivres en commun de plus loin.',
    stat: 'Mise en commun',
    unit: 'cases',
    // S'ajoute à la distance de partage des réserves (`BAND_RULES.shareDistance`).
    range: { e: { mean: 2, spread: 0 }, s: { mean: 8, spread: 0 } },
    work: 240,
    cost: {},
    practice: 'villages',
    requires: ['portage', 'agriculture'],
  },
  araire: {
    name: 'Araire',
    era: 'metaux',
    branch: 'terre',
    description:
      'Un soc de bois tiré par les bêtes : les champs rendent davantage, et les collines se labourent comme la plaine.',
    stat: 'Champs',
    unit: '%',
    range: { e: { mean: 15, spread: 0 }, s: { mean: 60, spread: 0 } },
    work: 260,
    // De bois : il ne coûte que le travail (vers -4000, avant le bronze).
    cost: {},
    practice: 'villages',
    // Il faut des bœufs pour le tirer.
    requires: ['elevage'],
  },
  ecriture: {
    name: 'Écriture',
    era: 'antiquite',
    branch: 'savoir',
    key: true,
    description:
      'Signes gravés et comptes tenus : les inventions avancent plus vite, et les villages peuvent devenir des cités.',
    stat: 'Savoir',
    unit: '%',
    range: { e: { mean: 20, spread: 0 }, s: { mean: 80, spread: 0 } },
    work: 400,
    cost: {},
    practice: 'villages',
    // Les premiers signes sont des comptes et des calendriers.
    requires: ['bronze', 'calendrier'],
  },
  monnaie: {
    name: 'Monnaie',
    era: 'antiquite',
    branch: 'savoir',
    description:
      'Des poids de métal qui valent partout : les échanges rapportent davantage, et l’on achète aux voisins le cuivre et l’étain qu’on ne tient pas.',
    stat: 'Échanges',
    unit: '%',
    range: { e: { mean: 20, spread: 0 }, s: { mean: 80, spread: 0 } },
    work: 420,
    cost: { cuivre: 4 },
    practice: 'villages',
    requires: ['ecriture'],
  },
  // Antiquité : chaque savoir ouvre une action ou change la carte.
  voile: {
    name: 'Voile',
    era: 'antiquite',
    branch: 'eau',
    description:
      'Des navires à voile : les marins rapportent le dessin de toutes les côtes du monde, et la mer nourrit davantage le rivage.',
    stat: 'Pêche en mer',
    unit: '%',
    range: { e: { mean: 10, spread: 0 }, s: { mean: 60, spread: 0 } },
    work: 900,
    cost: { silex: 30 },
    practice: 'peche',
    requires: ['pirogue', 'ecriture'],
  },
  brique: {
    name: 'Brique cuite',
    era: 'antiquite',
    branch: 'feu',
    description:
      'Des briques sorties du four : les villages peuvent élever des remparts, et les greniers gardent mieux.',
    stat: 'Greniers',
    unit: 'mois',
    range: { e: { mean: 1, spread: 0 }, s: { mean: 3, spread: 0 } },
    work: 700,
    cost: { silex: 40 },
    practice: 'villages',
    requires: ['poterie', 'ecriture'],
  },
  fer: {
    name: 'Métallurgie du fer',
    era: 'antiquite',
    branch: 'feu',
    description:
      'Haches et socs de fer : la forêt et la jungle se défrichent et se cultivent comme la plaine.',
    stat: 'Rendement',
    unit: '%',
    range: { e: { mean: 10, spread: 0 }, s: { mean: 35, spread: 0 } },
    work: 1400,
    cost: { cuivre: 20, silex: 60 },
    practice: 'metal',
    requires: ['bronze', 'brique'],
  },
  alphabet: {
    name: 'Alphabet',
    era: 'antiquite',
    branch: 'savoir',
    description:
      'Une trentaine de signes que chacun peut apprendre : toute découverte suivante se tire avec un dé de plus.',
    stat: 'Savoir',
    unit: '%',
    range: { e: { mean: 10, spread: 0 }, s: { mean: 40, spread: 0 } },
    work: 900,
    cost: {},
    practice: 'villages',
    requires: ['ecriture'],
  },
  lois: {
    name: 'Lois',
    era: 'antiquite',
    branch: 'savoir',
    description:
      'Des règles gravées pour tous : les greniers des villages et des cités se secourent, aussi loin qu’ils soient.',
    stat: 'Pertes de famine',
    unit: '%',
    range: { e: { mean: -10, spread: 0 }, s: { mean: -40, spread: 0 } },
    work: 1200,
    cost: { silex: 40 },
    practice: 'villages',
    requires: ['alphabet'],
  },
  mathematiques: {
    name: 'Mathématiques',
    era: 'antiquite',
    branch: 'savoir',
    description:
      'Compter et arpenter : les champs sont mieux bornés, et les cités peuvent élever un grand temple.',
    stat: 'Champs',
    unit: '%',
    range: { e: { mean: 5, spread: 0 }, s: { mean: 30, spread: 0 } },
    work: 1100,
    cost: { cuivre: 6 },
    practice: 'villages',
    requires: ['ecriture'],
  },
  astronomie: {
    name: 'Astronomie',
    era: 'antiquite',
    branch: 'savoir',
    description:
      'Les astres donnent les saisons et les caps : les merveilles du monde apparaissent sur la carte, et les mauvaises années surprennent moins.',
    stat: 'Mauvaises années',
    unit: '%',
    range: { e: { mean: -10, spread: 0 }, s: { mean: -40, spread: 0 } },
    work: 1500,
    cost: { cuivre: 8 },
    practice: 'villages',
    requires: ['mathematiques', 'calendrier'],
  },
  aqueduc: {
    name: 'Aqueduc',
    era: 'antiquite',
    branch: 'eau',
    description:
      'L’eau pure portée sur des arches : les cités peuvent bâtir un aqueduc et grandir sans s’étouffer.',
    stat: 'Place en cité',
    unit: '%',
    range: { e: { mean: 0, spread: 0 }, s: { mean: 60, spread: 0 } },
    work: 1600,
    cost: { silex: 80, cuivre: 8 },
    practice: 'fleuve',
    requires: ['irrigation', 'brique', 'mathematiques'],
  },
  routes: {
    name: 'Routes',
    era: 'metaux',
    branch: 'terre',
    description: 'Chemins battus : les bandes marchent plus vite sur vos terres.',
    stat: 'Vitesse sur vos terres',
    unit: '%',
    range: { e: { mean: 25, spread: 0 }, s: { mean: 100, spread: 0 } },
    work: 260,
    cost: { silex: 20 },
    practice: 'villages',
    // Des chemins pour les chariots.
    requires: ['roue'],
  },
}

export const INVENTION_KINDS = Object.keys(INVENTION_RULES) as InventionKind[]

/** L'invention qui révèle une ressource, ou undefined si on la connaît dès le départ. */
export function revealerOf(kind: ResourceKind): InventionKind | undefined {
  return INVENTION_KINDS.find((k) => INVENTION_RULES[k].reveals?.includes(kind))
}

/** Ce que débloquent les savoirs, au-delà de leur statistique. */
export const INVENTION_EFFECTS = {
  chien: {
    /** Part du danger de la chasse en moins : le chien sent la charge venir. */
    huntSafety: 0.25,
    /** Force de défense en plus contre les pillards : le camp est prévenu. */
    guard: 0.2,
  },
  elevage: {
    /** Troupeaux qu'un village garde à la fois. */
    herdsPerVillage: 1,
    /** Un troupeau apprivoisé paît à moins de tant de cases de son village. */
    roam: 3,
    /** Il regagne ses bêtes ce facteur plus vite qu'un troupeau sauvage. */
    regrowthFactor: 2,
  },
  pirogue: {
    /** Coût en plus pour traverser un fleuve en pirogue (au lieu du gué, `RIVER_RULES`). */
    riverCrossCost: 0.3,
    /**
     * Vivres par mois de chaque terre tenue au bord de la mer (pêche côtière), avant la
     * statistique de la pirogue. Sûrs comme ceux d'un gisement : ni épuisement, ni année.
     */
    seaFoodPerShoreCell: 0.25,
  },
  irrigation: {
    /** Fertilité d'une terre sèche (désert) que l'eau du fleuve atteint. */
    dryFertility: 0.5,
  },
  fer: {
    /** Fertilité de la forêt et de la jungle défrichées à la hache de fer (celle de la plaine). */
    clearedFertility: 1,
  },
  alphabet: {
    /** Dés en plus au tirage de rang des savoirs suivants. */
    dice: 1,
  },
  araire: {
    /** Fertilité des collines labourées (celle de la plaine). */
    hillFertility: 1,
  },
} as const

export const INVENTION_WORK = {
  /**
   * Points de travail par mois : une base, plus un par tant de personnes. Au-delà de
   * `crowd` habitants, les têtes de plus comptent moins : sans cela, une tribu de 2 000
   * finissait l'arbre en quelques mois.
   */
  base: 1,
  peoplePerPoint: 10,
  crowd: 300,
  crowdPeoplePerPoint: 40,
  /** Chaque nouvel essai (perfectionner) coûte ce facteur de plus (travail et matériaux). */
  retryFactor: 1.5,
  /** Recherches qu'on peut mettre en file derrière celle en cours. */
  queue: 3,
  /** Dégâts sans lance (bâtons, pierres) : la référence de la chasse. */
  bareDamage: { mean: 3, spread: 0.5 },
} as const
