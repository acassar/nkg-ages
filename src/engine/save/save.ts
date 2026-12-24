import type { ClockState } from '../core/clock'
import { createRng } from '../core/random'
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
  type GameState,
} from '../game'
import type { InventionsState } from '../inventions/inventions'
import type { SaveData } from './format'
import { SAVE_VERSION, upgradeSave } from './migrations'

export { SAVE_VERSION }
export type { SaveData }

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
    dilemma: copy(state.dilemma),
    request: copy(state.request),
    asked: copy(state.asked),
    peoples: copy(state.peoples),
    achievements: copy(state.achievements),
    milestones: copy(state.milestones),
    report: copy(state.report),
    paths: copy(state.paths),
    perils: copy(state.perils),
    annals: copy(state.annals),
    winter: copy(state.winter),
    peopleRng: state.peopleRng.state,
    world: worldPrint(state),
    camps: copy(state.camps),
    raids: copy(state.raids),
    missions: copy(state.missions),
    epidemics: copy(state.epidemics),
    tribe: copy(state.tribe),
    usage: copy(state.usage),
    orientations: copy(state.orientations),
    posture: copy(state.posture),
    deposits: copy(state.deposits),
    wonders: copy(state.wonders),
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
export function loadGame(save: SaveData): GameState {
  const data = upgradeSave(save)
  const print = data.world
  // Le monde de cette graine n'est pas forcément le premier essayé par la génération.
  const state = createGame(
    data.options,
    print === undefined ? undefined : (world) => worldPrint({ world }) === print,
  )
  const size = state.world.width * state.world.height
  // Une sauvegarde d'avant les pas reprend au début du mois.
  state.clock = { ...copy(data.clock), step: (data.clock as Partial<ClockState>).step ?? 0 }
  // L'année se déduit de la graine et du calendrier : rien à reprendre de la sauvegarde.
  refreshYear(state)
  // L'état d'un générateur est sa graine : le recréer depuis cet état reprend la même suite.
  state.rng = createRng(data.rng)
  state.faunaRng = createRng(data.faunaRng)
  if (data.eventRng !== undefined) state.eventRng = createRng(data.eventRng)
  state.dilemma = copy(data.dilemma ?? null)
  state.request = copy(data.request ?? null)
  state.asked = copy(data.asked ?? {})
  state.peoples = copy(data.peoples ?? [])
  if (data.peopleRng !== undefined) state.peopleRng = createRng(data.peopleRng)
  state.achievements = copy(data.achievements ?? {})
  state.milestones = copy(data.milestones ?? {})
  state.report = copy(data.report ?? null)
  state.paths = copy(data.paths ?? {})
  state.perils = copy(data.perils ?? {})
  state.annals = copy(data.annals ?? [])
  state.winter = copy(data.winter ?? state.winter)
  state.camps = copy(data.camps)
  state.raids = copy(data.raids ?? [])
  state.missions = copy(data.missions ?? [])
  state.epidemics = copy(data.epidemics ?? state.epidemics)
  state.tribe = {
    population: data.tribe.population,
    materials: copy(data.tribe.materials ?? {}),
  }
  state.usage = copy(data.usage ?? state.usage)
  state.orientations = copy(data.orientations ?? {})
  state.posture = copy(data.posture ?? state.posture)
  state.deposits = copy(data.deposits)
  // Les merveilles dépendent du départ, que les règles peuvent avoir changé depuis : on les
  // garde. Une sauvegarde de la version 1 reprend celles du monde régénéré.
  if (data.wonders) state.wonders = copy(data.wonders)
  state.herds = copy(data.herds)
  state.inventions = copy(data.inventions) as InventionsState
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
    if (c.larder) continue
    const food = data.tribe.food ?? 0
    larderOf(c).food = people > 0 ? (food * (c.members ?? 0)) / people : food / camps.length
  }

  state.journal = copy(data.journal)
  nameCamps(state)
  state.events = []
  state.fresh = []
  return state
}
