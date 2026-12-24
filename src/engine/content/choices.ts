import type { AnimalKind } from './fauna'
import type { EventKind } from './events'
import type { ResourceKind } from './resources'

/**
 * Événements à choix : données pures. Au lieu de s'appliquer seul, l'événement pose une
 * question à la tribu ; chaque réponse a son prix. Sans réponse au bout de
 * `CHOICE_RULES.months` mois, la tribu fait ce qu'elle aurait fait seule (`fallback`).
 */
export type ChoiceId =
  | 'veiller'
  | 'ecarter'
  | 'accueillir'
  | 'troquer'
  | 'abriter'
  | 'sauver'
  | 'battue'
  | 'suivre'
  | 'ramasser'
  | 'provisions'
  | 'miel'
  | 'prudence'
  | 'enfumer'
  | 'trier'
  | 'festin'
  | 'partir'
  | 'vivres'
  | 'ecouter'
  | 'guetter'
  | 'detour'
  | 'apprendre'
  | 'carriere'
  | 'peindre'
  | 'eclats'
  // Réponses aux demandes des voisins (content/requests).
  | 'accorder'
  | 'refuser'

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
  /** Personnes touchées au plus : une grande tribu ne perd pas des centaines de gens d'un coup. */
  maxPeople?: number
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
      {
        id: 'veiller',
        label: 'Veiller les malades',
        rationsPerPerson: 1.5,
        population: -0.05,
        maxPeople: 6,
      },
      {
        id: 'ecarter',
        label: 'Les tenir à l’écart',
        population: -0.12,
        minPeople: 1,
        maxPeople: 18,
      },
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
        maxPeople: 6,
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
  pierres: {
    story: 'Un enfant rapporte un galet qui entaille le bois. La journée sera pour quoi ?',
    choices: [
      {
        id: 'ramasser',
        label: 'Chercher d’autres pierres',
        materials: { kind: 'silex', amount: 6 },
      },
      { id: 'provisions', label: 'Faire des provisions', capacityGain: 0.3 },
    ],
    fallback: 'provisions',
  },
  ruche: {
    story: 'Des abeilles ont fait leur nid au creux d’un vieux chêne.',
    choices: [
      { id: 'miel', label: 'Prendre tout le miel', capacityGain: 0.5, hunterRisk: 0.3 },
      { id: 'prudence', label: 'N’en prendre qu’un peu', capacityGain: 0.2 },
    ],
    fallback: 'prudence',
  },
  rongeurs: {
    story: 'Des rongeurs ont trouvé les réserves.',
    choices: [
      { id: 'enfumer', label: 'Enfumer les greniers', stockLoss: 0.25 },
      {
        id: 'trier',
        label: 'Trier le grain à la main',
        stockLoss: 0.08,
        population: -0.03,
        minPeople: 1,
        maxPeople: 8,
      },
    ],
    fallback: 'enfumer',
  },
  querelle: {
    story: 'Deux familles se disputent le même champ.',
    choices: [
      { id: 'festin', label: 'Les réunir autour d’un festin', rationsPerPerson: 1 },
      {
        id: 'partir',
        label: 'Laisser partir les mécontents',
        population: -0.05,
        minPeople: 2,
        maxPeople: 15,
      },
    ],
    fallback: 'partir',
  },
  colporteur: {
    story: 'Un colporteur déballe des pierres et raconte ce qu’il a vu ailleurs.',
    choices: [
      {
        id: 'vivres',
        label: 'Troquer des vivres',
        stockLoss: 0.2,
        materials: { kind: 'silex', amount: 10 },
      },
      { id: 'ecouter', label: 'L’écouter parler', research: 0.25 },
    ],
    fallback: 'ecouter',
  },
  traces: {
    story: 'Des traces fraîches de cerfs descendent vers l’eau.',
    choices: [
      {
        id: 'guetter',
        label: 'Les guetter sans les effrayer',
        rationsPerPerson: 0.5,
        herd: { kind: 'cerf', sizeFactor: 1 },
      },
      { id: 'detour', label: 'Passer par les éboulis', materials: { kind: 'silex', amount: 4 } },
    ],
    fallback: 'detour',
  },
  ancienne: {
    story: 'La plus vieille de la tribu veut transmettre ses gestes avant l’hiver.',
    choices: [
      {
        id: 'apprendre',
        label: 'Passer des soirées à l’écouter',
        rationsPerPerson: 0.5,
        research: 0.25,
        materials: { kind: 'silex', amount: 2 },
      },
      {
        id: 'carriere',
        label: 'La suivre à sa vieille carrière',
        materials: { kind: 'silex', amount: 6 },
      },
    ],
    fallback: 'carriere',
  },
  paroi: {
    story: 'Au fond d’un abri, une paroi blanche attend. Quelqu’un tient de l’ocre.',
    choices: [
      {
        id: 'peindre',
        label: 'Peindre et raconter la chasse',
        rationsPerPerson: 0.5,
        research: 0.3,
        materials: { kind: 'silex', amount: 2 },
      },
      { id: 'eclats', label: 'Tailler des éclats', materials: { kind: 'silex', amount: 6 } },
    ],
    fallback: 'eclats',
  },
}

export const CHOICE_RULES = {
  /** Mois laissés pour répondre. */
  months: 6,
  /** Mois entre deux fois la même question (10 ans) : on n'y répond pas en boucle. */
  spacingMonths: 120,
} as const
