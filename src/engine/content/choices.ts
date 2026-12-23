import type { AnimalKind } from './fauna'
import type { EventKind } from './events'
import type { ResourceKind } from './resources'

/**
 * Événements à choix : données pures. Au lieu de s'appliquer seul, l'événement pose une
 * question à la tribu ; chaque réponse a son prix. Sans réponse au bout de
 * `CHOICE_RULES.months` mois, la tribu fait ce qu'elle aurait fait seule (`fallback`).
 */
export type ChoiceId =
  'veiller' | 'ecarter' | 'accueillir' | 'troquer' | 'abriter' | 'sauver' | 'battue' | 'suivre'

export interface ChoiceRules {
  id: ChoiceId
  label: string
  /** Part de chaque réserve perdue. */
  stockLoss?: number
  /** Rations que coûte le choix, par personne de la tribu : il faut les avoir. */
  rationsPerPerson?: number
  /** Part de la population gagnée ou perdue. */
  population?: number
  /** Personnes touchées au moins (sinon une petite tribu ne risquerait rien). */
  minPeople?: number
  /** Rations données à chaque nouvel arrivant (prises sur les réserves, tant qu'il y en a). */
  rationsPerNewcomer?: number
  /** Vivres rapportés tout de suite, en part de la capacité des réserves. */
  capacityGain?: number
  /** Chance qu'un chasseur y reste. */
  hunterRisk?: number
  /** Troupeau qui s'installe près du camp, en multiple d'un troupeau normal. */
  herd?: { kind: AnimalKind; sizeFactor: number }
  /** Part de la recherche en cours accomplie d'un coup. */
  research?: number
  /** Matériaux reçus. */
  materials?: { kind: ResourceKind; amount: number }
}

export interface DilemmaRules {
  /** Ce qui arrive, en une phrase. */
  story: string
  choices: readonly [ChoiceRules, ChoiceRules]
  fallback: ChoiceId
}

export const DILEMMAS: Readonly<Partial<Record<EventKind, DilemmaRules>>> = {
  maladie: {
    story: 'La fièvre court d’un abri à l’autre.',
    choices: [
      { id: 'veiller', label: 'Veiller les malades', rationsPerPerson: 1.5, population: -0.05 },
      { id: 'ecarter', label: 'Les tenir à l’écart', population: -0.12, minPeople: 1 },
    ],
    fallback: 'ecarter',
  },
  nouveauxVenus: {
    story: 'Des errants, les mains vides, demandent place près du feu.',
    choices: [
      {
        id: 'accueillir',
        label: 'Les accueillir',
        population: 0.08,
        minPeople: 2,
        rationsPerNewcomer: 3,
      },
      {
        id: 'troquer',
        label: 'Troquer, puis les laisser repartir',
        materials: { kind: 'silex', amount: 4 },
        research: 0.2,
      },
    ],
    fallback: 'accueillir',
  },
  tempete: {
    story: 'Le ciel noircit : la tempête sera sur le camp avant la nuit.',
    choices: [
      { id: 'abriter', label: 'Mettre les gens à l’abri', stockLoss: 0.35 },
      {
        id: 'sauver',
        label: 'Sauver les réserves',
        stockLoss: 0.05,
        population: -0.05,
        minPeople: 1,
      },
    ],
    fallback: 'abriter',
  },
  migration: {
    story: 'Un grand troupeau de cerfs traverse le pays, tout près du camp.',
    choices: [
      { id: 'battue', label: 'Organiser une grande battue', capacityGain: 0.4, hunterRisk: 0.4 },
      { id: 'suivre', label: 'Les laisser s’installer', herd: { kind: 'cerf', sizeFactor: 2 } },
    ],
    fallback: 'suivre',
  },
}

export const CHOICE_RULES = {
  /** Mois laissés pour répondre. */
  months: 6,
} as const
