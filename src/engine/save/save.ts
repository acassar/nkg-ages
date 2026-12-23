import type { ClockState } from '../core/clock'
import type { Rect } from '../core/geometry'
import { createRng } from '../core/random'
import type { Herd } from '../fauna/fauna'
import { countKnown } from '../fog/fog'
import { depletedCells } from '../bands/bands'
import { BAND_RULES } from '../content/bands'
import { PLAYER, recount } from '../territory/territory'
import {
  createGame,
  refreshFertility,
  refreshYear,
  larderOf,
  nameCamps,
  syncMembers,
  type Camp,
  type GameState,
  type NewGameOptions,
  type Outcome,
  type People,
  type PlayerTribe,
} from '../game'
import { allDiscovered, type InventionsState } from '../inventions/inventions'
import { ERAS } from '../content/eras'
import { INVENTION_KINDS, INVENTION_RULES } from '../content/inventions'
import type { Deposit } from '../resources/deposits'
import { createLarder, type TribeState } from '../tribe/tribe'

/** Version du format : une sauvegarde d'un autre format est refusée plutôt que mal relue. */
export const SAVE_VERSION = 1

/**
 * Sauvegarde d'une partie : données simples, transformables en JSON.
 * Le monde n'y est pas : il se régénère à l'identique depuis les options (graine).
 */
export interface SaveData {
  version: number
  options: NewGameOptions
  clock: ClockState
  rng: number
  faunaRng: number
  /** Absent des sauvegardes d'avant les événements rares : on repart alors de la graine. */
  eventRng?: number
  /** Peuples voisins et leur aléa : absents d'avant les peuples (la tribu y était seule). */
  peoples?: People[]
  /** Succès gagnés (absents des sauvegardes d'avant les succès). */
  achievements?: Record<string, number>
  peopleRng?: number
  /** Empreinte du monde : si la génération a changé depuis, la sauvegarde n'a plus de sens. */
  world?: number
  /** Éclaireurs et chasseurs d'avant les bandes seules : relus sans effet (ils comptaient déjà parmi les gens). */
  units?: unknown[]
  camps: Camp[]
  /** Avant les réserves par bande, la tribu tenait aussi les vivres de tous (`food`…). */
  tribe: PlayerTribe & Partial<TribeState>
  deposits: Deposit[]
  herds: Herd[]
  /** Abondance des terres en plages (absente d'avant les bandes : tout est intact). */
  abundance?: number[]
  /** Cellules tenues par les zones des bandes (absentes d'avant les bandes). */
  bandCells?: number[]
  /** La file de recherches et les pratiques sont absentes des sauvegardes d'avant elles. */
  inventions: Omit<
    InventionsState,
    'queue' | 'practice' | 'practiced' | 'walked' | 'discovered' | 'rumor' | 'entered'
  > &
    Partial<
      Pick<
        InventionsState,
        'queue' | 'practice' | 'practiced' | 'walked' | 'discovered' | 'rumor' | 'entered'
      >
    >
  outcome: Outcome | null
  nextId: number
  /** Absent des sauvegardes d'avant le journal : il repart vide. */
  journal?: GameState['journal']
  fog: { cells: number[]; version: number; pass: number; lastViewed: Rect[] }
  territory: {
    owner: number[]
    version: number
    ownedCount: number
    /** Frontières par propriétaire ; `frontier` : celle du joueur, d'avant les peuples. */
    frontiers?: number[][]
    frontier?: number[]
    playerWeight: number
    ownerCells?: number[]
    ownerWeight?: number[]
  }
}

/** Copie profonde d'un objet de données (sans fonctions ni tableaux typés). */
function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

/** Grille en plages : [valeur, longueur, valeur, longueur…]. Brouillard et territoire s'y prêtent. */
export function encodeRuns(cells: ArrayLike<number>): number[] {
  const runs: number[] = []
  let i = 0
  while (i < cells.length) {
    const value = cells[i]!
    let end = i + 1
    while (end < cells.length && cells[end] === value) end++
    runs.push(value, end - i)
    i = end
  }
  return runs
}

export function decodeRuns(runs: readonly number[], length: number): Uint8Array
export function decodeRuns(
  runs: readonly number[],
  length: number,
  cells: Float32Array,
): Float32Array
export function decodeRuns(
  runs: readonly number[],
  length: number,
  cells: Uint8Array | Float32Array = new Uint8Array(length),
): Uint8Array | Float32Array {
  let at = 0
  for (let k = 0; k + 1 < runs.length; k += 2) {
    const count = runs[k + 1]!
    if (at + count > length) throw new Error('Sauvegarde abîmée : grille trop longue')
    cells.fill(runs[k]!, at, at + count)
    at += count
  }
  if (at !== length) throw new Error('Sauvegarde abîmée : grille incomplète')
  return cells
}

