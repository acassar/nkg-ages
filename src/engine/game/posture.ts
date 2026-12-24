/** La posture du peuple et le coût de son étalement. */
import { POSTURE_RULES, SPREAD_RULES, postureRules, type PostureEffect } from '../content/postures'
import type { CommandResult } from '../commands'
import { cityCount, villageCount } from './camps'
import { emit } from './news'
import type { CommandOf, GameState } from './state'

/** Effet de la posture en cours (0,3 = +30 %, négatif : ce qu'elle coûte). */
export function postureBonus(state: GameState, effect: PostureEffect): number {
  return postureRules(state.posture.id)?.effects[effect] ?? 0
}

/** Le peuple peut-il prendre une posture (assez de villages, ou il en a déjà pris une) ? */
export function postureOpen(state: GameState): boolean {
  return state.posture.since !== null || villageCount(state) >= POSTURE_RULES.minVillages
}

/** Mois à attendre avant de pouvoir changer de posture (0 : tout de suite). */
export function postureWait(state: GameState): number {
  const { since } = state.posture
  if (since === null) return 0
  return Math.max(0, since + POSTURE_RULES.cooldownMonths - state.clock.tick)
}

/** Ce que coûte l'étalement : foyers, limite, et part des naissances et du travail qui reste. */
export interface Spread {
  settlements: number
  capacity: number
  births: number
  research: number
}

export function spreadOf(state: GameState): Spread {
  const settlements = villageCount(state)
  const capacity =
    SPREAD_RULES.freeSettlements +
    Math.floor(cityCount(state) * SPREAD_RULES.perCity) +
    (state.inventions.ranks.lois !== undefined ? SPREAD_RULES.lawsBonus : 0)
  const extra = Math.max(0, settlements - capacity)
  return {
    settlements,
    capacity,
    births: Math.max(SPREAD_RULES.birthsFloor, 1 - extra * SPREAD_RULES.birthsPerExtra),
    research: Math.max(SPREAD_RULES.researchFloor, 1 - extra * SPREAD_RULES.researchPerExtra),
  }
}

/** Commande « setPosture ». */
export function setPosture(state: GameState, command: CommandOf<'setPosture'>): CommandResult {
  const rules = postureRules(command.posture)
  if (!rules) return { ok: false, reason: 'Posture inconnue' }
  const reason = cannotSetPosture(state, command.posture)
  if (reason) return { ok: false, reason }
  state.posture = { id: rules.id, since: state.clock.tick }
  emit(state, { type: 'postured', posture: rules.id })
  return { ok: true }
}

/** Pourquoi le peuple ne peut pas prendre cette posture maintenant, ou null. */
export function cannotSetPosture(state: GameState, id: string): string | null {
  if (!postureOpen(state))
    return `Il faut ${POSTURE_RULES.minVillages} villages pour mener tout le peuple`
  if (state.posture.id === id) return 'C’est déjà la posture du peuple'
  const wait = postureWait(state)
  if (wait > 0) return `Le peuple vient de changer : encore ${wait} mois`
  return null
}
