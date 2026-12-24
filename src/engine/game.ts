import type { Command, CommandResult } from './commands'
import { ERAS, FIRST_ERA, SCORE_RULES, type EraId, type EraRules } from './content/eras'
import {
  ORIENTATIONS,
  orientationRules,
  type OrientationEffect,
  type OrientationId,
  type OrientationRules,
} from './content/orientations'
import { CHALLENGES, type ChallengeFact, type ChallengeRules } from './content/challenges'
import { CLIMATE_ACTS, type ClimatePhase } from './content/climateActs'
import { climatePhase, climateStrength, climateSwing, climateYield } from './climate/acts'
import { currentEra, historicalYear } from './history/history'
import { propertyBonus } from './inventions/properties'
import type { PropertyEffect } from './content/properties'
import { goalReached, scoreOf, type Tally } from './score/score'
import { SKIP_RULES } from './content/skip'
import { createClock, isSpeed, dateOfTick, STEPS_PER_MONTH, type ClockState } from './core/clock'
import { createRng, type Rng } from './core/random'
import { unionRect, type Rect } from './core/geometry'
import { createFog, revealCells, updateFog, Visibility, type FogState } from './fog/fog'
import { climateAmplitude, seasonalYield, seasonStarting, spoilage } from './climate/seasons'
import { SEASON_RULES } from './content/seasons'
import { TRIBE_RULES } from './content/tribe'
import {
  claim,
  claimAround,
  createTerritory,
  frontierOf,
  growTerritory,
  NO_OWNER,
  PLAYER,
  type Seat,
  type TerritoryState,
} from './territory/territory'
import {
  findPath,
  knownPassable,
  landRegions,
  pathBlocked,
  sameLand,
  type Knowledge,
} from './units/path'
import { frontierTarget } from './units/explore'
import { CAMP_RULES } from './content/camps'
import { BAND_RULES } from './content/bands'
import {
  bandEfficiency,
  cellsRect,
  createAbundance,
  exploit,
  forageAround,
  forageOf,
  playerCells,
  refreshZones,
} from './bands/bands'
import { bandSight, herdsSeenBy, safePrey } from './bands/sight'
import { PEOPLE_NAMES, PEOPLE_RULES } from './content/peoples'
import { PERSONALITIES, type Personality } from './content/personalities'
import { FEAST_RULES, MATERIAL_USES } from './content/usages'
import {
  armsBonus,
  createUsage,
  feastCost,
  toolsBonus,
  wearOut,
  type UsageState,
} from './usages/usages'
import { WORK_EFFECTS, WORK_RULES, type WorkKind } from './content/works'
import { personalityKind } from './peoples/personality'
import { comfortOf, crowdingFactor, feverFactor } from './works/crowding'
import { peopleStage } from './tribe/peopleStage'
import {
  ALLY_RULES,
  BUYABLE_KINDS,
  MOODS,
  RELATION_RULES,
  type BuyableKind,
} from './content/relations'
import { CITY_RULES } from './content/cities'
import { RAID_RULES, TRIBUTE_KINDS, type TributeKind } from './content/raids'
import { REQUEST_RULES, REQUESTS, type RequestKind } from './content/requests'
import {
  armedDefense,
  assault,
  defenseOf,
  fightersOf,
  raidChance,
  raidRatio,
  raidSize,
  tributeFor,
} from './raids/raids'
import { ACHIEVEMENTS } from './content/achievements'
import { unlockAchievements, type AchievementFacts } from './achievements/achievements'
import { WONDER_PLACEMENT, WONDER_RULES } from './content/wonders'
import { placeWonders, type Wonder } from './wonders/wonders'
import { RELOCATION_RULES, VILLAGE_RULES } from './content/villages'
import { ANIMAL_RULES, HUNT_RULES, MAMMOTH_HUNT, type AnimalKind } from './content/fauna'
import { SIGN_RULES } from './content/signs'
import { hunterPower, huntSafety, mammothChance, mammothHunters } from './hunting/mammoth'
import {
  abandonedCamps,
  directionTo,
  neighbourSite,
  smokeSpot,
  type Direction,
  type Point,
} from './signs/signs'
import {
  INVENTION_EFFECTS,
  INVENTION_KINDS,
  INVENTION_RULES,
  INVENTION_WORK,
  revealerOf,
  type InventionKind,
} from './content/inventions'
import type { Rank } from './content/rarity'
import { MATERIAL_CAP, RESOURCE_RULES, type ResourceKind } from './content/resources'
import {
  cannotQueue,
  cannotStart,
  createInventions,
  inventionMean,
  inventionStat,
  queueInvention,
  startInvention,
  startQueued,
  advanceByPractice,
  allDiscovered,
  practiceFull,
  tickInventions,
  tickDiscoveries,
  tickPractice,
  unqueueInvention,
  planPath,
  followPath,
  type DiscoveryWay,
  type InventionsState,
  knowledgeEra,
} from './inventions/inventions'
import { rollStat } from './rarity/rarity'
import { DICE_RULES, type PracticeKind } from './content/practice'
import { RANKS } from './content/rarity'
import { Biome } from './content/biomes'
import { flee, placeHerds, regrow, wander, type Herd, type Pasture } from './fauna/fauna'
import {
  depositYield,
  ensureNearStart,
  ensureWithinReach,
  heldBy,
  placeDeposits,
  type Deposit,
} from './resources/deposits'
import {
  createLarder,
  createTribe,
  growthFactor,
  NO_BONUS,
  storageCapacity,
  tickTribe,
  type Group,
  type Larder,
  type TribeBonus,
  type TribeState,
  addMaterial,
} from './tribe/tribe'
import { isPassable, moveAlong, stopMover, type Mover } from './units/units'
import { generateWorld } from './world/generate'
import { fertilityOf, foodRichness, shoreMask, waterFood } from './world/richness'
import { drawYear, yearExposure, yearFactor, type YearGrid } from './climate/years'
import { YEAR_RULES } from './content/years'
import { RICHNESS_RULES } from './content/richness'
import { RIVER_RULES } from './content/rivers'
import { EVENT_RULES, EVENT_RULES_GLOBAL, type EventKind } from './content/events'
import { pickEvent, scriptedEvent } from './events/events'
import {
  CHOICE_RULES,
  DILEMMAS,
  type ChoiceId,
  type ChoiceRules,
  type DilemmaRules,
} from './content/choices'
import { record, type JournalEntry } from './journal/journal'
import { milestonesOf } from './journal/milestones'
import { bestRank, rollRank } from './rarity/rarity'
import { BAND_NAMES, VILLAGE_NAMES } from './content/identity'
import { identityOf, pickName, type Identity } from './tribe/identity'
import { findStarts, MIN_LANDMASS, type SiteGrids, type StartSite } from './world/starts'
import { inBounds, type World } from './world/world'

export interface NewGameOptions {
  seed: string
  /** Vrai : départ tiré au hasard parmi les sites viables. Faux : `startIndex` parmi les meilleurs. */
  randomStart: boolean
  startIndex?: number
  width?: number
  height?: number
  /** Faux : pas d'événements rares (scénarios d'essai, partie sans surprise). */
  rareEvents?: boolean
  /**
   * Faux : tout l'arbre des savoirs est visible dès le départ. Vrai (par défaut) : un savoir
   * reste secret tant que la tribu n'a pas pratiqué ce qui le fait naître.
   */
  secrets?: boolean
  /**
   * Mode spectateur : une partie jouée seulement par des IA (la tribu aussi, voir `autopilot`),
   * dont la vue montre toute la carte, peuples voisins compris. Le brouillard du moteur ne
   * change pas : la tribu n'en sait pas plus.
   */
  spectator?: boolean
  /**
   * Pilote automatique : l'hôte fait jouer la tribu par le joueur automatique (src/bot), par
   * des commandes, avant chaque mois. Le mode spectateur l'active ; le bench aussi.
   */
  autopilot?: boolean
  /** Nom, couleur et emblème du peuple du joueur (voir content/identity). */
  identity?: Partial<Identity>
  /**
   * Taille minimale (en cellules) de la masse de terre d'un départ (MIN_LANDMASS par défaut).
   * 0 : les îlots sont admis, comme dans les parties commencées avant cette règle.
   */
  landmass?: number
  /** Nombre de peuples voisins au plus (par défaut PEOPLE_RULES.count ; 0 : la tribu est seule). */
  peoples?: number
  /** Mode paisible : les voisins ne lancent jamais de raid. */
  peaceful?: boolean
  /** Faux : pas d'actes du climat (grand froid puis réchauffement) ; vrai par défaut. */
  climateActs?: boolean
}

/** Un peuple voisin : il vit sous le brouillard, sur ses terres (propriétaire `owner`). */
export interface People {
  owner: number
  name: string
  tribe: TribeState
  /** Le joueur l'a déjà aperçu. */
  met: boolean
  /** Relation avec le joueur, de -100 (hostile) à 100 (allié). */
  relation: number
  /** Tick du dernier présent ou échange : un par mois, pas de relation achetée en rafale. */
  lastDeal?: number
  /**
   * Tick où le peuple se sédentarise : jusque-là, il vit en bandes nomades qui cueillent,
   * épuisent leurs terres et migrent, comme celles du joueur. Absent : déjà sédentaire
   * (partie d'avant les peuples nomades).
   */
  settlesAt?: number
  /** Cellules que tiennent les zones de ses bandes (elles les rendent en partant). */
  zone?: number[]
  /** Ses fumées ont été signalées. */
  smoke?: true
  /** Camps abandonnés (rangs dans `traces`) déjà reconnus ; tenu par le premier voisin. */
  traces?: number[]
  /** Tick de son dernier départ en raid : il ne repart pas de sitôt. */
  lastRaid?: number
  /** Tick de sa dernière demande : il ne revient pas de sitôt. */
  lastRequest?: number
  /** Alliance nouée (voir ALLY_RULES). */
  ally?: true
}

/** Une demande d'un peuple voisin, en attente de réponse. */
export interface PeopleRequest {
  owner: number
  kind: RequestKind
  since: number
}

/** Une troupe de pillards en marche contre un campement du joueur. */
export interface RaidParty extends Mover {
  id: number
  /** Peuple d'où elle vient. */
  owner: number
  /** Campement qu'elle vise : elle le suit s'il se déplace. */
  campId: number
  /** Nombre de pillards. */
  size: number
  /** Tick du départ. */
  since: number
}

/**
 * Un campement. Celui du joueur est une bande nomade tant qu'il n'est pas devenu village :
 * il marche, cueille et chasse autour de lui. C'est par lui seul que la tribu voit le pays.
 */
export interface Camp extends Partial<Mover> {
  id: number
  /** Nom d'un campement du joueur : « du Renard » (bande) ou « Pierrefeu » (village). */
  name?: string
  owner: number
  x: number
  y: number
  /** Devenu village : il porte plus loin, stocke plus et cultive ses champs. */
  village?: boolean
  /** Devenu cité (c'était un village) : portée, réserves et savoir en plus. */
  city?: boolean
  /**
   * Village (ou cité) qui déménage : il marche comme une bande vers son nouveau site, où il se
   * réinstalle sans rien payer de plus (le coût est réglé au départ).
   */
  convoy?: 'village' | 'city'
  /** Gens du joueur qui y vivent : la population de la tribu se partage entre ses campements. */
  members?: number
  /**
   * Part exacte (non arrondie) de la population qui y vit : les naissances s'y accumulent
   * mois après mois, même quand `members` n'en montre pas encore une personne entière.
   */
  share?: number
  /** Bande qui migre seule vers des terres plus riches quand les siennes s'épuisent. */
  roaming?: boolean
  /**
   * Réserve de vivres du campement du joueur : ses gens en vivent, cueillette et chasse la
   * remplissent. Deux campements proches la mettent en commun (BAND_RULES.shareDistance).
   */
  larder?: Larder
  /** Ouvrages bâtis (remparts, aqueduc, temple). */
  works?: WorkKind[]
  /** Chasseurs qu'il a envoyés le dernier mois (la bande les répartit seule). */
  hunters?: number
  /** Tick de sa dernière grande chasse : il lui faut se refaire avant de repartir. */
  mammothAt?: number
}

/** La tribu du joueur : ses gens (répartis entre ses campements) et ses matériaux. */
export type PlayerTribe = Pick<TribeState, 'population' | 'materials'>

/** Le nom qu'avait un campement quand l'événement est arrivé (le journal le garde tel quel). */
export interface CampRef {
  name: string
  village: boolean
}

/** Ce qui est arrivé pendant les ticks, pour prévenir le joueur ; vidé à chaque envoi. */
export type GameEvent =
  /** La réserve d'un campement est vide : il commence à perdre des siens. */
  | { type: 'famine'; campId: number; several?: boolean; camp?: CampRef }
  /** La grande chasse : réussie ou non, ce qu'elle a coûté et rapporté. */
  | {
      type: 'mammothHunt'
      success: boolean
      hunters: number
      killed: number
      /** Rations rentrées, et rations perdues faute de place. */
      meat: number
      lost: number
    }
  /** Des fumées au loin trahissent un camp qu'on n'a pas encore vu. */
  | { type: 'smoke'; direction: Direction }
  /** Un camp abandonné : ses anciens occupants sont partis dans cette direction. */
  | { type: 'abandonedCamp'; direction: Direction }
  /** Un chasseur d'un campement est mort à la chasse. */
  | { type: 'hunterKilled'; animal: AnimalKind }
  /** Un village a apprivoisé un troupeau (élevage). */
  | { type: 'herdTamed'; campId: number; animal: AnimalKind; camp?: CampRef }
  /** Une invention est achevée, avec le rang tiré (le meilleur rang est gardé). */
  /** `kept` : un rang meilleur, obtenu avant, reste en service. */
  | { type: 'invented'; invention: InventionKind; rank: Rank; kept?: Rank }
  /** Un savoir secret se révèle, par la pratique de la tribu ou par la rumeur. */
  | { type: 'discovered'; invention: InventionKind; way: DiscoveryWay }
  /** La tribu entre dans une ère en faisant son savoir clé. */
  | { type: 'eraReached'; era: EraId }
  /** L'objectif de l'ère est atteint. */
  | { type: 'victory' }
  /** La tribu a disparu : la partie est finie. */
  | { type: 'defeat' }
  /**
   * Un événement rare est survenu. `amount` : rations ou personnes gagnées (négatif : perdues),
   * bêtes du troupeau, ou part du travail d'invention accomplie ; `rank` : rang d'un filon.
   */
  | { type: 'rare'; event: EventKind; amount: number; rank?: Rank }
  /** Un événement attend une réponse de la tribu (voir content/choices). */
  | { type: 'dilemma'; event: EventKind }
  | { type: 'request'; name: string; kind: RequestKind }
  | { type: 'alliance'; name: string; broken?: true }
  | { type: 'requestAnswered'; name: string; kind: RequestKind; granted: boolean; expired: boolean }
  /**
   * La tribu a répondu (`expired` : faute de réponse). `food`, `people`, `silex` : gagnés
   * (négatifs : perdus) ; `research` : part de la recherche accomplie ; `herd` : bêtes.
   */
  | ({ type: 'chosen'; event: EventKind; choice: ChoiceId; expired: boolean } & ChoiceEffects)
  /** L'hiver commence : la cueillette baisse jusqu'au printemps. */
  | { type: 'winter'; yieldFactor: number }
  /** Une année commence, bonne ou maigre autour des campements du joueur. */
  | { type: 'year'; yieldFactor: number }
  /** Le joueur aperçoit pour la première fois un peuple voisin. */
  | { type: 'peopleMet'; name: string }
  /** Des pillards d'un peuple sont en marche vers un campement. */
  | { type: 'raidComing'; name: string; size: number; months: number }
  /** Les pillards ont frappé (`stolen` rations ; `killed` : personnes perdues). */
  | {
      type: 'raid'
      /** Matériaux emportés par un peuple hostile. */
      goods?: Partial<Record<ResourceKind, number>>
      name: string
      stolen: number
      saved: number
      killed: number
      /** La défense les a mis en fuite. */
      repelled?: boolean
      /** Ouvrage incendié par les pillards. */
      burned?: WorkKind
    }
  /** Un tribut a renvoyé les pillards chez eux. */
  | { type: 'raidPaid'; name: string; amount: number; with: TributeKind }
  /** Les pillards abandonnent la poursuite. */
  | { type: 'raidEscaped'; name: string }
  /** Un peuple déjà rencontré a disparu. */
  | { type: 'peopleGone'; name: string }
  /** La réserve était pleine : une part de la viande rapportée est perdue. */
  | { type: 'meatLost'; amount: number }
  /** Un succès est gagné (voir content/achievements). */
  | { type: 'achievement'; id: string; name: string }
  /** Le climat bascule. */
  | { type: 'climate'; phase: ClimatePhase }
  /** La tribu atteint l'objectif d'une ère après la première (celle-ci est la victoire). */
  | { type: 'eraGoal'; era: EraId }
  /** Un défi est relevé ; sa récompense est versée. */
  | { type: 'challenge'; id: string; name: string }
  /** Une bande ne trouve plus de chemin connu vers sa destination : elle s'arrête. */
  | { type: 'bandGaveUp'; campId: number }
  /** Un village (ou une cité) déménagé s'est réinstallé sur son nouveau site. */
  | { type: 'relocated'; campId: number; city: boolean; camp?: CampRef }
  /** La tribu choisit la voie de son ère. */
  | { type: 'oriented'; orientation: OrientationId }
  /** Une bande passe un fleuve pour la première fois. */
  | { type: 'riverCrossed'; campId: number; camp?: CampRef }
  /** La grande fête a attiré des gens. */
  | { type: 'feast'; newcomers: number }

/** Ce qu'un choix change. */
export interface ChoiceEffects {
  food: number
  people: number
  silex: number
  research: number
  herd: number
}

/** Un événement qui attend la réponse de la tribu. */
export interface Dilemma {
  event: EventKind
  /** Mois où il a été posé. */
  since: number
}

export interface Outcome {
  type: 'victory' | 'defeat'
  tick: number
  /** Score au moment de la fin. */
  score: number
}

/** Bilan d'une ère, figé au moment où son objectif est atteint. */
export interface EraReport {
  era: EraId
  tick: number
  population: number
  inventions: number
  score: number
}

/** Pourquoi un saut dans le temps s'est arrêté. */
export type SkipStop = 'nouvelle' | 'arrivee' | 'limite'

export interface GameState {
  options: NewGameOptions
  /** Le peuple du joueur : déduit des options, rien à sauvegarder. */
  identity: Identity
  world: World
  starts: StartSite[]
  /** Camps abandonnés menant au premier voisin : déduits du monde, rien à sauvegarder. */
  traces: Point[]
  clock: ClockState
  rng: Rng
  /** Aléa propre à l'errance de la faune, pour qu'elle ne dérange pas les autres tirages. */
  faunaRng: Rng
  /** Aléa des événements rares, à part lui aussi. */
  eventRng: Rng
  /** L'événement à choix en attente, ou null. */
  dilemma: Dilemma | null
  /** Demande d'un voisin en attente ; jamais en même temps qu'une question. */
  request: PeopleRequest | null
  /** Mois où chaque question a été posée pour la dernière fois (voir `spacingMonths`). */
  asked: Partial<Record<EventKind, number>>
  /** Peuples voisins, et l'aléa de leurs décisions. */
  peoples: People[]
  peopleRng: Rng
  camps: Camp[]
  /** Pillards en marche contre le joueur. */
  raids: RaidParty[]
  fog: FogState
  territory: TerritoryState
  tribe: PlayerTribe
  /** Outils, armes et grandes fêtes : à quoi passent les matériaux. */
  usage: UsageState
  /** La voie choisie à l'entrée de chaque ère. */
  orientations: Partial<Record<EraId, OrientationId>>
  /** Gisements de ressources, tous connus du moteur ; la vue ne montre que les découverts. */
  deposits: Deposit[]
  /** Merveilles du monde (souvent aucune ou une ou deux) : fixées à la création. */
  wonders: Wonder[]
  /** Succès gagnés : identifiant → tick où il l'a été. */
  achievements: Record<string, number>
  /** Objectifs d'ère atteints (« ere:… ») et défis relevés (« defi:… ») : tick. */
  milestones: Record<string, number>
  /** Bilan d'ère que le joueur n'a pas encore fermé, ou null. */
  report: EraReport | null
  /** Hivers passés de suite sans famine, et si l'hiver en cours l'a connue. */
  winter: { calm: number; hungry: boolean }
  /** Troupeaux de la faune, qui errent et que l'on chasse. */
  herds: Herd[]
  /** Abondance de chaque cellule (1 : intacte) : les bandes épuisent ce qu'elles cueillent. */
  abundance: Float32Array
  /** Fertilité de chaque cellule pour les champs, limons compris : déduite du monde. */
  fertility: Float32Array
  /** Part de la nourriture de chaque cellule qui vient de l'eau : déduite du monde. */
  waterFood: Float32Array
  /** Exposition de chaque cellule aux bonnes et mauvaises années : déduite du monde. */
  exposure: Float32Array
  /** Terres qui touchent la mer (1), où la pirogue fait pêcher : déduit du monde. */
  shore: Uint8Array
  /** L'année en cours, tirée de la graine et du numéro de l'année (rien à sauvegarder). */
  year: YearGrid
  /** Cellules dont l'abondance n'est pas pleine (elles repoussent) : déduit de `abundance`. */
  depleted: number[]
  /** Zone où l'abondance a changé depuis le dernier envoi (le rendu montre la terre usée). */
  abundanceDirty: Rect | null
  /** Cellules que tiennent les zones des bandes (rendues quand la bande s'en va). */
  bandCells: number[]
  inventions: InventionsState
  /** Fin de partie : victoire (on peut continuer) ou défaite (tout s'arrête). */
  outcome: Outcome | null
  nextId: number
  events: GameEvent[]
  /** Saut en cours : le mois où il rendra la main faute de nouvelle. Jamais sauvegardé. */
  skip: number | null
  /** Ce qui vient d'arrêter un saut, à dire une fois au joueur. */
  skipStop: SkipStop | null
  /** Ce qui est arrivé depuis le début (sauvegardé), et les entrées nées depuis le dernier envoi. */
  journal: JournalEntry<GameEvent>[]
  fresh: JournalEntry<GameEvent>[]
}