/** Empreinte FNV-1a des biomes et des fleuves : change dès que la génération change. */
export function worldPrint(state: Pick<GameState, 'world'>): number {
  let hash = 0x811c9dc5
  for (const grid of [state.world.biome, state.world.river]) {
    for (let i = 0; i < grid.length; i++) {
      hash ^= grid[i]!
      hash = Math.imul(hash, 0x01000193)
    }
  }
  return hash >>> 0
}

export function saveGame(state: GameState): SaveData {
  return {
    version: SAVE_VERSION,
    options: copy(state.options),
    clock: copy(state.clock),
    rng: state.rng.state,
    faunaRng: state.faunaRng.state,
    eventRng: state.eventRng.state,
    peoples: copy(state.peoples),
    achievements: copy(state.achievements),
    peopleRng: state.peopleRng.state,
    world: worldPrint(state),
    camps: copy(state.camps),
    tribe: copy(state.tribe),
    deposits: copy(state.deposits),
    herds: copy(state.herds),
    abundance: encodeRuns(state.abundance),
    bandCells: [...state.bandCells],
    inventions: copy(state.inventions),
    outcome: copy(state.outcome),
    nextId: state.nextId,
    journal: copy(state.journal),
    fog: {
      cells: encodeRuns(state.fog.cells),
      version: state.fog.version,
      pass: state.fog.pass,
      lastViewed: copy(state.fog.lastViewed),
    },
    territory: {
      owner: encodeRuns(state.territory.owner),
      version: state.territory.version,
      ownedCount: state.territory.ownedCount,
      frontiers: state.territory.frontiers.map((f) => [...f]),
      playerWeight: state.territory.playerWeight,
      ownerCells: [...state.territory.ownerCells],
      ownerWeight: [...state.territory.ownerWeight],
    },
  }
}

/**
 * Reprend une partie : le monde est régénéré depuis la graine, puis tout ce qui a bougé
 * est remis en place. La suite de la partie est identique à celle de l'original.
 */
