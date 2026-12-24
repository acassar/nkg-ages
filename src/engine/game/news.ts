/** Les nouvelles : ce qui arrive pendant les ticks, et son inscription au journal. */
import { record } from '../journal/journal'
import { milestonesOf } from '../journal/milestones'
import type { Camp, GameEvent, GameState } from './state'

/** Des nouvelles trop fréquentes pour mériter une ligne au journal : elles ne font que passer. */
const PASSING: ReadonlySet<GameEvent['type']> = new Set(['winter', 'meatLost'])

/** Annonce un événement et l'inscrit au journal, avec le lieu à revoir s'il y en a un. */
export function emit(
  state: GameState,
  event: GameEvent,
  at: { x: number; y: number } | null = null,
): void {
  if (
    event.type === 'famine' ||
    event.type === 'herdTamed' ||
    event.type === 'relocated' ||
    event.type === 'riverCrossed' ||
    event.type === 'missionReturned' ||
    event.type === 'missionLost'
  ) {
    const camp = state.camps.find((c) => c.id === event.campId)
    if (camp?.name) event.camp = { name: camp.name, village: camp.village === true }
  }
  state.events.push(event)
  if (!PASSING.has(event.type))
    state.fresh.push(record(state.journal, state.clock.tick, event, at, milestonesOf))
}

/** Lieu du premier campement d'un propriétaire, pour situer une nouvelle qui le concerne. */
export function campOf(state: GameState, owner: number): Camp | null {
  return state.camps.find((c) => c.owner === owner) ?? null
}
