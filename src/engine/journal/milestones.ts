/**
 * Jalons : ce qui mérite de rester dans l'histoire du peuple. Chaque événement retenu a une
 * clé ; seule la première entrée d'une clé est un jalon (les famines et les raids comptent
 * au plus une fois par décennie).
 */
import type { JournalEntry } from './journal'

/** Ce qu'il faut lire d'un événement pour le reconnaître (les événements du jeu le portent). */
export interface Told {
  type: string
  invention?: string
  era?: string
  name?: string
  phase?: string
  id?: string
  animal?: string
  success?: boolean
  repelled?: boolean
  killed?: number
  stolen?: number
  camp?: { name: string }
  campId?: number
  orientation?: string
}

const DECADE = 120

function milestoneKey(event: Told, tick: number): string | null {
  const decade = Math.floor(tick / DECADE)
  switch (event.type) {
    case 'invented':
      return `savoir:${event.invention}`
    case 'eraReached':
      return `ere:${event.era}`
    case 'eraGoal':
      return `objectif:${event.era}`
    case 'oriented':
      return `voie:${event.orientation}`
    case 'riverCrossed':
      return 'fleuve'
    case 'victory':
    case 'defeat':
      return event.type
    case 'peopleMet':
    case 'peopleGone':
      return `${event.type}:${event.name}`
    case 'climate':
      return `climat:${event.phase}`
    case 'achievement':
      return `succes:${event.id}`
    case 'herdTamed':
      return `elevage:${event.animal}`
    case 'mammothHunt':
      return event.success ? 'mammouth' : null
    case 'epidemicEnded':
      return `epidemie:${decade}`
    case 'famine':
      return `famine:${decade}`
    case 'raid':
      return event.repelled || (event.killed ?? 0) > 0 || (event.stolen ?? 0) > 0
        ? `raid:${event.name}:${decade}`
        : null
    case 'raidPaid':
      return `tribut:${event.name}:${decade}`
    case 'feast':
      return `fete:${decade}`
    case 'relocated':
      return `demenagement:${event.camp?.name ?? event.campId}:${decade}`
    default:
      return null
  }
}

/** Les numéros des entrées du journal qui sont des jalons. */
export function milestonesOf(journal: readonly JournalEntry<Told>[]): Set<number> {
  const seen = new Set<string>()
  const ids = new Set<number>()
  for (const entry of journal) {
    const key = milestoneKey(entry.event, entry.tick)
    if (key === null || seen.has(key)) continue
    seen.add(key)
    ids.add(entry.id)
  }
  return ids
}
