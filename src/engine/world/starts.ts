import { BIOMES, isWater } from '../content/biomes'
import type { Rng } from '../core/random'
import { landRegions } from '../units/path'
import { cellIndex, type World } from './world'

export interface StartSite {
  x: number
  y: number
  /** Note du site : plus elle est haute, plus le départ est confortable. */
  score: number
}

/** Rayon (en cellules) dans lequel un départ doit trouver eau et nourriture. */
export const START_RADIUS = 8
const MIN_FOOD = 0.4
const MIN_SPACING = 40
/**
 * Une bande nomade doit pouvoir migrer : un départ doit avoir au moins `MIN_ROOM` cellules
 * de terre reliées dans un rayon de `ROOM_RADIUS` (quatre zones de bande). Un îlot ne suffit pas.
 */
const ROOM_RADIUS = 28
export const MIN_ROOM = 600
/**
 * Un départ doit être sur une masse de terre d'au moins tant de cellules : sur une île plus
 * petite, la place manque en quelques dizaines d'années, sans moyen d'en sortir.
 */
export const MIN_LANDMASS = 2000

/**
 * Un départ doit pouvoir compter, à une saison de marche (dans le carré de demi-côté
 * `SITE_REACH`), sur un site riche pour la bande et un site fertile pour un futur village
 * (moyennes sur un carré de demi-côté `SITE_RADIUS`). La richesse moyenne des terres
 * d'une carte est d'environ 0,65 ; la fertilité d'une plaine vaut 1.
 */
export const SITE_REACH = 20
export const MIN_SITE_FOOD = 0.75
export const MIN_SITE_FERTILITY = 0.8
export const SITE_RADIUS = 6

/** Grilles de richesse du monde (nourriture, fertilité), pour juger les sites. */
export interface SiteGrids {
  food: Float32Array
  fertility: Float32Array
}

/** Table des sommes cumulées d'une grille : la moyenne d'un carré se lit en quatre accès. */
function summed(world: World, grid: Float32Array): Float64Array {
  const w = world.width + 1
  const out = new Float64Array(w * (world.height + 1))
  for (let y = 0; y < world.height; y++) {
    let row = 0
    for (let x = 0; x < world.width; x++) {
      row += grid[y * world.width + x]!
      out[(y + 1) * w + x + 1] = out[y * w + x + 1]! + row
    }
  }
  return out
}

/** Moyenne d'une grille sur le carré de demi-côté r centré en (x, y), borné à la carte. */
function meanBox(world: World, sums: Float64Array, x: number, y: number, r: number): number {
  const x0 = Math.max(0, x - r)
  const y0 = Math.max(0, y - r)
  const x1 = Math.min(world.width, x + r + 1)
  const y1 = Math.min(world.height, y + r + 1)
  if (x1 <= x0 || y1 <= y0) return 0
  const w = world.width + 1
  const sum = sums[y1 * w + x1]! - sums[y0 * w + x1]! - sums[y1 * w + x0]! + sums[y0 * w + x0]!
  return sum / ((x1 - x0) * (y1 - y0))
}

/**
 * Juge des sites d'un monde : dit si un départ a, dans le carré de demi-côté `SITE_REACH`
 * autour de lui, un site riche et un site fertile. Tout se précalcule : chaque départ essayé
 * se juge en quelques accès.
 */
export function siteJudge(world: World, grids: SiteGrids) {
  const food = summed(world, grids.food)
  const fertility = summed(world, grids.fertility)
  const size = world.width * world.height
  const rich = new Float32Array(size)
  const fertile = new Float32Array(size)
  for (let i = 0; i < size; i++) {
    const x = i % world.width
    const y = (i - x) / world.width
    rich[i] = meanBox(world, food, x, y, SITE_RADIUS) >= MIN_SITE_FOOD ? 1 : 0
    fertile[i] = meanBox(world, fertility, x, y, SITE_RADIUS) >= MIN_SITE_FERTILITY ? 1 : 0
  }
  const richSums = summed(world, rich)
  const fertileSums = summed(world, fertile)
  return (x: number, y: number): boolean =>
    meanBox(world, richSums, x, y, SITE_REACH) > 0 &&
    meanBox(world, fertileSums, x, y, SITE_REACH) > 0
}

/** Terres reliées au départ, à portée de migration. */
export function roomAround(world: World, x: number, y: number): number {
  return reachableLand(world, x, y, ROOM_RADIUS)
}

/**
 * Évalue un site de départ : il faut de l'eau à portée et assez de nourriture.
 * Renvoie null si le site n'est pas viable.
 */
