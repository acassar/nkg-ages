/** La création d'une partie. */
import { createEpidemics } from '../epidemics/epidemics'
import type { World } from '../world/world'
import { createRng } from '../core/random'
import { MIN_LANDMASS, findStarts, type SiteGrids, type StartSite } from '../world/starts'
import { identityOf } from '../tribe/identity'
import { createClock } from '../core/clock'
import { createFog, updateFog } from '../fog/fog'
import { PLAYER, createTerritory } from '../territory/territory'
import { drawYear, yearExposure } from '../climate/years'
import { fertilityOf, foodRichness, shoreMask, waterFood } from '../world/richness'
import { TRIBE_RULES } from '../content/tribe'
import { createUsage } from '../usages/usages'
import { ensureNearStart, ensureWithinReach, placeDeposits } from '../resources/deposits'
import { placeWonders } from '../wonders/wonders'
import { placeHerds } from '../fauna/fauna'
import { createAbundance } from '../bands/bands'
import { allDiscovered, createInventions } from '../inventions/inventions'
import { createTribe } from '../tribe/tribe'
import { PEOPLE_RULES } from '../content/peoples'
import { generateWorld } from '../world/generate'
import { nameCamps, newBand, refreshBands } from './camps'
import { placePeoples } from './peoples'
import { viewersOf } from './sight'
import type { GameState, NewGameOptions } from './state'

/** Nombre de départs proposés quand le placement n'est pas aléatoire. */
export const START_CHOICES = 3

const MAX_WORLD_RETRIES = 8

/** `wanted` : le monde qu'une sauvegarde attend, parmi ceux que la graine peut donner. */
export function createGame(options: NewGameOptions, wanted?: (world: World) => boolean): GameState {
  const { world, starts, water, grids } = worldWithStarts(options, wanted)
  const rng = createRng(`partie:${world.seed}`)
  const site = options.randomStart
    ? rng.pick(starts)
    : (starts[clampIndex(options.startIndex, starts.length)] as StartSite)

  const state: GameState = {
    options: { ...options, landmass: options.landmass ?? MIN_LANDMASS },
    identity: identityOf(options.identity),
    world,
    starts,
    traces: [],
    clock: createClock(),
    rng,
    faunaRng: createRng(`errance:${world.seed}`),
    eventRng: createRng(`evenements:${world.seed}`),
    dilemma: null,
    request: null,
    asked: {},
    peoples: [],
    peopleRng: createRng(`peuples:${world.seed}`),
    camps: [],
    raids: [],
    missions: [],
    epidemics: createEpidemics(),
    fog: createFog(world.width, world.height),
    territory: createTerritory(world.width, world.height, grids.food, water),
    waterFood: water,
    fertility: grids.fertility,
    exposure: yearExposure(world),
    shore: shoreMask(world),
    year: drawYear(world, 0),
    tribe: { population: TRIBE_RULES.startPopulation, materials: {} },
    usage: createUsage(),
    orientations: {},
    posture: { id: 'equilibre', since: null },
    deposits: placeDeposits(world, createRng(`ressources:${world.seed}`)),
    wonders: placeWonders(world, site, createRng(`merveilles:${world.seed}`)),
    achievements: {},
    milestones: {},
    paths: {},
    perils: {},
    annals: [],
    report: null,
    winter: { calm: 0, hungry: false },
    herds: placeHerds(world, createRng(`faune:${world.seed}`)),
    abundance: createAbundance(world.width * world.height),
    depleted: [],
    abundanceDirty: null,
    bandCells: [],
    inventions: {
      ...createInventions(),
      ...(options.secrets === false ? { discovered: allDiscovered() } : {}),
    },
    outcome: null,
    nextId: 1,
    events: [],
    skip: null,
    skipStop: null,
    journal: [],
    fresh: [],
  }
  const cx = site.x + 0.5
  const cy = site.y + 0.5
  state.camps.push(newBand(state, cx, cy, state.tribe.population, createTribe().food))
  nameCamps(state)
  refreshBands(state)
  const owner = state.territory.owner
  ensureNearStart(state.deposits, world, owner, PLAYER, site, createRng(`depart:${world.seed}`))
  ensureWithinReach(state.deposits, world, site, createRng(`metaux:${world.seed}`))
  placePeoples(state, site, options.peoples ?? PEOPLE_RULES.count)
  updateFog(state.fog, viewersOf(state))
  return state
}

/**
 * Génère le monde ; si une graine ne donne aucun départ viable (très rare),
 * on la dérive jusqu'à en trouver un. La graine retenue est celle du monde.
 */
function worldWithStarts(
  options: NewGameOptions,
  wanted?: (world: World) => boolean,
): {
  world: World
  starts: StartSite[]
  water: Float32Array
  grids: SiteGrids
} {
  for (let attempt = 0; attempt < MAX_WORLD_RETRIES; attempt++) {
    const seed = attempt === 0 ? options.seed : `${options.seed}#${attempt}`
    const world = generateWorld({ seed, width: options.width, height: options.height })
    if (wanted && !wanted(world)) continue
    const count = options.randomStart ? 12 : START_CHOICES
    const water = waterFood(world)
    const grids = { food: foodRichness(world, undefined, water), fertility: fertilityOf(world) }
    const starts = findStarts(
      world,
      createRng(`departs:${seed}`),
      count,
      grids,
      options.landmass ?? MIN_LANDMASS,
    )
    if (starts.length > 0) return { world, starts, water, grids }
    // Un monde attendu par une sauvegarde reste le bon, même si les règles du départ ont
    // changé depuis : tout ce qui dépend du départ est relu dans la sauvegarde.
    if (wanted) {
      const middle = { x: Math.floor(world.width / 2), y: Math.floor(world.height / 2), score: 0 }
      return { world, starts: [middle], water, grids }
    }
  }
  if (wanted) throw new Error('Sauvegarde d’un monde que cette version du jeu ne génère plus')
  throw new Error(`Aucun départ viable pour la graine « ${options.seed} »`)
}

/** Index de départ ramené dans la liste : négatif, trop grand ou non entier ne plantent pas. */
export function clampIndex(index: number | undefined, length: number): number {
  const n = Number.isFinite(index) ? Math.trunc(index as number) : 0
  return Math.min(Math.max(n, 0), length - 1)
}
