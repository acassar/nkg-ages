/** La voie choisie à l'entrée de chaque ère. */
import { FIRST_ERA, type EraId, type EraRules } from '../content/eras'
import { currentEra } from '../history/history'
import {
  ORIENTATIONS,
  orientationRules,
  type OrientationId,
  type OrientationRules,
} from '../content/orientations'
import type { CommandResult } from '../commands'
import { emit } from './news'
import type { CommandOf, GameState } from './state'

/** L'ère dont la voie reste à choisir : l'ère où l'on est, hors la première. */
export function pendingOrientation(state: GameState): EraRules | null {
  const era = currentEra(state.inventions.entered)
  return era.id !== FIRST_ERA.id && !state.orientations[era.id] ? era : null
}

/** Les voies que propose une ère. */
export function orientationsOf(era: EraId): OrientationRules[] {
  return ORIENTATIONS.filter((o) => o.era === era)
}

export function cannotOrient(state: GameState, id: OrientationId): string | null {
  const rules = orientationRules(id)
  if (!rules) return 'Voie inconnue'
  if (pendingOrientation(state)?.id !== rules.era) return 'Aucune voie à choisir pour cette ère'
  return null
}

/** Commande « orient ». */
export function orient(state: GameState, command: CommandOf<'orient'>): CommandResult {
  const reason = cannotOrient(state, command.orientation)
  if (reason) return { ok: false, reason }
  const rules = orientationRules(command.orientation)!
  state.orientations[rules.era] = rules.id
  emit(state, { type: 'oriented', orientation: rules.id })
  return { ok: true }
}