/** Des nouvelles trop fréquentes pour mériter une ligne au journal : elles ne font que passer. */
const PASSING: ReadonlySet<GameEvent['type']> = new Set(['winter', 'meatLost'])

/** Annonce un événement et l'inscrit au journal, avec le lieu à revoir s'il y en a un. */
export function emit(
  state: GameState,
  event: GameEvent,
  at: { x: number; y: number } | null = null,
): void {
  if (
    event.type === 'famine' ||
    event.type === 'herdTamed' ||
    event.type === 'relocated' ||
    event.type === 'riverCrossed'
  ) {
    const camp = state.camps.find((c) => c.id === event.campId)
    if (camp?.name) event.camp = { name: camp.name, village: camp.village === true }
  }
  state.events.push(event)
  if (!PASSING.has(event.type))
    state.fresh.push(record(state.journal, state.clock.tick, event, at, milestonesOf))
}

/** Lieu du premier campement d'un propriétaire, pour situer une nouvelle qui le concerne. */
function campOf(state: GameState, owner: number): Camp | null {
  return state.camps.find((c) => c.owner === owner) ?? null
}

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
    deposits: placeDeposits(world, createRng(`ressources:${world.seed}`)),
    wonders: placeWonders(world, site, createRng(`merveilles:${world.seed}`)),
    achievements: {},
    milestones: {},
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

/** Installe les peuples voisins sur des sites viables, loin du joueur et les uns des autres. */
function placePeoples(state: GameState, player: StartSite, count: number): void {
  if (count <= 0) return
  const { world } = state
  const regions = landRegions(world)
  const home = regions[player.y * world.width + player.x]
  // Le premier voisin naît à portée d'exploration, sur la même terre ferme.
  const near = neighbourSite(
    world,
    createRng(`voisin:${world.seed}`),
    player,
    (x, y) => regions[y * world.width + x] === home,
  )
  if (near) state.traces = abandonedCamps(world, createRng(`traces:${world.seed}`), player, near)
  const sites = [
    ...(near ? [near] : []),
    ...findStarts(
      world,
      createRng(`sites-peuples:${world.seed}`),
      count + 8,
      undefined,
      state.options.landmass,
    ),
  ]
  const taken: { x: number; y: number }[] = [player]
  for (const site of sites) {
    if (state.peoples.length >= count) break
    if (taken.some((t) => Math.hypot(t.x - site.x, t.y - site.y) < PEOPLE_RULES.spacing)) continue
    taken.push(site)
    const owner = PLAYER + 1 + state.peoples.length
    const tribe = createTribe()
    tribe.population = PEOPLE_RULES.startPopulation
    // Un tirage à part par peuple : les autres aléas du monde ne bougent pas.
    const { min, max } = PEOPLE_RULES.settleYears
    const settleYear = createRng(`sedentarite:${state.world.seed}:${owner}`).range(min, max)
    const people: People = {
      owner,
      name: PEOPLE_NAMES[state.peoples.length % PEOPLE_NAMES.length]!,
      tribe,
      met: false,
      relation: 0,
      settlesAt: Math.round(settleYear * 12),
      zone: [],
    }
    state.peoples.push(people)
    // Il part en une bande nomade, comme le joueur : sa zone la suit.
    state.camps.push(peopleBand(state, owner, site.x + 0.5, site.y + 0.5, tribe.population))
    refreshPeopleZone(state, people)
  }
}

/** Chasseurs qu'un campement a envoyés le dernier mois. */
export function huntersIn(camp: Camp): number {
  return camp.hunters ?? 0
}

/** Gens d'un campement en âge de chasser : ce sont eux qui le défendent d'un pillage. */
export function defendersIn(camp: Camp): number {
  return Math.floor((camp.members ?? 0) * HUNT_RULES.share + 1e-9)
}

/**
 * Chasseurs qu'une bande envoie ce mois-ci, si elle voit du gibier sans danger. Elle cueille
 * et chasse à la fois : une part de ses gens (`HUNT_RULES.share`) chasse toujours, et quand
 * ses terres ne suffisent pas à remplir la réserve, tous les bras que la cueillette n'occupe
 * pas partent chasser aussi, jusqu'à `maxShare`. S'il ne manque rien, personne ne sort.
 * `room` : rations qui manquent pour finir le mois réserve pleine ; `land` : ce que ses
 * terres offrent ce mois-ci ; `rate` : ce que cueille une personne.
 */
export function plannedHunters(members: number, room: number, land: number, rate: number): number {
  if (members <= 0 || room <= 0) return 0
  const base = Math.floor(members * HUNT_RULES.share + 1e-9)
  const able = Math.floor(members * HUNT_RULES.maxShare + 1e-9)
  if (land >= room || rate <= 0) return Math.min(base, able)
  // Les terres ne suffisent pas : la cueillette prend tout ce qu'elles offrent, le reste chasse.
  const busy = Math.ceil(land / rate - 1e-9)
  return Math.min(able, Math.max(base, members - busy))
}

/** Réserve d'un campement du joueur (vide s'il n'en avait pas encore). */
export function larderOf(camp: Camp): Larder {
  return (camp.larder ??= createLarder(0))
}

/** Chasseurs de toute la tribu au dernier mois. */
export function huntersOf(state: GameState): number {
  let hunters = 0
  for (const c of state.camps) if (c.owner === PLAYER) hunters += huntersIn(c)
  return hunters
}

/** Ce campement porte-t-il déjà un nom de village (il l'a été, ou l'est) ? */
function isSettled(camp: Camp): boolean {
  return camp.village === true || camp.convoy !== undefined
}

/** Donne à un campement du joueur un nom que les autres ne portent pas. */
function nameCamp(state: GameState, camp: Camp): void {
  const taken = new Set(
    state.camps.filter((c) => c !== camp && c.owner === PLAYER).map((c) => c.name ?? ''),
  )
  const names = isSettled(camp) ? VILLAGE_NAMES : BAND_NAMES
  camp.name = pickName(names, taken, `${state.world.seed}:${camp.id}`)
}

/** Nomme les campements du joueur qui n'ont pas encore de nom (sauvegardes d'avant les noms). */
export function nameCamps(state: GameState): void {
  for (const camp of state.camps)
    if (camp.owner === PLAYER && camp.name === undefined) nameCamp(state, camp)
}

/** Une bande du joueur, prête à marcher, avec tant de rations. */
function newBand(state: GameState, x: number, y: number, members: number, food: number): Camp {
  return {
    id: state.nextId++,
    // Présent dès la création : tous les campements gardent la même forme (vitesse du moteur).
    name: undefined,
    owner: PLAYER,
    x,
    y,
    members,
    larder: createLarder(food),
    target: null,
    path: [],
    plannedFog: 0,
    patience: 0,
  }
}

/** Bandes du joueur : ses campements qui ne sont pas (encore) des villages. */
export function bandsOf(state: GameState): Camp[] {
  return bandsOwnedBy(state, PLAYER)
}

/** Bandes nomades d'un propriétaire (le joueur ou un peuple voisin). */
export function bandsOwnedBy(state: GameState, owner: number): Camp[] {
  return state.camps.filter((c) => c.owner === owner && !c.village)
}

/** Une bande d'un peuple voisin : ses vivres sont ceux du peuple, elle n'a pas de réserve. */
function peopleBand(state: GameState, owner: number, x: number, y: number, members: number): Camp {
  return {
    id: state.nextId++,
    // Présent dès la création : tous les campements gardent la même forme (vitesse du moteur).
    name: undefined,
    owner,
    x,
    y,
    members,
    target: null,
    path: [],
    plannedFog: 0,
    patience: 0,
  }
}

/** Les zones des bandes d'un peuple suivent leurs bandes. */
function refreshPeopleZone(state: GameState, people: People): void {
  people.zone = refreshZones(
    state.territory,
    state.world,
    bandsOwnedBy(state, people.owner),
    people.zone ?? [],
    BAND_RULES.radius,
    people.owner,
  )
}

