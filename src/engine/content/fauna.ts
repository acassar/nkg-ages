import { Biome, type BiomeId } from './biomes'

/** Faune chassable : données pures. */
export type AnimalKind = 'cerf' | 'sanglier' | 'mammouth'

export interface AnimalRules {
  name: string
  /** Biomes où les troupeaux naissent et errent. */
  biomes: readonly BiomeId[]
  /** Chance qu'une cellule éligible accueille un troupeau. */
  density: number
  /** Taille d'un troupeau : au départ et au maximum. */
  herdSize: number
  /** Cellules par tick en errance. */
  speed: number
  /** Rations rapportées par une bête abattue. */
  meat: number
  /** Chance par tentative d'abattre une bête. */
  catchChance: number
  /** Chance par tentative que le chasseur y laisse la vie. */
  danger: number
  /** Chance par mois qu'un troupeau entamé regagne une bête. */
  regrowth: number
}

export const ANIMAL_RULES: Readonly<Record<AnimalKind, AnimalRules>> = {
  cerf: {
    name: 'Cerfs',
    biomes: [Biome.Plain, Biome.Forest, Biome.Tundra, Biome.Hills],
    // Deux fois plus qu'avant la chasse d'abord (sonde : la viande passe de 6 à 12 % des
    // vivres des bandes, sans famine en plus).
    density: 1 / 450,
    herdSize: 8,
    speed: 0.18,
    meat: 12,
    catchChance: 0.18,
    danger: 0.002,
    regrowth: 0.08,
  },
  sanglier: {
    name: 'Sangliers',
    biomes: [Biome.Forest, Biome.Jungle],
    density: 1 / 550,
    herdSize: 5,
    speed: 0.12,
    meat: 10,
    catchChance: 0.22,
    danger: 0.01,
    regrowth: 0.1,
  },
  mammouth: {
    name: 'Mammouths',
    biomes: [Biome.Tundra, Biome.Plain, Biome.Ice],
    // Assez fréquents pour qu'une bande en croise : la grande chasse doit se proposer.
    density: 1 / 1500,
    herdSize: 4,
    speed: 0.1,
    meat: 70,
    catchChance: 0.08,
    danger: 0.04,
    regrowth: 0.03,
  },
}

export const ANIMAL_KINDS = Object.keys(ANIMAL_RULES) as AnimalKind[]

/** Règles de la chasse elle-même : chaque campement chasse seul autour de lui. */
export const HUNT_RULES = {
  /** Un troupeau chassé fuit d'autant de cellules à l'opposé du campement. */
  fleeDistance: 5,
  /** Les campements laissent les troupeaux plus dangereux que ceci (les mammouths). */
  maxDanger: 0.02,
  /**
   * Part des gens d'une bande qui chasse dès qu'elle voit du gibier ; quand ses terres ne
   * suffisent pas, elle envoie chasser les bras que la cueillette n'occupe pas, jusqu'à
   * `maxShare`. Les gens en âge de chasser (`share`) défendent aussi le camp.
   */
  share: 1 / 6,
  maxShare: 0.5,
} as const

/**
 * La grande chasse : sur ordre du joueur, une bande (ou un village) attaque un troupeau de
 * mammouths qu'elle voit. La force du groupe (chasseurs × armes) fait les chances ; on gagne
 * beaucoup de viande, ou l'on perd des gens.
 */
export const MAMMOTH_HUNT = {
  /** Chasseurs qu'il faut au moins ; la bande envoie la moitié de ses gens (`HUNT_RULES.maxShare`). */
  minHunters: 6,
  /** Force qui donne une chance sur deux : chances = force² / (force² + ceci²). */
  evenStrength: 13,
  minChance: 0.05,
  maxChance: 0.95,
  /** Rations d'une chasse réussie (ce qui dépasse la réserve est perdu). */
  meat: 150,
  /** Le festin fait naître : part de naissance gagnée par personne de la bande. */
  feastGrowth: 0.08,
  /** Chance de mourir, par chasseur : quand la bête tombe, et quand elle charge. */
  dangerSuccess: 0.03,
  dangerFailure: 0.12,
  /** Mois avant qu'un même campement puisse repartir. */
  restMonths: 3,
} as const
