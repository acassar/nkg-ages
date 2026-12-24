/** API publique du moteur. Les autres couches n'importent que d'ici. */
export { milestonesOf } from './journal/milestones'
export type { Command, CommandResult } from './commands'
export {
  SPEEDS,
  MONTHS_PER_SECOND,
  STEPS_PER_MONTH,
  stepsDue,
  stepsPerSecond,
  dateOfTick,
  isSpeed,
} from './core/clock'
export type { Speed, ClockState, GameDate } from './core/clock'
export type { Rect } from './core/geometry'
export { unionRect } from './core/geometry'
export { Biome, BIOMES, BIOME_COUNT, isWater } from './content/biomes'
export type { BiomeId } from './content/biomes'
export { ERAS, ERA_GATE, FIRST_ERA, SCORE_RULES, eraIndex, eraWith } from './content/eras'
export {
  VICTORIES,
  VICTORY_ERA,
  victoryRules,
  CONTEST_RULES,
  type VictoryFact,
  type VictoryId,
  type VictoryRules,
} from './content/victories'
export type { EraId } from './content/eras'
export { Visibility } from './fog/fog'
export { PLAYER, NO_OWNER } from './territory/territory'
export { TRIBE_RULES } from './content/tribe'
export { BRANCHES, INVENTION_KINDS, INVENTION_RULES, INVENTION_WORK } from './content/inventions'
export type { BranchId, InventionKind } from './content/inventions'
export {
  cannotQueue,
  cannotStart,
  eraGate,
  eraReached,
  inventionStat,
  inventionMean,
  isSecret,
  keyOf,
  knowledgeEra,
  nextCost,
  pathTo,
  planPath,
  practiceFull,
  practiceLevel,
  practicedShare,
  discoveryOf,
  workPerMonth,
} from './inventions/inventions'
export {
  DICE_RULES,
  DISCOVERY_RULES,
  PRACTICE_KINDS,
  PRACTICE_PACE,
  PRACTICE_RULES,
} from './content/practice'
export type { PracticeKind } from './content/practice'
export { SKIP_RULES } from './content/skip'
export { CAMP_RULES } from './content/camps'
export { MISSIONS, MISSION_KINDS, MISSION_RULES, type MissionKind } from './content/missions'
export { BAND_RULES } from './content/bands'
export { ANIMAL_KINDS, ANIMAL_RULES, HUNT_RULES } from './content/fauna'
export type { AnimalKind } from './content/fauna'
export type { Herd } from './fauna/fauna'
export { RANKS, RANK_RULES } from './content/rarity'
export type { Rank } from './content/rarity'
export { MATERIAL_CAP, RESOURCE_KINDS, RESOURCE_RULES } from './content/resources'
export { FEAST_RULES, MATERIAL_USES, USAGE_RULES, USE_RULES } from './content/usages'
export type { MaterialUse } from './content/usages'
export { createUsage, feastCost, monthlyNeed, wearOut } from './usages/usages'
export type { UsageState } from './usages/usages'
export { EXPLORE_RULES } from './content/units'
export { bandSight, herdsSeenBy } from './bands/sight'
export type { ResourceKind } from './content/resources'
export { depositYield } from './resources/deposits'
export { rankOdds, rollRank, rollRankWithDice, statAt, rollStat } from './rarity/rarity'
export type { RankedStat } from './rarity/rarity'
export type { Deposit } from './resources/deposits'
export { storageCapacity } from './tribe/tribe'
export type { TribeState, Larder } from './tribe/tribe'
export {
  createGame,
  applyCommand,
  advance,
  step,
  clearDirty,
  startYear,
  depositHeld,
  resourceKnown,
  foodCapacity,
  campCapacity,
  foodOf,
  tribeLarder,
  larderOf,
  herdVisible,
  currentScore,
  tallyOf,
  bandsOf,
  bandAbundance,
  campEfficiency,
  tribeEfficiency,
  cannotSplit,
  cannotChoose,
  cannotFeast,
  choiceEffects,
  storedFood,
  huntersIn,
  birthOutlook,
  forageFactors,
  defendersIn,
  plannedHunters,
  huntersOf,
  climateOf,
  tribeYear,
  yearAt,
  cannotGift,
  cannotTrade,
  cannotBuy,
  cannotPayRaid,
  requestCost,
  campDefense,
  planRaid,
  launchRaid,
  raidMonths,
  exposedWork,
  buyPrice,
  tradeFood,
  closeCamps,
  moodOf,
  cannotBuildVillage,
  cannotRaiseColonists,
  playerColonistDemand,
  villageCount,
  cannotBuildCity,
  cannotBuildWork,
  cannotConstruct,
  buildingPlaces,
  buildingCount,
  workCount,
  campComfort,
  campCrowding,
  epidemicFactor,
  personalityOf,
  maxCities,
  cityCount,
  cannotRelocate,
  relocationCost,
  inventionBoost,
  inventionDice,
  practiceMeasures,
  wonderHeld,
  achievementFacts,
  cropsOf,
  goalEra,
  victoriesOpen,
  victoryProgress,
  contestedPath,
  refusedCost,
  reachablePeoples,
  openChallenges,
  challengeHave,
  climatePhaseOf,
  climateFactor,
  yearOfHistory,
  perk,
  START_CHOICES,
  cannotHuntMammoth,
  cannotOrient,
  postureBonus,
  postureOpen,
  postureWait,
  spreadOf,
  cannotSetPosture,
  tradeRate,
  pendingOrientation,
  orientationsOf,
  orientationBonus,
  mammothSeenBy,
  smokeOf,
  missionsOpen,
  missionOf,
  missionHint,
  missionMonths,
  cannotSendMission,
  NO_ROUTE,
  atCamp,
} from './game'
export type {
  MissionParty,
  GameState,
  SkipStop,
  CampRef,
  GameEvent,
  NewGameOptions,
  Camp,
  Outcome,
  Annal,
  VictoryProgress,
  VictoryStep,
  Dilemma,
  ChoiceEffects,
  People,
  PlayerTribe,
  RaidParty,
  EraReport,
  BirthOutlook,
  ForageFactors,
} from './game'
export { goalSteps, goalReached, scoreOf } from './score/score'
export type { Tally, GoalStep } from './score/score'
export type { World } from './world/world'
export { SEASON_KINDS, SEASON_RULES, CLIMATE_RULES } from './content/seasons'
export type { SeasonKind } from './content/seasons'
export { seasonOf, seasonalYield, climateAmplitude, spoilage } from './climate/seasons'
export { saveGame, loadGame, SAVE_VERSION } from './save/save'
export type { SaveData } from './save/save'
export { VILLAGE_RULES, FERTILITY, RELOCATION_RULES } from './content/villages'
export { RICHNESS_RULES } from './content/richness'
export { YEAR_RULES } from './content/years'
export { CITY_RULES } from './content/cities'
export { WONDER_RULES, WONDER_KINDS, WONDER_PLACEMENT } from './content/wonders'
export type { WonderKind } from './content/wonders'
export { EVENT_KINDS, EVENT_RULES, EVENT_RULES_GLOBAL } from './content/events'
export type { EventKind } from './content/events'
export { DILEMMAS, CHOICE_RULES } from './content/choices'
export type { ChoiceId, ChoiceRules, DilemmaRules } from './content/choices'
export { PEOPLE_RULES, PEOPLE_NAMES } from './content/peoples'
export {
  RELATION_RULES,
  ALLY_RULES,
  MOODS,
  BUYABLE_KINDS,
  type BuyableKind,
} from './content/relations'
export { WORK_RULES } from './content/works'
export {
  BUILDING_KINDS,
  BUILDING_PLACES,
  BUILDING_RULES,
  type BuildingKind,
} from './content/buildings'
export { RAID_RULES } from './content/raids'
export { assault, exposureOf, repelOdds, tributeFor } from './raids/raids'
export { TRIBUTE_KINDS, type TributeKind } from './content/raids'
export { WORLD_SIZES, GAME_SETUP } from './content/setup'
export { PEOPLE_COLORS, EMBLEMS, IDENTITY_RULES, PEOPLE_NAME_IDEAS } from './content/identity'
export type { PeopleColor, Emblem } from './content/identity'
export { identityOf } from './tribe/identity'
export type { Identity } from './tribe/identity'
export type { WorldSize } from './content/setup'
export { ACHIEVEMENTS } from './content/achievements'
export { currentEra, historicalYear, historicalEra, historyGap } from './history/history'
export type { EraTicks } from './history/history'
export { CLIMATE_ACTS, CLIMATE_PHASES, type ClimatePhase } from './content/climateActs'
export { climatePhase, climateStrength, climateYield, climateSwing } from './climate/acts'
export { CHALLENGES, type ChallengeRules, type ChallengeFact } from './content/challenges'
export { PROPERTIES, PROPERTY_RANK, type Property } from './content/properties'
export { propertyOf, propertyBonus } from './inventions/properties'
export { safePrey } from './bands/sight'
export * from './hunting/mammoth'
export { MAMMOTH_HUNT } from './content/fauna'
export { sameLand } from './units/path'
export { frontierTarget } from './units/explore'
export { REQUEST_RULES, REQUESTS, type RequestKind } from './content/requests'
export {
  ORIENTATIONS,
  orientationRules,
  type OrientationId,
  type OrientationRules,
  type OrientationEffect,
} from './content/orientations'
export {
  POSTURES,
  POSTURE_RULES,
  SPREAD_RULES,
  postureRules,
  type PostureId,
} from './content/postures'
export { cannotFightEpidemic } from './game'
export { careCost } from './epidemics/epidemics'
export { EPIDEMIC_RULES, type EpidemicResponse } from './content/epidemics'
