/** Entassement et fièvres : ce qui freine les naissances. */
import { comfortOf, crowdingFactor, feverFactor } from '../works/crowding'
import { inventionMean } from '../inventions/inventions'
import { workCount } from './camps'
import type { Camp, GameState } from './state'

/** Habitants que ce campement loge sans freiner les naissances (aqueduc compris). */
export function campComfort(state: GameState, camp: Camp): number {
  return comfortOf(camp, inventionMean(state.inventions, 'aqueduc') / 100)
}

/** Part de la natalité que laisse l'entassement d'un village ou d'une cité (bandes : 1). */
export function campCrowding(state: GameState, camp: Camp): number {
  if (!camp.village) return 1
  return crowdingFactor(camp.members ?? 0, campComfort(state, camp)) * epidemicFactor(state)
}

/**
 * Part de la natalité que laissent les fièvres d'un monde peuplé (1 : aucune). Chaque
 * aqueduc repousse le seuil.
 */
export function epidemicFactor(state: GameState): number {
  return feverFactor(state.tribe.population, workCount(state, 'aqueduc'))
}