/** Un peuple voisin connaît ses terres et les alentours : il ne lève pas de brouillard. */
const omniscience = new WeakMap<World, Knowledge>()
function knowledgeOf(state: GameState, owner: number): Knowledge {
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

/** La bande du joueur portant cet identifiant, ou undefined. */
function bandOf(state: GameState, campId: number): Camp | undefined {
  return bandsOf(state).find((c) => c.id === campId)
}

/** Efficacité de cueillette d'un campement : les villages ne souffrent pas de leur taille. */
export function campEfficiency(camp: Camp): number {
  // Un convoi est un village organisé en marche : sa taille ne le gêne pas non plus.
  return camp.village || camp.convoy ? 1 : bandEfficiency(camp.members ?? 0)
}

/** Efficacité moyenne de la tribu, pondérée par les gens de chaque campement. */
export function tribeEfficiency(state: GameState): number {
  let people = 0
  let sum = 0
  for (const c of state.camps) {
    if (c.owner !== PLAYER) continue
    const m = c.members ?? 0
    people += m
    sum += m * campEfficiency(c)
  }
  return people > 0 ? sum / people : 1
}

/**
 * Accorde les gens des campements à la population de la tribu (naissances, morts, chasse,
 * événements la changent sans savoir où) : l'écart se répartit selon la taille de chacun.
 * Un campement vidé disparaît, sauf le dernier.
 */
export function syncMembers(state: GameState): void {
  const camps = state.camps.filter((c) => c.owner === PLAYER)
  if (camps.length === 0) return
  const total = Math.max(0, state.tribe.population)
  // Une part exacte qui ne colle plus aux gens (scission, ancienne partie) repart d'eux.
  const exact = camps.map((c) => {
    const m = c.members ?? 0
    return c.share !== undefined && Math.abs(c.share - m) < 1 ? c.share : m
  })
  const sum = exact.reduce((a, b) => a + b, 0)
  if (Math.abs(sum - total) > 1e-9) {
    // L'écart se répartit selon la part exacte de chacun : un petit campement finit par
    // gagner ses naissances, au lieu de les voir toujours arrondies au profit du plus gros.
    const shares = exact.map((e) => (sum > 0 ? (e * total) / sum : total / camps.length))
    const floors = shares.map(Math.floor)
    let rest = total - floors.reduce((a, b) => a + b, 0)
    // Le reste va aux plus grosses parts tronquées, dans l'ordre des campements à égalité.
    const order = shares
      .map((v, i) => ({ i, frac: v - floors[i]! }))
      .sort((a, b) => b.frac - a.frac || a.i - b.i)
    for (const { i } of order) {
      if (rest <= 0) break
      floors[i]!++
      rest--
    }
    camps.forEach((c, i) => {
      c.members = floors[i]!
      c.share = shares[i]!
    })
  } else camps.forEach((c, i) => (c.share = exact[i]!))
  const empty = camps.filter((c) => (c.members ?? 0) <= 0)
  if (empty.length > 0 && empty.length < camps.length)
    state.camps = state.camps.filter((c) => !empty.includes(c))
}

/** Les zones des bandes suivent leurs bandes. */
function refreshBands(state: GameState): void {
  state.bandCells = refreshZones(state.territory, state.world, bandsOf(state), state.bandCells)
}

/** Pourquoi cette bande ne peut pas se scinder maintenant, ou null. */
export function cannotSplit(state: GameState, camp: Camp | undefined): string | null {
  if (!camp || camp.owner !== PLAYER) return 'Aucune bande choisie'
  if (camp.village) return 'Un village ne se scinde pas'
  if (camp.convoy) return 'Un village en route ne se scinde pas'
  if ((camp.members ?? 0) < BAND_RULES.minSplit * 2)
    return `Il faut ${BAND_RULES.minSplit * 2} personnes dans la bande`
  return null
}

/**
 * Meilleur site connu où migrer depuis un point : parmi des points à quelques rayons de là,
 * celui dont les terres offrent le plus, loin des autres bandes. Il doit offrir plus que
 * `floor` (par défaut, ce qu'offrent les terres actuelles). null si aucun ne convient.
 */
function migrationSite(
  state: GameState,
  from: Camp,
  floor?: number,
): { x: number; y: number } | null {
  const weights = state.territory.weights
  if (!weights) return null
  const self = from.owner
  const knowledge = knowledgeOf(state, self)
  const others = bandsOwnedBy(state, self).filter((c) => c !== from)
  const r = BAND_RULES.radius
  let best: { x: number; y: number } | null = null
  let bestOffer =
    floor ??
    forageAround(
      state.world,
      weights,
      state.abundance,
      from.x,
      from.y,
      r,
      state.territory.owner,
      self,
    ).offered
  for (const rings of BAND_RULES.migrateDistances) {
    const distance = r * rings
    for (let k = 0; k < BAND_RULES.migrateDirections; k++) {
      const angle = (k / BAND_RULES.migrateDirections) * Math.PI * 2
      const x = Math.floor(from.x + Math.cos(angle) * distance) + 0.5
      const y = Math.floor(from.y + Math.sin(angle) * distance) + 0.5
      if (!inBounds(state.world, x, y)) continue
      if (self === PLAYER && !knownCell(state, x, y)) continue
      if (!knownPassable(state.world, knowledge, x, y)) continue
      if (crowdedBy(others, x, y)) continue
      // Des terres en face, au-delà de l'eau : y chercher un chemin parcourrait tout le pays.
      if (!sameLand(state.world, from, { x, y })) continue
      // Une bande d'un peuple voisin ne vient pas camper sous le nez des autres : elle
      // aigrirait la relation (tensions entre camps trop proches) sans l'avoir voulu.
      if (self !== PLAYER && nearStrangers(state, self, x, y)) continue
      const held = state.territory.owner[cellOf(state, x, y)]
      if (held !== NO_OWNER && held !== self) continue
      const { offered } = forageAround(
        state.world,
        weights,
        state.abundance,
        x,
        y,
        r,
        state.territory.owner,
        self,
      )
      if (offered > bestOffer) {
        best = { x, y }
        bestOffer = offered
      }
    }
  }
  return best
}

/** Un campement d'un autre propriétaire est-il assez près de ce point pour créer des tensions ? */
function nearStrangers(state: GameState, self: number, x: number, y: number): boolean {
  return state.camps.some(
    (c) => c.owner !== self && Math.hypot(c.x - x, c.y - y) < RELATION_RULES.tensionDistance,
  )
}

/** Une autre bande est-elle (ou va-t-elle) trop près de ce point ? Deux bandes sur les mêmes terres s'affament l'une l'autre. */
function crowdedBy(others: readonly Camp[], x: number, y: number): boolean {
  const r = BAND_RULES.radius
  return others.some((o) => Math.hypot((o.target?.x ?? o.x) - x, (o.target?.y ?? o.y) - y) < 2 * r)
}

/**
 * Pourquoi une bande qui migre seule devrait partir, ou null : terres épuisées, terres qui
 * ne la nourrissent pas (même intactes mais pauvres), ou une autre bande collée à elle.
 */
function restless(state: GameState, band: Camp): 'épuisées' | 'pauvres' | 'serrées' | null {
  const weights = state.territory.weights
  if (!weights) return null
  const { mean, offered } = forageAround(
    state.world,
    weights,
    state.abundance,
    band.x,
    band.y,
    BAND_RULES.radius,
    state.territory.owner,
    band.owner,
  )
  if (mean < BAND_RULES.exhausted) return 'épuisées'
  const others = bandsOwnedBy(state, band.owner).filter((c) => c !== band)
  if (others.some((o) => Math.hypot(o.x - band.x, o.y - band.y) < BAND_RULES.radius))
    return 'serrées'
  const fed = offered * BAND_RULES.yieldPerCell * bandEfficiency(band.members ?? 0)
  if (fed < (band.members ?? 0) * TRIBE_RULES.rationPerPerson) return 'pauvres'
  return null
}

/** Envoie une bande vers un point par un chemin connu ; rend false s'il n'y en a pas. */
function orderBand(state: GameState, band: Camp, x: number, y: number): boolean {
  // Un peuple connaît toute la carte : une destination sur d'autres terres (une île en
  // face) n'a aucun chemin, et le chercher parcourrait tout le continent pour rien.
  if (band.owner !== PLAYER && !sameLand(state.world, band, { x, y })) return false
  const crossing = band.owner === PLAYER ? riverCrossCost(state) : RIVER_RULES.crossCost
  const route = findPath(
    state.world,
    knowledgeOf(state, band.owner),
    band,
    { x, y },
    Infinity,
    crossing,
  )
  if (!route) return false
  band.target = { x, y }
  band.path = route.points
  band.plannedFog = state.fog.version
  band.patience = route.cost * BAND_RULES.detour + BAND_RULES.detourSlack
  return true
}

/** Abondance moyenne des terres autour d'une bande (1 : intactes). */
export function bandAbundance(state: GameState, camp: Camp): number {
  const weights = state.territory.weights
  if (!weights) return 1
  return forageAround(
    state.world,
    weights,
    state.abundance,
    camp.x,
    camp.y,
    BAND_RULES.radius,
    state.territory.owner,
  ).mean
}

/** Villages du joueur. */
export function villageCount(state: GameState): number {
  return state.camps.filter((c) => c.owner === PLAYER && c.village).length
}

/**
 * Pourquoi cette bande ne peut pas se fixer en village, ou null. Avec l'agriculture, chaque
 * bande devient des colons : il lui faut assez de gens, ses vivres et un site libre.
 */
function cannotSettle(state: GameState, camp: Camp): string | null {
  // Un village en route a payé sa réinstallation au départ : il ne lui faut qu'un site libre.
  if (camp.convoy)
    return tooCloseToSettlement(state, camp.x, camp.y)
      ? `Trop près d’un autre village (${VILLAGE_RULES.foundDistance} cases au moins)`
      : null
  if ((camp.members ?? 0) < VILLAGE_RULES.minSettlers)
    return `Il faut ${VILLAGE_RULES.minSettlers} personnes pour fonder un village`
  if (larderOf(camp).food < VILLAGE_RULES.foodCost)
    return `Il faut ${VILLAGE_RULES.foodCost} rations dans la réserve de la bande`
  if (tooCloseToSettlement(state, camp.x, camp.y))
    return `Trop près d’un autre village (${VILLAGE_RULES.foundDistance} cases au moins)`
  return null
}

/**
 * Un village, une cité ou un camp voisin se trouve trop près de ce point pour en fonder un
 * (`except` : le village qui déménage, qui ne se gêne pas lui-même).
 */
function tooCloseToSettlement(state: GameState, x: number, y: number, except?: Camp): boolean {
  return state.camps.some(
    (c) =>
      c !== except &&
      (c.owner !== PLAYER || c.village) &&
      Math.hypot(c.x - x, c.y - y) < VILLAGE_RULES.foundDistance,
  )
}

/** Ce que coûte le déménagement de ce village : rations (et cuivre pour une cité). */
export function relocationCost(camp: Camp): { food: number; copper: number } {
  return {
    food:
      RELOCATION_RULES.foodBase + Math.ceil((camp.members ?? 0) * RELOCATION_RULES.foodPerPerson),
    copper: camp.city ? RELOCATION_RULES.cityCopper : 0,
  }
}

/**
 * Pourquoi ce village ne peut pas déménager (vers ce point, s'il est donné), ou null. Sans
 * destination, on ne regarde que le village et ses ressources : c'est ce qu'affiche le bouton.
 */
export function cannotRelocate(
  state: GameState,
  camp: Camp | undefined,
  to?: { x: number; y: number },
): string | null {
  if (!camp || camp.owner !== PLAYER || !camp.village) return 'Aucun village choisi'
  const cost = relocationCost(camp)
  if (larderOf(camp).food < cost.food)
    return `Il faut ${cost.food} rations dans la réserve du village`
  if ((state.tribe.materials.cuivre ?? 0) < cost.copper) return `Il faut ${cost.copper} cuivre`
  if (!to) return null
  const { x, y } = to
  if (!Number.isFinite(x) || !Number.isFinite(y) || !inBounds(state.world, x, y))
    return 'Destination hors du monde'
  if (!knownPassable(state.world, state.fog, x, y)) return 'Destination infranchissable'
  if (Math.hypot(x - camp.x, y - camp.y) > RELOCATION_RULES.reach)
    return `Trop loin : ${RELOCATION_RULES.reach} cases au plus`
  if (tooCloseToSettlement(state, x, y, camp))
    return `Trop près d’un autre village (${VILLAGE_RULES.foundDistance} cases au moins)`
  return null
}

/**
 * Le village lève le camp : il rend les terres qui étaient les siennes (celles plus proches de
 * lui que de tout autre village du joueur, hors zones des bandes) et devient un convoi.
 */
function abandonLands(state: GameState, village: Camp): void {
  const { width } = state.world
  const { owner } = state.territory
  const others = state.camps.filter((c) => c.owner === PLAYER && c.village && c !== village)
  const zones = new Set(state.bandCells)
  for (let i = 0; i < owner.length; i++) {
    if (owner[i] !== PLAYER || zones.has(i)) continue
    const x = (i % width) + 0.5
    const y = Math.floor(i / width) + 0.5
    const mine = Math.hypot(x - village.x, y - village.y)
    if (others.some((o) => Math.hypot(x - o.x, y - o.y) < mine)) continue
    claim(state.territory, i % width, Math.floor(i / width), NO_OWNER)
  }
}

/**
 * Un campement s'installe en village là où il est : il ne marche plus, et sa zone de bande
 * devient la terre du village, d'où il poussera. Un convoi redevient ce qu'il était (cité).
 */
function settle(state: GameState, site: Camp): void {
  // Une bande qui se fixe prend un nom de village ; un village en route garde le sien.
  const founding = !isSettled(site)
  site.village = true
  if (founding) nameCamp(state, site)
  if (site.convoy === 'city') site.city = true
  delete site.convoy
  site.roaming = false
  stopMover(site as Mover)
  const { width } = state.world
  const r = BAND_RULES.radius + 1
  const near = (i: number) =>
    Math.hypot((i % width) + 0.5 - site.x, Math.floor(i / width) + 0.5 - site.y) <= r
  // Ces cellules deviennent terres du village : il pourra pousser depuis elles.
  frontierOf(state.territory, PLAYER).push(...state.bandCells.filter(near))
  state.bandCells = state.bandCells.filter((i) => !near(i))
  refreshBands(state)
}

/** Pourquoi la tribu ne peut pas bâtir de village (sur ce campement), ou null. */
export function cannotBuildVillage(state: GameState, campId?: number): string | null {
  if (!state.inventions.ranks.agriculture)
    return `Il faut d'abord : ${INVENTION_RULES.agriculture.name}`
  const camp = villageSite(state, campId)
  if (!camp)
    return campId === undefined
      ? 'Tous les campements sont déjà des villages'
      : 'Aucun campement choisi'
  return cannotSettle(state, camp)
}

/**
 * Ce qu'exigent les colons d'un peuple qui compte `settlements` foyers : habitants au village
 * de départ, et rations d'équipement, dépensées en plus des vivres qu'ils emportent.
 */
export function colonistDemand(settlements: number): { minVillage: number; outfit: number } {
  const beyond = Math.max(0, settlements - VILLAGE_RULES.freeSettlements)
  return {
    minVillage: VILLAGE_RULES.colonistMinVillage + beyond * VILLAGE_RULES.colonistMinPerSettlement,
    outfit: beyond * VILLAGE_RULES.colonistOutfitPerSettlement,
  }
}

/** La demande pour le joueur : une bande partie compte déjà, avant même d'avoir bâti. */
export function playerColonistDemand(state: GameState): { minVillage: number; outfit: number } {
  return colonistDemand(state.camps.filter((c) => c.owner === PLAYER).length)
}

/**
 * Rations qu'il faut au village pour lever des colons : leurs vivres, leur équipement et la
 * réserve de ceux qui restent.
 */
export function colonistFoodNeed(camp: Camp, outfit = 0): number {
  const staying = Math.max(0, (camp.members ?? 0) - VILLAGE_RULES.colonists)
  return (
    VILLAGE_RULES.colonistFood +
    outfit +
    Math.ceil(staying * TRIBE_RULES.rationPerPerson * VILLAGE_RULES.colonistReserveMonths)
  )
}

/** Pourquoi ce village ne peut pas lever de colons maintenant, ou null. */
export function cannotRaiseColonists(state: GameState, camp: Camp | undefined): string | null {
  if (!camp || camp.owner !== PLAYER || !camp.village) return 'Aucun village choisi'
  const { minVillage, outfit } = playerColonistDemand(state)
  if ((camp.members ?? 0) < minVillage) return `Il faut ${minVillage} habitants au village`
  const need = colonistFoodNeed(camp, outfit)
  if (larderOf(camp).food < need)
    return `Il faut ${need} rations dans la réserve du village (${VILLAGE_RULES.colonistFood + outfit} pour les colons, ${VILLAGE_RULES.colonistReserveMonths} mois de repas pour ceux qui restent)`
  return null
}

/** Cités que la population permet de tenir. */
export function maxCities(state: GameState): number {
  return Math.floor(state.tribe.population / CITY_RULES.peoplePerCity)
}

/** Cités du joueur. */
export function cityCount(state: GameState): number {
  return state.camps.filter((c) => c.owner === PLAYER && c.city).length
}

/** Pourquoi la tribu ne peut pas bâtir de cité (sur ce village), ou null. */
export function cannotBuildCity(state: GameState, campId?: number): string | null {
  if (!state.inventions.ranks.ecriture) return `Il faut d'abord : ${INVENTION_RULES.ecriture.name}`
  const camp = citySite(state, campId)
  if (!camp)
    return campId === undefined ? 'Aucun village à changer en cité' : 'Aucun village choisi'
  // Une cité en route garde sa place : elle redevient cité à l'arrivée.
  const moving = state.camps.filter((c) => c.owner === PLAYER && c.convoy === 'city').length
  if (cityCount(state) + moving >= maxCities(state))
    return `Une cité pour ${CITY_RULES.peoplePerCity} habitants`
  if (larderOf(camp).food < CITY_RULES.foodCost)
    return `Il faut ${CITY_RULES.foodCost} rations dans la réserve du village`
  if ((state.tribe.materials.cuivre ?? 0) < CITY_RULES.copperCost)
    return `Il faut ${CITY_RULES.copperCost} cuivre`
  return null
}

/** Pourquoi on ne peut pas bâtir cet ouvrage dans ce village, ou null. */
export function cannotBuildWork(state: GameState, campId: number, work: WorkKind): string | null {
  const rules = WORK_RULES[work]
  if (!rules) return 'Ouvrage inconnu'
  const camp = state.camps.find((c) => c.id === campId && c.owner === PLAYER)
  if (!camp?.village) return 'Aucun village choisi'
  if (!state.inventions.ranks[rules.requires])
    return `Il faut d'abord : ${INVENTION_RULES[rules.requires].name}`
  if (camp.works?.includes(work)) return 'Déjà bâti'
  if (rules.cityOnly && !camp.city) return 'Il faut une cité'
  for (const [kind, need] of Object.entries(rules.cost) as [ResourceKind, number][])
    if ((state.tribe.materials[kind] ?? 0) < need)
      return `Il faut ${need} ${RESOURCE_RULES[kind].name.toLowerCase()}`
  return null
}

/** Nombre d'ouvrages de ce genre dans la tribu. */
export function workCount(state: GameState, work: WorkKind): number {
  return state.camps.filter((c) => c.owner === PLAYER && c.works?.includes(work)).length
}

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

/** Le village à changer en cité : celui demandé, ou le plus ancien qui ne l'est pas. */
function citySite(state: GameState, campId?: number): Camp | undefined {
  return state.camps.find(
    (c) => c.owner === PLAYER && c.village && !c.city && (campId === undefined || c.id === campId),
  )
}

/** Le campement à changer en village : celui demandé, ou le plus ancien qui ne l'est pas. */
function villageSite(state: GameState, campId?: number): Camp | undefined {
  const bands = state.camps.filter(
    (c) => c.owner === PLAYER && !c.village && (campId === undefined || c.id === campId),
  )
  return bands.find((c) => cannotSettle(state, c) === null) ?? bands[0]
}

/** Cellule déjà découverte par le joueur. */
function knownCell(state: GameState, x: number, y: number): boolean {
  return state.fog.cells[Math.floor(y) * state.world.width + Math.floor(x)] !== Visibility.Unknown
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

export function applyCommand(state: GameState, command: Command): CommandResult {
  if (state.outcome?.type === 'defeat') return { ok: false, reason: 'La tribu a disparu' }
  switch (command.type) {
    case 'setSpeed':
      if (!isSpeed(command.speed)) return { ok: false, reason: 'Vitesse inconnue' }
      state.clock.speed = command.speed
      state.skip = null
      return { ok: true }
    case 'setPaused':
      state.clock.paused = command.paused
      state.skip = null
      return { ok: true }
    case 'togglePause':
      state.clock.paused = !state.clock.paused
      state.skip = null
      return { ok: true }
    case 'skipAhead':
      if (state.dilemma || state.request || state.report)
        return { ok: false, reason: 'Une décision vous attend d’abord' }
      state.skip = state.clock.tick + SKIP_RULES.maxMonths
      state.clock.paused = false
      return { ok: true }
    case 'invent': {
      if (!INVENTION_KINDS.includes(command.invention))
        return { ok: false, reason: 'Invention inconnue' }
      // Une recherche en cours : la nouvelle se met en file derrière.
      if (state.inventions.current) {
        const reason = cannotQueue(state.inventions, command.invention)
        if (reason) return { ok: false, reason }
        queueInvention(state.inventions, command.invention)
        return { ok: true }
      }
      const reason = cannotStart(state.inventions, command.invention, state.tribe.materials)
      if (reason) return { ok: false, reason }
      startInvention(state.inventions, command.invention, state.tribe.materials)
      return { ok: true }
    }
    case 'inventPath': {
      if (!INVENTION_KINDS.includes(command.invention))
        return { ok: false, reason: 'Invention inconnue' }
      const replace = command.replace === true
      const { blocked } = planPath(
        state.inventions,
        command.invention,
        state.tribe.materials,
        replace,
      )
      if (blocked) return { ok: false, reason: blocked }
      followPath(state.inventions, command.invention, state.tribe.materials, replace)
      return { ok: true }
    }
    case 'choose':
      return choose(state, command.choice)
    case 'orient': {
      const reason = cannotOrient(state, command.orientation)
      if (reason) return { ok: false, reason }
      const rules = orientationRules(command.orientation)!
      state.orientations[rules.era] = rules.id
      emit(state, { type: 'oriented', orientation: rules.id })
      return { ok: true }
    }
    case 'setMaterialUse': {
      if (!MATERIAL_USES.includes(command.use)) return { ok: false, reason: 'Usage inconnu' }
      if (command.use !== state.usage.use)
        // La nouvelle dotation se paie au mois suivant : elle n'aide pas avant.
        state.usage = { ...state.usage, use: command.use, power: 0, bronze: 0 }
      return { ok: true }
    }
    case 'feast': {
      const reason = cannotFeast(state)
      if (reason) return { ok: false, reason }
      holdFeast(state)
      return { ok: true }
    }
    case 'closeReport':
      if (!state.report) return { ok: false, reason: 'Aucun bilan à fermer' }
      state.report = null
      return { ok: true }
    case 'unqueue': {
      const removed = unqueueInvention(state.inventions, command.invention)
      if (removed.length === 0) return { ok: false, reason: 'Cette invention n’est pas en file' }
      return { ok: true }
    }
    case 'moveCamp': {
      const band = bandOf(state, command.campId)
      if (!band) return { ok: false, reason: 'Aucune bande choisie' }
      const { x, y } = command
      if (!Number.isFinite(x) || !Number.isFinite(y) || !inBounds(state.world, x, y))
        return { ok: false, reason: 'Destination hors du monde' }
      if (!knownPassable(state.world, state.fog, x, y))
        return { ok: false, reason: 'Destination infranchissable' }
      if (!orderBand(state, band, x, y)) {
        stopMover(band as Mover)
        return { ok: false, reason: 'Aucun chemin connu vers cette destination' }
      }
      return { ok: true }
    }
    case 'huntMammoth': {
      const camp = state.camps.find((c) => c.id === command.campId && c.owner === PLAYER)
      syncMembers(state)
      const reason = cannotHuntMammoth(state, camp)
      if (reason || !camp) return { ok: false, reason: reason ?? 'Aucun campement choisi' }
      huntMammoth(state, camp)
      return { ok: true }
    }
    case 'splitBand': {
      const band = bandOf(state, command.campId)
      syncMembers(state)
      const reason = cannotSplit(state, band)
      if (reason || !band) return { ok: false, reason: reason ?? 'Aucune bande choisie' }
      const leaving = Math.floor(band.members! / 2)
      // Les partants emportent leur part des vivres.
      const larder = larderOf(band)
      const food = (larder.food * leaving) / band.members!
      larder.food -= food
      band.members! -= leaving
      const side = isPassable(state.world, band.x + 1, band.y) ? 1 : 0
      const young = newBand(state, band.x + side, band.y, leaving, food)
      young.roaming = band.roaming
      state.camps.push(young)
      nameCamp(state, young)
      // La nouvelle bande part d'elle-même vers d'autres terres, si elle en connaît : même
      // moins riches, elles valent mieux que celles qu'elle partage avec sa mère.
      const site = migrationSite(state, young, 0)
      if (site) orderBand(state, young, site.x, site.y)
      refreshBands(state)
      return { ok: true }
    }
    case 'setRoaming': {
      const band = bandOf(state, command.campId)
      if (!band) return { ok: false, reason: 'Aucune bande choisie' }
      if (band.convoy && command.roaming)
        return { ok: false, reason: 'Un village en route va où on l’envoie' }
      band.roaming = command.roaming
      return { ok: true }
    }
    case 'gift': {
      const people = state.peoples.find((p) => p.owner === command.people)
      const reason = cannotGift(state, people)
      if (reason || !people) return { ok: false, reason: reason ?? 'Peuple inconnu' }
      // Le campement le mieux pourvu fait le présent.
      larderOf(richestCamp(state)!).food -= RELATION_RULES.giftFood
      people.tribe.food += RELATION_RULES.giftFood
      people.lastDeal = state.clock.tick
      shiftRelation(people, RELATION_RULES.giftRelation * personalityOf(state, people).gift)
      return { ok: true }
    }
    case 'trade': {
      const people = state.peoples.find((p) => p.owner === command.people)
      const reason = cannotTrade(state, people)
      if (reason || !people) return { ok: false, reason: reason ?? 'Peuple inconnu' }
      state.tribe.materials.silex = (state.tribe.materials.silex ?? 0) - RELATION_RULES.tradeSilex
      const food = tradeFood(state, people)
      people.tribe.food -= food
      larderOf(roomiestCamp(state)!).food += food
      people.lastDeal = state.clock.tick
      shiftRelation(people, RELATION_RULES.tradeRelation)
      return { ok: true }
    }
    case 'buy': {
      const people = state.peoples.find((p) => p.owner === command.people)
      const reason = cannotBuy(state, people, command.kind)
      if (reason || !people) return { ok: false, reason: reason ?? 'Peuple inconnu' }
      larderOf(richestCamp(state)!).food -= buyPrice(state)
      people.tribe.food += buyPrice(state)
      const { materials } = state.tribe
      addMaterial(materials, command.kind, RELATION_RULES.buyAmount)
      people.lastDeal = state.clock.tick
      shiftRelation(people, RELATION_RULES.tradeRelation)
      return { ok: true }
    }
    case 'payRaid': {
      const party = state.raids.find((r) => r.id === command.raidId)
      const kind = command.with ?? 'vivres'
      const reason = cannotPayRaid(state, party, kind)
      const people = party && state.peoples.find((p) => p.owner === party.owner)
      if (reason || !party || !people)
        return { ok: false, reason: reason ?? 'Aucun pillard à payer' }
      const amount = tributeFor(party.size, kind)
      if (kind === 'vivres') {
        larderOf(richestCamp(state)!).food -= amount
        people.tribe.food += amount
      } else {
        state.tribe.materials[kind] = (state.tribe.materials[kind] ?? 0) - amount
        people.tribe.materials[kind] = (people.tribe.materials[kind] ?? 0) + amount
      }
      people.lastRaid = state.clock.tick
      shiftRelation(people, RAID_RULES.tributeRelation)
      dropRaid(state, party)
      emit(state, { type: 'raidPaid', name: people.name, amount, with: kind }, party)
      return { ok: true }
    }
    case 'buildVillage': {
      const reason = cannotBuildVillage(state, command.campId)
      if (reason) return { ok: false, reason }
      const site = villageSite(state, command.campId)!
      // Un village en route a déjà payé sa réinstallation.
      if (!site.convoy) larderOf(site).food -= VILLAGE_RULES.foodCost
      else emit(state, { type: 'relocated', campId: site.id, city: site.convoy === 'city' }, site)
      settle(state, site)
      return { ok: true }
    }
    case 'raiseColonists': {
      const village = state.camps.find((c) => c.id === command.campId)
      syncMembers(state)
      const reason = cannotRaiseColonists(state, village)
      if (reason || !village) return { ok: false, reason: reason ?? 'Aucun village choisi' }
      // L'équipement se compte avant le départ : les colons ne sont pas encore un foyer.
      larderOf(village).food -= VILLAGE_RULES.colonistFood + playerColonistDemand(state).outfit
      village.members! -= VILLAGE_RULES.colonists
      village.share = village.members
      // Les colons partent d'à côté du village ; le joueur les mène où fonder.
      const side = isPassable(state.world, village.x + 1, village.y) ? 1 : 0
      const colonists = newBand(
        state,
        village.x + side,
        village.y,
        VILLAGE_RULES.colonists,
        VILLAGE_RULES.colonistFood,
      )
      colonists.roaming = false
      colonists.share = VILLAGE_RULES.colonists
      state.camps.push(colonists)
      nameCamp(state, colonists)
      refreshBands(state)
      return { ok: true }
    }
    case 'relocateVillage': {
      const village = state.camps.find((c) => c.id === command.campId)
      const to = { x: command.x, y: command.y }
      const reason = cannotRelocate(state, village, to)
      if (reason || !village) return { ok: false, reason: reason ?? 'Aucun village choisi' }
      // Le chemin d'abord : rien n'est payé si aucun chemin connu n'y mène.
      if (!orderBand(state, village, to.x, to.y)) {
        stopMover(village as Mover)
        return { ok: false, reason: 'Aucun chemin connu vers ce site' }
      }
      const cost = relocationCost(village)
      larderOf(village).food -= cost.food
      if (cost.copper > 0)
        state.tribe.materials.cuivre = (state.tribe.materials.cuivre ?? 0) - cost.copper
      abandonLands(state, village)
      village.convoy = village.city ? 'city' : 'village'
      village.village = false
      village.city = false
      delete village.works
      village.roaming = false
      refreshBands(state)
      return { ok: true }
    }
    case 'buildCity': {
      const reason = cannotBuildCity(state, command.campId)
      if (reason) return { ok: false, reason }
      const site = citySite(state, command.campId)!
      larderOf(site).food -= CITY_RULES.foodCost
      state.tribe.materials.cuivre = (state.tribe.materials.cuivre ?? 0) - CITY_RULES.copperCost
      site.city = true
      return { ok: true }
    }
    case 'buildWork': {
      const reason = cannotBuildWork(state, command.campId, command.work)
      if (reason) return { ok: false, reason }
      const site = state.camps.find((c) => c.id === command.campId)!
      const { materials } = state.tribe
      for (const [kind, need] of Object.entries(WORK_RULES[command.work].cost))
        materials[kind as ResourceKind] = (materials[kind as ResourceKind] ?? 0) - need
      site.works = [...(site.works ?? []), command.work]
      return { ok: true }
    }
    default: {
      const unknown: never = command
      return { ok: false, reason: `Commande inconnue : ${JSON.stringify(unknown)}` }
    }
  }
}

/**
 * Joue un pas (une semaine) : les bandes et les bêtes bougent, le brouillard suit.
 * Au dernier pas du mois, l'économie tourne : chasse, territoire, récolte, voisins, inventions.
 */
export function advance(state: GameState): void {
  if (state.outcome?.type === 'defeat') return
  if (state.skip === null) return playStep(state)
  const lastNews = state.journal.at(-1)?.id ?? 0
  const marching = orderedBands(state)
  playStep(state)
  const stop = skipStopOf(state, lastNews, marching)
  if (!stop) return
  state.skip = null
  state.skipStop = stop
  state.clock.paused = true
}

/** Les bandes que le joueur a envoyées quelque part (pas celles qui migrent seules). */
function orderedBands(state: GameState): Camp[] {
  return bandsOf(state).filter((band) => band.target && !band.roaming)
}

const QUIET_NEWS: ReadonlySet<GameEvent['type']> = new Set(SKIP_RULES.quiet)

/** Ce pas doit-il arrêter le saut ? */
function skipStopOf(state: GameState, lastNews: number, marching: Camp[]): SkipStop | null {
  for (let i = state.journal.length - 1; i >= 0 && state.journal[i]!.id > lastNews; i--)
    if (!QUIET_NEWS.has(state.journal[i]!.event.type)) return 'nouvelle'
  if (marching.some((band) => !band.target && state.camps.includes(band))) return 'arrivee'
  if (state.skip !== null && state.clock.tick >= state.skip) return 'limite'
  return null
}

function playStep(state: GameState): void {
  const pace = 1 + inventionMean(state.inventions, 'portage') / 100 + perk(state, 'speed')
  if (marchBands(state, pace)) refreshBands(state)
  marchPeoples(state)
  marchRaids(state)
  // Un assaut a pu emporter la tribu : le temps s'arrête là.
  if ((state.outcome as Outcome | null)?.type === 'defeat') return
  for (const herd of state.herds) wander(herd, state.world, state.faunaRng, pastureOf(state, herd))
  state.clock.step++
  if (state.clock.step >= STEPS_PER_MONTH) {
    state.clock.step = 0
    month(state)
  } else see(state)
}

/** Joue un mois entier (jusqu'au prochain changement de mois). */
export function step(state: GameState): void {
  for (let i = 0; i < STEPS_PER_MONTH; i++) {
    advance(state)
    if (state.clock.step === 0) return
  }
}

/** Les bandes en route avancent ; rend true si l'une a bougé (sa zone doit suivre). */
function marchBands(state: GameState, pace: number): boolean {
  const roads = 1 + inventionMean(state.inventions, 'routes') / 100
  const cross = riverCrossCost(state)
  let moved = false
  const arrived: Camp[] = []
  for (const band of bandsOf(state)) {
    if (!band.target) continue
    const mover = band as Mover
    // Sur ses propres terres, les routes (si on les a) font marcher plus vite.
    const home = state.territory.owner[cellOf(state, band.x, band.y)] === PLAYER
    const speed = BAND_RULES.speed * (home ? pace * roads : pace)
    if (!moveAlong(mover, state.world, speed, cross)) replanBand(state, band)
    else if (band.convoy && !band.target) arrived.push(band)
    state.inventions.walked++
    moved = true
    noteRiver(state, band)
  }
  // Un village en route arrivé à son site s'y réinstalle seul, si le site est encore libre ;
  // sinon il attend qu'on le mène ailleurs (ou qu'on l'installe là où il est).
  for (const convoy of arrived) {
    if (cannotSettle(state, convoy)) continue
    if (moved) refreshBands(state)
    emit(state, { type: 'relocated', campId: convoy.id, city: convoy.convoy === 'city' }, convoy)
    settle(state, convoy)
  }
  return moved
}

/** Parties dont le premier fleuve est déjà connu : de quoi ne pas relire le journal à chaque pas. */
const crossed = new WeakSet<GameState>()

/** Le premier passage d'un fleuve reste dans la chronique (les jalons ne s'effacent pas). */
function noteRiver(state: GameState, band: Camp): void {
  if (!state.world.river[cellOf(state, band.x, band.y)]) return
  if (crossed.has(state)) return
  crossed.add(state)
  // Une partie reprise a pu déjà le raconter : on ne relit le journal qu'une fois.
  if (state.journal.some((e) => e.event.type === 'riverCrossed')) return
  emit(state, { type: 'riverCrossed', campId: band.id }, band)
}

/** L'ère dont la voie reste à choisir : l'ère où l'on est, hors la première. */
export function pendingOrientation(state: GameState): EraRules | null {
  const era = currentEra(state.inventions.entered)
  return era.id !== FIRST_ERA.id && !state.orientations[era.id] ? era : null
}

/** Les voies que propose une ère. */
export function orientationsOf(era: EraId): OrientationRules[] {
  return ORIENTATIONS.filter((o) => o.era === era)
}

export function cannotOrient(state: GameState, id: OrientationId): string | null {
  const rules = orientationRules(id)
  if (!rules) return 'Voie inconnue'
  if (pendingOrientation(state)?.id !== rules.era) return 'Aucune voie à choisir pour cette ère'
  return null
}

/** Somme d'un effet sur les voies choisies. */
export function orientationBonus(state: GameState, effect: OrientationEffect): number {
  let sum = 0
  for (const id of Object.values(state.orientations))
    sum += orientationRules(id)?.effects[effect] ?? 0
  return sum
}

/**
 * Les bandes des peuples voisins en route avancent, sans savoirs pour les presser. Leurs
 * zones suivent une fois par mois (roamPeople) : elles vivent sous le brouillard, et les
 * recalculer à chaque pas doublait le coût d'un tick.
 */
function marchPeoples(state: GameState): void {
  for (const band of state.camps) {
    if (band.owner === PLAYER || band.village || !band.target) continue
    if (!moveAlong(band as Mover, state.world, BAND_RULES.speed, RIVER_RULES.crossCost))
      stopMover(band as Mover)
  }
}

/**
 * Recalcule le chemin d'une bande sur la carte connue. Elle s'arrête si plus aucun chemin
 * connu n'y mène, ou si le détour dépasse sa patience (elle n'erre pas tout un continent).
 */
function replanBand(state: GameState, band: Camp): void {
  const route =
    band.target &&
    findPath(
      state.world,
      state.fog,
      band,
      band.target,
      Math.max(0, band.patience ?? 0),
      riverCrossCost(state),
    )
  if (!route) {
    emit(state, { type: 'bandGaveUp', campId: band.id }, band)
    stopMover(band as Mover)
    return
  }
  band.path = route.points
  band.plannedFog = state.fog.version
}

/**
 * Les bandes qui migrent seules partent quand leurs terres s'épuisent ou ne les nourrissent
 * pas, vers de meilleures ; une bande collée à une autre part vers n'importe quelles terres libres.
 * Si elle ne connaît rien de mieux, elle part vers l'inconnu le plus proche, pour le découvrir.
 */
function roam(state: GameState): void {
  for (const band of bandsOf(state)) {
    if (!band.roaming || band.target) continue
    const why = restless(state, band)
    if (!why) continue
    const site =
      migrationSite(state, band, why === 'serrées' ? 0 : undefined) ??
      frontierTarget(state.world, state.fog, band)
    if (site) orderBand(state, band, site.x, site.y)
  }
}

function month(state: GameState): void {
  state.clock.tick++
  refreshYear(state)
  turnClimate(state)
  // Chaque campement vit de ses gens : ils doivent compter toute la population.
  syncMembers(state)
  // Le joueur et les peuples poussent chacun avec leur aléa : tant qu'ils ne se touchent pas,
  // la présence des voisins ne change rien au territoire du joueur. Seuls les villages du
  // joueur étendent ses terres : une bande n'a que sa zone, qui la suit.
  const seats = seatsOf(state)
  const mine = seats.filter((s, i) => s.owner === PLAYER && state.camps[i]!.village)
  const theirs = seats.filter((s, i) => s.owner !== PLAYER && state.camps[i]!.village)
  // Les villages ne poussent pas depuis les zones des bandes, qui les suivent.
  const zones = new Set(state.bandCells)
  for (const people of state.peoples) for (const i of people.zone ?? []) zones.add(i)
  growTerritory(state.territory, state.world, mine, state.rng, CAMP_RULES.growthPerTick, zones)
  growTerritory(
    state.territory,
    state.world,
    theirs,
    state.peopleRng,
    CAMP_RULES.growthPerTick,
    zones,
  )
  // Les outils et les armes s'usent avant la récolte, qu'ils aident.
  wearOut(
    state.usage,
    state.tribe.materials,
    state.tribe.population,
    state.inventions.ranks.bronze !== undefined,
  )
  harvest(state)
  tendHerds(state)
  // L'heure venue, les bandes d'un peuple s'installent : elles deviennent des villages, sur place.
  for (const people of state.peoples)
    if (state.clock.tick >= (people.settlesAt ?? 0)) settlePeople(state, people)
  const forages = peopleForages(state)
  for (const people of state.peoples) livePeople(state, people, forages[people.owner] ?? 0)
  diplomacy(state)
  fortune(state)
  syncMembers(state)
  roam(state)
  // Ce que la tribu a fait ce mois-ci nourrit ses pratiques, qui font avancer ses savoirs.
  tickPractice(state.inventions, practiceMeasures(state))
  state.inventions.walked = 0
  // La pratique (ou, à défaut, la rumeur) révèle les savoirs encore secrets.
  for (const { kind, way } of tickDiscoveries(state.inventions))
    emit(state, { type: 'discovered', invention: kind, way })
  advanceByPractice(state.inventions)
  const invented = tickInventions(
    state.inventions,
    state.tribe.population,
    state.rng,
    inventionBoost(state),
    (kind) => inventionDice(state, kind).dice,
  )
  if (invented) {
    const best = state.inventions.ranks[invented.kind]
    emit(state, {
      type: 'invented',
      invention: invented.kind,
      rank: invented.rank,
      ...(best && best !== invented.rank ? { kept: best } : {}),
    })
    const rules = INVENTION_RULES[invented.kind]
    // Premier savoir clé d'une ère : la tribu y entre.
    if (rules.key && state.inventions.attempts[invented.kind] === 1) {
      state.inventions.entered[rules.era] ??= state.clock.tick
      emit(state, { type: 'eraReached', era: rules.era })
    }
    if (['irrigation', 'araire', 'fer'].includes(invented.kind)) refreshFertility(state)
    if (state.inventions.attempts[invented.kind] === 1) chart(state, invented.kind)
  }
  // La suite de la file prend le relais, dès ce mois-ci (ou attend ses matériaux).
  startQueued(state.inventions, state.tribe.materials)
  see(state)
  meetPeoples(state)
  lookForSigns(state)
  reward(state)
  countWinter(state)
  takeChallenges(state)
  judge(state)
}

/**
 * Certains savoirs dévoilent la carte : la voile rapporte le dessin de toutes les côtes,
 * l'astronomie situe les merveilles.
 */
function chart(state: GameState, kind: InventionKind): void {
  const { width, height } = state.world
  const cells: number[] = []
  if (kind === 'voile') {
    for (let i = 0; i < state.shore.length; i++) {
      if (!state.shore[i]) continue
      const x = i % width
      const y = Math.floor(i / width)
      // La côte et la mer qui la borde.
      for (const [dx, dy] of CHART_AROUND)
        if (x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height)
          cells.push((y + dy) * width + x + dx)
    }
  } else if (kind === 'astronomie') {
    for (const w of state.wonders)
      for (let y = Math.max(0, w.y - 4); y <= Math.min(height - 1, w.y + 4); y++)
        for (let x = Math.max(0, w.x - 4); x <= Math.min(width - 1, w.x + 4); x++)
          if (Math.hypot(x - w.x, y - w.y) <= 4) cells.push(y * width + x)
  }
  revealCells(state.fog, cells)
}

/** Une cellule et ses quatre voisines. */
const CHART_AROUND = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

/** Met le brouillard à jour ; le terrain découvert peut couper un chemin prévu. */
function see(state: GameState): void {
  updateFog(state.fog, viewersOf(state))
  for (const band of bandsOf(state)) {
    if (!band.target || band.plannedFog === state.fog.version) continue
    band.plannedFog = state.fog.version
    if (pathBlocked(state.world, state.fog, band, band.path ?? [])) replanBand(state, band)
  }
}

/** L'hôte appelle ceci après avoir transmis les zones modifiées. */
export function clearDirty(state: GameState): void {
  state.fog.dirty = null
  state.territory.dirty = null
  state.abundanceDirty = null
  state.events = []
  state.fresh = []
  state.skipStop = null
}

export function startYear(): number {
  return FIRST_ERA.startYear
}

/** Ce qui voit pour la tribu : ses campements seuls, bandes et villages. */
function viewersOf(state: GameState) {
  const sight = bandSight(state.inventions)
  const allies = new Set(state.peoples.filter((p) => p.ally).map((p) => p.owner))
  return state.camps
    .filter((c) => c.owner === PLAYER || allies.has(c.owner))
    .map((c) => ({ x: c.x, y: c.y, sight: c.owner === PLAYER ? sight : ALLY_RULES.sight }))
}

function seatsOf(state: GameState): Seat[] {
  return state.camps.map(seatOf)
}

function seatOf(camp: Camp): Seat {
  const reach =
    CAMP_RULES.reach +
    (camp.village ? VILLAGE_RULES.reachBonus : 0) +
    (camp.city ? CITY_RULES.reachBonus : 0)
  return { owner: camp.owner, x: camp.x, y: camp.y, reach }
}

/**
 * Un mois de récolte, campement par campement : chacun chasse et cueille sur les terres du
 * joueur les plus proches de lui, répartit seul ses gens entre les deux, et vit de sa propre
 * réserve. Il ne rapporte que ce qu'il faut pour la remplir : réserve pleine, ses chasseurs
 * se reposent et la cueillette ne remplace que les repas.
 */
function harvest(state: GameState): void {
  const { owner, width, height } = state.territory
  const { tribe } = state
  const camps = state.camps.filter((c) => c.owner === PLAYER)
  if (camps.length === 0) return
  // Les vivres d'un gisement vont au campement le plus proche ; les matériaux, à la tribu.
  const depositFood = camps.map(() => 0)
  for (const d of state.deposits) {
    if (!heldBy(owner, width, height, d, PLAYER) || !resourceKnown(state, d.kind)) continue
    const amount = depositYield(d) * (1 + depositBonus(state, d.kind))
    if (RESOURCE_RULES[d.kind].category === 'food')
      depositFood[nearestCamp(camps, d.x + 0.5, d.y + 0.5)]! += amount
    else if (tribe.population > 0) addMaterial(tribe.materials, d.kind, amount)
  }
  const month = state.clock.tick % 12
  const amplitude = climateOf(state)
  if (seasonStarting(month) === 'hiver')
    emit(state, { type: 'winter', yieldFactor: seasonalYield(month, amplitude) })
  if (month === 0) {
    const year = tribeYear(state)
    if (Math.abs(year - 1) >= YEAR_RULES.noticeAt) emit(state, { type: 'year', yieldFactor: year })
  }
  // Les terres cueillies sont celles du joueur, épuisées ou non : une bande qui reste
  // sur place voit sa cueillette fondre, et doit migrer. Chaque cellule nourrit le
  // campement le plus proche.
  const cells = playerCells(state.territory)
  const cellsOf: number[][] = camps.map(() => [])
  const nearest = nearestCampByCell(camps, width)
  for (const i of cells) cellsOf[nearest(i)]!.push(i)
  const fields = fieldsOf(state, month)
  const basket = inventionStat(state.inventions, 'panier')
  const inv = state.inventions
  // Panier (tiré chaque mois, pour toute la tribu) et outils de bronze s'ajoutent.
  const gather =
    (basket ? Math.max(0, rollStat(basket, state.rng)) / 100 : 0) +
    inventionMean(inv, 'bronze') / 100 +
    inventionMean(inv, 'fer') / 100 +
    perk(state, 'gather') +
    orientationBonus(state, 'harvest') +
    toolsBonus(state.usage)
  const growth = growthBonus(state)
  const famineShield = Math.min(
    0.9,
    -(inventionMean(inv, 'peaux') + inventionMean(inv, 'lois')) / 100 + perk(state, 'shield'),
  )
  const climate = climateFactor(state)
  // Les campements proches partagent leurs vivres avant le repas.
  poolLarders(state)
  // Changent ce mois : les cellules cueillies et toutes celles qui repoussent.
  for (const rect of [cellsRect(cells, width), cellsRect(state.depleted, width)])
    if (rect) state.abundanceDirty = unionRect(state.abundanceDirty, rect)
  camps.forEach((camp, k) => {
    const larder = larderOf(camp)
    // Une bande cueille ce qui reste de ses terres ; un village en tire sa part durable.
    const forage =
      (camp.village
        ? villageForage(state, cellsOf[k]!)
        : forageOf(cellsOf[k]!, state.territory.weights, state.abundance)) * BAND_RULES.yieldPerCell
    // Les gisements sont des vivres sûrs ; la cueillette suit la saison et l'année.
    const year = playerYearAt(state, camp.x, camp.y)
    const available =
      (forage * year * climate + depositFood[k]! + seaFoodOf(state, cellsOf[k]!)) *
      seasonalYield(month, campClimate(state, camp))
    const bonus = {
      gather,
      storageMonths: storageBonus(state, camp),
      growth,
      famineShield,
      crowding: campCrowding(state, camp),
      efficiency: campEfficiency(camp),
    }
    // Les moissons rentrent avant le repas du mois ; la réserve les borne comme le reste.
    const crops =
      (camp.members ?? 0) > 0
        ? (fields.get(camp) ?? 0) *
          year *
          climate *
          (1 + toolsBonus(state.usage) + orientationBonus(state, 'harvest'))
        : 0
    larder.food += crops
    larder.lastCrops = crops
    // Le troupeau du village donne sa viande sans chasse.
    const reared = (camp.members ?? 0) > 0 ? rearedMeat(state, camp) : 0
    larder.food += reared
    larder.lastMeat = reared
    // La chasse d'abord : la viande remplit la réserve, la cueillette fait le reste.
    const hunters = hunt(state, camp, available, bonus)
    const group: Group = { ...larder, population: camp.members ?? 0 }
    if (tickTribe(group, available, bonus, hunters, larder.lastMeat + crops) === 'famineStarts')
      emit(state, { type: 'famine', campId: camp.id, several: camps.length > 1 }, camp)
    // Part de ce qu'offraient ses terres qui a été cueillie : c'est elle qui les épuise.
    // Les terres d'un village ne s'usent pas : elles repoussent, comme les autres.
    const gathered = group.lastProduction / (1 + bonus.gather)
    if (!camp.village)
      exploit(
        cellsOf[k]!,
        state.abundance,
        state.depleted,
        available > 0 ? gathered / available : 0,
        0,
      )
    // La réserve se gâte, surtout l'été ; la conservation (fumage) en sauve une part.
    const spoiled = group.food * spoilage(month, TRIBE_RULES.storageMonths, bonus.storageMonths)
    group.food -= spoiled
    group.lastSpoiled = spoiled
    const { population, ...rest } = group
    Object.assign(larder, rest)
    camp.members = population
    camp.share = population
  })
  // Toutes les terres entamées repoussent, au rythme de la saison.
  exploit([], state.abundance, state.depleted, 0, seasonalYield(month, amplitude))
  tribe.population = camps.reduce((sum, c) => sum + (c.members ?? 0), 0)
}

/**
 * Pour chaque peuple sédentaire (indice = propriétaire), ce que ses villages tirent
 * durablement de leurs terres, comme villageForage, d'après les sommes que tient le territoire.
 */
function peopleForages(state: GameState): number[] {
  const out: number[] = []
  const { ownerWeight, ownerWater } = state.territory
  for (const p of state.peoples) {
    if (p.tribe.population <= 0 || bandsOwnedBy(state, p.owner).length > 0) continue
    const water = ownerWater[p.owner] ?? 0
    const land = (ownerWeight[p.owner] ?? 0) - water
    out[p.owner] = land * VILLAGE_RULES.landYield + water * VILLAGE_RULES.waterYield
  }
  return out
}

/**
 * Ce qu'un village tire durablement de ses terres, avant le rendement par cellule : une part
 * de leur nourriture intacte, plus grande pour celle qui vient de l'eau.
 */
function villageForage(state: GameState, cells: readonly number[]): number {
  const weights = state.territory.weights
  if (!weights) return 0
  let sum = 0
  for (const i of cells) {
    const water = state.waterFood[i]!
    sum += (weights[i]! - water) * VILLAGE_RULES.landYield + water * VILLAGE_RULES.waterYield
  }
  return sum
}

/** Tire l'année en cours quand le calendrier change d'année (au premier mois, au chargement). */
export function refreshYear(state: GameState): void {
  const index = Math.floor(state.clock.tick / 12)
  if (state.year.index !== index) state.year = drawYear(state.world, index)
}

/** Multiplicateur de cueillette de l'année en ce point (1 : année normale). Lecture seule. */
export function yearAt(state: GameState, x: number, y: number): number {
  return yearFactor(state.year, state.exposure, state.world, x, y)
}

/**
 * Multiplicateur de l'année pour le joueur : le calendrier amortit les mauvaises années
 * (il ne change rien aux bonnes).
 */
export function playerYearAt(state: GameState, x: number, y: number): number {
  const year = yearAt(state, x, y)
  if (year >= 1) return year
  const shield = Math.min(
    1,
    -(
      inventionMean(state.inventions, 'calendrier') + inventionMean(state.inventions, 'astronomie')
    ) / 100,
  )
  return 1 - (1 - year) * (1 - shield)
}

/** Année de la tribu : moyenne des multiplicateurs de ses campements (1 sans campement). */
export function tribeYear(state: GameState): number {
  const camps = state.camps.filter((c) => c.owner === PLAYER)
  if (camps.length === 0) return 1
  return camps.reduce((sum, c) => sum + playerYearAt(state, c.x, c.y), 0) / camps.length
}

/** Coût en plus d'un fleuve pour les bandes : le gué, ou presque rien en pirogue. */
export function riverCrossCost(state: GameState): number {
  return state.inventions.ranks.pirogue
    ? INVENTION_EFFECTS.pirogue.riverCrossCost
    : RIVER_RULES.crossCost
}

/**
 * Pêche côtière du mois sur ces cellules : avec la pirogue, chaque terre tenue au bord de la
 * mer nourrit, selon le rang de la pirogue. 0 sans elle.
 */
export function seaFoodOf(state: GameState, cells: readonly number[]): number {
  const boat = inventionStat(state.inventions, 'pirogue')
  if (!boat) return 0
  let shore = 0
  for (const i of cells) shore += state.shore[i]!
  const sail = inventionMean(state.inventions, 'voile')
  return shore * INVENTION_EFFECTS.pirogue.seaFoodPerShoreCell * (1 + (boat.mean + sail) / 100)
}

/** Fertilité des champs selon l'irrigation : à recalculer quand elle est faite ou améliorée. */
export function refreshFertility(state: GameState): void {
  state.fertility = fertilityOf(
    state.world,
    RICHNESS_RULES,
    inventionMean(state.inventions, 'irrigation'),
    state.inventions.ranks.araire !== undefined,
    state.inventions.ranks.fer !== undefined,
  )
}

/** Indice, dans `camps`, du campement le plus proche de ce point. */
function nearestCamp(camps: readonly Camp[], x: number, y: number): number {
  // Appelée pour chaque terre chaque mois : une simple boucle, sans fermeture.
  let best = 0
  let bestDistance = Infinity
  for (let k = 0; k < camps.length; k++) {
    const c = camps[k]!
    const dx = c.x - x
    const dy = c.y - y
    const d = dx * dx + dy * dy
    if (d < bestDistance) {
      best = k
      bestDistance = d
    }
  }
  return best
}

/**
 * Comme `nearestCamp`, pour des milliers de cellules : par bloc, on ne compare que les camps
 * qui peuvent être les plus proches d'une de ses cellules (inégalité triangulaire).
 */
function nearestCampByCell(camps: readonly Camp[], width: number): (cell: number) => number {
  const size = 8
  const reach = size * Math.SQRT2
  const blocks = new Map<number, number[]>()
  return (cell) => {
    const x = cell % width
    const y = (cell - x) / width
    const bx = Math.floor(x / size)
    const by = Math.floor(y / size)
    const key = by * width + bx
    let near = blocks.get(key)
    if (!near) {
      const cx = (bx + 0.5) * size
      const cy = (by + 0.5) * size
      const d = camps.map((c) => Math.hypot(c.x - cx, c.y - cy))
      const limit = Math.min(...d) + reach
      // Dans l'ordre des camps : à égale distance, le premier l'emporte, comme `nearestCamp`.
      near = d.flatMap((v, k) => (v <= limit ? [k] : []))
      blocks.set(key, near)
    }
    let best = 0
    let bestDistance = Infinity
    for (const k of near) {
      const c = camps[k]!
      const dx = c.x - (x + 0.5)
      const dy = c.y - (y + 0.5)
      const d = dx * dx + dy * dy
      if (d < bestDistance) {
        best = k
        bestDistance = d
      }
    }
    return best
  }
}

/** Amplitude des saisons au campement : les terres froides ont des hivers plus durs. */
function campClimate(state: GameState, camp: Camp): number {
  return swung(state, climateAmplitude(state.world.temperature[cellOf(state, camp.x, camp.y)]!))
}

/** Année historique de la partie. */
export function yearOfHistory(state: GameState, tick: number = state.clock.tick): number {
  return historicalYear(tick, state.inventions.entered)
}

/** Phase du climat de la partie, ou null si elle n'a pas d'actes. */
export function climatePhaseOf(state: GameState): ClimatePhase | null {
  return state.options.climateActs === false ? null : climatePhase(yearOfHistory(state))
}

/** Ce que le climat du moment fait à la cueillette et aux moissons (1 : rien). */
export function climateFactor(state: GameState): number {
  if (state.options.climateActs === false) return 1
  return climateYield(yearOfHistory(state), climateStrength(state.world.seed))
}

function swung(state: GameState, amplitude: number): number {
  if (state.options.climateActs === false) return amplitude
  return climateSwing(amplitude, yearOfHistory(state), climateStrength(state.world.seed))
}

/** Somme d'un effet des propriétés des savoirs rares. */
export function perk(state: GameState, effect: PropertyEffect): number {
  return propertyBonus(state.world.seed, state.inventions.ranks, effect)
}

/** Natalité en plus (0,2 = +20 %) : le feu, la merveille qui en donne et les propriétés. */
function growthBonus(state: GameState): number {
  return (
    inventionMean(state.inventions, 'feu') / 100 +
    wonderEffect(state, 'growth') +
    perk(state, 'growth') +
    orientationBonus(state, 'growth')
  )
}

/** Ce qui permet, ou empêche, les prochaines naissances d'un campement. */
export interface BirthOutlook {
  /** Famine en cours, réserve sous le seuil de confort, ou réserve qui a fondu ; sinon null. */
  blocked: 'famine' | 'reserve' | 'fond' | null
  /** Mois de repas en réserve. */
  reserveMonths: number
  /** Mois avant la prochaine naissance à ce rythme, ou null si rien ne l'annonce. */
  nextIn: number | null
}

/** Les mêmes règles que le mois de la tribu (voir tickTribe), lues sans rien changer. */
export function birthOutlook(state: GameState, camp: Camp): BirthOutlook {
  const larder = larderOf(camp)
  const members = camp.members ?? 0
  const eaten = members * TRIBE_RULES.rationPerPerson
  const reserveMonths = eaten > 0 ? larder.food / eaten : 0
  const net = larder.lastProduction + larder.lastMeat + larder.lastCrops - larder.lastConsumption
  const blocked =
    larder.starvingMonths > 0
      ? 'famine'
      : reserveMonths < TRIBE_RULES.comfortMonths
        ? 'reserve'
        : net < -1e-9
          ? 'fond'
          : null
  const rate =
    members *
    TRIBE_RULES.growthPerMonth *
    (1 + growthBonus(state)) *
    campCrowding(state, camp) *
    growthFactor(larder.food, eaten)
  const nextIn =
    blocked === null && rate > 0 ? Math.max(1, Math.ceil((1 - larder.growth) / rate)) : null
  return { blocked, reserveMonths, nextIn }
}

/** Ce qui pèse ce mois-ci sur la cueillette d'un campement (1 : sans effet). */
export interface ForageFactors {
  season: number
  year: number
  /** Grand froid ou réchauffement. */
  climate: number
  /** Abondance des terres autour d'une bande ; 1 pour un village, qui n'use pas les siennes. */
  land: number
  /** Efficacité selon la taille de la bande. */
  crowd: number
  /** Paniers et outils de bronze (en moyenne, le panier étant tiré chaque mois). */
  tools: number
}

export function forageFactors(state: GameState, camp: Camp): ForageFactors {
  const { month } = dateOfTick(state.clock.tick, startYear())
  return {
    season: seasonalYield(month, campClimate(state, camp)),
    year: playerYearAt(state, camp.x, camp.y),
    climate: climateFactor(state),
    land: camp.village ? 1 : bandAbundance(state, camp),
    crowd: campEfficiency(camp),
    tools:
      1 +
      Math.max(0, inventionMean(state.inventions, 'panier')) / 100 +
      inventionMean(state.inventions, 'bronze') / 100 +
      perk(state, 'gather') +
      orientationBonus(state, 'harvest'),
  }
}

/**
 * Amplitude des saisons pour la tribu : climat moyen de ses campements.
 * Une tribu des terres froides a des hivers plus durs qu'une tribu des tropiques.
 */
export function climateOf(state: GameState): number {
  const camps = state.camps.filter((c) => c.owner === PLAYER)
  if (camps.length === 0) return swung(state, climateAmplitude(0.5))
  let sum = 0
  for (const c of camps) {
    const i = Math.floor(c.y) * state.world.width + Math.floor(c.x)
    sum += state.world.temperature[i]!
  }
  return swung(state, climateAmplitude(sum / camps.length))
}

/** Pourquoi le joueur ne peut pas faire de présent à ce peuple, ou null. */
export function cannotGift(state: GameState, people: People | undefined): string | null {
  if (!people || !people.met || people.tribe.population <= 0) return 'Peuple inconnu'
  if (dealTooSoon(state, people)) return 'Un seul présent ou échange par mois'
  const donor = richestCamp(state)
  if (!donor || larderOf(donor).food < RELATION_RULES.giftFood)
    return `Il faut ${RELATION_RULES.giftFood} rations dans la réserve d’un campement`
  return null
}

/** Pourquoi le joueur ne peut pas échanger avec ce peuple, ou null. */
export function cannotTrade(state: GameState, people: People | undefined): string | null {
  if (!people || !people.met || people.tribe.population <= 0) return 'Peuple inconnu'
  if (people.relation < RELATION_RULES.tradeMinRelation + personalityOf(state, people).tradeMin)
    return 'Ils ne vous font pas assez confiance'
  if (dealTooSoon(state, people)) return 'Un seul présent ou échange par mois'
  if ((state.tribe.materials.silex ?? 0) < RELATION_RULES.tradeSilex)
    return `Il faut ${RELATION_RULES.tradeSilex} silex`
  const food = tradeFood(state, people)
  const keep =
    people.tribe.population * TRIBE_RULES.rationPerPerson * RELATION_RULES.tradeReserveMonths
  if (people.tribe.food - food < keep) return 'Leurs réserves sont trop maigres'
  // Sans place pour leurs vivres, l'échange payerait du silex pour rien.
  const room = roomiestCamp(state)
  if (!room || campCapacity(state, room) - larderOf(room).food < food)
    return 'Vos réserves sont pleines'
  return null
}

/** Ce que vaut la monnaie dans un échange : 1, plus sa statistique (+20 % à +80 %). */
export function tradeRate(state: GameState): number {
  return 1 + inventionMean(state.inventions, 'monnaie') / 100 + orientationBonus(state, 'trade')
}

/** Rations reçues pour un échange de silex : plus avec la monnaie. */
export function tradeFood(state: GameState, people?: People): number {
  const temper = people ? personalityOf(state, people).trade : 1
  return Math.round(RELATION_RULES.tradeFood * tradeRate(state) * temper)
}

/** Le caractère d'un peuple voisin. */
export function personalityOf(state: GameState, people: People): Personality {
  return PERSONALITIES[personalityKind(state.world.seed, people.owner)]
}

/** Rations à payer pour un achat de cuivre ou d'étain : moins avec une meilleure monnaie. */
export function buyPrice(state: GameState): number {
  return Math.round(RELATION_RULES.buyFood / tradeRate(state))
}

/** Pourquoi on ne peut pas acheter ce métal à ce peuple, ou null. */
export function cannotBuy(
  state: GameState,
  people: People | undefined,
  kind: BuyableKind,
): string | null {
  if (!state.inventions.ranks.monnaie) return 'Il faut la monnaie'
  if (!BUYABLE_KINDS.includes(kind)) return 'Ils n’en vendent pas'
  if (!people || !people.met || people.tribe.population <= 0) return 'Peuple inconnu'
  if (people.relation < RELATION_RULES.tradeMinRelation + personalityOf(state, people).tradeMin)
    return 'Ils ne vous font pas assez confiance'
  if (dealTooSoon(state, people)) return 'Un seul présent ou échange par mois'
  if ((state.tribe.materials[kind] ?? 0) >= (MATERIAL_CAP[kind] ?? Infinity))
    return 'La réserve est pleine'
  const richest = richestCamp(state)
  if (!richest || larderOf(richest).food < buyPrice(state))
    return `Il faut ${buyPrice(state)} rations dans une réserve`
  return null
}

function dealTooSoon(state: GameState, people: People): boolean {
  return (
    people.lastDeal !== undefined && state.clock.tick - people.lastDeal < RELATION_RULES.dealMonths
  )
}

function shiftRelation(people: People, delta: number): void {
  people.relation = Math.max(
    RELATION_RULES.min,
    Math.min(RELATION_RULES.max, people.relation + delta),
  )
}

/** Paires de campements (les leurs, les nôtres) assez proches pour créer des tensions. */
export function closeCamps(state: GameState, owner: number): number {
  const theirs = state.camps.filter((c) => c.owner === owner)
  const mine = state.camps.filter((c) => c.owner === PLAYER)
  let pairs = 0
  for (const a of theirs)
    for (const b of mine)
      if (Math.hypot(a.x - b.x, a.y - b.y) < RELATION_RULES.tensionDistance) pairs++
  return pairs
}

/**
 * Un peuple qui n'est pas amical peut partir piller : sa troupe se met en marche vers le
 * campement du joueur le plus proche des siens, et apparaît à quelque distance de lui.
 * Jamais en mode paisible, ni les premières années, ni deux troupes à la fois.
 */
export function planRaid(state: GameState, people: People): void {
  if (state.options.peaceful || state.raids.length > 0) return
  if (state.clock.tick < RAID_RULES.graceYears * 12) return
  if (people.tribe.population < RAID_RULES.minPopulation) return
  if (
    people.lastRaid !== undefined &&
    state.clock.tick - people.lastRaid < RAID_RULES.cooldownMonths
  )
    return
  const chance =
    raidChance(people.relation, RELATION_RULES.raidBelow) * personalityOf(state, people).raid
  if (chance > 0 && state.peopleRng.next() < chance) launchRaid(state, people)
}

/** Met une troupe en marche, s'il existe un campement à portée de marche ; rend la troupe. */
export function launchRaid(state: GameState, people: People): RaidParty | null {
  const found = raidTarget(state, people)
  if (!found) return null
  const { camp, from } = found
  if (!sameLand(state.world, from, camp)) return null
  const route = findPath(
    state.world,
    knowledgeOf(state, people.owner),
    from,
    camp,
    RAID_RULES.maxRange,
    RIVER_RULES.crossCost,
  )
  if (!route) return null
  const start = backFrom(from, route.points, RAID_RULES.approach)
  const party: RaidParty = {
    id: state.nextId++,
    owner: people.owner,
    campId: camp.id,
    size: raidSize(
      people.tribe.population,
      defenders(state, camp).reduce((sum, c) => sum + fightersOf(c), 0),
      raidRatio(people.relation, RELATION_RULES.raidBelow),
    ),
    since: state.clock.tick,
    x: start.at.x,
    y: start.at.y,
    target: { x: camp.x, y: camp.y },
    path: start.rest,
    plannedFog: 0,
    patience: Infinity,
  }
  // Une patience infinie ne survivrait pas à une sauvegarde : la poursuite a sa propre limite.
  party.patience = 0
  state.raids.push(party)
  people.lastRaid = state.clock.tick
  if (!people.met) {
    people.met = true
    emit(state, { type: 'peopleMet', name: people.name }, start.at)
  }
  emit(
    state,
    { type: 'raidComing', name: people.name, size: party.size, months: raidMonths(state, party) },
    start.at,
  )
  return party
}

/** Le point d'un chemin à `distance` de son arrivée, et ce qu'il reste à parcourir. */
function backFrom(
  from: { x: number; y: number },
  points: readonly { x: number; y: number }[],
  distance: number,
): { at: { x: number; y: number }; rest: { x: number; y: number }[] } {
  const all = [{ x: from.x, y: from.y }, ...points]
  let left = distance
  for (let i = all.length - 1; i > 0; i--) {
    const a = all[i - 1]!
    const b = all[i]!
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (length >= left && length > 0) {
      const t = left / length
      const at = { x: b.x + (a.x - b.x) * t, y: b.y + (a.y - b.y) * t }
      return { at, rest: all.slice(i).map((p) => ({ x: p.x, y: p.y })) }
    }
    left -= length
  }
  return { at: all[0]!, rest: all.slice(1) }
}

/** Le campement du joueur le plus proche des leurs, et d'où partent leurs gens. */
function raidTarget(
  state: GameState,
  people: People,
): { camp: Camp; from: { x: number; y: number } } | null {
  let best: { camp: Camp; from: Camp } | null = null
  let bestDistance = Infinity
  for (const c of state.camps) {
    if (c.owner !== PLAYER || (c.members ?? 0) <= 0) continue
    for (const t of state.camps) {
      if (t.owner !== people.owner || !sameLand(state.world, t, c)) continue
      const d = Math.hypot(c.x - t.x, c.y - t.y)
      if (d < bestDistance) {
        best = { camp: c, from: t }
        bestDistance = d
      }
    }
  }
  return best
}

/** Mois avant que la troupe n'atteigne sa cible, à terrain égal. */
export function raidMonths(state: GameState, party: RaidParty): number {
  const camp = state.camps.find((c) => c.id === party.campId)
  if (!camp) return 0
  const distance = Math.hypot(camp.x - party.x, camp.y - party.y)
  return Math.max(1, Math.ceil(distance / (RAID_RULES.speed * STEPS_PER_MONTH)))
}

/** Les campements qui défendraient celui-ci : lui, et ceux du joueur tout proches. */
function defenders(state: GameState, camp: Camp): Camp[] {
  return state.camps.filter(
    (c) => c.owner === PLAYER && Math.hypot(c.x - camp.x, c.y - camp.y) <= RAID_RULES.helpDistance,
  )
}

/** Force qui défendrait ce campement. */
export function campDefense(state: GameState, camp: Camp): number {
  let defense = 0
  for (const c of defenders(state, camp))
    defense += defenseOf(c) * (c.works?.includes('rempart') ? WORK_EFFECTS.rempartDefense : 1)
  return (
    armedDefense(state.inventions, defense) *
      (1 + armsBonus(state.usage)) *
      (1 + orientationBonus(state, 'defense')) +
    allySupport(state, camp)
  )
}

/** Force que les alliés proches ajoutent à la défense d'un campement. */
export function allySupport(state: GameState, camp: Camp): number {
  let support = 0
  for (const p of state.peoples) {
    if (!p.ally) continue
    const near = state.camps.some(
      (c) =>
        c.owner === p.owner && Math.hypot(c.x - camp.x, c.y - camp.y) <= ALLY_RULES.supportRange,
    )
    if (near) support += p.tribe.population * ALLY_RULES.support * RAID_RULES.fighterShare
  }
  return support
}

/** Ce qu'un ennemi emporte en plus des vivres ; rend ce qui a été pris. */
function lootGoods(
  state: GameState,
  people: People,
  raiders: number,
): Partial<Record<ResourceKind, number>> {
  const goods: Partial<Record<ResourceKind, number>> = {}
  for (const [kind, each] of Object.entries(ALLY_RULES.lootPerRaider) as [ResourceKind, number][]) {
    const taken = Math.min(Math.floor(state.tribe.materials[kind] ?? 0), Math.ceil(raiders * each))
    if (taken <= 0) continue
    state.tribe.materials[kind] = state.tribe.materials[kind]! - taken
    people.tribe.materials[kind] = (people.tribe.materials[kind] ?? 0) + taken
    goods[kind] = taken
  }
  return goods
}

/** Pourquoi on ne peut pas donner de grande fête, ou null. */
export function cannotFeast(state: GameState): string | null {
  const { feastAt } = state.usage
  if (feastAt !== null && state.clock.tick - feastAt < FEAST_RULES.cooldown) {
    const years = Math.ceil((FEAST_RULES.cooldown - (state.clock.tick - feastAt)) / 12)
    return `Encore ${years} an${years > 1 ? 's' : ''} avant la prochaine fête`
  }
  const cost = feastCost(state.tribe.population)
  if ((state.tribe.materials.silex ?? 0) < cost.silex) return `Il faut ${cost.silex} silex`
  if (storedFood(state) < cost.food) return `Il faut ${cost.food} rations en réserve`
  return null
}

/**
 * La grande fête : chaque campement donne sa part des vivres, des gens de passage restent,
 * et les voisins rencontrés s'en souviennent.
 */
function holdFeast(state: GameState): void {
  const cost = feastCost(state.tribe.population)
  state.tribe.materials.silex = state.tribe.materials.silex! - cost.silex
  const share = cost.food / storedFood(state)
  for (const camp of state.camps) if (camp.owner === PLAYER) larderOf(camp).food *= 1 - share
  const newcomers = Math.ceil(state.tribe.population * FEAST_RULES.newcomers)
  const host = roomiestCamp(state)!
  syncMembers(state)
  host.members = (host.members ?? 0) + newcomers
  host.share = host.members
  state.tribe.population += newcomers
  for (const people of state.peoples) if (people.met) shiftRelation(people, FEAST_RULES.relation)
  state.usage.feastAt = state.clock.tick
  emit(state, { type: 'feast', newcomers })
}

/** Pourquoi on ne peut pas payer ces pillards, ou null. */
export function cannotPayRaid(
  state: GameState,
  party: RaidParty | undefined,
  kind: TributeKind = 'vivres',
): string | null {
  if (!party) return 'Aucun pillard à payer'
  // Une commande venue d'ailleurs pourrait nommer n'importe quoi : le tribut serait gratuit.
  if (!TRIBUTE_KINDS.includes(kind)) return 'Ils n’en veulent pas'
  const cost = tributeFor(party.size, kind)
  if (kind !== 'vivres')
    return (state.tribe.materials[kind] ?? 0) < cost
      ? `Il faut ${cost} ${RESOURCE_RULES[kind].name.toLowerCase()} en réserve`
      : null
  const richest = richestCamp(state)
  if (!richest || larderOf(richest).food < cost) return `Il faut ${cost} rations dans une réserve`
  return null
}

/** Les pillards marchent sur leur cible, la frappent, ou renoncent. */
function marchRaids(state: GameState): void {
  for (const party of [...state.raids]) {
    const people = state.peoples.find((p) => p.owner === party.owner)
    const camp = state.camps.find((c) => c.id === party.campId && c.owner === PLAYER)
    // Cible disparue (ou peuple éteint) : la troupe rentre.
    if (!people || people.tribe.population <= 0 || !camp) {
      dropRaid(state, party)
      continue
    }
    const distance = Math.hypot(camp.x - party.x, camp.y - party.y)
    if (distance <= RAID_RULES.strikeDistance) {
      strike(state, people, party, camp)
      continue
    }
    const late = state.clock.tick - party.since > RAID_RULES.chaseMonths
    if (distance > RAID_RULES.escapeDistance || late) {
      escape(state, people, party)
      continue
    }
    if (!follow(state, party, camp)) escape(state, people, party)
  }
}

/** La troupe avance d'un pas, en recalculant sa route quand la cible a bougé. */
function follow(state: GameState, party: RaidParty, camp: Camp): boolean {
  const goal = party.target
  const moved = !goal || Math.hypot(goal.x - camp.x, goal.y - camp.y) > 2
  if (moved || party.path.length === 0) {
    const route = findPath(
      state.world,
      knowledgeOf(state, party.owner),
      party,
      camp,
      RAID_RULES.maxRange,
      RIVER_RULES.crossCost,
    )
    if (!route) return false
    party.target = { x: camp.x, y: camp.y }
    party.path = route.points
  }
  return moveAlong(party, state.world, RAID_RULES.speed, RIVER_RULES.crossCost)
}

function dropRaid(state: GameState, party: RaidParty): void {
  state.raids = state.raids.filter((r) => r !== party)
}

function escape(state: GameState, people: People, party: RaidParty): void {
  dropRaid(state, party)
  emit(state, { type: 'raidEscaped', name: people.name }, party)
}

/** L'assaut : la défense les met en fuite, ou ils emportent des vivres et des vies. */
function strike(state: GameState, people: People, party: RaidParty, camp: Camp): void {
  dropRaid(state, party)
  syncMembers(state)
  const larder = larderOf(camp)
  const outcome = assault(
    camp.members ?? 0,
    campDefense(state, camp),
    party.size,
    larder.food,
    state.peopleRng.next(),
  )
  larder.food -= outcome.stolen
  people.tribe.food += outcome.stolen
  people.tribe.population = Math.max(0, people.tribe.population - outcome.losses)
  for (let i = 0; i < outcome.killed; i++) loseMember(state, camp)
  // Repoussés, ils se calment ; repartis les mains pleines, ils reviendront.
  // La colère retombe sans jamais tourner à l'amitié.
  if (outcome.repelled)
    shiftRelation(people, Math.max(0, Math.min(RAID_RULES.relief, -people.relation)))
  else
    people.lastRaid =
      state.clock.tick - RAID_RULES.cooldownMonths + RAID_RULES.returnAfterLootMonths
  const { stolen, saved, killed, repelled } = outcome
  const goods =
    !repelled && people.relation <= RELATION_RULES.raidBelow
      ? lootGoods(state, people, party.size)
      : {}
  const burned = repelled ? undefined : burnWork(camp)
  emit(
    state,
    {
      type: 'raid',
      name: people.name,
      stolen,
      saved,
      killed,
      ...(Object.keys(goods).length ? { goods } : {}),
      ...(repelled ? { repelled } : {}),
      ...(burned ? { burned } : {}),
    },
    camp,
  )
  // Un campement vidé disparaît ; le dernier emporte la tribu avec lui.
  syncMembers(state)
  judge(state)
}

/** L'ouvrage que des pillards vainqueurs incendieraient : les remparts en dernier. */
export function exposedWork(camp: Camp): WorkKind | undefined {
  return camp.works?.find((w) => w !== 'rempart') ?? camp.works?.[0]
}

function burnWork(camp: Camp): WorkKind | undefined {
  const burned = exposedWork(camp)
  if (burned) camp.works = camp.works!.filter((w) => w !== burned)
  return burned
}

/** Un campement perd une personne (chasse, raid) : la tribu aussi. */
function loseMember(state: GameState, camp: Camp): void {
  if ((camp.members ?? 0) <= 0) return
  camp.members = camp.members! - 1
  if (camp.share !== undefined) camp.share = Math.max(0, camp.share - 1)
  state.tribe.population = Math.max(0, state.tribe.population - 1)
}

/** Humeur d'un peuple envers le joueur, d'après sa relation. */
export function moodOf(relation: number): string {
  return MOODS.find((m) => relation >= m.from)!.name
}

/** L'alliance se noue quand la relation est au plus haut, et se défait quand elle retombe. */
function updateAlliance(state: GameState, people: People): void {
  if (!people.met) return
  if (!people.ally && people.relation >= ALLY_RULES.from) people.ally = true
  else if (people.ally && people.relation < ALLY_RULES.keep) delete people.ally
  else return
  emit(
    state,
    { type: 'alliance', name: people.name, ...(people.ally ? {} : { broken: true }) },
    campOf(state, people.owner) ?? null,
  )
}

/**
 * Un mois de vie d'un peuple voisin. Nomade, ses bandes cueillent, migrent et se scindent ;
 * sédentaire, ses villages vivent de leurs terres et de leurs champs, et un village assez
 * peuplé lève des colons. Disparu, il laisse ses terres vides.
 */
function livePeople(state: GameState, people: People, forage: number): void {
  const { tribe, owner } = people
  if (tribe.population <= 0) return
  // Négligée, la relation revient vers la neutralité.
  const drift = RELATION_RULES.driftPerMonth
  people.relation =
    people.relation > 0
      ? Math.max(0, people.relation - drift)
      : Math.min(0, people.relation + drift)
  // Avant la rencontre, les campements voisins s'ignorent : pas de rancune accumulée.
  if (people.met) {
    const friction = Math.min(
      RELATION_RULES.tensionMaxPerMonth,
      RELATION_RULES.tensionPerMonth * closeCamps(state, owner),
    )
    shiftRelation(people, -friction * personalityOf(state, people).tension)
  }
  updateAlliance(state, people)
  planRaid(state, people)
  const camps = state.camps.filter((c) => c.owner === owner)
  const bands = camps.filter((c) => !c.village)
  const month = state.clock.tick % 12
  const home = camps[0]
  const t = home
    ? state.world.temperature[Math.floor(home.y) * state.world.width + Math.floor(home.x)]!
    : 0.5
  const season = seasonalYield(month, swung(state, climateAmplitude(t)))
  const year = (home ? yearAt(state, home.x, home.y) : 1) * climateFactor(state)
  const stage = peopleStage(state.clock.tick)
  if (bands.length > 0) {
    // Nomade : il cueille ce qui reste des zones de ses bandes, et les use, comme le joueur.
    const zone = people.zone ?? []
    const offered =
      forageOf(zone, state.territory.weights, state.abundance) * BAND_RULES.yieldPerCell
    const available = offered * season * year
    let efficiency = 0
    for (const b of bands) efficiency += (b.members ?? 0) * bandEfficiency(b.members ?? 0)
    efficiency = tribe.population > 0 ? efficiency / tribe.population : 1
    tickTribe(tribe, available, { ...NO_BONUS, efficiency })
    exploit(
      zone,
      state.abundance,
      state.depleted,
      available > 0 ? tribe.lastProduction / available : 0,
      0,
    )
    const rect = cellsRect(zone, state.world.width)
    if (rect) state.abundanceDirty = unionRect(state.abundanceDirty, rect)
  } else {
    // Sédentaire : ses villages vivent comme ceux du joueur, d'une part durable de leurs terres
    // et de leurs champs à la moisson, améliorée par les progrès de son époque.
    const available = forage * BAND_RULES.yieldPerCell * season * year
    let crops = 0
    for (const c of fieldsOf(state, month, owner).values()) crops += c * year
    tribe.food += crops
    tickTribe(
      tribe,
      available,
      {
        gather: stage.gather,
        growth: stage.growth,
        storageMonths: VILLAGE_RULES.storageMonths,
      },
      0,
      crops,
    )
  }
  if (tribe.population <= 0) {
    state.camps = state.camps.filter((c) => c.owner !== owner)
    people.zone = []
    // Ses terres redeviennent libres : d'autres pourront s'y étendre.
    const { width } = state.world
    state.territory.owner.forEach((o, i) => {
      if (o === owner) claim(state.territory, i % width, Math.floor(i / width), NO_OWNER)
    })
    if (people.met) emit(state, { type: 'peopleGone', name: people.name }, camps[0] ?? null)
    return
  }
  spreadMembers(camps, tribe.population)
  if (bands.length > 0) {
    roamPeople(state, people, bands)
    return
  }
  // Comme le joueur, un village assez peuplé lève des colons, qui fondent un village plus loin.
  if (camps.length >= stage.maxVillages) return
  const source = camps.find(
    (c) =>
      (c.members ?? 0) >= VILLAGE_RULES.colonistMinVillage && tribe.food >= colonistFoodNeed(c),
  )
  if (!source) return
  const rng = state.peopleRng
  const { min, max } = PEOPLE_RULES.campDistance
  for (let attempt = 0; attempt < PEOPLE_RULES.campAttempts; attempt++) {
    const angle = rng.range(0, Math.PI * 2)
    const dist = rng.range(min, max)
    const cx = Math.floor(source.x + Math.cos(angle) * dist)
    const cy = Math.floor(source.y + Math.sin(angle) * dist)
    if (!inBounds(state.world, cx, cy) || !isPassable(state.world, cx + 0.5, cy + 0.5)) continue
    const held = state.territory.owner[cy * state.world.width + cx]!
    if (held !== NO_OWNER && held !== owner) continue
    const x = cx + 0.5
    const y = cy + 0.5
    if (state.camps.some((c) => Math.hypot(c.x - x, c.y - y) < CAMP_RULES.minDistance)) continue
    // Comme ses bandes, ses colons ne s'installent pas sous le nez d'un autre peuple.
    if (nearStrangers(state, owner, x, y)) continue
    tribe.food -= VILLAGE_RULES.colonistFood
    source.members = (source.members ?? 0) - VILLAGE_RULES.colonists
    const camp: Camp = {
      id: state.nextId++,
      owner,
      x,
      y,
      village: true,
      members: VILLAGE_RULES.colonists,
    }
    state.camps.push(camp)
    claimAround(state.territory, state.world, seatOf(camp), CAMP_RULES.claimRadius)
    return
  }
}

/** Les bandes d'un peuple s'installent : chacune devient un village, et sa zone sa terre. */
function settlePeople(state: GameState, people: People): void {
  const bands = bandsOwnedBy(state, people.owner)
  if (bands.length === 0) return
  for (const band of bands) {
    band.village = true
    stopMover(band as Mover)
  }
  // Les zones deviennent terres des villages : ils pourront pousser depuis elles.
  frontierOf(state.territory, people.owner).push(
    ...(people.zone ?? []).filter((i) => state.territory.owner[i] === people.owner),
  )
  people.zone = []
}

/** Répartit les gens d'un peuple entre ses campements, au prorata de ce qu'ils avaient. */
function spreadMembers(camps: readonly Camp[], total: number): void {
  if (camps.length === 0) return
  const before = camps.reduce((sum, c) => sum + (c.members ?? 0), 0)
  let left = Math.max(0, Math.round(total))
  camps.forEach((c, k) => {
    const share =
      k === camps.length - 1
        ? left
        : Math.min(
            left,
            Math.round(before > 0 ? ((c.members ?? 0) * total) / before : total / camps.length),
          )
    c.members = share
    left -= share
  })
}

/**
 * Les bandes d'un peuple nomade vivent comme celles du joueur qui migrent seules : elles
 * partent quand leurs terres s'épuisent, ne les nourrissent pas ou sont trop proches d'une
 * autre de leurs bandes. Une bande trop nombreuse se scinde, et la jeune part ailleurs.
 */
function roamPeople(state: GameState, people: People, bands: readonly Camp[]): void {
  let count = bands.length
  for (const band of bands) {
    const members = band.members ?? 0
    if (count < PEOPLE_RULES.maxBands && members > PEOPLE_RULES.splitAbove) {
      const leaving = Math.floor(members / 2)
      band.members = members - leaving
      const young = peopleBand(state, people.owner, band.x, band.y, leaving)
      state.camps.push(young)
      count++
      const site = migrationSite(state, young, 0)
      if (site) orderBand(state, young, site.x, site.y)
    }
    if (band.target) continue
    const why = restless(state, band)
    if (!why) continue
    const site = migrationSite(state, band, why === 'serrées' ? 0 : undefined)
    if (site) orderBand(state, band, site.x, site.y)
  }
  refreshPeopleZone(state, people)
}

/**
 * Le joueur rencontre un peuple dès qu'une de ses terres est en vue : on ne regarde que
 * dans le champ de vision des observateurs, quelques centaines de cellules.
 */
function meetPeoples(state: GameState): void {
  if (!state.peoples.some((p) => !p.met)) return
  const { width, height } = state.world
  const { owner } = state.territory
  for (const v of viewersOf(state)) {
    const r = Math.ceil(v.sight)
    for (let y = Math.max(0, Math.floor(v.y) - r); y <= Math.min(height - 1, v.y + r); y++) {
      for (let x = Math.max(0, Math.floor(v.x) - r); x <= Math.min(width - 1, v.x + r); x++) {
        const o = owner[y * width + x]!
        if (o <= PLAYER || (x + 0.5 - v.x) ** 2 + (y + 0.5 - v.y) ** 2 > v.sight * v.sight) continue
        const people = state.peoples.find((p) => p.owner === o)
        if (!people || people.met) continue
        people.met = true
        // On montre leur camp, ou à défaut la terre aperçue.
        emit(
          state,
          { type: 'peopleMet', name: people.name },
          campOf(state, people.owner) ?? { x: x + 0.5, y: y + 0.5 },
        )
      }
    }
  }
}

/**
 * Les signes d'une présence : les camps abandonnés que la tribu a reconnus, et les fumées
 * d'un peuple pas encore rencontré (annoncées une fois).
 */
function lookForSigns(state: GameState): void {
  const first = state.peoples[0]
  if (!first) return
  const { width } = state.world
  state.traces.forEach((t, i) => {
    if (first.traces?.includes(i)) return
    if (state.fog.cells[Math.floor(t.y) * width + Math.floor(t.x)] === Visibility.Unknown) return
    first.traces = [...(first.traces ?? []), i]
    const camp = campOf(state, first.owner)
    if (camp && !first.met)
      emit(state, { type: 'abandonedCamp', direction: directionTo(t, camp) }, t)
  })
  for (const people of state.peoples) {
    if (people.met || people.smoke || people.tribe.population <= 0) continue
    const smoke = smokeOf(state, people)
    if (!smoke) continue
    people.smoke = true
    emit(state, { type: 'smoke', direction: directionTo(smoke.from, smoke.at) }, smoke.at)
  }
}

/**
 * La fumée d'un peuple pas encore rencontré, vue du campement du joueur le plus proche, ou
 * null s'ils sont trop loin les uns des autres.
 */
export function smokeOf(state: GameState, people: People): { from: Point; at: Point } | null {
  if (people.met || people.tribe.population <= 0) return null
  let best: { from: Camp; camp: Camp } | null = null
  let bestDistance: number = SIGN_RULES.smokeRadius
  for (const camp of state.camps) {
    if (camp.owner !== people.owner) continue
    for (const from of state.camps) {
      if (from.owner !== PLAYER) continue
      const d = Math.hypot(from.x - camp.x, from.y - camp.y)
      if (d <= bestDistance) {
        bestDistance = d
        best = { from, camp }
      }
    }
  }
  return best && { from: best.from, at: smokeSpot(best.camp) }
}

/** Le sort du mois : au plus un événement rare, appliqué tout de suite ou posé en question. */
function fortune(state: GameState): void {
  const { tribe } = state
  if (tribe.population <= 0 || state.options.rareEvents === false) return
  const tick = state.clock.tick
  expireDilemma(state)
  const drawn = pickEvent(
    {
      month: tick % 12,
      era: knowledgeEra(state.inventions),
      years: tick / 12,
      researching: state.inventions.current !== null,
      pending: state.dilemma !== null || state.request !== null,
    },
    state.eventRng,
  )
  // La question du début passe avant le tirage (qui a lieu quand même).
  const kind = (state.dilemma || state.request ? null : scriptedEvent(tick)) ?? drawn
  if (!kind) return
  const rules = EVENT_RULES[kind]
  const camp = state.camps.find((c) => c.owner === PLAYER)
  // Posée il y a moins de dix ans : on ne redemande pas, et rien ne se passe (hors troupeau).
  const last = state.asked[kind]
  const recent = last !== undefined && tick - last < CHOICE_RULES.spacingMonths
  if (DILEMMAS[kind] && !recent && worthAsking(state, DILEMMAS[kind])) {
    state.asked[kind] = tick
    state.dilemma = { event: kind, since: tick }
    emit(state, { type: 'dilemma', event: kind }, camp ?? null)
    return
  }
  let amount = 0
  let rank: Rank | undefined
  let at: { x: number; y: number } | null = camp ?? null
  const usual = DILEMMAS[kind]?.choices.find((c) => c.id === DILEMMAS[kind]!.fallback)
  if (usual?.herd && camp) {
    const herd = arrivingHerd(state, camp, usual.herd.kind, usual.herd.sizeFactor)
    if (!herd) return
    state.herds.push(herd)
    amount = herd.size
    at = herd
  } else if (rules.food !== undefined) {
    amount = Math.round(changeStocks(state, rules.food, 'capacity'))
    // Réserve déjà pleine : rien à annoncer.
    if (amount === 0) return
  } else if (rules.deposit) {
    const spot = heldSpot(state)
    if (!spot) return
    rank = bestRank(rollRank(state.eventRng), rules.deposit.minRank)
    const id = state.deposits.reduce((m, d) => Math.max(m, d.id), 0) + 1
    state.deposits.push({ id, kind: rules.deposit.kind, ...spot, rank })
    at = { x: spot.x + 0.5, y: spot.y + 0.5 }
  } else if (rules.invention !== undefined && state.inventions.current) {
    advanceResearch(state, rules.invention)
    amount = rules.invention
    at = null
  } else return
  emit(state, { type: 'rare', event: kind, amount, ...(rank ? { rank } : {}) }, at)
}

/**
 * Une question ne se pose que si elle en est une : des réserves pleines ne laissent rien à
 * rapporter d'une battue (moins d'un mois de repas), le troupeau s'installe alors sans rien
 * demander.
 */
function worthAsking(state: GameState, rules: DilemmaRules): boolean {
  return rules.choices.every((c) => {
    if (c.capacityGain !== undefined) return choiceEffects(state, c).food >= state.tribe.population
    // Une réponse qui ne ferait qu'avancer une recherche, sans recherche, ne dit rien.
    const onlyResearch = c.research !== undefined && !c.materials && c.population === undefined
    return !onlyResearch || state.inventions.current !== null
  })
}

/**
 * Change les réserves de tous les campements du joueur : de `share` de leur capacité, ou de
 * ce qu'elles tiennent. Rend les rations gagnées (négatif : perdues).
 */
function changeStocks(state: GameState, share: number, of: 'capacity' | 'stock'): number {
  let change = 0
  for (const c of state.camps) {
    if (c.owner !== PLAYER) continue
    const larder = larderOf(c)
    const capacity = campCapacity(state, c)
    const before = larder.food
    const gain = share * (of === 'capacity' ? capacity : larder.food)
    larder.food = Math.max(0, larder.food + gain)
    // Un gain s'arrête à la capacité ; une réserve déjà au-delà n'est pas rabotée.
    if (gain > 0) larder.food = Math.max(before, Math.min(capacity, larder.food))
    change += larder.food - before
  }
  return change
}

function advanceResearch(state: GameState, share: number): void {
  const current = state.inventions.current
  if (current) current.progress = Math.min(current.work, current.progress + share * current.work)
}

/** Rations en réserve dans tous les campements du joueur. */
export function storedFood(state: GameState): number {
  let food = 0
  for (const c of state.camps) if (c.owner === PLAYER) food += c.larder?.food ?? 0
  return food
}

/** La réponse de ce nom à l'événement en attente. */
function choiceOf(state: GameState, id: ChoiceId): ChoiceRules | undefined {
  const event = state.dilemma?.event
  return event ? DILEMMAS[event]?.choices.find((c) => c.id === id) : undefined
}

/**
 * Ce que donnerait ce choix maintenant : les mêmes nombres que s'il était fait (le sort des
 * chasseurs mis à part). Sans effet sur la partie.
 */
/** Matériaux qu'un choix fait vraiment entrer : rien de plus que la place en réserve. */
function materialGain(state: GameState, choice: ChoiceRules): number {
  if (!choice.materials) return 0
  const { kind, amount } = choice.materials
  const room = (MATERIAL_CAP[kind] ?? Infinity) - (state.tribe.materials[kind] ?? 0)
  return Math.min(amount, Math.max(0, Math.floor(room)))
}

export function choiceEffects(state: GameState, choice: ChoiceRules): ChoiceEffects {
  const population = state.tribe.population
  const stored = storedFood(state)
  let people = 0
  if (choice.population !== undefined) {
    const count = Math.max(
      choice.minPeople ?? 0,
      Math.min(choice.maxPeople ?? Infinity, Math.round(Math.abs(choice.population) * population)),
    )
    // Un choix n'emporte jamais toute la tribu.
    people = choice.population < 0 ? -Math.min(count, Math.max(0, population - 1)) : count
  }
  let food = 0
  if (choice.stockLoss !== undefined) food -= choice.stockLoss * stored
  if (choice.rationsPerPerson !== undefined) food -= choice.rationsPerPerson * population
  if (choice.rationsPerNewcomer !== undefined)
    food -= Math.min(stored, choice.rationsPerNewcomer * Math.max(0, people))
  if (choice.capacityGain !== undefined) {
    for (const c of state.camps) {
      if (c.owner !== PLAYER) continue
      const capacity = campCapacity(state, c)
      const room = Math.max(0, capacity - (c.larder?.food ?? 0))
      food += Math.min(room, choice.capacityGain * capacity)
    }
  }
  return {
    food: Math.round(food) || 0,
    people,
    silex: materialGain(state, choice),
    research: state.inventions.current ? (choice.research ?? 0) : 0,
    herd: choice.herd
      ? Math.round(ANIMAL_RULES[choice.herd.kind].herdSize * choice.herd.sizeFactor)
      : 0,
  }
}

/** Pourquoi ce choix n'est pas possible maintenant, ou null. */
export function cannotChoose(state: GameState, id: ChoiceId): string | null {
  if (!state.dilemma && state.request) return cannotAnswer(state, id)
  const choice = choiceOf(state, id)
  if (!choice) return 'Aucune décision de ce genre n’est attendue'
  const cost = (choice.rationsPerPerson ?? 0) * state.tribe.population
  if (storedFood(state) < cost) return `Il faut ${Math.ceil(cost)} rations en réserve`
  return null
}

function choose(state: GameState, id: ChoiceId): CommandResult {
  const reason = cannotChoose(state, id)
  if (reason) return { ok: false, reason }
  if (!state.dilemma && state.request) answerRequest(state, id === 'accorder', false)
  else resolveDilemma(state, choiceOf(state, id)!, false)
  return { ok: true }
}

/** Ce qu'accorder la demande en attente coûterait maintenant. */
export function requestCost(
  state: GameState,
  request: PeopleRequest | null = state.request,
): { food: number; silex: number } {
  const people = request && state.peoples.find((p) => p.owner === request.owner)
  if (!request || !people) return { food: 0, silex: 0 }
  const rules = REQUESTS[request.kind]
  let food = 0
  if (rules.rationsPerTheirPerson !== undefined)
    food = Math.min(
      rules.maxRations ?? Infinity,
      Math.max(rules.minRations ?? 0, rules.rationsPerTheirPerson * people.tribe.population),
    )
  if (rules.stockShare !== undefined) food = rules.stockShare * storedFood(state)
  return { food: Math.round(food), silex: rules.silex ?? 0 }
}

function cannotAnswer(state: GameState, id: ChoiceId): string | null {
  if (id === 'refuser') return null
  if (id !== 'accorder') return 'Aucune décision de ce genre n’est attendue'
  const { food, silex } = requestCost(state)
  if (storedFood(state) < food) return `Il faut ${food} rations en réserve`
  if ((state.tribe.materials.silex ?? 0) < silex) return `Il faut ${silex} silex`
  return null
}

function answerRequest(state: GameState, granted: boolean, expired: boolean): void {
  const request = state.request!
  state.request = null
  const people = state.peoples.find((p) => p.owner === request.owner)
  if (!people || people.tribe.population <= 0) return
  const rules = REQUESTS[request.kind]
  if (granted) {
    const { food, silex } = requestCost(state, request)
    const stored = storedFood(state)
    if (food > 0 && stored > 0) changeStocks(state, -Math.min(1, food / stored), 'stock')
    people.tribe.food += food
    if (silex > 0) {
      state.tribe.materials.silex = (state.tribe.materials.silex ?? 0) - silex
      people.tribe.materials.silex = (people.tribe.materials.silex ?? 0) + silex
    }
    shiftRelation(people, rules.granted)
  } else shiftRelation(people, -rules.refused)
  emit(
    state,
    { type: 'requestAnswered', name: people.name, kind: request.kind, granted, expired },
    campOf(state, people.owner) ?? null,
  )
}

/**
 * Les voisins viennent à nous : un peuple rencontré, qui n'est pas hostile, demande parfois
 * quelque chose. Le tirage dépend du monde, du peuple et du mois (rien à sauvegarder).
 */
function diplomacy(state: GameState): void {
  const tick = state.clock.tick
  const pending = state.request
  if (pending) {
    const gone = !state.peoples.some((p) => p.owner === pending.owner && p.tribe.population > 0)
    if (gone) state.request = null
    else if (tick - pending.since >= REQUEST_RULES.months) answerRequest(state, false, true)
    return
  }
  if (state.dilemma || tick < REQUEST_RULES.graceYears * 12) return
  if (state.tribe.population < REQUEST_RULES.minPopulation) return
  for (const people of state.peoples) {
    if (!people.met || people.tribe.population <= 0) continue
    if (people.relation <= RELATION_RULES.raidBelow) continue
    if (people.lastRequest !== undefined && tick - people.lastRequest < REQUEST_RULES.spacingMonths)
      continue
    if (state.raids.some((r) => r.owner === people.owner)) continue
    const rng = createRng(`demande:${state.world.seed}:${people.owner}:${tick}`)
    if (rng.next() >= REQUEST_RULES.chance) continue
    // Ils ne demandent pas de silex à qui n'en a pas.
    const kinds = (Object.keys(REQUESTS) as RequestKind[]).filter(
      (k) => (state.tribe.materials.silex ?? 0) >= (REQUESTS[k].silex ?? 0),
    )
    const kind = kinds[Math.floor(rng.next() * kinds.length)]!
    state.request = { owner: people.owner, kind, since: tick }
    people.lastRequest = tick
    emit(state, { type: 'request', name: people.name, kind }, campOf(state, people.owner) ?? null)
    return
  }
}

/** Faute de réponse à temps, la tribu fait ce qu'elle aurait fait seule. */
function expireDilemma(state: GameState): void {
  const pending = state.dilemma
  if (!pending || state.clock.tick - pending.since < CHOICE_RULES.months) return
  const rules = DILEMMAS[pending.event]
  if (!rules) state.dilemma = null
  else resolveDilemma(state, choiceOf(state, rules.fallback)!, true)
}

function resolveDilemma(state: GameState, choice: ChoiceRules, expired: boolean): void {
  const event = state.dilemma!.event
  const effects = choiceEffects(state, choice)
  const camp = state.camps.find((c) => c.owner === PLAYER)
  let at: { x: number; y: number } | null = camp ?? null
  state.dilemma = null

  if (choice.stockLoss !== undefined) changeStocks(state, -choice.stockLoss, 'stock')
  if (choice.capacityGain !== undefined) changeStocks(state, choice.capacityGain, 'capacity')
  // Un prix en rations se prend sur chaque réserve, à proportion de ce qu'elle tient.
  const spent = (choice.rationsPerPerson ?? choice.rationsPerNewcomer) ? -effects.food : 0
  const stored = storedFood(state)
  if (spent > 0 && stored > 0) changeStocks(state, -Math.min(1, spent / stored), 'stock')
  if (choice.hunterRisk !== undefined && state.eventRng.next() < choice.hunterRisk) {
    effects.people = -Math.min(1, state.tribe.population - 1) || 0
  }
  state.tribe.population += effects.people
  if (effects.silex > 0 && choice.materials) {
    const { kind } = choice.materials
    addMaterial(state.tribe.materials, kind, effects.silex)
  }
  if (effects.research > 0) advanceResearch(state, effects.research)
  if (choice.herd && camp) {
    const herd = arrivingHerd(state, camp, choice.herd.kind, choice.herd.sizeFactor)
    if (herd) {
      state.herds.push(herd)
      at = herd
    } else effects.herd = 0
  }
  syncMembers(state)
  emit(state, { type: 'chosen', event, choice: choice.id, expired, ...effects }, at)
}

/** Un troupeau arrive sur la terre ferme, à quelques jours de marche du camp. */
function arrivingHerd(
  state: GameState,
  camp: Camp,
  kind: AnimalKind,
  sizeFactor: number,
): Herd | null {
  const { min, max } = EVENT_RULES_GLOBAL.herdDistance
  for (let attempt = 0; attempt < 24; attempt++) {
    const angle = state.eventRng.range(0, Math.PI * 2)
    const dist = state.eventRng.range(min, max)
    const x = Math.floor(camp.x + Math.cos(angle) * dist) + 0.5
    const y = Math.floor(camp.y + Math.sin(angle) * dist) + 0.5
    if (!inBounds(state.world, Math.floor(x), Math.floor(y))) continue
    if (!isPassable(state.world, Math.floor(x), Math.floor(y))) continue
    const size = Math.round(ANIMAL_RULES[kind].herdSize * sizeFactor)
    // Les troupeaux ont leur propre suite d'identifiants (voir placeHerds).
    const id = state.herds.reduce((m, h) => Math.max(m, h.id), 0) + 1
    return { id, kind, x, y, size, goal: { x, y } }
  }
  return null
}

/** Une cellule du territoire du joueur sans gisement, tirée au sort. */
function heldSpot(state: GameState): { x: number; y: number } | null {
  const { owner, width } = state.territory
  const taken = new Set(state.deposits.map((d) => d.y * width + d.x))
  const spots: number[] = []
  for (let i = 0; i < owner.length; i++) if (owner[i] === PLAYER && !taken.has(i)) spots.push(i)
  if (spots.length === 0) return null
  const i = state.eventRng.pick(spots)
  return { x: i % width, y: Math.floor(i / width) }
}

/**
 * Ce que la tribu a fait ce mois-ci, activité par activité (voir content/practice.ts) : à
 * appeler après la récolte, qui fixe chasseurs et rations cueillies. Lecture seule.
 */
export function practiceMeasures(state: GameState): Record<PracticeKind, number> {
  const { owner, width, height, weights } = state.territory
  const camps = state.camps.filter((c) => c.owner === PLAYER)
  // Ce que vaut la terre tenue compte en parts : une grande tribu ne pratique pas tout.
  let land = 0
  let water = 0
  let fertility = 0
  let hills = 0
  let banks = 0
  let cells = 0
  const { river } = state.world
  for (const i of playerCells(state.territory)) {
    // Sur un fleuve ou à côté (berges).
    if (river[i] || river[i - 1] || river[i + 1] || river[i - width] || river[i + width]) banks++
    const food = weights?.[i] ?? 0
    land += food
    water += food * state.waterFood[i]!
    fertility += state.fertility[i]!
    const biome = state.world.biome[i]
    if (biome === Biome.Hills || biome === Biome.Mountain) hills++
    cells++
  }
  let silex = 0
  let metal = 0
  for (const d of state.deposits) {
    if (!heldBy(owner, width, height, d, PLAYER) || !resourceKnown(state, d.kind)) continue
    const amount = depositYield(d)
    // Une pêcherie compte comme de la nourriture de l'eau.
    if (d.kind === 'poisson') {
      water += amount
      land += amount
    } else if (d.kind === 'silex') silex += amount
    else if (d.kind === 'cuivre' || d.kind === 'etain') metal += amount
  }
  const herds = new Set<Herd>()
  for (const c of camps) for (const h of herdsSeenBy(state, c)) herds.add(h)
  const people = Math.max(1, state.tribe.population)
  const bands = Math.max(1, bandsOf(state).length)
  const gathered = camps.reduce((sum, c) => sum + (c.larder?.lastProduction ?? 0), 0)
  return {
    chasse: huntersOf(state) / people,
    cueillette: gathered / (people * TRIBE_RULES.rationPerPerson),
    peche: land > 0 ? water / land : 0,
    fleuve: cells > 0 ? banks / cells : 0,
    silex,
    marche: state.inventions.walked / (bands * STEPS_PER_MONTH),
    troupeaux: herds.size,
    fertile: cells > 0 ? fertility / cells : 0,
    relief: cells > 0 ? hills / cells : 0,
    metal,
    villages: villageCount(state),
  }
}

/**
 * Dés du prochain tirage de rang d'un savoir : un, plus un par atout (on garde le meilleur).
 * Atouts : un gisement tenu de rang B ou mieux d'un de ses matériaux, sa pratique pleine, et
 * le perfectionner (il est déjà fait). Lecture seule.
 */
export function inventionDice(
  state: GameState,
  kind: InventionKind,
): { dice: number; material: boolean; practice: boolean; perfect: boolean } {
  const { owner, width, height } = state.territory
  const minRank = RANKS.indexOf(DICE_RULES.materialRank)
  const materials = Object.keys(INVENTION_RULES[kind].cost) as ResourceKind[]
  const material = state.deposits.some(
    (d) =>
      materials.includes(d.kind) &&
      RANKS.indexOf(d.rank) >= minRank &&
      resourceKnown(state, d.kind) &&
      heldBy(owner, width, height, d, PLAYER),
  )
  const practice = practiceFull(state.inventions, kind)
  const perfect = state.inventions.ranks[kind] !== undefined
  // L'alphabet fait lire les essais des anciens : un dé de plus pour tout le reste.
  const letters =
    kind !== 'alphabet' && state.inventions.ranks.alphabet !== undefined
      ? INVENTION_EFFECTS.alphabet.dice
      : 0
  return {
    dice: 1 + Number(material) + Number(practice) + Number(perfect) + letters,
    material,
    practice,
    perfect,
  }
}

/** Rendement en plus d'un gisement, selon les inventions (0,2 = +20 %). */
function depositBonus(state: GameState, kind: ResourceKind): number {
  if (kind === 'silex')
    return inventionMean(state.inventions, 'taille') / 100 + perk(state, 'silex')
  if (kind === 'poisson')
    return (
      inventionMean(state.inventions, 'harpon') / 100 +
      inventionMean(state.inventions, 'pirogue') / 100 +
      perk(state, 'fishing')
    )
  const revealer = revealerOf(kind)
  if (revealer) return inventionMean(state.inventions, revealer) / 100
  return 0
}

/**
 * La tribu sait-elle reconnaître cette ressource ? Sinon ses gisements restent invisibles
 * et inexploités (le cuivre avant la métallurgie).
 */
export function resourceKnown(state: GameState, kind: ResourceKind): boolean {
  const by = revealerOf(kind)
  return by === undefined || state.inventions.ranks[by] !== undefined
}

/**
 * Mois de réserve en plus d'un campement : conservation (fumage), merveilles, et ses greniers
 * s'il est village ou cité (ils ne servent qu'à lui).
 */
function storageBonus(state: GameState, camp: Camp): number {
  return (
    inventionMean(state.inventions, 'fumage') +
    inventionMean(state.inventions, 'poterie') +
    inventionMean(state.inventions, 'brique') +
    perk(state, 'storage') +
    orientationBonus(state, 'storage') +
    // Un village en route emporte ses greniers.
    (camp.village || camp.convoy ? VILLAGE_RULES.storageMonths : 0) +
    (camp.city || camp.convoy === 'city' ? CITY_RULES.storageMonths : 0) +
    wonderEffect(state, 'storageMonths')
  )
}

/** La merveille est-elle sur les terres du joueur ? */
export function wonderHeld(state: GameState, wonder: Wonder): boolean {
  return state.territory.owner[wonder.y * state.world.width + wonder.x] === PLAYER
}

/** Somme d'un effet sur les merveilles que tient le joueur. */
function wonderEffect(state: GameState, effect: 'work' | 'growth' | 'storageMonths'): number {
  let sum = 0
  for (const w of state.wonders)
    if (wonderHeld(state, w)) sum += WONDER_RULES[w.kind].effect[effect] ?? 0
  return sum
}

/** Travail d'invention en plus (0,2 = +20 %) : écriture et scribes des cités. */
export function inventionBoost(state: GameState): number {
  return (
    (inventionMean(state.inventions, 'ecriture') + inventionMean(state.inventions, 'alphabet')) /
      100 +
    cityCount(state) * CITY_RULES.workBonus +
    workCount(state, 'temple') * WORK_EFFECTS.templeWork +
    wonderEffect(state, 'work') +
    perk(state, 'research') +
    orientationBonus(state, 'research') +
    toolsBonus(state.usage)
  )
}

/** Indice de la cellule sous un point du monde, borné à la carte. */
function cellOf(state: GameState, x: number, y: number): number {
  const { width, height } = state.world
  const cx = Math.min(width - 1, Math.max(0, Math.floor(x)))
  const cy = Math.min(height - 1, Math.max(0, Math.floor(y)))
  return cy * width + cx
}

/**
 * Récolte des champs du mois : chaque terre tenue près d'un village donne selon sa
 * fertilité, aux seuls mois de moisson. Une terre entre deux villages ne compte qu'une fois.
 */
export function cropsOf(state: GameState, month: number): number {
  let sum = 0
  for (const crops of fieldsOf(state, month).values()) sum += crops
  return sum
}

/** Moisson du mois de chaque village : une terre entre deux villages va au premier. */
function fieldsOf(state: GameState, month: number, self: number = PLAYER): Map<Camp, number> {
  const out = new Map<Camp, number>()
  if (!VILLAGE_RULES.harvestMonths.includes(month)) return out
  const villages = state.camps.filter((c) => c.owner === self && c.village)
  if (villages.length === 0) return out
  const { world } = state
  const { owner } = state.territory
  const r = VILLAGE_RULES.fieldRadius
  const counted = new Set<number>()
  // Les savoirs sont ceux du joueur : les peuples voisins cultivent sans eux.
  const skill = self === PLAYER ? inventionMean(state.inventions, 'agriculture') / 100 : 0
  const tools = self === PLAYER ? inventionMean(state.inventions, 'bronze') / 100 : 0
  const plough = self === PLAYER ? inventionMean(state.inventions, 'araire') / 100 : 0
  const iron = self === PLAYER ? inventionMean(state.inventions, 'fer') / 100 : 0
  const survey = self === PLAYER ? inventionMean(state.inventions, 'mathematiques') / 100 : 0
  const gifts = self === PLAYER ? perk(state, 'crops') : 0
  for (const v of villages) {
    let fertility = 0
    for (let y = Math.max(0, Math.floor(v.y - r)); y <= Math.min(world.height - 1, v.y + r); y++) {
      for (let x = Math.max(0, Math.floor(v.x - r)); x <= Math.min(world.width - 1, v.x + r); x++) {
        const i = y * world.width + x
        if (owner[i] !== self || counted.has(i)) continue
        if (Math.hypot(x + 0.5 - v.x, y + 0.5 - v.y) > r) continue
        counted.add(i)
        fertility += state.fertility[i]!
      }
    }
    out.set(
      v,
      fertility *
        VILLAGE_RULES.cropPerCell *
        (1 + skill) *
        (1 + tools) *
        (1 + plough) *
        (1 + iron) *
        (1 + survey) *
        (1 + gifts),
    )
  }
  return out
}

/** Réserve maximale d'un campement du joueur, conservation et greniers compris. */
export function campCapacity(state: GameState, camp: Camp): number {
  return storageCapacity(camp.members ?? 0, storageBonus(state, camp))
}

/** Réserve maximale de la tribu : la somme de celles de ses campements. */
export function foodCapacity(state: GameState): number {
  let sum = 0
  for (const c of state.camps) if (c.owner === PLAYER) sum += campCapacity(state, c)
  return sum
}

/** Vivres de toute la tribu : la somme des réserves de ses campements. */
export function foodOf(state: GameState): number {
  let sum = 0
  for (const c of state.camps) if (c.owner === PLAYER) sum += larderOf(c).food
  return sum
}

/**
 * Bilan de toutes les réserves du joueur, pour l'affichage : sommes des vivres et des
 * mouvements du dernier mois ; `starvingMonths` est celui du campement le plus affamé.
 */
export function tribeLarder(state: GameState): Larder {
  const total = createLarder(0)
  for (const c of state.camps) {
    if (c.owner !== PLAYER) continue
    const l = larderOf(c)
    total.food += l.food
    total.growth += l.growth
    total.starvingMonths = Math.max(total.starvingMonths, l.starvingMonths)
    total.lastProduction += l.lastProduction
    total.lastConsumption += l.lastConsumption
    total.lastSpoiled += l.lastSpoiled
    total.lastCrops += l.lastCrops
    total.lastMeat += l.lastMeat
  }
  return total
}

/** Le campement du joueur le mieux pourvu (il fait les présents). */
export function richestCamp(state: GameState): Camp | undefined {
  let best: Camp | undefined
  for (const c of state.camps)
    if (c.owner === PLAYER && (!best || larderOf(c).food > larderOf(best).food)) best = c
  return best
}

/** Le campement du joueur qui a le plus de place dans sa réserve (il reçoit les échanges). */
export function roomiestCamp(state: GameState): Camp | undefined {
  let best: Camp | undefined
  let bestRoom = -Infinity
  for (const c of state.camps) {
    if (c.owner !== PLAYER) continue
    const room = campCapacity(state, c) - larderOf(c).food
    if (room > bestRoom) {
      best = c
      bestRoom = room
    }
  }
  return best
}

/** Distance sous laquelle deux campements mettent leurs vivres en commun : la roue l'allonge. */
export function shareDistance(state: GameState): number {
  return BAND_RULES.shareDistance + inventionMean(state.inventions, 'roue')
}

/**
 * Les campements proches se retrouvent et mettent leurs vivres en commun : chacun en garde
 * selon la place de sa réserve. Loin des autres, un campement vit de ce qu'il a.
 */
export function poolLarders(state: GameState): void {
  const camps = state.camps.filter((c) => c.owner === PLAYER)
  const reach = shareDistance(state)
  // Avec les lois, villages et cités se secourent où qu'ils soient.
  const lawful = state.inventions.ranks.lois !== undefined
  const near = (a: Camp, b: Camp) =>
    (lawful && a.village && b.village) || Math.hypot(a.x - b.x, a.y - b.y) < reach
  const seen = new Set<Camp>()
  for (const start of camps) {
    if (seen.has(start)) continue
    seen.add(start)
    const group = [start]
    for (let k = 0; k < group.length; k++)
      for (const c of camps)
        if (!seen.has(c) && near(c, group[k]!)) {
          seen.add(c)
          group.push(c)
        }
    if (group.length < 2) continue
    const food = group.reduce((sum, c) => sum + larderOf(c).food, 0)
    const room = group.map((c) => campCapacity(state, c))
    const total = room.reduce((a, b) => a + b, 0)
    group.forEach((c, i) => (larderOf(c).food = (food * room[i]!) / total))
  }
}

/** Le gisement est-il exploité par le joueur ? */
export function depositHeld(state: GameState, deposit: Deposit): boolean {
  const { owner, width, height } = state.territory
  return heldBy(owner, width, height, deposit, PLAYER)
}

/**
 * Un campement envoie ses chasseurs (voir plannedHunters) : chacun tente sa chance sur le
 * plus proche des troupeaux qu'il voit (pas les plus dangereux), et la viande va à sa
 * réserve. Ils rentrent dès qu'elle suffit à finir le mois réserve pleine.
 *
 * Une bande qui voit du gibier chasse d'abord, même réserve pleine : la viande fait les repas
 * du mois et la cueillette ne prend que le reste, ce qui ménage ses terres (elle migre
 * moins). Un village, réserve pleine, laisse ses chasseurs au camp : ses terres ne s'usent
 * pas. Rend le nombre de chasseurs partis (ils ne cueillent pas ce mois-ci).
 */
function hunt(state: GameState, camp: Camp, available: number, bonus: TribeBonus): number {
  const { world, rng, faunaRng } = state
  const larder = larderOf(camp)
  camp.hunters = 0
  const members = camp.members ?? 0
  const stocked = larder.food >= campCapacity(state, camp)
  if (stocked && camp.village) return 0
  // Les troupeaux ne bougent pas pendant la chasse : on ne les cherche qu'une fois.
  const seen = herdsSeenBy(state, camp)
  if (!seen.some(safePrey)) return 0
  // Ce qu'il faut rapporter pour finir le mois réserve pleine, repas compris.
  const full = () => campCapacity(state, camp) + (camp.members ?? 0) * TRIBE_RULES.rationPerPerson
  const rate = TRIBE_RULES.gatherPerPerson * (bonus.efficiency ?? 1) * (1 + bonus.gather)
  const planned = plannedHunters(
    members,
    full() - larder.food,
    available * (1 + bonus.gather),
    rate,
  )
  camp.hunters = planned
  for (let i = planned; i > 0 && (camp.members ?? 0) > 0; i--) {
    const target = full()
    if (larder.food >= target) break
    const prey = seen.find((herd) => herd.size > 0 && safePrey(herd))
    if (!prey) break
    const rules = ANIMAL_RULES[prey.kind]
    // Le propulseur éloigne le chasseur de la bête : le danger baisse.
    const thrower = inventionStat(state.inventions, 'propulseur')
    const safety = Math.min(
      0.95,
      huntSafety(state.inventions, thrower ? rollStat(thrower, rng) : 0) + perk(state, 'safety'),
    )
    if (rng.next() < rules.danger * (1 - safety)) {
      loseMember(state, camp)
      camp.hunters--
      emit(state, { type: 'hunterKilled', animal: prey.kind }, camp)
      continue
    }
    // Dégâts de l'arme du moment, rapportés à ceux des mains nues.
    const weapon = inventionStat(state.inventions, 'lance') ?? INVENTION_WORK.bareDamage
    const bow = inventionStat(state.inventions, 'arc')
    const power =
      hunterPower(state.inventions, rollStat(weapon, rng), bow ? rollStat(bow, rng) : 0) *
      (1 + perk(state, 'hunt'))
    if (rng.next() < rules.catchChance * power) {
      prey.size--
      const lost = Math.floor(larder.food + rules.meat - target)
      const kept = Math.min(rules.meat, target - larder.food)
      larder.food += kept
      larder.lastMeat += kept
      // Partis réserve pleine, ils ne chassaient que les repas : le surplus n'étonne personne.
      if (lost >= 1 && !stocked) emit(state, { type: 'meatLost', amount: lost })
      flee(prey, world, faunaRng, camp, HUNT_RULES.fleeDistance)
    }
  }
  return camp.hunters
}

/** Le plus proche des troupeaux de mammouths que ce campement voit, s'il y en a un. */
export function mammothSeenBy(state: GameState, camp: Camp): Herd | undefined {
  return herdsSeenBy(state, camp).find((h) => h.kind === 'mammouth' && h.tamedBy === undefined)
}

/** Pourquoi ce campement ne peut pas partir chasser le mammouth maintenant, ou null. */
export function cannotHuntMammoth(state: GameState, camp: Camp | undefined): string | null {
  if (!camp || camp.owner !== PLAYER) return 'Aucun campement choisi'
  if (camp.convoy) return 'Pas en plein déménagement'
  if (!mammothSeenBy(state, camp)) return 'Aucun mammouth en vue'
  if (mammothHunters(camp.members ?? 0) < MAMMOTH_HUNT.minHunters)
    return `Il faut au moins ${MAMMOTH_HUNT.minHunters} chasseurs (${MAMMOTH_HUNT.minHunters * 2} personnes)`
  const rest = (camp.mammothAt ?? -Infinity) + MAMMOTH_HUNT.restMonths - state.clock.tick
  if (rest > 0) return `Les chasseurs se refont (encore ${rest} mois)`
  return null
}

/**
 * La grande chasse : la lance et l'arc sont tirés pour ce coup-ci, chaque chasseur risque sa
 * vie (davantage si la bête charge). Réussie, elle remplit la réserve et fait naître.
 */
function huntMammoth(state: GameState, camp: Camp): void {
  const { world, rng, faunaRng, inventions } = state
  const prey = mammothSeenBy(state, camp)!
  const hunters = mammothHunters(camp.members ?? 0)
  const spear = inventionStat(inventions, 'lance') ?? INVENTION_WORK.bareDamage
  const bow = inventionStat(inventions, 'arc')
  const power = hunterPower(inventions, rollStat(spear, rng), bow ? rollStat(bow, rng) : 0)
  const success = rng.next() < mammothChance(hunters, power)
  const thrower = inventionStat(inventions, 'propulseur')
  const risk =
    (success ? MAMMOTH_HUNT.dangerSuccess : MAMMOTH_HUNT.dangerFailure) *
    (1 - huntSafety(inventions, thrower ? rollStat(thrower, rng) : 0))
  let killed = 0
  for (let i = 0; i < hunters; i++) if (rng.next() < risk) killed++
  // Il reste toujours quelqu'un au camp.
  killed = Math.min(killed, (camp.members ?? 0) - 1)
  for (let i = 0; i < killed; i++) loseMember(state, camp)
  let meat = 0
  let lost = 0
  if (success) {
    const larder = larderOf(camp)
    meat = Math.floor(
      Math.max(0, Math.min(MAMMOTH_HUNT.meat, campCapacity(state, camp) - larder.food)),
    )
    lost = MAMMOTH_HUNT.meat - meat
    larder.food += meat
    larder.growth += (camp.members ?? 0) * MAMMOTH_HUNT.feastGrowth
    prey.size--
    state.herds = state.herds.filter((h) => h.size > 0)
  }
  flee(prey, world, faunaRng, camp, HUNT_RULES.fleeDistance)
  camp.mammothAt = state.clock.tick
  emit(state, { type: 'mammothHunt', success, hunters, killed, meat, lost }, camp)
}

/**
 * Les troupeaux décimés disparaissent, les autres se reforment (plus vite s'ils sont gardés).
 * Un troupeau dont le village n'est plus redevient sauvage ; avec l'élevage, chaque village
 * apprivoise le plus proche des troupeaux qu'il voit (voir `INVENTION_EFFECTS.elevage`).
 */
function tendHerds(state: GameState): void {
  state.herds = state.herds.filter((h) => h.size > 0)
  const { herdsPerVillage, regrowthFactor } = INVENTION_EFFECTS.elevage
  for (const herd of state.herds) {
    if (herd.tamedBy !== undefined && !herderOf(state, herd)) delete herd.tamedBy
    regrow(herd, state.faunaRng, herd.tamedBy === undefined ? 1 : regrowthFactor)
  }
  if (!state.inventions.ranks.elevage) return
  for (const camp of state.camps) {
    if (camp.owner !== PLAYER || !camp.village) continue
    let kept = state.herds.filter((h) => h.tamedBy === camp.id).length
    for (const herd of herdsSeenBy(state, camp)) {
      if (kept >= herdsPerVillage) break
      if (!safePrey(herd)) continue
      herd.tamedBy = camp.id
      kept++
      emit(state, { type: 'herdTamed', campId: camp.id, animal: herd.kind }, camp)
    }
  }
}

/** Le village du joueur qui garde ce troupeau, s'il existe encore. */
function herderOf(state: GameState, herd: Herd): Camp | undefined {
  if (herd.tamedBy === undefined) return undefined
  return state.camps.find((c) => c.id === herd.tamedBy && c.owner === PLAYER && c.village)
}

/** Où paît un troupeau apprivoisé (autour de son village) ; undefined s'il est sauvage. */
function pastureOf(state: GameState, herd: Herd): Pasture | undefined {
  const home = herderOf(state, herd)
  return home && { x: home.x, y: home.y, roam: INVENTION_EFFECTS.elevage.roam }
}

/**
 * Viande que les troupeaux d'un village lui donnent ce mois-ci : tant de rations par bête
 * (la statistique de l'élevage). Les bêtes ne meurent pas : on prend les jeunes et le lait.
 */
export function rearedMeat(state: GameState, camp: Camp): number {
  const perHead = inventionMean(state.inventions, 'elevage')
  if (perHead <= 0) return 0
  let heads = 0
  for (const h of state.herds) if (h.tamedBy === camp.id) heads += h.size
  return heads * perHead
}

/** Le joueur voit-il ce troupeau en ce moment ? */
export function herdVisible(state: GameState, herd: Herd): boolean {
  const i = Math.floor(herd.y) * state.world.width + Math.floor(herd.x)
  return state.fog.cells[i] === Visibility.Visible
}

/** Ce que l'on compte de la partie pour l'objectif et le score. */
export function tallyOf(state: GameState): Tally {
  const ranks = Object.values(state.inventions.ranks).filter((r): r is Rank => r !== undefined)
  return {
    population: state.tribe.population,
    territoryCells: territoryOf(state),
    camps: state.camps.filter((c) => c.owner === PLAYER).length,
    inventions: ranks,
    years: state.clock.tick / 12,
    villages: villageCount(state),
    cities: cityCount(state),
  }
}

function territoryOf(state: GameState): number {
  return state.territory.ownerCells[PLAYER] ?? 0
}

/** Score courant ; après une victoire, il garde le bonus gagné ce jour-là. */
export function currentScore(state: GameState): number {
  const won = state.outcome?.type === 'victory' ? state.outcome.tick / 12 : null
  return (
    scoreOf(tallyOf(state), won) +
    wonderScore(state) +
    milestoneScore(state) +
    workCount(state, 'temple') * WORK_EFFECTS.templeScore
  )
}

/** Points des objectifs d'ère (hors le premier, payé par la victoire) et des défis. */
function milestoneScore(state: GameState): number {
  let score = 0
  for (const key of Object.keys(state.milestones))
    if (key.startsWith('defi:')) score += SCORE_RULES.perChallenge
    else if (key !== `ere:${FIRST_ERA.id}`) score += SCORE_RULES.perEraGoal
  return score
}

/** L'ère dont la tribu vise l'objectif : la première qui ne l'a pas encore, ou null. */
export function goalEra(state: GameState): EraRules | null {
  return ERAS.find((e) => state.milestones[`ere:${e.id}`] === undefined) ?? null
}

/** Fige le bilan d'une ère et le présente ; une partie jouée par les IA ne s'arrête pas. */
function reportEra(state: GameState, era: EraRules): void {
  const tick = state.clock.tick
  state.milestones[`ere:${era.id}`] = tick
  if (state.options.autopilot || state.options.spectator) return
  state.report = {
    era: era.id,
    tick,
    population: state.tribe.population,
    inventions: Object.keys(state.inventions.ranks).length,
    score: currentScore(state),
  }
  state.clock.paused = true
}

/** Ce que mesure un défi en ce moment. */
export function challengeHave(state: GameState, fact: ChallengeFact): number {
  switch (fact) {
    case 'calmWinters':
      return state.winter.calm
    case 'depositsHeld':
      return state.deposits.filter((d) => resourceKnown(state, d.kind) && depositHeld(state, d))
        .length
    case 'metalsHeld':
      return new Set(
        state.deposits
          .filter((d) => (d.kind === 'cuivre' || d.kind === 'etain') && depositHeld(state, d))
          .map((d) => d.kind),
      ).size
    default:
      return achievementFacts(state)[fact]
  }
}

/** Défis ouverts : ceux des ères atteintes, pas encore relevés. */
export function openChallenges(state: GameState): ChallengeRules[] {
  const reached = ERAS.indexOf(currentEra(state.inventions.entered))
  return CHALLENGES.filter(
    (c) =>
      state.milestones[`defi:${c.id}`] === undefined &&
      ERAS.findIndex((e) => e.id === c.era) <= reached,
  )
}

/** Verse la récompense des défis relevés ce mois-ci. */
function takeChallenges(state: GameState): void {
  for (const c of openChallenges(state)) {
    if (challengeHave(state, c.fact) < c.atLeast) continue
    state.milestones[`defi:${c.id}`] = state.clock.tick
    if (c.food) changeStocks(state, c.food, 'capacity')
    if (c.materials) {
      const { kind, amount } = c.materials
      addMaterial(state.tribe.materials, kind, amount)
    }
    emit(state, { type: 'challenge', id: c.id, name: c.name })
  }
}

/** Au printemps, l'hiver passé compte s'il n'a pas connu la famine. */
function countWinter(state: GameState): void {
  const month = state.clock.tick % 12
  const hungry = state.camps.some((c) => c.owner === PLAYER && (c.larder?.starvingMonths ?? 0) > 0)
  if (SEASON_RULES.hiver.months.includes(month)) state.winter.hungry ||= hungry
  if (month !== SEASON_RULES.printemps.months[0]) return
  state.winter.calm = state.winter.hungry ? 0 : state.winter.calm + 1
  state.winter.hungry = false
}

/**
 * Le climat bascule au mois où l'année historique passe un seuil. Au réchauffement, les
 * mammouths des plaines se retirent vers le froid et d'autres troupeaux arrivent.
 */
function turnClimate(state: GameState): void {
  if (state.options.climateActs === false) return
  const phase = climatePhase(yearOfHistory(state))
  if (phase === climatePhase(yearOfHistory(state, state.clock.tick - 1))) return
  emit(state, { type: 'climate', phase })
  if (phase !== 'chaud') return
  const { world } = state
  state.herds = state.herds.filter((h) => {
    if (h.kind !== 'mammouth') return true
    const biome = world.biome[cellOf(state, h.x, h.y)]
    return biome === Biome.Tundra || biome === Biome.Ice
  })
  const rng = createRng(`rechauffement:${world.seed}`)
  let id = state.herds.reduce((m, h) => Math.max(m, h.id), 0) + 1
  for (const herd of placeHerds(world, rng))
    if (herd.kind !== 'mammouth' && rng.next() < CLIMATE_ACTS.newHerds)
      state.herds.push({ ...herd, id: id++ })
}

/** Points des merveilles tenues. */
function wonderScore(state: GameState): number {
  return state.wonders.filter((w) => wonderHeld(state, w)).length * WONDER_PLACEMENT.score
}

/** Ce que mesurent les succès, relevé sur la partie. */
export function achievementFacts(state: GameState): AchievementFacts {
  const met = state.peoples.filter((p) => p.met)
  return {
    camps: state.camps.filter((c) => c.owner === PLAYER).length,
    villages: villageCount(state),
    cities: cityCount(state),
    population: state.tribe.population,
    peoplesMet: met.length,
    // La meilleure humeur (alliée), d'après les données.
    allies: met.filter((p) => p.ally).length,
    rankS: Object.values(state.inventions.ranks).filter((r) => r === 'S').length,
    wonders: state.wonders.filter((w) => wonderHeld(state, w)).length,
    inventions: Object.keys(state.inventions.ranks).length,
  }
}

/** Annonce les succès gagnés ce mois-ci. */
function reward(state: GameState): void {
  for (const id of unlockAchievements(
    state.achievements,
    achievementFacts(state),
    state.clock.tick,
  ))
    emit(state, {
      type: 'achievement',
      id,
      name: ACHIEVEMENTS.find((a) => a.id === id)!.name,
    })
}

/** Défaite si la tribu a disparu, victoire la première fois que l'objectif de l'ère est atteint. */
function judge(state: GameState): void {
  if (state.outcome?.type === 'defeat') return
  if (state.tribe.population <= 0) {
    state.outcome = { type: 'defeat', tick: state.clock.tick, score: currentScore(state) }
    state.clock.paused = true
    emit(state, { type: 'defeat' })
    return
  }
  const era = goalEra(state)
  if (!era || !goalReached(era.goal, tallyOf(state))) return
  if (era.id !== FIRST_ERA.id) {
    reportEra(state, era)
    emit(state, { type: 'eraGoal', era: era.id })
  } else if (!state.outcome) {
    const tick = state.clock.tick
    state.outcome = {
      type: 'victory',
      tick,
      score: scoreOf(tallyOf(state), tick / 12) + wonderScore(state) + milestoneScore(state),
    }
    // La partie continue après le bilan.
    reportEra(state, era)
    emit(state, { type: 'victory' })
  }
}
