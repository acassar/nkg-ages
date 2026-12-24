/** Où naît le premier voisin, et ce que l'on en devine de loin. Calculs purs. */
import { isWater } from '../content/biomes'
import { SIGN_RULES } from '../content/signs'
import type { Rng } from '../core/random'
import { MIN_ROOM, rateStart, roomAround, type StartSite } from '../world/starts'
import { cellIndex, type World } from '../world/world'

export interface Point {
  x: number
  y: number
}

/**
 * Le meilleur site à portée d'exploration du joueur, sur sa terre ferme (`sameLand`), ou
 * null s'il n'y en a pas (île, petite carte).
 */
export function neighbourSite(
  world: World,
  rng: Rng,
  player: Point,
  sameLand: (x: number, y: number) => boolean,
): StartSite | null {
  const { min, max, tries } = SIGN_RULES.neighbour
  const candidates: StartSite[] = []
  for (let t = 0; t < tries; t++) {
    const angle = rng.range(0, Math.PI * 2)
    const d = rng.range(min, max)
    const x = Math.round(player.x + Math.cos(angle) * d)
    const y = Math.round(player.y + Math.sin(angle) * d)
    if (x < 0 || y < 0 || x >= world.width || y >= world.height || !sameLand(x, y)) continue
    const score = rateStart(world, x, y)
    if (score !== null) candidates.push({ x, y, score })
  }
  candidates.sort((a, b) => b.score - a.score)
  return candidates.find((c) => roomAround(world, c.x, c.y) >= MIN_ROOM) ?? null
}

/** Camps abandonnés entre le joueur et son voisin, sur la terre ferme. */
export function abandonedCamps(world: World, rng: Rng, player: Point, neighbour: Point): Point[] {
  const out: Point[] = []
  const scatter = SIGN_RULES.traceScatter
  for (const part of SIGN_RULES.traces) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const x = Math.floor(
        player.x + (neighbour.x - player.x) * part + rng.range(-scatter, scatter),
      )
      const y = Math.floor(
        player.y + (neighbour.y - player.y) * part + rng.range(-scatter, scatter),
      )
      if (x < 0 || y < 0 || x >= world.width || y >= world.height) continue
      if (isWater(world.biome[cellIndex(world, x, y)]!)) continue
      out.push({ x: x + 0.5, y: y + 0.5 })
      break
    }
  }
  return out
}

const DIRECTIONS = [
  'l’est',
  'le sud-est',
  'le sud',
  'le sud-ouest',
  'l’ouest',
  'le nord-ouest',
  'le nord',
  'le nord-est',
] as const
export type Direction = (typeof DIRECTIONS)[number]

/** « le nord-est » : la direction de `to` vue de `from` (l'axe des y descend). */
export function directionTo(from: Point, to: Point): Direction {
  const turn = Math.atan2(to.y - from.y, to.x - from.x) / (Math.PI * 2)
  return DIRECTIONS[((Math.round(turn * 8) % 8) + 8) % 8]!
}

/** Là où la fumée semble monter. */
export function smokeSpot(camp: Point): Point {
  const g = SIGN_RULES.smokeGrain
  return { x: (Math.floor(camp.x / g) + 0.5) * g, y: (Math.floor(camp.y / g) + 0.5) * g }
}
