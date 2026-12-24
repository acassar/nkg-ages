/** La grille du monde vue par la partie : cellules, et ce que chacun en connaît. */
import type { World } from '../world/world'
import type { Knowledge } from '../units/path'
import { PLAYER } from '../territory/territory'
import { Visibility } from '../fog/fog'
import type { GameState } from './state'

/** Un peuple voisin connaît ses terres et les alentours : il ne lève pas de brouillard. */
const omniscience = new WeakMap<World, Knowledge>()

export function knowledgeOf(state: GameState, owner: number): Knowledge {
  if (owner === PLAYER) return state.fog
  let known = omniscience.get(state.world)
  if (!known) {
    known = {
      cells: new Uint8Array(state.world.width * state.world.height).fill(Visibility.Visible),
    }
    omniscience.set(state.world, known)
  }
  return known
}

/** Cellule déjà découverte par le joueur. */
export function knownCell(state: GameState, x: number, y: number): boolean {
  return state.fog.cells[Math.floor(y) * state.world.width + Math.floor(x)] !== Visibility.Unknown
}

/** Indice de la cellule sous un point du monde, borné à la carte. */
export function cellOf(state: GameState, x: number, y: number): number {
  const { width, height } = state.world
  const cx = Math.min(width - 1, Math.max(0, Math.floor(x)))
  const cy = Math.min(height - 1, Math.max(0, Math.floor(y)))
  return cy * width + cx
}
