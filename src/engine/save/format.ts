import type { EpidemicsState } from '../epidemics/epidemics'
import type { ClockState } from '../core/clock'
import type { Rect } from '../core/geometry'
import type { Herd } from '../fauna/fauna'
import type {
  Camp,
  Dilemma,
  GameState,
  MissionParty,
  NewGameOptions,
  Outcome,
  People,
  PlayerTribe,
  RaidParty,
} from '../game'
import type { InventionsState } from '../inventions/inventions'
import type { Deposit } from '../resources/deposits'
import type { TribeState } from '../tribe/tribe'
import type { Wonder } from '../wonders/wonders'

/**
 * Sauvegarde d'une partie : données simples, transformables en JSON.
 * Le monde n'y est pas : il se régénère à l'identique depuis les options (graine).
 */
export interface SaveData {
  version: number
  options: NewGameOptions
  clock: ClockState
  rng: number
  faunaRng: number
  /** Absent des sauvegardes d'avant les événements rares : on repart alors de la graine. */
  eventRng?: number
  /** Événement à choix en attente (absent d'avant eux). */
  dilemma?: Dilemma | null
  /** Demande d'un voisin en attente ; absente d'avant les demandes. */
  request?: GameState['request']
  /** Depuis la version 7. */
  asked?: GameState['asked']
  /** Peuples voisins et leur aléa : absents d'avant les peuples (la tribu y était seule). */
  peoples?: People[]
  /** Succès gagnés (absents des sauvegardes d'avant les succès). */
  achievements?: Record<string, number>
  /** Objectifs d'ère, bilan ouvert et hivers : absents d'avant la version 6. */
  milestones?: Record<string, number>
  report?: GameState['report']
  /** Voies de réussite et annales : depuis la version 13. */
  paths?: GameState['paths']
  /** Voies en péril : depuis la version 14. */
  perils?: GameState['perils']
  annals?: GameState['annals']
  /** Depuis la version 9. */
  usage?: GameState['usage']
  winter?: GameState['winter']
  /** Depuis la version 10. */
  orientations?: GameState['orientations']
  posture?: GameState['posture']
  peopleRng?: number
  /** Empreinte du monde : si la génération a changé depuis, la sauvegarde n'a plus de sens. */
  world?: number
  /** Éclaireurs et chasseurs d'avant les bandes seules : relus sans effet (ils comptaient déjà parmi les gens). */
  units?: unknown[]
  camps: Camp[]
  /** Pillards en marche (absents des sauvegardes d'avant les raids visibles). */
  raids?: RaidParty[]
  /** Groupes en mission (depuis la version 15). */
  missions?: MissionParty[]
  /** Épidémie en cours (absente des sauvegardes d'avant la version 11). */
  epidemics?: EpidemicsState
  /** Avant les réserves par bande, la tribu tenait aussi les vivres de tous (`food`…). */
  tribe: PlayerTribe & Partial<TribeState>
  deposits: Deposit[]
  /** Absentes des sauvegardes de la version 1. */
  wonders?: Wonder[]
  herds: Herd[]
  /** Abondance des terres en plages (absente d'avant les bandes : tout est intact). */
  abundance?: number[]
  /** Cellules tenues par les zones des bandes (absentes d'avant les bandes). */
  bandCells?: number[]
  /** La file de recherches et les pratiques sont absentes des sauvegardes d'avant elles. */
  inventions: Omit<
    InventionsState,
    'queue' | 'practice' | 'practiced' | 'walked' | 'discovered' | 'rumor' | 'entered'
  > &
    Partial<
      Pick<
        InventionsState,
        'queue' | 'practice' | 'practiced' | 'walked' | 'discovered' | 'rumor' | 'entered'
      >
    >
  outcome: Outcome | null
  nextId: number
  journal: GameState['journal']
  fog: { cells: number[]; version: number; pass: number; lastViewed: Rect[] }
  territory: {
    owner: number[]
    version: number
    ownedCount: number
    /** Frontières par propriétaire ; `frontier` : celle du joueur, d'avant les peuples. */
    frontiers?: number[][]
    frontier?: number[]
    playerWeight: number
    ownerCells?: number[]
    ownerWeight?: number[]
  }
}
