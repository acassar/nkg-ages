/**
 * Demandes des voisins : données pures. Un peuple rencontré vient parfois demander quelque
 * chose ; accorder coûte, refuser se paie en relation. Il se souvient de la réponse : la
 * relation décide ensuite des raids, du troc et des alliances.
 */
/** `exigence` ne vient qu'au moment où une voie de victoire est disputée. */
export type RequestKind = 'vivres' | 'chasse' | 'silex' | 'exigence'

export interface RequestRules {
  /** « Le Peuple du Héron … » : la suite de la phrase, puis ce qu'ils disent. */
  title: string
  story: string
  /** Ce qu'accorder coûte : des rations par personne de leur peuple (bornées)… */
  rationsPerTheirPerson?: number
  minRations?: number
  maxRations?: number
  /** … ou une part de toutes les réserves (leurs chasseurs prennent sur nos terres)… */
  stockShare?: number
  /** … ou des silex. */
  silex?: number
  /** Relation gagnée en accordant, perdue en refusant. */
  granted: number
  refused: number
}

export const REQUESTS: Readonly<Record<RequestKind, RequestRules>> = {
  vivres: {
    title: 'demande des vivres',
    story: 'Leur chasse n’a rien donné. Ils demandent de quoi passer les prochaines lunes.',
    rationsPerTheirPerson: 0.5,
    minRations: 20,
    maxRations: 200,
    granted: 25,
    refused: 20,
  },
  chasse: {
    title: 'demande à chasser sur vos terres',
    story: 'Le gibier a quitté leurs vallées. Ils voudraient suivre les hardes chez vous.',
    stockShare: 0.12,
    granted: 20,
    refused: 15,
  },
  silex: {
    title: 'demande des silex',
    story: 'Leurs tailleurs n’ont plus de bonne pierre et vous en savent bien pourvus.',
    silex: 15,
    granted: 15,
    refused: 10,
  },
  exigence: {
    title: 'exige un tribut',
    story:
      'Votre grandeur les inquiète. Ils veulent leur part de vos greniers, ou ils viendront la prendre.',
    stockShare: 0.35,
    granted: 10,
    refused: 25,
  },
}

export const REQUEST_RULES = {
  /** Aucune demande avant cette année de jeu. */
  graceYears: 8,
  /** On ne demande pas à une poignée de gens. */
  minPopulation: 30,
  /** Chance par mois qu'un peuple rencontré vienne demander. */
  chance: 1 / 72,
  /** Mois avant qu'un même peuple ne redemande. */
  spacingMonths: 96,
  /** Mois laissés pour répondre : passé ce délai, c'est un refus. */
  months: 6,
} as const
