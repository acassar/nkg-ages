/** Calculs des épidémies : purs, sans état. L'intégration est dans `game/epidemics.ts`. */
import { EPIDEMIC_RULES } from '../content/epidemics'

/** Une épidémie en cours. */
export interface Epidemic {
  /** Tick où elle a éclaté. */
  since: number
  /** Villages atteints, et les mois de mal qui leur restent. */
  sick: { campId: number; months: number }[]
  /** Villages déjà passés par là : ils ne retombent pas malades. */
  immune: number[]
  /** Morts jusqu'ici. */
  killed: number
  /** Réponses du joueur. */
  cared: boolean
  isolated: boolean
}

export interface EpidemicsState {
  current: Epidemic | null
  /** Tick de la fin de la dernière épidémie, ou null. */
  last: number | null
}

export function createEpidemics(): EpidemicsState {
  return { current: null, last: null }
}

/** Entassement d'un village : ses gens, moins serrés s'il a l'eau pure d'un aqueduc ; borné. */
export function densityOf(members: number, aqueduct = false): number {
  const { reference, aqueduct: water, min, max } = EPIDEMIC_RULES.density
  const crowd = (members / reference) * (aqueduct ? water : 1)
  return Math.min(max, Math.max(min, crowd))
}

/** Chance par mois qu'une épidémie éclate dans le village le plus entassé. */
export function outbreakChance(population: number, density: number): number {
  if (population < EPIDEMIC_RULES.minPopulation) return 0
  return Math.min(
    EPIDEMIC_RULES.maxChance,
    (population / 1000) * EPIDEMIC_RULES.chancePerThousand * density,
  )
}

/**
 * Morts du mois dans un village atteint. La fraction de personne se tire au sort (`roll` dans
 * [0, 1[), et le mal ne prend jamais le dernier habitant.
 */
export function monthlyToll(
  members: number,
  density: number,
  cared: boolean,
  roll: number,
): number {
  const care = cared ? EPIDEMIC_RULES.care.mortality : 1
  const expected = members * EPIDEMIC_RULES.mortality * density * care
  const whole = Math.floor(expected)
  return Math.min(Math.max(0, members - 1), whole + (roll < expected - whole ? 1 : 0))
}

/** Chance par mois qu'un village à portée soit gagné par le mal. */
export function spreadChance(density: number, isolated: boolean): number {
  const closed = isolated ? EPIDEMIC_RULES.isolation.spread : 1
  return EPIDEMIC_RULES.spreadChance * density * closed
}

/** Rations que coûtent les soins pour une tribu de cette taille. */
export function careCost(population: number): number {
  return Math.ceil(population * EPIDEMIC_RULES.care.rationsPerPerson)
}

/** Part des récoltes qui rentre : moins quand les chemins sont fermés. */
export function quarantineFactor(epidemics: EpidemicsState): number {
  return epidemics.current?.isolated ? EPIDEMIC_RULES.isolation.harvest : 1
}
