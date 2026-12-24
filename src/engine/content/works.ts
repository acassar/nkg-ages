/**
 * Ouvrages : données pures. Un savoir ouvre le droit de les bâtir ; on les paie en matériaux,
 * village par village (ou cité par cité). C'est là que partent le silex et le cuivre en trop.
 */
import type { InventionKind } from './inventions'
import type { ResourceKind } from './resources'

export type WorkKind = 'rempart' | 'aqueduc' | 'temple'

export interface WorkRules {
  name: string
  /** Ce qu'il apporte, en une phrase. */
  description: string
  requires: InventionKind
  /** Il faut une cité (sinon un village suffit). */
  cityOnly: boolean
  cost: Partial<Record<ResourceKind, number>>
}

export const WORK_RULES: Readonly<Record<WorkKind, WorkRules>> = {
  rempart: {
    name: 'Remparts',
    description: 'Le village se défend bien mieux contre les pillards.',
    requires: 'brique',
    cityOnly: false,
    cost: { silex: 80 },
  },
  temple: {
    name: 'Grand temple',
    description: 'Scribes et savants y travaillent : les inventions avancent, le renom grandit.',
    requires: 'mathematiques',
    cityOnly: true,
    cost: { silex: 200, cuivre: 40 },
  },
  aqueduc: {
    name: 'Aqueduc',
    description: 'La cité grandit bien plus avant de s’entasser.',
    requires: 'aqueduc',
    cityOnly: true,
    cost: { silex: 150, cuivre: 30 },
  },
}

export const WORK_KINDS = Object.keys(WORK_RULES) as WorkKind[]

export const WORK_EFFECTS = {
  /** Multiplicateur de la défense d'un campement à remparts. */
  rempartDefense: 1.5,
  /** Travail d'invention en plus par temple (0,08 = +8 %). */
  templeWork: 0.08,
  /** Points de score par temple. */
  templeScore: 200,
} as const

/**
 * Entassement : au-delà de tant d'habitants au même endroit, les maladies et le manque de
 * place freinent les naissances (les villes anciennes avaient plus de morts que de naissances).
 * On y répond en essaimant (colons), en faisant une cité, ou avec un aqueduc.
 */
export const CROWDING_RULES = {
  village: 120,
  city: 300,
  /** Place en plus qu'ouvre un aqueduc, au rang E (le rang du savoir l'agrandit). */
  aqueduct: 300,
  /**
   * Fièvres : au-delà de tant d'habitants dans la tribu, les villages échangent aussi leurs
   * maladies, et les naissances nettes baissent (voir `feverPower`). Un aqueduc repousse
   * le seuil.
   */
  feverAbove: 700,
  feverPerAqueduct: 150,
  /** Raideur de la baisse : 0,5 = racine carrée. */
  feverPower: 1,
  /** Il reste toujours au moins cette part de la natalité. */
  floor: 0.1,
} as const