export function rateStart(world: World, x: number, y: number): number | null {
  const own = world.biome[cellIndex(world, x, y)]!
  if (isWater(own) || BIOMES[own as keyof typeof BIOMES].food < 0.5) return null
  let water = 0
  let food = 0
  let cells = 0
  const r = START_RADIUS
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue
      const cx = x + dx
      const cy = y + dy
      if (cx < 0 || cy < 0 || cx >= world.width || cy >= world.height) return null
      const i = cellIndex(world, cx, cy)
      const b = world.biome[i]!
      cells++
      // Un fleuve apporte l'eau douce aussi bien que la côte.
      if (isWater(b) || world.river[i]) water++
      food += BIOMES[b as keyof typeof BIOMES].food
    }
  }
  const meanFood = food / cells
  if (water === 0 || meanFood < MIN_FOOD) return null
  // L'eau compte, mais un site presque entièrement marin n'est pas un bon départ. On ne
  // compte que les terres reliées au camp : un îlot face à une côte n'en est pas un.
  const land = reachableLand(world, x, y, r) / cells
  if (land < 0.45) return null
  return meanFood + Math.min(water / cells, 0.2)
}

/** Cellules de terre reliées à (x, y) sans quitter le disque de rayon r. */
function reachableLand(world: World, x: number, y: number, r: number): number {
  const seen = new Set<number>([cellIndex(world, x, y)])
  const queue = [[x, y] as const]
  while (queue.length > 0) {
    const [cx, cy] = queue.pop()!
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = cx + dx
      const ny = cy + dy
      if ((nx - x) ** 2 + (ny - y) ** 2 > r * r) continue
      if (nx < 0 || ny < 0 || nx >= world.width || ny >= world.height) continue
      const i = cellIndex(world, nx, ny)
      if (seen.has(i) || isWater(world.biome[i]!)) continue
      seen.add(i)
      queue.push([nx, ny])
    }
  }
  return seen.size
}

/** Taille de la masse de terre de chaque cellule (0 sur l'eau et l'infranchissable). */
export function landmassSizes(world: World): (x: number, y: number) => number {
  const labels = landRegions(world)
  const sizes: number[] = []
  for (const label of labels) if (label >= 0) sizes[label] = (sizes[label] ?? 0) + 1
  return (x, y) => sizes[labels[cellIndex(world, x, y)]!] ?? 0
}

/**
 * Tire jusqu'à `count` départs viables, éloignés les uns des autres. Avec `grids`, ceux qui ont
 * de bons sites à portée (voir `siteJudge`) passent d'abord ; les autres ne complètent la liste
 * que s'il en manque (petite carte, monde aride).
 */
export function findStarts(
  world: World,
  rng: Rng,
  count: number,
  grids?: SiteGrids,
  minLandmass = MIN_LANDMASS,
): StartSite[] {
  const candidates: StartSite[] = []
  const tries = 4000
  for (let t = 0; t < tries; t++) {
    const x = rng.int(START_RADIUS, world.width - 1 - START_RADIUS)
    const y = rng.int(START_RADIUS, world.height - 1 - START_RADIUS)
    const score = rateStart(world, x, y)
    if (score !== null) candidates.push({ x, y, score })
  }
  candidates.sort((a, b) => b.score - a.score)
  const chosen: StartSite[] = []
  const room = new Map<StartSite, boolean>()
  const roomy = (c: StartSite) => {
    if (!room.has(c)) room.set(c, roomAround(world, c.x, c.y) >= MIN_ROOM)
    return room.get(c)!
  }
  const landmass = minLandmass > 0 ? landmassSizes(world) : null
  let floor = minLandmass
  const pick = (accept: (c: StartSite) => boolean) => {
    for (const c of candidates) {
      if (chosen.length === count) return
      // Le plus coûteux en dernier : seuls les sites retenus sont mesurés.
      if (
        !chosen.includes(c) &&
        (!landmass || landmass(c.x, c.y) >= floor) &&
        chosen.every((s) => Math.hypot(s.x - c.x, s.y - c.y) >= MIN_SPACING) &&
        accept(c) &&
        roomy(c)
      )
        chosen.push(c)
    }
  }
  const goodSites = grids && siteJudge(world, grids)
  if (goodSites) pick((c) => goodSites(c.x, c.y))
  pick(() => true)
  // Monde sans grande terre (très petite carte) : mieux vaut une île que pas de départ.
  if (chosen.length === 0) {
    floor = 0
    pick(() => true)
  }
  return chosen
}
