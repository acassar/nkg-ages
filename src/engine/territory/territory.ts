import { isWater } from '../content/biomes'
import { unionRect, type Rect } from '../core/geometry'
import type { Rng } from '../core/random'
import type { World } from '../world/world'

/** Propriétaire 0 = personne. Le joueur est le 1. */
export const NO_OWNER = 0
export const PLAYER = 1

export interface TerritoryState {
  width: number
  height: number
  owner: Uint8Array
  version: number
  dirty: Rect | null
  /** Nombre de cellules tenues, tous propriétaires confondus. */
  ownedCount: number
  /**
   * Par propriétaire, cellules tenues qui ont peut-être encore un voisin à prendre.
   * Purgées au fil des tirages : l'intérieur du territoire n'y reste pas. Chacun a la sienne,
   * pour que la croissance d'un peuple ne prenne rien sur celle d'un autre.
   */
  frontiers: number[][]
  /** Poids de chaque cellule (ex. nourriture) et somme sur les cellules du joueur. */
  weights: Float32Array | null
  playerWeight: number
  /** Par propriétaire (indice = numéro) : cellules tenues et somme de leurs poids. */
  ownerCells: number[]
  ownerWeight: number[]
  /**
   * Part de chaque poids qui vient de l'eau (pêche, berges), et sa somme par propriétaire :
   * un village en tire plus que de ses terres, sans parcourir la carte chaque mois.
   */
  water: Float32Array | null
  ownerWater: number[]
}

export interface Seat {
  owner: number
  x: number
  y: number
  /** Rayon d'influence en cellules : le territoire ne s'étend pas au-delà. */
  reach: number
}

export function createTerritory(
  width: number,
  height: number,
  weights: Float32Array | null = null,
  water: Float32Array | null = null,
): TerritoryState {
  return {
    width,
    height,
    owner: new Uint8Array(width * height),
    version: 0,
    dirty: null,
    ownedCount: 0,
    frontiers: [],
    weights,
    playerWeight: 0,
    ownerCells: [],
    ownerWeight: [],
    water,
    ownerWater: [],
  }
}

const NEIGHBORS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

export function claim(territory: TerritoryState, x: number, y: number, owner: number): boolean {
  const i = y * territory.width + x
  const previous = territory.owner[i]
  if (previous === owner) return false
  territory.owner[i] = owner
  if (previous === NO_OWNER) territory.ownedCount++
  const weight = territory.weights?.[i] ?? 0
  const water = territory.water?.[i] ?? 0
  if (previous === PLAYER) territory.playerWeight -= weight
  if (owner === PLAYER) territory.playerWeight += weight
  if (previous !== NO_OWNER) {
    bump(territory.ownerCells, previous!, -1)
    bump(territory.ownerWeight, previous!, -weight)
    bump(territory.ownerWater, previous!, -water)
  }
  if (owner !== NO_OWNER) {
    bump(territory.ownerCells, owner, 1)
    bump(territory.ownerWeight, owner, weight)
    bump(territory.ownerWater, owner, water)
  }
  if (owner === NO_OWNER) {
    territory.ownedCount--
    // Les voisines possédées d'une cellule libérée redeviennent des bords d'expansion.
    for (const [dx, dy] of NEIGHBORS) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= territory.width || ny >= territory.height) continue
      const n = ny * territory.width + nx
      if (territory.owner[n] !== NO_OWNER) frontierOf(territory, territory.owner[n]!).push(n)
    }
  } else frontierOf(territory, owner).push(i)
  territory.version++
  territory.dirty = unionRect(territory.dirty, { x, y, w: 1, h: 1 })
  return true
}

/**
 * Recompte, depuis la grille, les cellules tenues et la somme de leurs poids, pour chaque
 * propriétaire et pour le joueur. Sert à une partie reprise : ses poids viennent du monde
 * régénéré, et les sommes d'une ancienne sauvegarde ont pu être faites avec d'autres poids.
 */
export function recount(territory: TerritoryState): void {
  const { owner, weights } = territory
  territory.ownedCount = 0
  territory.playerWeight = 0
  territory.ownerCells = []
  territory.ownerWeight = []
  territory.ownerWater = []
  for (let i = 0; i < owner.length; i++) {
    const o = owner[i]!
    if (o === NO_OWNER) continue
    const weight = weights?.[i] ?? 0
    territory.ownedCount++
    if (o === PLAYER) territory.playerWeight += weight
    bump(territory.ownerCells, o, 1)
    bump(territory.ownerWeight, o, weight)
    bump(territory.ownerWater, o, territory.water?.[i] ?? 0)
  }
}

/** Ajoute à la case d'un tableau par propriétaire, sans y laisser de trou (sauvegarde JSON). */
function bump(values: number[], owner: number, delta: number): void {
  while (values.length <= owner) values.push(0)
  values[owner]! += delta
}

