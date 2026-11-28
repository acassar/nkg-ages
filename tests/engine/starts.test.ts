import { describe, expect, it } from 'vitest'
import { createGame, type GameState } from '@/engine/game'
import { MIN_SITE_FERTILITY, MIN_SITE_FOOD, SITE_RADIUS, SITE_REACH } from '@/engine/world/starts'

/** Moyenne d'une grille sur un carré de demi-côté r, cellules hors carte exclues. */
function meanAround(g: GameState, grid: Float32Array, x: number, y: number, r: number): number {
  const { width, height } = g.world
  let sum = 0
  let n = 0
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const cx = x + dx
      const cy = y + dy
      if (cx < 0 || cy < 0 || cx >= width || cy >= height) continue
      sum += grid[cy * width + cx]!
      n++
    }
  return sum / n
}

/** Meilleure moyenne d'un site (demi-côté r) dans le carré de demi-côté `reach` du départ. */
function bestNear(
  g: GameState,
  grid: Float32Array,
  x: number,
  y: number,
  r: number,
  reach: number,
) {
  let best = 0
  for (let dy = -reach; dy <= reach; dy++)
    for (let dx = -reach; dx <= reach; dx++)
      best = Math.max(best, meanAround(g, grid, x + dx, y + dy, r))
  return best
}

describe('départs', () => {
  // Terres de la carte en moyenne : 0,65 de richesse. Un départ tiré au hasard doit pouvoir
  // compter sur un bon site à une saison de marche : riche pour la bande, fertile pour un village.
  it('chaque départ a, à une saison de marche, un site riche et un site fertile', () => {
    for (const seed of ['d1', 'd2', 'd3', 'd4', 'd5', 'd6']) {
      const g = createGame({ seed, randomStart: true })
      for (const s of g.starts) {
        expect(
          bestNear(g, g.territory.weights!, s.x, s.y, SITE_RADIUS, SITE_REACH),
        ).toBeGreaterThanOrEqual(MIN_SITE_FOOD)
        expect(bestNear(g, g.fertility, s.x, s.y, SITE_RADIUS, SITE_REACH)).toBeGreaterThanOrEqual(
          MIN_SITE_FERTILITY,
        )
      }
    }
  }, 60_000)
})