export function loadGame(data: SaveData): GameState {
  if (data?.version !== SAVE_VERSION) throw new Error('Sauvegarde d’une autre version du jeu')
  // Une partie d'avant la règle des masses de terre garde ses départs (et ses merveilles).
  const state = createGame({ ...data.options, landmass: data.options.landmass ?? 0 })
  const size = state.world.width * state.world.height
  if (data.world !== undefined && data.world !== worldPrint(state))
    throw new Error('Sauvegarde d’un monde que cette version du jeu ne génère plus')
  // Une sauvegarde d'avant les pas reprend au début du mois.
  state.clock = { ...copy(data.clock), step: (data.clock as Partial<ClockState>).step ?? 0 }
  // L'année se déduit de la graine et du calendrier : rien à reprendre de la sauvegarde.
  refreshYear(state)
  // L'état d'un générateur est sa graine : le recréer depuis cet état reprend la même suite.
  state.rng = createRng(data.rng)
  state.faunaRng = createRng(data.faunaRng)
  if (data.eventRng !== undefined) state.eventRng = createRng(data.eventRng)
  // Un peuple d'une sauvegarde d'avant les relations part de la neutralité.
  state.peoples = copy(data.peoples ?? []).map((p) => ({ ...p, relation: p.relation ?? 0 }))
  if (data.peopleRng !== undefined) state.peopleRng = createRng(data.peopleRng)
  state.achievements = copy(data.achievements ?? {})
  state.camps = copy(data.camps)
  // Une partie d'avant les peuples nomades : leurs camps étaient fixes, ils restent sédentaires.
  for (const people of state.peoples)
    if (people.settlesAt === undefined)
      for (const camp of state.camps) if (camp.owner === people.owner) camp.village = true
  state.tribe = {
    population: data.tribe.population,
    materials: copy(data.tribe.materials ?? {}),
  }
  state.deposits = copy(data.deposits)
  state.herds = copy(data.herds)
  // Avant la file de recherches et les pratiques, les sauvegardes n'en avaient pas.
  state.inventions = {
    ...copy(data.inventions),
    queue: copy(data.inventions.queue ?? []),
    practice: copy(data.inventions.practice ?? {}),
    practiced: copy(data.inventions.practiced ?? {}),
    walked: data.inventions.walked ?? 0,
    // Avant les savoirs secrets, tout l'arbre était visible : on ne cache rien à une partie
    // déjà commencée.
    discovered: copy(data.inventions.discovered ?? allDiscovered()),
    rumor: copy(data.inventions.rumor ?? {}),
    // Avant le calendrier historique, on ne datait pas l'entrée dans les ères : la partie
    // reprend au début de l'ère où elle est (voir plus bas).
    entered: copy(data.inventions.entered ?? {}),
  }
  // Avant la métallurgie, le bronze s'inventait sans elle : on la donne à qui a le bronze.
  const ranks = state.inventions.ranks
  if (ranks.bronze && !ranks.metallurgie) ranks.metallurgie = 'E'
  // Avant le lot C, la métallurgie et l'écriture se faisaient sans poterie ni calendrier.
  if (ranks.metallurgie && !ranks.poterie) ranks.poterie = 'E'
  if (ranks.ecriture && !ranks.calendrier) ranks.calendrier = 'E'
  // Avant le lot D, les routes se faisaient sans la roue.
  if (ranks.routes && !ranks.roue) ranks.roue = 'E'
  if (data.inventions.entered === undefined) datePastEras(state.inventions, data.clock.tick)
  // L'irrigation porte les limons plus loin : la fertilité en dépend.
  refreshFertility(state)
  state.outcome = copy(data.outcome)
  state.nextId = data.nextId

  const fog = state.fog
  fog.cells = decodeRuns(data.fog.cells, size)
  fog.known = countKnown(fog.cells)
  fog.version = data.fog.version
  fog.pass = data.fog.pass
  fog.lastViewed = copy(data.fog.lastViewed)
  // Les anciennes marques de passage ne servent plus : seule compte celle du calcul suivant.
  fog.seenAt.fill(0)
  fog.dirty = { x: 0, y: 0, w: state.world.width, h: state.world.height }

  const territory = state.territory
  territory.owner = decodeRuns(data.territory.owner, size)
  territory.version = data.territory.version
  territory.frontiers = data.territory.frontiers
    ? data.territory.frontiers.map((f) => [...f])
    : [[], [...(data.territory.frontier ?? [])]]
  // Les sommes se refont depuis la grille et les poids du monde régénéré : ceux d'une ancienne
  // version (richesse d'avant l'eau et les lisières) fausseraient les vivres des peuples.
  recount(territory)
  territory.dirty = { x: 0, y: 0, w: state.world.width, h: state.world.height }

  if (data.abundance) decodeRuns(data.abundance, size, state.abundance)
  else state.abundance.fill(1)
  state.depleted = depletedCells(state.abundance)
  state.abundanceDirty = { x: 0, y: 0, w: state.world.width, h: state.world.height }
  if (data.bandCells) state.bandCells = [...data.bandCells]
  else {
    // Sauvegarde d'avant les bandes : le grand territoire fixe d'alors n'est plus qu'une zone
    // de bande, que la bande rendra en partant. Les terres des villages leur restent.
    const villages = state.camps.filter((c) => c.owner === PLAYER && c.village)
    const { width } = state.world
    state.bandCells = []
    territory.owner.forEach((o, i) => {
      if (o !== PLAYER) return
      const x = (i % width) + 0.5
      const y = Math.floor(i / width) + 0.5
      const near = villages.some((v) => Math.hypot(v.x - x, v.y - y) <= BAND_RULES.radius + 1)
      if (!near) state.bandCells.push(i)
    })
    // Les gens se répartissent entre les campements, et les bandes sont prêtes à marcher.
    for (const c of state.camps)
      if (c.owner === PLAYER)
        Object.assign(c, { target: null, path: [], plannedFog: 0, patience: 0, ...c })
  }
  syncMembers(state)
  // Sauvegarde d'avant les réserves par bande : les vivres de la tribu se partagent selon les gens.
  const camps = state.camps.filter((c) => c.owner === PLAYER)
  const people = camps.reduce((sum, c) => sum + (c.members ?? 0), 0)
  for (const c of camps) {
    // Sauvegarde d'avant la récolte automatique : la part de chasseurs réglée n'existe plus.
    delete (c as { hunting?: number }).hunting
    if (c.larder) {
      // Un champ ajouté depuis la sauvegarde garde sa valeur de départ au lieu de manquer.
      c.larder = { ...createLarder(0), ...c.larder }
      continue
    }
    const food = data.tribe.food ?? 0
    larderOf(c).food = people > 0 ? (food * (c.members ?? 0)) / people : food / camps.length
  }

  nameCamps(state)
  state.journal = copy(data.journal ?? [])
  state.events = []
  state.fresh = []
  return state
}

/**
 * Sauvegarde d'avant le calendrier historique : chaque ère dont le savoir clé est fait est
 * datée du moment du chargement. La date reprend donc au début de l'ère atteinte.
 */
function datePastEras(inventions: InventionsState, tick: number): void {
  inventions.entered = { [ERAS[0]!.id]: 0 }
  for (const kind of INVENTION_KINDS) {
    const rules = INVENTION_RULES[kind]
    if (rules.key && inventions.ranks[kind]) inventions.entered[rules.era] = tick
  }
}
