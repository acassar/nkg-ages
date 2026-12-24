/**
 * La partie : l'état, les commandes et le temps, rangés par domaine. Le reste du moteur
 * n'importe que d'ici.
 */
export type {
  NewGameOptions,
  People,
  PeopleRequest,
  RaidParty,
  MissionParty,
  Camp,
  PlayerTribe,
  CampRef,
  GameEvent,
  ChoiceEffects,
  Dilemma,
  Outcome,
  Annal,
  EraReport,
  SkipStop,
  GameState,
} from './state'
export { emit } from './news'
export {
  huntersIn,
  defendersIn,
  larderOf,
  huntersOf,
  atCamp,
  nameCamps,
  bandsOf,
  bandsOwnedBy,
  campEfficiency,
  tribeEfficiency,
  syncMembers,
  villageCount,
  cityCount,
  workCount,
  buildingCount,
} from './camps'
export {
  orientationBonus,
  perk,
  resourceKnown,
  wonderHeld,
  inventionBoost,
  depositHeld,
} from './bonuses'
export {
  storedFood,
  campCapacity,
  foodCapacity,
  foodOf,
  tribeLarder,
  richestCamp,
  roomiestCamp,
  shareDistance,
  poolLarders,
} from './larders'
export {
  startYear,
  refreshYear,
  yearAt,
  playerYearAt,
  tribeYear,
  yearOfHistory,
  climatePhaseOf,
  climateFactor,
  climateOf,
} from './climate'
export { pendingOrientation, orientationsOf, cannotOrient } from './orientations'
export {
  postureBonus,
  postureOpen,
  postureWait,
  spreadOf,
  cannotSetPosture,
  type Spread,
} from './posture'
export { campComfort, campCrowding, epidemicFactor } from './comfort'
export { cannotSplit, bandAbundance, riverCrossCost } from './movement'
export {
  relocationCost,
  cannotRelocate,
  cannotBuildVillage,
  colonistDemand,
  playerColonistDemand,
  colonistFoodNeed,
  cannotRaiseColonists,
  maxCities,
  cannotBuildCity,
  cannotBuildWork,
  cannotConstruct,
  buildingPlaces,
} from './settlements'
export { seaFoodOf, refreshFertility, cropsOf } from './fields'
export { birthOutlook, forageFactors } from './outlook'
export type { BirthOutlook, ForageFactors } from './outlook'
export {
  plannedHunters,
  mammothSeenBy,
  cannotHuntMammoth,
  rearedMeat,
  herdVisible,
} from './hunting'
export { practiceMeasures, inventionDice } from './research'
export { smokeOf } from './sight'
export {
  missionsOpen,
  missionOf,
  missionHint,
  missionMonths,
  cannotSendMission,
  NO_ROUTE,
} from './missions'
export {
  cannotGift,
  cannotTrade,
  tradeRate,
  tradeFood,
  personalityOf,
  buyPrice,
  cannotBuy,
  closeCamps,
  cannotFeast,
  moodOf,
} from './relations'
export { requestCost, refusedCost } from './requests'
export {
  planRaid,
  launchRaid,
  raidMonths,
  campDefense,
  allySupport,
  cannotPayRaid,
  exposedWork,
} from './raids'
export { choiceEffects, cannotChoose } from './dilemmas'
export {
  tallyOf,
  currentScore,
  goalEra,
  challengeHave,
  openChallenges,
  achievementFacts,
} from './milestones'
export {
  victoriesOpen,
  victoryProgress,
  contestedPath,
  reachablePeoples,
  type VictoryProgress,
  type VictoryStep,
} from './victory'
export { START_CHOICES, createGame, clampIndex } from './create'
export { advance, step, clearDirty } from './turn'
export { applyCommand } from './apply'
export { cannotFightEpidemic, startEpidemic } from './epidemics'