/** Voisins libres, de terre et dans la portée d'un des sièges, d'une cellule tenue. */
function freeNeighbors(
  territory: TerritoryState,
  world: World,
  seats: readonly Seat[],
  from: number,
): [number, number][] {
  const fx = from % territory.width
  const fy = Math.floor(from / territory.width)
  const out: [number, number][] = []
  for (const [dx, dy] of NEIGHBORS) {
    const x = fx + dx
    const y = fy + dy
    if (x < 0 || y < 0 || x >= territory.width || y >= territory.height) continue
    const i = y * territory.width + x
    if (territory.owner[i] !== NO_OWNER || isWater(world.biome[i]!)) continue
    if (!seats.some((s) => Math.hypot(x + 0.5 - s.x, y + 0.5 - s.y) <= s.reach)) continue
    out.push([x, y])
  }
  return out
}

/** Frontière d'un propriétaire, créée au besoin (sans trou dans le tableau, pour JSON). */
export function frontierOf(territory: TerritoryState, owner: number): number[] {
  while (territory.frontiers.length <= owner) territory.frontiers.push([])
  return territory.frontiers[owner]!
}

/**
 * Croissance organique : pour chaque propriétaire, on tire une cellule de sa frontière et
 * l'on prend un de ses voisins libres. Une cellule sans voisin libre quitte la frontière, si
 * bien que la croissance ne s'essouffle pas quand le territoire grandit. Chacun gagne
 * `claimsPerSeat` cellules par campement, dans l'ordre des propriétaires : un voisin ne
 * ralentit ni n'accélère la croissance des autres. Le hasard donne des contours irréguliers.
 */
export function growTerritory(
  territory: TerritoryState,
  world: World,
  seats: readonly Seat[],
  rng: Rng,
  claimsPerSeat: number,
  /**
   * Cellules des zones des bandes. Elles suivent leurs bandes et ne sont pas des terres de
   * village : un village n'y pousse pas, sinon il gardait les terres autour du chemin d'une
   * bande (des colons en route laissaient une traînée de taches).
   */
  zones?: ReadonlySet<number>,
): void {
  const owners = [...new Set(seats.map((s) => s.owner))].sort((a, b) => a - b)
  for (const owner of owners) {
    // Un propriétaire peut avoir plusieurs campements : chacun porte sa portée.
    const own = seats.filter((s) => s.owner === owner)
    const claims = claimsPerSeat * own.length
    let frontier = frontierOf(territory, owner)
    // Les zones des bandes, prises et rendues sans cesse, y laissent cellules mortes et
    // doublons : on la purge quand elle dépasse de loin les cellules tenues, pour que la
    // boucle ci-dessous ne la parcoure pas en entier d'un coup (pic de temps sur un tick).
    if (frontier.length > 256 && frontier.length > 4 * (territory.ownerCells[owner] ?? 0)) {
      frontier = [...new Set(frontier)].filter((i) => territory.owner[i] === owner)
      territory.frontiers[owner] = frontier
    }
    let taken = 0
    // Chaque tirage prend une cellule ou retire une cellule de la frontière : la boucle finit
    // donc toujours. Pas de plafond plus serré : la frontière du joueur garde des cellules
    // mortes (zones des bandes reprises puis rendues, doublons), et un plafond en nombre de
    // tirages les laissait voler une partie de la croissance des villages (≈ 28 %).
    const limit = claims + frontier.length
    for (let guard = 0; taken < claims && frontier.length > 0 && guard < limit; guard++) {
      const k = rng.int(0, frontier.length - 1)
      const from = frontier[k]!
      // Une cellule passée à un autre (ou libérée) n'est plus de cette frontière.
      const options =
        territory.owner[from] === owner && !zones?.has(from)
          ? freeNeighbors(territory, world, own, from)
          : []
      if (options.length === 0) {
        frontier[k] = frontier[frontier.length - 1]!
        frontier.pop()
        continue
      }
      const [x, y] = rng.pick(options)
      claim(territory, x, y, owner)
      taken++
    }
  }
}

/**
 * Prend d'un coup les terres libres reliées au siège dans un rayon donné (fondation d'un
 * camp). Parcours depuis le siège : le territoire reste d'un seul tenant.
 */
export function claimAround(
  territory: TerritoryState,
  world: World,
  seat: Seat,
  radius: number,
): number {
  const seatSmall = { ...seat, reach: Math.min(seat.reach, radius) }
  const sx = Math.floor(seat.x)
  const sy = Math.floor(seat.y)
  if (isWater(world.biome[sy * territory.width + sx]!)) return 0
  let taken = claim(territory, sx, sy, seat.owner) ? 1 : 0
  const queue = [sy * territory.width + sx]
  while (queue.length > 0) {
    const from = queue.pop()!
    for (const [x, y] of freeNeighbors(territory, world, [seatSmall], from)) {
      claim(territory, x, y, seat.owner)
      taken++
      queue.push(y * territory.width + x)
    }
  }
  return taken
}
