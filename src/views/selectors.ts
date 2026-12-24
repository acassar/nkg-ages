import {
  Biome,
  climateOf,
  tribeYear,
  campDefense,
  cannotGift,
  cannotFeast,
  feastCost,
  monthlyNeed,
  FEAST_RULES,
  MATERIAL_USES,
  USE_RULES,
  cannotHuntMammoth,
  mammothSeenBy,
  smokeOf,
  mammothOdds,
  huntSafety,
  inventionMean,
  MAMMOTH_HUNT,
  cannotPayRaid,
  cannotSendMission,
  missionHint,
  missionOf,
  missionsOpen,
  MISSIONS,
  MISSION_KINDS,
  MISSION_RULES,
  STEPS_PER_MONTH,
  type MissionParty,
  cannotFightEpidemic,
  careCost,
  EPIDEMIC_RULES,
  exposureOf,
  requestCost,
  REQUEST_RULES,
  REQUESTS,
  raidMonths,
  assault,
  exposedWork,
  repelOdds,
  tributeFor,
  TRIBUTE_KINDS,
  type TributeKind,
  cannotTrade,
  cannotBuy,
  buyPrice,
  tradeFood,
  BUYABLE_KINDS,
  closeCamps,
  moodOf,
  RELATION_RULES,
  cannotBuildVillage,
  cannotRaiseColonists,
  playerColonistDemand,
  cannotRelocate,
  relocationCost,
  RELOCATION_RULES,
  villageCount,
  VILLAGE_RULES,
  RICHNESS_RULES,
  YEAR_RULES,
  cannotBuildCity,
  cannotBuildWork,
  cannotConstruct,
  buildingPlaces,
  campCrowding,
  epidemicFactor,
  personalityOf,
  maxCities,
  cityCount,
  inventionBoost,
  inventionDice,
  practiceFull,
  practiceLevel,
  practicedShare,
  isSecret,
  milestonesOf,
  discoveryOf,
  rankOdds,
  PRACTICE_RULES,
  DICE_RULES,
  RANKS,
  CITY_RULES,
  WONDER_RULES,
  wonderHeld,
  ACHIEVEMENTS,
  dateOfTick,
  currentEra,
  eraIndex,
  historicalYear,
  historyGap,
  seasonOf,
  seasonalYield,
  SEASON_RULES,
  FIRST_ERA,
  goalEra,
  victoriesOpen,
  victoryProgress,
  contestedPath,
  refusedCost,
  CONTEST_RULES,
  type VictoryId,
  victoryRules,
  type VictoryFact,
  openChallenges,
  orientationRules,
  postureRules,
  postureOpen,
  postureWait,
  spreadOf,
  POSTURES,
  orientationsOf,
  challengeHave,
  climatePhaseOf,
  climateFactor,
  CLIMATE_PHASES,
  propertyOf,
  type Property,
  PLAYER,
  ANIMAL_RULES,
  cannotStart,
  cannotQueue,
  planPath,
  BRANCHES,
  ERAS,
  eraGate,
  eraReached,
  keyOf,
  knowledgeEra,
  eraWith,
  INVENTION_WORK,
  currentScore,
  goalSteps,
  tallyOf,
  BAND_RULES,
  bandAbundance,
  bandsOf,
  campEfficiency,
  cannotSplit,
  tribeEfficiency,
  depositHeld,
  resourceKnown,
  campCapacity,
  huntersIn,
  birthOutlook,
  forageFactors,
  safePrey,
  HUNT_RULES,
  TRIBE_RULES,
  larderOf,
  tribeLarder,
  INVENTION_KINDS,
  INVENTION_RULES,
  inventionStat,
  nextCost,
  statAt,
  workPerMonth,
  type RankedStat,
  herdVisible,
  depositYield,
  RESOURCE_KINDS,
  MATERIAL_CAP,
  RESOURCE_RULES,
  ALLY_RULES,
  EVENT_RULES,
  DILEMMAS,
  CHOICE_RULES,
  cannotChoose,
  choiceEffects,
  type ChoiceRules,
  type ChoiceEffects,
  type BirthOutlook,
  startYear,
  Visibility,
  type GameEvent,
  type Camp,
  type CampRef,
  type GameState,
  type SkipStop,
  type InventionKind,
  type Larder,
  type Rect,
  unionRect,
  EMBLEMS,
  PEOPLE_COLORS,
} from '@/engine'
import { capitalized, storyOf } from './chronicle'
import { WORK_KINDS, WORK_RULES, type WorkKind } from '@/engine/content/works'
import { BUILDING_KINDS, BUILDING_RULES, type BuildingKind } from '@/engine/content/buildings'
import type { ChallengeFact } from '@/engine/content/challenges'
import type { ResourceKind } from '@/engine/content/resources'
import { alertsOf, idleReason } from './alerts'
import { campTitle } from './names'
import { cuesOf } from './sounds'
import {
  type OutcomeView,
  type VictoryView,
  BIOME_IDS,
  type BandView,
  type UsageView,
  type PostureView,
  type WhyView,
  type HerdView,
  type CampView,
  type DilemmaView,
  type LarderView,
  type DepositView,
  type InventionView,
  type TreeView,
  type SeasonView,
  type JournalCategory,
  type JournalEntryView,
  type PassageView,
  type GameView,
  type GridPatch,
  type TribeView,
  type WorldSnapshot,
  type RaidView,
  type MissionView,
  type CampMissionsView,
  type EpidemicView,
} from './types'

// Les identifiants exposés aux vues doivent rester ceux du moteur.
for (const [name, id] of Object.entries(BIOME_IDS)) {
  if (Biome[name as keyof typeof Biome] !== id) throw new Error(`Biome désaligné : ${name}`)
}

/** Pas d'arrondi de l'écart à l'histoire, en années. */
const HISTORY_GAP_STEP = 50
/** Pas d'arrondi de la date : une année de jeu couvre des siècles, le mois n'a plus de sens. */
const YEAR_STEP = 10

/** « 12 000 av. J.-C. » : année historique arrondie à la dizaine, sans année 0. */
export function formatYear(year: number): string {
  let rounded = Math.round(year / YEAR_STEP) * YEAR_STEP
  if (rounded === 0) rounded = year < 0 ? -YEAR_STEP : YEAR_STEP
  const fmt = (n: number) => n.toLocaleString('fr-FR').replace(/\s/g, '\u202f')
  return rounded < 0 ? `${fmt(-rounded)} av. J.-C.` : `${fmt(rounded)} apr. J.-C.`
}

/** L'état des terres d'une bande, en mots. */
export function landOf(abundance: number): BandView['land'] {
  if (abundance < BAND_RULES.exhausted) return 'épuisées'
  if (abundance < 0.8) return 'en baisse'
  return 'abondantes'
}

/** Vue d'une bande nomade du joueur, ou null pour un village ou un camp voisin. */
function bandView(state: GameState, camp: Camp): BandView | null {
  if (camp.owner !== PLAYER || camp.village) return null
  const abundance = bandAbundance(state, camp)
  return {
    efficiency: campEfficiency(camp),
    comfortSize: BAND_RULES.comfortSize,
    abundance,
    land: landOf(abundance),
    target: camp.target ? { ...camp.target } : null,
    path: (camp.path ?? []).map((p) => ({ x: p.x, y: p.y })),
    roaming: camp.roaming === true,
    splitBlocked: cannotSplit(state, camp),
    settlers: state.inventions.ranks.agriculture !== undefined,
    convoy: camp.convoy ?? null,
    radius: BAND_RULES.radius,
  }
}

export function buildWorldSnapshot(state: GameState): WorldSnapshot {
  const { world } = state
  // Eau sur 0..127, terre sur 128..255 : la côte tombe exactement entre 127 et 128.
  const elevation = new Uint8Array(world.elevation.length)
  for (let i = 0; i < elevation.length; i++) {
    const e = Math.max(-1, Math.min(1, world.elevation[i]!))
    elevation[i] = e >= 0 ? 128 + Math.round(e * 127) : 127 + Math.round(e * 127)
  }
  return {
    seed: world.seed,
    width: world.width,
    height: world.height,
    elevation,
    biome: world.biome.slice(),
    river: world.river.slice(),
    ...yieldGrids(state),
  }
}

/**
 * Vue de la partie. `full` envoie les grilles entières (début de partie, rechargement),
 * sinon seulement les zones modifiées depuis le dernier envoi.
 */
/** Une nouvelle parle d'elle-même ; les deux autres arrêts demandent un mot. */
const SKIP_NOTES: Readonly<Record<SkipStop, string | null>> = {
  nouvelle: null,
  arrivee: 'Une bande est arrivée.',
  limite: 'Rien de notable depuis dix ans : le temps s’arrête.',
}

export function buildGameView(state: GameState, full = false): GameView {
  const { month } = dateOfTick(state.clock.tick, startYear())
  const { dateLabel, eraName, historyGap } = historyView(state, state.clock.tick)
  const whole: Rect = { x: 0, y: 0, w: state.world.width, h: state.world.height }
  return {
    identity: {
      name: state.identity.name,
      color: PEOPLE_COLORS[state.identity.color].hex,
      emblem: EMBLEMS[state.identity.emblem].path,
    },
    tick: state.clock.tick,
    speed: state.clock.speed,
    paused: state.clock.paused,
    skipping: state.skip !== null && !state.clock.paused,
    skipNote: state.skipStop ? SKIP_NOTES[state.skipStop] : null,
    dateLabel,
    eraName,
    historyGap,
    season: seasonView(state, month),
    raids: raidViews(state),
    missions: missionViews(state),
    epidemic: epidemicView(state),
    camps: state.camps
      .filter((c) => c.owner === PLAYER || known(state, c.x, c.y))
      .map((c) => ({
        id: c.id,
        name:
          c.owner === PLAYER
            ? // Avec l'agriculture, toute bande peut fonder un village : ce sont des « Colons ».
              campTitle(c, state.inventions.ranks.agriculture !== undefined)
            : null,
        x: c.x,
        y: c.y,
        mine: c.owner === PLAYER,
        sick: state.epidemics.current?.sick.some((s) => s.campId === c.id) ?? false,
        village: c.village === true,
        city: c.city === true,
        people: state.peoples.find((p) => p.owner === c.owner)?.name ?? null,
        upgrade: upgradeOf(state, c),
        works: worksOf(state, c),
        buildings: buildingsOf(state, c),
        // En mode spectateur, on voit aussi combien vivent dans les camps des voisins.
        members: c.owner === PLAYER || state.options.spectator ? (c.members ?? 0) : null,
        band: bandView(state, c),
        colonists: colonistsOf(state, c),
        relocation: relocationOf(state, c),
        mammoth: mammothView(state, c),
        missions: campMissions(state, c),
        larder: larderView(state, c),
        idle: idleReason(state, c)?.text ?? null,
        why: whyView(state, c),
      })),
    fog: patchOf(fogOf(state), state.world.width, full ? whole : state.fog.dirty),
    territory: territoryPatch(
      state,
      full ? whole : changed(state.territory.dirty, state.fog.dirty),
    ),
    abundance: abundancePatch(state, full ? whole : state.abundanceDirty),
    // Une question a son propre panneau : pas de message en plus par-dessus.
    notices: state.events.filter((e) => e.type !== 'dilemma').map((e) => noticeOf(state, e)),
    journal: journalViews(state, full ? state.journal : state.fresh),
    journalFull: full,
    origin: originView(state),
    passage: passageView(state),
    cues: cuesOf(state.events),
    tribe: tribeView(state),
    deposits: depositViews(state),
    wonders: state.wonders
      .filter((w) => known(state, w.x + 0.5, w.y + 0.5))
      .map((w) => ({
        kind: w.kind,
        name: WONDER_RULES[w.kind].name,
        description: WONDER_RULES[w.kind].description,
        x: w.x + 0.5,
        y: w.y + 0.5,
        held: wonderHeld(state, w),
      })),
    inventions: inventionViews(state),
    tree: treeView(state),
    signs: signViews(state),
    herds: state.herds
      .filter((h) => state.options.spectator === true || herdVisible(state, h))
      .map((h) => ({
        id: h.id,
        kind: h.kind,
        name: ANIMAL_RULES[h.kind].name,
        x: h.x,
        y: h.y,
        size: h.size,
        tame: h.tamedBy !== undefined,
        meat: ANIMAL_RULES[h.kind].meat,
        danger: dangerOf(ANIMAL_RULES[h.kind].danger),
        hunted: safePrey(h),
      })),
    score: currentScore(state),
    achievements: ACHIEVEMENTS.map((a) => ({
      id: a.id,
      name: a.name,
      description: a.description,
      done: state.achievements[a.id] !== undefined,
    })),
    hint: hintOf(state),
    dilemma: dilemmaView(state),
    alerts: alertsOf(state),
    ...goalViews(state),
    orientations: ERAS.flatMap((era) => {
      const rules = state.orientations[era.id] && orientationRules(state.orientations[era.id]!)
      return rules ? [{ id: rules.id, name: rules.name, gain: rules.gain }] : []
    }),
    challenges: openChallenges(state)
      // Un défi qui répète une ligne de l'objectif n'est pas montré deux fois.
      .filter((c) => {
        const key = CHALLENGE_GOALS[c.fact]
        return !key || goalEra(state)?.goal[key] !== c.atLeast
      })
      .slice(0, 3)
      .map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        have: Math.min(challengeHave(state, c.fact), c.atLeast),
        need: c.atLeast,
        reward: c.materials
          ? `${c.materials.amount} ${RESOURCE_RULES[c.materials.kind].name.toLowerCase()}`
          : `réserves +${Math.round((c.food ?? 0) * 100)} %`,
      })),
    report: state.report
      ? {
          era: eraWith(
            ERAS.find((e) => e.id === state.report!.era)!,
            'de',
          ),
          dateLabel: historyView(state, state.report.tick).dateLabel,
          population: state.report.population,
          inventions: state.report.inventions,
          score: state.report.score,
        }
      : null,
    peoples: state.peoples
      .filter((p) => p.met && p.tribe.population > 0)
      .map((p) => ({
        id: p.owner,
        name: p.name,
        population: Math.max(10, Math.round(p.tribe.population / 10) * 10),
        temper: {
          name: personalityOf(state, p).name,
          hint: personalityOf(state, p).hint,
        },
        relation: Math.round(p.relation),
        mood: p.ally ? 'Allié' : moodOf(p.relation),
        ally: p.ally
          ? 'Vous voyez leurs terres et ils viennent défendre vos campements proches'
          : null,
        giftCost: `${RELATION_RULES.giftFood} rations`,
        giftBlocked: cannotGift(state, p),
        trade: `${RELATION_RULES.tradeSilex} silex → ${tradeFood(state, p)} rations`,
        tradeBlocked: cannotTrade(state, p),
        // Avec la monnaie seulement : on achète les métaux qu'on ne tient pas.
        buys: state.inventions.ranks.monnaie
          ? BUYABLE_KINDS.map((kind) => ({
              kind,
              name: RESOURCE_RULES[kind].name,
              price: `${buyPrice(state)} rations → ${RELATION_RULES.buyAmount} ${RESOURCE_RULES[kind].name.toLowerCase()}`,
              blocked: cannotBuy(state, p, kind),
            }))
          : [],
        tension:
          closeCamps(state, p.owner) > 0 ? 'Vos campements sont trop proches des leurs' : null,
      })),
    victories: victoryViews(state),
    outcome: outcomeView(state),
  }
}

const VICTORY_LABELS: Readonly<Record<VictoryFact, string>> = {
  inventions: 'Savoirs',
  temples: 'Grands temples',
  land: 'Terres du monde (%)',
  cities: 'Cités',
  allies: 'Voisins alliés',
  works: 'Ouvrages bâtis',
  wonders: 'Merveilles tenues',
}

const resources = (cost: Partial<Record<ResourceKind, number>>): string =>
  (Object.entries(cost) as [ResourceKind, number][])
    .map(([kind, n]) => `${n} ${RESOURCE_RULES[kind].name.toLowerCase()}`)
    .join(' et ')

/** Comment avancer sur chaque condition d'une voie. */
const VICTORY_HINTS: Readonly<Record<VictoryFact, string>> = {
  inventions: 'Faites chaque savoir au moins une fois (panneau des savoirs).',
  temples: `Dans vos cités, ${resources(WORK_RULES.temple.cost)} chacun. Gardez-les : en outils, ils s’usent.`,
  land: 'Fondez des villages loin les uns des autres : leurs terres s’étendent.',
  cities: 'Changez des villages en cités.',
  allies: `Présents et fêtes jusqu’à ${ALLY_RULES.from} de relation. Un peuple d’outre-mer jamais rencontré ne compte pas.`,
  works: 'Remparts, aqueducs et grands temples, village par village.',
  wonders: 'Tenez le site d’une merveille sur vos terres.',
}

function victoryViews(state: GameState): VictoryView[] {
  // La partie gagnée, il n'y a plus rien à tenir.
  if (!victoriesOpen(state) || state.outcome) return []
  const contested = contestedPath(state)
  return victoryProgress(state).map(({ rules, steps, met, months, repairLeft }) => ({
    id: rules.id,
    name: rules.name,
    years: rules.years,
    held: Math.floor(months / 12),
    met,
    contest: rules.id === contested ? contestText(state, rules.id) : null,
    repairLeft,
    steps: steps.map((s) => ({
      label: VICTORY_LABELS[s.fact],
      have: s.have,
      need: s.need,
      done: s.have >= s.need,
      hint: VICTORY_HINTS[s.fact],
    })),
  }))
}

function contestText(state: GameState, path: VictoryId): string | null {
  if (path === 'concorde')
    return 'Vos alliés vous mettent à l’épreuve : ils demandent plus souvent, et un refus les blesse deux fois plus.'
  if (state.options.peaceful) return null
  const rival = state.peoples.find((p) => p.rival)
  const who = rival ? `Le ${rival.name}, votre rival, et les` : 'Les'
  return `${who} voisins sans alliance veulent la briser : leurs pillards visent ce qui la porte. Un tribut accordé les retient.`
}

/** Ce qu'on leur dit des voisins quand une voie se met à être disputée. */
function contestedNotice(path: VictoryId, rival?: string): string {
  const { name } = victoryRules(path)
  return path === 'concorde'
    ? `Voie « ${name} » : vos alliés veulent savoir ce que vaut votre parole. Leurs demandes se font pressantes.`
    : `Voie « ${name} » : la nouvelle court.${rival ? ` Le ${rival} se dresse contre vous :` : ''} vos voisins sans alliance vont tenter de la briser.`
}

function outcomeView(state: GameState): OutcomeView | null {
  const outcome = state.outcome
  if (!outcome) return null
  const rules = outcome.path && victoryRules(outcome.path)
  const people = state.identity.name
  return {
    type: outcome.type,
    score: outcome.score,
    dateLabel: historyView(state, outcome.tick).dateLabel,
    title: rules ? rules.title : 'Défaite',
    text: rules ? `Le ${people} ${rules.story}` : `Le dernier membre du ${people} s’est éteint.`,
    closed: outcome.closed === true,
    annals: state.annals.map((a) => ({
      year: a.tick / 12,
      population: a.population,
      territory: a.territory,
      inventions: a.inventions,
    })),
  }
}

/** Les défis qui comptent la même chose qu'une ligne d'objectif, et cette ligne. */
const CHALLENGE_GOALS: Partial<Record<ChallengeFact, 'camps' | 'villages' | 'cities'>> = {
  camps: 'camps',
  villages: 'villages',
  cities: 'cities',
}

/** L'objectif en vue : celui de la première ère qui ne l'a pas encore atteint. */
function goalViews(state: GameState): Pick<GameView, 'goal' | 'goalEra' | 'goalLate'> {
  const era = goalEra(state)
  if (!era) return { goal: [], goalEra: null, goalLate: false }
  return {
    goalEra: eraWith(era, 'de'),
    goalLate: eraIndex(era.id) < eraIndex(currentEra(state.inventions.entered).id),
    goal: goalSteps(era.goal, tallyOf(state)).map((s) => ({
      label: GOAL_LABELS[s.kind],
      have: s.have,
      need: s.need,
      done: s.have >= s.need,
    })),
  }
}

const PERKS: Record<Property['effect'], string> = {
  hunt: 'chasse',
  safety: 'danger de la chasse',
  gather: 'cueillette',
  storage: 'conservation',
  growth: 'natalité',
  shield: 'pertes de famine',
  speed: 'vitesse des bandes',
  silex: 'silex',
  fishing: 'pêche',
  research: 'recherche',
  crops: 'récolte',
}

/** « Lance perçante : chasse +25 % » ; le danger et les pertes, eux, baissent. */
function propertyText(property: Property | null): string | null {
  if (!property) return null
  const { name, effect, value } = property
  const down = effect === 'safety' || effect === 'shield'
  const amount =
    effect === 'storage' ? `+${value} mois` : `${down ? '−' : '+'}${Math.round(value * 100)} %`
  return `${name} : ${PERKS[effect]} ${amount}`
}

/** Saison en cours et son effet sur la cueillette, selon le climat des campements. */
function seasonView(state: GameState, month: number): SeasonView {
  const kind = seasonOf(month)
  const year = tribeYear(state)
  const phase = climatePhaseOf(state)
  return {
    climate: phase && phase !== 'repit' ? CLIMATE_PHASES[phase] : null,
    kind,
    name: SEASON_RULES[kind].name,
    gather: Math.round(seasonalYield(month, climateOf(state)) * year * climateFactor(state) * 100),
    year: Math.round(year * 100),
    yearLabel:
      Math.abs(year - 1) < YEAR_RULES.noticeAt ? null : year > 1 ? 'bonne année' : 'année maigre',
  }
}

const GOAL_LABELS = {
  population: 'Habitants',
  camps: 'Campements',
  inventions: 'Inventions',
  villages: 'Villages',
  cities: 'Cités',
}

/** Date historique, ère de la tribu et son écart à l'histoire, au tick donné. */
function historyView(
  state: GameState,
  tick: number,
): Pick<GameView, 'dateLabel' | 'eraName' | 'historyGap'> {
  const entered = state.inventions.entered
  const year = historicalYear(tick, entered)
  const era = currentEra(Object.fromEntries(Object.entries(entered).filter(([, t]) => t <= tick)))
  return {
    dateLabel: formatYear(year),
    eraName: era.name,
    historyGap: roundGap(historyGap(year, era)),
  }
}

/** Écart à l'histoire arrondi à 50 ans ; en deçà, on ne le signale pas. */
function roundGap(gap: number): number {
  return Math.round(gap / HISTORY_GAP_STEP) * HISTORY_GAP_STEP
}

/** Lignes du journal, datées et rédigées. */
function journalViews(state: GameState, entries: GameState['journal']): JournalEntryView[] {
  if (entries.length === 0) return []
  const milestones = milestonesOf(state.journal)
  const who = `le ${state.identity.name}`
  return entries.map((entry) => {
    const { dateLabel, eraName } = historyView(state, entry.tick)
    const story = milestones.has(entry.id) ? storyOf(who, entry.event) : null
    return {
      id: entry.id,
      date: `${SEASON_RULES[seasonOf(dateOfTick(entry.tick, startYear()).month)].name.toLowerCase()}, ${dateLabel}`,
      category: categoryOf(entry.event),
      kind: entry.event.type,
      text: noticeOf(state, entry.event),
      target: entry.at ? { ...entry.at } : null,
      year: dateLabel,
      chapter: eraName,
      story: story && { ...story, text: capitalized(story.text) },
    }
  })
}

function originView(state: GameState): GameView['origin'] {
  const { dateLabel, eraName } = historyView(state, 0)
  return {
    year: dateLabel,
    chapter: eraName,
    text: `Le ${state.identity.name} allume ses premiers feux et se met en marche.`,
  }
}

function passageView(state: GameState): PassageView | null {
  const { entered, ranks } = state.inventions
  const era = currentEra(entered)
  const tick = entered[era.id]
  if (era.id === FIRST_ERA.id || tick === undefined) return null
  const then = historyView(state, tick)
  return {
    era: era.id as PassageView['era'],
    name: era.name,
    sub: era.sub,
    dateLabel: then.dateLabel,
    previous: historyView(state, tick - 1).eraName,
    population: state.tribe.population,
    inventions: Object.keys(ranks).length,
    historyGap: then.historyGap,
    opens: INVENTION_KINDS.filter(
      (kind) =>
        INVENTION_RULES[kind].era === era.id &&
        ranks[kind] === undefined &&
        !isSecret(state.inventions, kind),
    ).map((kind) => INVENTION_RULES[kind].name),
    choices: orientationsOf(era.id).map(({ id, name, gain }) => ({ id, name, gain })),
    chosen: state.orientations[era.id] ?? null,
  }
}

function categoryOf(event: GameEvent): JournalCategory {
  switch (event.type) {
    case 'famine':
    case 'raid':
    case 'raidComing':
    case 'epidemicStarted':
    case 'hunterKilled':
    case 'bandGaveUp':
    case 'missionLost':
    case 'defeat':
      return 'danger'
    case 'mammothHunt':
      return event.success ? 'tribu' : 'danger'
    case 'rare':
    case 'dilemma':
      return EVENT_RULES[event.event].harmful ? 'danger' : 'monde'
    case 'chosen':
      return 'tribu'
    case 'invented':
    case 'discovered':
    case 'eraReached':
    case 'oriented':
      return 'savoir'
    case 'postured':
    case 'missionReturned':
      return 'tribu'
    case 'alliance':
    case 'request':
    case 'requestAnswered':
    case 'peopleMet':
    case 'riverCrossed':
    case 'peopleGone':
    case 'smoke':
    case 'abandonedCamp':
    case 'raidPaid':
    case 'raidEscaped':
    case 'epidemicEnded':
    case 'year':
    case 'winter':
    case 'climate':
      return 'monde'
    case 'relocated':
    case 'feast':
    case 'herdTamed':
    case 'achievement':
    case 'eraGoal':
    case 'challenge':
    case 'victory':
    case 'pathStarted':
    case 'pathBroken':
    case 'pathContested':
    case 'pathPeril':
    case 'meatLost':
      return 'tribu'
  }
}

const TRIBUTE_NOUNS: Readonly<Record<TributeKind, string>> = {
  vivres: 'rations',
  silex: 'silex',
  cuivre: 'cuivre',
  etain: 'étain',
}

function tributeLabel(amount: number, kind: TributeKind): string {
  return `${amount} ${TRIBUTE_NOUNS[kind]}`
}

const deadText = (killed: number) => `${killed} des vôtres ${killed > 1 ? 'sont tués' : 'est tué'}`

/** Ce que coûterait l'assaut si la troupe arrivait maintenant : gagné, ou perdu. */
function raidForecast(
  state: GameState,
  camp: Camp,
  raiders: number,
  aim?: VictoryId,
): Pick<RaidView, 'odds' | 'ifRepelled' | 'ifOverrun'> {
  const defense = campDefense(state, camp)
  const odds = repelOdds(defense, raiders)
  const outcome = (roll: number) =>
    assault(
      camp.members ?? 0,
      defense,
      raiders,
      larderOf(camp).food,
      roll,
      exposureOf(state.tribe.population),
    )
  const work = exposedWork(camp, aim)
  return {
    odds: Math.round(odds * 100),
    ifRepelled: { killed: outcome(0).killed },
    // Un tirage à 1 n'est jamais sous la chance de repousser : c'est la défaite.
    ifOverrun: {
      killed: outcome(1).killed,
      stolen: outcome(1).stolen,
      burned: work ? builtName(work) : null,
      sacked: (aim === 'territoire' || aim === 'concorde') && camp.city === true,
    },
  }
}

/** L'épidémie en cours et ce qu'on peut lui opposer. */
function epidemicView(state: GameState): EpidemicView | null {
  const current = state.epidemics.current
  if (!current) return null
  const sick = state.camps.filter((c) => current.sick.some((s) => s.campId === c.id))
  const first = sick[0]
  if (!first) return null
  const harvest = Math.round((1 - EPIDEMIC_RULES.isolation.harvest) * 100)
  return {
    places: sick.length,
    target: { x: first.x, y: first.y },
    killed: current.killed,
    responses: [
      {
        id: 'soigner',
        label: `Soigner (${careCost(state.tribe.population)} rations)`,
        effect: `${Math.round((1 - EPIDEMIC_RULES.care.mortality) * 100)} % de morts en moins`,
        done: current.cared,
        blocked: cannotFightEpidemic(state, 'soigner'),
      },
      {
        id: 'isoler',
        label: 'Fermer les chemins',
        effect: `Le mal gagne bien moins vite ; récoltes −${harvest} %`,
        done: current.isolated,
        blocked: cannotFightEpidemic(state, 'isoler'),
      },
    ],
  }
}

/** Les pillards en marche, avec ce qu'on peut leur opposer. */
function raidViews(state: GameState): RaidView[] {
  return state.raids.flatMap((party) => {
    const camp = state.camps.find((c) => c.id === party.campId)
    const people = state.peoples.find((p) => p.owner === party.owner)
    if (!camp || !people) return []
    const odds = repelOdds(campDefense(state, camp), party.size)
    return [
      {
        id: party.id,
        x: party.x,
        y: party.y,
        people: people.name,
        aim: party.aim ? victoryRules(party.aim).name : null,
        size: party.size,
        months: raidMonths(state, party),
        targetId: camp.id,
        target: { x: camp.x, y: camp.y },
        defense: odds >= 0.65 ? 'solide' : odds >= 0.35 ? 'incertaine' : 'faible',
        canFlee: !camp.village,
        ...raidForecast(state, camp, party.size, party.aim),
        tributes: TRIBUTE_KINDS.filter(
          (kind) => kind === 'vivres' || (state.tribe.materials[kind] ?? 0) > 0,
        ).map((kind) => ({
          kind,
          cost: tributeLabel(tributeFor(party.size, kind), kind),
          blocked: cannotPayRaid(state, party, kind),
        })),
      } satisfies RaidView,
    ]
  })
}

/** Mois avant qu'un groupe n'atteigne son but, ou son campement. */
function missionEta(state: GameState, party: MissionParty): number {
  const to = party.target ?? party
  const distance = Math.hypot(to.x - party.x, to.y - party.y)
  return Math.max(1, Math.ceil(distance / (MISSION_RULES.speed * STEPS_PER_MONTH)))
}

function missionLabel(state: GameState, party: MissionParty): string {
  const months = missionEta(state, party)
  return `${MISSIONS[party.kind].name} : ${party.returning ? 'retour' : 'arrivée'} dans environ ${months} mois`
}

function missionViews(state: GameState): MissionView[] {
  return state.missions.map((m) => ({
    id: m.id,
    campId: m.campId,
    kind: m.kind,
    x: m.x,
    y: m.y,
    target: { ...(m.target ?? m.goal) },
    size: m.size,
    returning: m.returning,
    label: missionLabel(state, m),
  }))
}

function campMissions(state: GameState, camp: Camp): CampMissionsView | null {
  if (camp.owner !== PLAYER || !missionsOpen(state)) return null
  const party = missionOf(state, camp.id)
  return {
    options: MISSION_KINDS.map((kind) => ({
      kind,
      name: MISSIONS[kind].name,
      hint: missionHint(kind),
      blocked: cannotSendMission(state, camp, kind),
    })),
    active: party
      ? { id: party.id, label: missionLabel(state, party), recallable: !party.returning }
      : null,
  }
}

function missionNotice(
  event: Extract<GameEvent, { type: 'missionReturned' | 'missionLost' }>,
): string {
  const name = MISSIONS[event.mission].name.toLowerCase()
  const home = campIn(event.camp) ?? 'votre campement'
  if (event.type === 'missionLost') return `Mission « ${name} » : personne n’est revenu à ${home}.`
  const goods = Object.entries(event.goods ?? {}).map(
    ([kind, n]) => `${n} ${RESOURCE_RULES[kind as ResourceKind].name.toLowerCase()}`,
  )
  const brought = [
    event.food > 0 ? `${event.food} rations` : null,
    ...goods,
    event.seen
      ? `des nouvelles de ${event.seen.deposits} gisement${event.seen.deposits > 1 ? 's' : ''} et ${event.seen.herds} troupeau${event.seen.herds > 1 ? 'x' : ''}`
      : null,
  ].filter((t) => t !== null)
  const result = event.name
    ? `le ${event.name} a reçu le présent`
    : brought.length
      ? brought.join(', ')
      : event.recalled
        ? 'rappelé les mains vides'
        : 'les mains vides'
  const dead = event.killed > 0 ? ` En route, ${deadText(event.killed)}.` : ''
  return `Le groupe de la mission « ${name} » rentre à ${home} : ${result}.${dead}`
}

/** Rédige un événement du moteur pour le joueur. */
function noticeOf(state: GameState, event: GameEvent): string {
  switch (event.type) {
    case 'missionReturned':
    case 'missionLost':
      return missionNotice(event)
    case 'mammothHunt':
      return mammothNotice(event)
    case 'smoke':
      return `Des fumées s’élèvent vers ${event.direction} : quelqu’un campe là-bas.`
    case 'abandonedCamp':
      return `Un camp abandonné, des foyers froids : ses occupants sont partis vers ${event.direction}.`
    case 'bandGaveUp':
      return 'La bande s’arrête : aucun chemin connu assez court ne mène à sa destination.'
    case 'feast':
      return `Grande fête : des voisins de passage restent, ${event.newcomers} bouches et bras de plus.`
    case 'relocated':
      return `${event.camp?.name ?? (event.city ? 'La cité' : 'Le village')} s’est ${event.city ? 'réinstallée' : 'réinstallé'} sur son nouveau site : ses terres vont repousser.`
    case 'victory':
      return `Victoire : ${victoryRules(event.path).title.toLowerCase()}.`
    case 'pathStarted': {
      const { name, years } = victoryRules(event.path)
      return `Voie « ${name} » : les conditions sont réunies. Tenez-les ${years} ans.`
    }
    case 'pathBroken':
      return `Voie « ${victoryRules(event.path).name} » : la condition n’a pas été rétablie, le décompte repart de zéro.`
    case 'pathContested':
      return contestedNotice(event.path, event.rival)
    case 'pathPeril':
      return `Voie « ${victoryRules(event.path).name} » en péril : une condition est tombée. ${event.months / 12} ans pour la rétablir avant de tout perdre.`
    case 'defeat':
      return 'Défaite : la tribu a disparu.'
    case 'famine':
      return event.several
        ? `Famine : la réserve de ${campIn(event.camp) ?? 'l’une de vos bandes'} est vide, les siens meurent chaque mois.`
        : 'Famine : les réserves sont vides, la tribu perd des siens chaque mois.'
    case 'oriented': {
      const rules = orientationRules(event.orientation)!
      return `La tribu suit la voie ${rules.way} : ${rules.gain.toLowerCase()}.`
    }
    case 'postured': {
      const rules = postureRules(event.posture)!
      return `Posture du peuple : ${rules.name.toLowerCase()}. ${rules.gain}.`
    }
    case 'riverCrossed':
      return `${campIn(event.camp) ?? 'Une bande'} franchit un fleuve pour la première fois.`
    case 'eraReached': {
      const era = ERAS.find((e) => e.id === event.era)!
      return `Nouvelle ère : la tribu entre ${eraWith(era, 'dans')}, de nouveaux savoirs s’ouvrent.`
    }
    case 'discovered': {
      const rules = INVENTION_RULES[event.invention]
      const why =
        event.way === 'pratique'
          ? `à force de ${PRACTICE_RULES[rules.practice!].name.toLowerCase()}, la tribu l’entrevoit`
          : 'la rumeur finit par l’apporter'
      return `Savoir découvert : ${rules.name} (${why}). Il peut désormais être cherché.`
    }
    case 'invented': {
      const rules = INVENTION_RULES[event.invention]
      const stat = statAt(rules.range, event.rank)
      const kept = event.kept ? ` (le rang ${event.kept} obtenu avant est gardé)` : ''
      const property = propertyText(propertyOf(state.world.seed, event.invention, event.rank))
      return `Invention : ${rules.name} de rang ${event.rank}, ${rules.stat.toLowerCase()} ${formatStat(stat, rules.unit)}${kept}.${property ? ` ${property}.` : ''}${event.invention === MISSION_RULES.requires ? ' Des groupes peuvent désormais partir en mission : choisissez un campement.' : ''}`
    }
    case 'rare':
      return rareNotice(event)
    case 'dilemma': {
      const rules = EVENT_RULES[event.event]
      return `${rules.name} (${rules.rank}) : ${DILEMMAS[event.event]?.story ?? ''} La tribu attend votre décision.`
    }
    case 'chosen':
      return chosenNotice(event)
    case 'alliance':
      return event.broken
        ? `L’alliance avec le ${event.name} est rompue.`
        : `Le ${event.name} devient votre allié : vous voyez ses terres, il vient vous défendre.`
    case 'request':
      return `Le ${event.name} ${REQUESTS[event.kind].title}. Ils attendent votre réponse.`
    case 'requestAnswered': {
      const how = event.expired ? ' (faute de réponse)' : ''
      return event.granted
        ? `Vous accordez au ${event.name} ce qu’il demandait. Il s’en souviendra.`
        : `Le ${event.name} repart les mains vides${how}. Il s’en souviendra.`
    }
    case 'winter':
      return `L'hiver arrive : la cueillette tombe à ${Math.round(event.yieldFactor * 100)} % jusqu'au printemps.`
    case 'year': {
      const gap = Math.round(Math.abs(event.yieldFactor - 1) * 100)
      return event.yieldFactor > 1
        ? `Bonne année : cueillette et moissons montent de ${gap} % autour de vos campements.`
        : `Année maigre : cueillette et moissons baissent de ${gap} % autour de vos campements. Les terres au bord de l'eau souffrent moins.`
    }
    case 'peopleMet':
      return `Rencontre : une de vos bandes aperçoit les terres du ${event.name}.`
    case 'raidComing':
      return `Pillards en vue : ${event.size} guerriers du ${event.name} marchent vers vous, ils arrivent dans ${event.months} mois.${event.aim ? ` Ils en veulent à votre voie « ${victoryRules(event.aim).name} ».` : ''}`
    case 'raid': {
      if (event.repelled)
        return event.killed > 0
          ? `Raid du ${event.name} : vos gens les mettent en fuite, mais ${deadText(event.killed)}.`
          : `Raid du ${event.name} : vos gens les mettent en fuite.`
      const dead = event.killed > 0 ? deadText(event.killed) : null
      const taken = [
        event.stolen > 0 ? `${event.stolen} rations` : null,
        ...Object.entries(event.goods ?? {}).map(([k, n]) => tributeLabel(n, k as TributeKind)),
      ].filter((t) => t !== null)
      // « 4 rations volées », mais « 4 rations, 2 silex volés ».
      const agreement = event.goods ? 'volés' : 'volées'
      const loot = taken.length ? `${taken.join(', ')} ${agreement}` : null
      const fire = event.burned ? `${builtName(event.burned).toLowerCase()} en cendres` : null
      const sack = event.sacked ? 'la cité est mise à sac et redevient un village' : null
      return `Raid du ${event.name} : ${[loot, dead, fire, sack].filter(Boolean).join(', ') || 'ils ne trouvent rien à prendre'}.`
    }
    case 'raidPaid':
      return `Le ${event.name} accepte votre tribut (${tributeLabel(event.amount, event.with)}) et rentre chez lui.`
    case 'epidemicStarted':
      return `Épidémie à ${event.place} : le mal gagne les maisons serrées. Il peut s’étendre aux villages voisins.`
    case 'epidemicEnded':
      return `L’épidémie s’éteint : ${event.killed} ${event.killed > 1 ? 'morts' : 'mort'} dans ${event.places} ${event.places > 1 ? 'villages' : 'village'}.`
    case 'raidEscaped':
      return `Les pillards du ${event.name} abandonnent la poursuite.`
    case 'peopleGone':
      return `Le ${event.name} a disparu : ses terres sont désertes.`
    case 'achievement':
      return `Succès : ${event.name}.`
    case 'challenge':
      return `Défi relevé : ${event.name}.`
    case 'eraGoal':
      return `Bilan : la tribu atteint l’objectif ${eraWith(
        ERAS.find((e) => e.id === event.era)!,
        'de',
      )}.`
    case 'climate':
      return event.phase === 'froid'
        ? 'Le grand froid revient : la cueillette baisse et les hivers s’allongent, pour des siècles.'
        : 'Le grand réchauffement : les terres reverdissent, les mammouths remontent vers le froid et d’autres troupeaux arrivent.'
    case 'meatLost':
      return `Chasse : la réserve est pleine, ${event.amount} rations de viande sont perdues.`
    case 'hunterKilled':
      return `Chasse : un chasseur de la bande est mort face aux ${ANIMAL_RULES[event.animal].name.toLowerCase()}.`
    case 'herdTamed':
      return `Élevage : ${event.camp?.name ?? 'un village'} apprivoise un troupeau de ${ANIMAL_RULES[event.animal].name.toLowerCase()}, qui paîtra autour de lui.`
  }
}

function mammothNotice(event: Extract<GameEvent, { type: 'mammothHunt' }>): string {
  const dead =
    event.killed === 0
      ? 'personne n’y est resté'
      : `${event.killed} ${event.killed > 1 ? 'chasseurs sont morts' : 'chasseur est mort'}`
  if (!event.success) return `Chasse au mammouth manquée : la bête charge et s’enfuit, ${dead}.`
  const lost = event.lost > 0 ? ` (${event.lost} perdues faute de place)` : ''
  return `Un mammouth abattu ! ${event.meat} rations de viande${lost}, et ${dead}.`
}

/** « Pierrefeu » ou « la bande du Renard » ; null pour un événement d'avant les noms. */
function campIn(camp: CampRef | undefined): string | null {
  if (!camp) return null
  return camp.village ? camp.name : `la bande ${camp.name}`
}

const people = (n: number) => `${n} ${n > 1 ? 'personnes' : 'personne'}`

/** Ce qu'un choix change, en bouts de phrase (« 12 rations perdues »). */
function effectsText(e: ChoiceEffects): string[] {
  const parts: string[] = []
  if (e.people > 0) parts.push(`${people(e.people)} de plus`)
  if (e.people < 0) parts.push(`${people(-e.people)} de moins`)
  if (e.food > 0) parts.push(`${e.food} rations de plus`)
  if (e.food < 0) parts.push(`${-e.food} rations de moins`)
  if (e.silex > 0) parts.push(`${e.silex} silex`)
  if (e.research > 0) parts.push(`recherche en cours +${Math.round(e.research * 100)} %`)
  if (e.herd > 0) parts.push(`un troupeau de ${e.herd} bêtes reste près du camp`)
  return parts
}

/** Ce qu'annonce un choix avant d'être fait : ses effets, et le risque s'il y en a un. */
function choiceText(state: GameState, choice: ChoiceRules): string[] {
  const parts = effectsText(choiceEffects(state, choice))
  if (choice.hunterRisk !== undefined)
    parts.push(`${Math.round(choice.hunterRisk * 10)} chances sur 10 de perdre un chasseur`)
  return parts.length ? parts : ['rien ne change']
}

function dilemmaView(state: GameState): DilemmaView | null {
  if (state.outcome?.type === 'defeat') return null
  const pending = state.dilemma
  const rules = pending && DILEMMAS[pending.event]
  if (!pending) return requestView(state)
  if (!rules) return null
  const event = EVENT_RULES[pending.event]
  return {
    id: `${pending.event}-${pending.since}`,
    title: event.name,
    rank: event.rank,
    story: rules.story,
    choices: rules.choices.map((c) => ({
      id: c.id,
      label: c.label,
      effects: choiceText(state, c),
      blocked: cannotChoose(state, c.id),
    })),
    fallback: rules.choices.find((c) => c.id === rules.fallback)!.label,
    monthsLeft: Math.max(1, CHOICE_RULES.months - (state.clock.tick - pending.since)),
  }
}

/** Une demande d'un voisin se présente comme une question : accorder ou refuser. */
function requestView(state: GameState): DilemmaView | null {
  const request = state.request
  const people = request && state.peoples.find((p) => p.owner === request.owner)
  if (!request || !people) return null
  const rules = REQUESTS[request.kind]
  const { food, silex } = requestCost(state)
  const cost = [food > 0 ? `−${food} rations` : null, silex > 0 ? `−${silex} silex` : null]
  return {
    id: `demande-${request.owner}-${request.since}`,
    title: `Le ${people.name} ${rules.title}`,
    rank: null,
    story: rules.story,
    choices: [
      {
        id: 'accorder',
        label: 'Accorder',
        effects: [
          ...cost.filter((c) => c !== null),
          `relation +${rules.granted}`,
          ...(request.kind === 'exigence'
            ? [`${CONTEST_RULES.truceMonths / 12} ans sans leurs pillards`]
            : []),
        ],
        blocked: cannotChoose(state, 'accorder'),
      },
      {
        id: 'refuser',
        label: 'Refuser',
        effects: [
          `relation −${refusedCost(state, people, request.kind)}`,
          ...(request.kind === 'exigence' ? ['leurs pillards viendront'] : []),
        ],
        blocked: null,
      },
    ],
    fallback: 'Refuser',
    monthsLeft: Math.max(1, REQUEST_RULES.months - (state.clock.tick - request.since)),
  }
}

function chosenNotice(event: Extract<GameEvent, { type: 'chosen' }>): string {
  const choice = DILEMMAS[event.event]!.choices.find((c) => c.id === event.choice)!
  const parts = effectsText(event)
  const how = event.expired ? ' (faute de réponse)' : ''
  return `${EVENT_RULES[event.event].name} : ${choice.label.toLowerCase()}${how}. ${
    parts.length ? `Bilan : ${parts.join(', ')}.` : 'Rien ne change.'
  }`
}

/** Rédige un événement rare : son nom, son rang de rareté, puis ce qu'il change. */
function rareNotice(event: Extract<GameEvent, { type: 'rare' }>): string {
  const rules = EVENT_RULES[event.event]
  const n = Math.abs(event.amount)
  const what = ((): string => {
    switch (event.event) {
      case 'abondance':
        return `les baies et le gibier abondent, ${n} rations de plus en réserve`
      case 'tempete':
        return `une tempête gâte une part de la réserve, ${n} rations perdues`
      case 'maladie':
        return `une maladie emporte ${n} ${n > 1 ? 'personnes' : 'personne'}`
      case 'nouveauxVenus':
        return `${n} ${n > 1 ? 'errants rejoignent' : 'errant rejoint'} la tribu`
      case 'migration':
        return `un grand troupeau de ${n} bêtes passe près du camp`
      case 'filon':
        return `un filon de ${RESOURCE_RULES[rules.deposit!.kind].name.toLowerCase()} de rang ${event.rank} affleure sur le territoire`
      case 'etoile':
        return `une étoile filante inspire la tribu, la recherche en cours avance d'un coup`
      // Les autres ne font que poser des questions.
      default:
        return 'rien ne change'
    }
  })()
  return `${rules.name} (${rules.rank}) : ${what}.`
}

/** Bilan du dernier mois d'une réserve : cueillette, viande et moisson, moins repas et pertes. */
function balanceOf(larder: Larder): number {
  const { lastProduction, lastMeat, lastCrops, lastConsumption, lastSpoiled } = larder
  return (
    Math.round((lastProduction + lastMeat + lastCrops - lastConsumption - lastSpoiled) * 10) / 10
  )
}

/** La réserve d'un campement du joueur et la façon dont ses gens l'ont remplie. */
function larderView(state: GameState, camp: Camp): LarderView | null {
  if (camp.owner !== PLAYER) return null
  const larder = larderOf(camp)
  const capacity = campCapacity(state, camp)
  return {
    food: Math.floor(larder.food),
    capacity: Math.floor(capacity),
    balance: balanceOf(larder),
    gathered: Math.round(larder.lastProduction * 10) / 10,
    meat: Math.round(larder.lastMeat * 10) / 10,
    starving: larder.starvingMonths > 0,
    spoiled: Math.round(larder.lastSpoiled * 10) / 10,
    hunters: huntersIn(camp),
    gatherers: Math.max(0, (camp.members ?? 0) - huntersIn(camp)),
    resting: larder.food >= capacity,
  }
}

/** Le risque d'une chasse, en un mot. */
function dangerOf(danger: number): HerdView['danger'] {
  if (danger > HUNT_RULES.maxDanger) return 'grand'
  return danger >= 0.01 ? 'réel' : 'faible'
}

const tenth = (n: number) => Math.round(n * 10) / 10

/** La fiche « Pourquoi ? » d'un campement du joueur, ou null pour un voisin. */
function whyView(state: GameState, camp: Camp): WhyView | null {
  if (camp.owner !== PLAYER) return null
  const larder = larderOf(camp)
  const all: WhyView['flows'] = [
    { id: 'cueillette', label: 'Cueillette et pêche', amount: tenth(larder.lastProduction) },
    { id: 'viande', label: 'Chasse et troupeaux', amount: tenth(larder.lastMeat) },
    { id: 'moisson', label: 'Moisson des champs', amount: tenth(larder.lastCrops) },
    { id: 'repas', label: 'Repas', amount: tenth(0 - larder.lastConsumption) },
    { id: 'pertes', label: 'Vivres gâtés', amount: tenth(0 - larder.lastSpoiled) },
  ]
  // La moisson ne concerne que les villages (ou ce qu'un convoi vient de rentrer).
  const flows = all.filter((f) => f.id !== 'moisson' || camp.village || f.amount !== 0)
  const balance = balanceOf(larder)
  const factors = forageFactors(state, camp)
  const percent = (f: number) => Math.round((f - 1) * 100)
  const { month } = dateOfTick(state.clock.tick, startYear())
  const list: WhyView['factors'] = [
    {
      id: 'saison',
      label: `Saison (${SEASON_RULES[seasonOf(month)].name.toLowerCase()})`,
      percent: percent(factors.season),
    },
    { id: 'annee', label: 'Année', percent: percent(factors.year) },
    { id: 'climat', label: 'Climat', percent: percent(factors.climate) },
    { id: 'terres', label: 'Usure des terres autour', percent: percent(factors.land) },
    { id: 'nombre', label: 'Bande trop nombreuse', percent: percent(factors.crowd) },
    { id: 'outils', label: 'Paniers et outils', percent: percent(factors.tools) },
  ]
  const outlook = birthOutlook(state, camp)
  return {
    flows,
    balance,
    reserveMonths: tenth(outlook.reserveMonths),
    emptyIn: balance < 0 ? Math.floor(larder.food / -balance) : null,
    factors: list.filter((f) => f.percent !== 0),
    births: birthsText(outlook) + crowdingText(state, camp),
  }
}

/** Les naissances en une phrase : quand, ou ce qui les empêche. */
function birthsText({ blocked, nextIn }: BirthOutlook): string {
  if (blocked === 'famine') return 'Aucune naissance : la famine frappe.'
  if (blocked === 'reserve')
    return `Aucune naissance : il faut au moins ${TRIBE_RULES.comfortMonths} mois de repas en réserve.`
  if (blocked === 'fond') return 'Aucune naissance : la réserve a fondu le mois dernier.'
  if (nextIn === null) return 'Aucune naissance en vue.'
  return `Prochaine naissance dans environ ${nextIn} mois ; une réserve pleine les rapproche.`
}

/** Ce que l'entassement ôte aux naissances, et comment y répondre ; vide si l'on est à l'aise. */
function crowdingText(state: GameState, camp: Camp): string {
  const factor = campCrowding(state, camp)
  if (factor >= 1) return ''
  const fever = epidemicFactor(state)
  const crowded = factor < fever
  const way = camp.city || !crowded ? 'un aqueduc y remédie' : 'une cité ou des colons y remédient'
  const why = crowded ? 'On s’entasse' : 'Les fièvres courent dans un pays si peuplé'
  return ` ${why} : ${Math.round((1 - factor) * 100)} % de naissances en moins (${way}).`
}

/** Les ouvrages de ce village : ceux que les savoirs permettent, bâtis ou non. */
function worksOf(state: GameState, camp: Camp): CampView['works'] {
  if (camp.owner !== PLAYER || !camp.village) return null
  return WORK_KINDS.filter((k) => state.inventions.ranks[WORK_RULES[k].requires]).map((id) => {
    const rules = WORK_RULES[id]
    return {
      id,
      name: rules.name,
      description: rules.description,
      cost: Object.entries(rules.cost)
        .map(([k, n]) => `${n} ${RESOURCE_RULES[k as ResourceKind].name.toLowerCase()}`)
        .join(' et '),
      built: camp.works?.includes(id) === true,
      blocked: cannotBuildWork(state, camp.id, id),
    }
  })
}

/** Nom d'un ouvrage ou d'un bâtiment. */
function builtName(kind: WorkKind | BuildingKind): string {
  return { ...WORK_RULES, ...BUILDING_RULES }[kind].name
}

/** Les bâtiments de ce village et ses places. */
function buildingsOf(state: GameState, camp: Camp): CampView['buildings'] {
  if (camp.owner !== PLAYER || !camp.village) return null
  return {
    places: buildingPlaces(camp),
    used: camp.buildings?.length ?? 0,
    options: BUILDING_KINDS.map((id) => {
      const rules = BUILDING_RULES[id]
      const cost = [
        `${rules.food} rations`,
        ...Object.entries(rules.cost).map(
          ([k, n]) => `${n} ${RESOURCE_RULES[k as ResourceKind].name.toLowerCase()}`,
        ),
      ]
      return {
        id,
        name: rules.name,
        description: rules.description,
        cost: cost.join(' et '),
        built: camp.buildings?.includes(id) === true,
        blocked: cannotConstruct(state, camp.id, id),
      }
    }),
  }
}

/** La grande chasse que ce campement peut tenter : ses chances et ses risques. */
function mammothView(state: GameState, camp: Camp): CampView['mammoth'] {
  if (camp.owner !== PLAYER || !mammothSeenBy(state, camp)) return null
  const odds = mammothOdds(state.inventions, camp.members ?? 0)
  const percent = (p: number) => Math.round(p * 100)
  const safety = huntSafety(state.inventions, inventionMean(state.inventions, 'propulseur'))
  const deaths = (risk: number) => Math.round(odds.hunters * risk * (1 - safety) * 10) / 10
  return {
    hunters: odds.hunters,
    chance: percent(odds.chance),
    low: percent(odds.low),
    high: percent(odds.high),
    meat: MAMMOTH_HUNT.meat,
    room: Math.max(0, Math.floor(campCapacity(state, camp) - larderOf(camp).food)),
    deathsSuccess: deaths(MAMMOTH_HUNT.dangerSuccess),
    deathsFailure: deaths(MAMMOTH_HUNT.dangerFailure),
    blocked: cannotHuntMammoth(state, camp),
  }
}

/** Les camps abandonnés reconnus, et les fumées des peuples pas encore rencontrés. */
function signViews(state: GameState): GameView['signs'] {
  const first = state.peoples[0]
  const camps = (first?.traces ?? [])
    .map((i) => state.traces[i])
    .filter((t) => t !== undefined)
    .map((t) => ({ kind: 'camp' as const, x: t.x, y: t.y }))
  const smokes = state.peoples
    .filter((p) => p.smoke)
    .map((p) => smokeOf(state, p))
    .filter((s) => s !== null)
    .map((s) => ({ kind: 'fumee' as const, ...s.at }))
  return [...camps, ...smokes]
}

/** L'usage des matériaux, proposé dès que la tribu en a eu. */
function usageView(state: GameState): UsageView | null {
  const { usage, tribe } = state
  if (Object.keys(tribe.materials).length === 0) return null
  const known = state.inventions.ranks.bronze !== undefined
  const units = (kind: 'silex' | 'cuivre' | 'etain') =>
    `${monthlyNeed(kind, tribe.population).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ${RESOURCE_RULES[kind].name.toLowerCase()}`
  const cost = feastCost(tribe.population)
  return {
    options: MATERIAL_USES.map((id) => ({
      id,
      ...USE_RULES[id],
      current: usage.use === id,
    })),
    monthly: (known ? (['silex', 'cuivre', 'etain'] as const) : (['silex'] as const))
      .map(units)
      .join(', '),
    equipped: Math.round(usage.power * 100),
    bronze: known ? Math.round(usage.bronze * 100) : null,
    feast: {
      cost: `${cost.silex} silex et ${cost.food} rations`,
      gain: `${Math.ceil(tribe.population * FEAST_RULES.newcomers)} nouveaux venus, et l’amitié des voisins rencontrés`,
      blocked: cannotFeast(state),
    },
  }
}

function postureView(state: GameState): PostureView | null {
  if (!postureOpen(state)) return null
  const spread = spreadOf(state)
  const wait = postureWait(state)
  return {
    options: POSTURES.map(({ id, name, gain }) => ({
      id,
      name,
      gain,
      current: state.posture.id === id,
    })),
    blocked: wait > 0 ? `Le peuple vient de changer : encore ${wait} mois` : null,
    settlements: spread.settlements,
    capacity: spread.capacity,
    birthsLost: Math.round((1 - spread.births) * 100),
    researchLost: Math.round((1 - spread.research) * 100),
  }
}

/** La tribu, arrondie pour l'affichage. Ses vivres n'y sont pas : chaque bande a les siens. */
function tribeView(state: GameState): TribeView {
  const { tribe } = state
  const larder = tribeLarder(state)
  return {
    population: tribe.population,
    starving: larder.starvingMonths > 0,
    materials: RESOURCE_KINDS.filter((k) => tribe.materials[k] !== undefined).map((k) => ({
      kind: k,
      name: RESOURCE_RULES[k].name,
      amount: Math.floor(tribe.materials[k]!),
      cap: MATERIAL_CAP[k] ?? null,
    })),
    usage: usageView(state),
    posture: postureView(state),
    camps: state.camps.filter((c) => c.owner === PLAYER).length,
    bands: bandsOf(state).length,
    efficiency: tribeEfficiency(state),
    villages: villageCount(state),
    farming: state.inventions.ranks.agriculture !== undefined,
    villageCost: VILLAGE_RULES.foodCost,
    villageBlocked: cannotBuildVillage(state),
    cities: cityCount(state),
    maxCities: maxCities(state),
    cityCost: `${CITY_RULES.foodCost} rations et ${CITY_RULES.copperCost} cuivre`,
    cityBlocked: cannotBuildCity(state),
    crops: Math.round(larder.lastCrops),
  }
}

/** Colons que ce village du joueur peut lever, ou null pour une bande ou un voisin. */
function colonistsOf(state: GameState, camp: Camp): CampView['colonists'] {
  if (camp.owner !== PLAYER || !camp.village) return null
  return {
    count: VILLAGE_RULES.colonists,
    cost: `${VILLAGE_RULES.colonists} habitants et ${VILLAGE_RULES.colonistFood + playerColonistDemand(state).outfit} rations`,
    blocked: cannotRaiseColonists(state, camp),
  }
}

/** Déménagement possible de ce village du joueur, ou null pour une bande ou un voisin. */
function relocationOf(state: GameState, camp: Camp): CampView['relocation'] {
  if (camp.owner !== PLAYER || !camp.village) return null
  const cost = relocationCost(camp)
  return {
    cost:
      cost.copper > 0 ? `${cost.food} rations et ${cost.copper} cuivre` : `${cost.food} rations`,
    blocked: cannotRelocate(state, camp),
    reach: RELOCATION_RULES.reach,
    spacing: VILLAGE_RULES.foundDistance,
    blockers: state.camps
      .filter(
        (c) => c !== camp && (c.owner === PLAYER ? c.village === true : known(state, c.x, c.y)),
      )
      .map((c) => ({ x: c.x, y: c.y })),
  }
}

/** Ce que devient ce campement du joueur s'il grandit : village, puis cité. */
function upgradeOf(state: GameState, camp: Camp): CampView['upgrade'] {
  if (camp.owner !== PLAYER || camp.city) return null
  // Un village en route se réinstalle sans payer : il l'a fait au départ.
  if (camp.convoy)
    return { to: 'village', cost: 'déjà payé', blocked: cannotBuildVillage(state, camp.id) }
  if (!camp.village)
    return {
      to: 'village',
      cost: `${VILLAGE_RULES.foodCost} rations`,
      blocked: cannotBuildVillage(state, camp.id),
    }
  return {
    to: 'city',
    cost: `${CITY_RULES.foodCost} rations et ${CITY_RULES.copperCost} cuivre`,
    blocked: cannotBuildCity(state, camp.id),
  }
}

/** Gisements que le joueur a déjà vus. */
function depositViews(state: GameState): DepositView[] {
  const cells = fogOf(state)
  const { width } = state.world
  return state.deposits
    .filter((d) => cells[d.y * width + d.x] !== Visibility.Unknown && resourceKnown(state, d.kind))
    .map((d) => ({
      id: d.id,
      kind: d.kind,
      name: RESOURCE_RULES[d.kind].name,
      category: RESOURCE_RULES[d.kind].category,
      x: d.x + 0.5,
      y: d.y + 0.5,
      rank: d.rank,
      held: depositHeld(state, d),
      yield: Math.round(depositYield(d) * 10) / 10,
    }))
}

function changed(a: Rect | null, b: Rect | null): Rect | null {
  return b ? unionRect(a, b) : a
}

/** Cellule déjà découverte par le joueur (vue ou déjà vue). */
function known(state: GameState, x: number, y: number): boolean {
  const i = Math.floor(y) * state.world.width + Math.floor(x)
  return fogOf(state)[i] !== Visibility.Unknown
}

/**
 * Brouillard que montre la vue. En mode spectateur (option de partie), toute la carte est en
 * vue : le joueur voit vivre les peuples voisins. Le moteur, lui, garde le vrai brouillard,
 * qui règle ce que sait la tribu : la partie se joue de la même façon.
 */
const spectatorFog = new WeakMap<GameState, Uint8Array>()
function fogOf(state: GameState): Uint8Array {
  if (!state.options.spectator) return state.fog.cells
  let cells = spectatorFog.get(state)
  if (!cells) {
    cells = new Uint8Array(state.fog.cells.length).fill(Visibility.Visible)
    spectatorFog.set(state, cells)
  }
  return cells
}

/**
 * Propriétaires de la zone modifiée, sans rien trahir : sous le brouillard inconnu, les terres
 * d'un peuple voisin restent blanches. La zone suit aussi le brouillard, pour qu'elles
 * paraissent dès qu'on les découvre.
 */
function territoryPatch(state: GameState, rect: Rect | null): GridPatch | null {
  const patch = patchOf(state.territory.owner, state.world.width, rect)
  if (!patch) return null
  const cells = fogOf(state)
  for (let y = 0; y < patch.h; y++) {
    for (let x = 0; x < patch.w; x++) {
      const k = y * patch.w + x
      if (
        patch.data[k]! > PLAYER &&
        cells[(patch.y + y) * state.world.width + patch.x + x] === Visibility.Unknown
      )
        patch.data[k] = 0
    }
  }
  return patch
}

/** Rations que vaut le haut de chaque échelle de rendement (255). */
export function yieldScale() {
  return {
    food: RICHNESS_RULES.viewMax * BAND_RULES.yieldPerCell,
    crops: (1 + RICHNESS_RULES.riverFertility) * VILLAGE_RULES.cropPerCell,
  }
}

/** Grilles de rendement du monde, codées sur 0..255 selon `yieldScale`. */
function yieldGrids(state: GameState) {
  const scale = yieldScale()
  const encode = (values: ArrayLike<number>, factor: number, max: number) => {
    const out = new Uint8Array(values.length)
    for (let i = 0; i < out.length; i++)
      out[i] = Math.round(Math.min(1, Math.max(0, (values[i]! * factor) / max)) * 255)
    return out
  }
  const weights = state.territory.weights ?? new Float32Array(state.fertility.length)
  return {
    food: encode(weights, BAND_RULES.yieldPerCell, scale.food),
    crops: encode(state.fertility, VILLAGE_RULES.cropPerCell, scale.crops),
    yieldScale: scale,
  }
}

/** Abondance de la zone modifiée, en octets (255 : intacte). */
export function abundancePatch(state: GameState, rect: Rect | null): GridPatch | null {
  if (!rect || rect.w <= 0 || rect.h <= 0) return null
  const { width } = state.world
  const data = new Uint8Array(rect.w * rect.h)
  for (let y = 0; y < rect.h; y++) {
    for (let x = 0; x < rect.w; x++) {
      const a = state.abundance[(rect.y + y) * width + rect.x + x]!
      data[y * rect.w + x] = Math.round(Math.min(1, Math.max(0, a)) * 255)
    }
  }
  return { ...rect, data }
}

export function patchOf(cells: Uint8Array, width: number, rect: Rect | null): GridPatch | null {
  if (!rect || rect.w <= 0 || rect.h <= 0) return null
  const data = new Uint8Array(rect.w * rect.h)
  for (let y = 0; y < rect.h; y++) {
    const start = (rect.y + y) * width + rect.x
    data.set(cells.subarray(start, start + rect.w), y * rect.w)
  }
  return { ...rect, data }
}

const statNumber = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })

/** « 5,2 ± 1,1 », avec l'unité de la statistique. */
export function formatStat(stat: RankedStat, unit: string): string {
  // « 1 case » au singulier : le français n'accorde qu'à partir de 2.
  const word = unit === 'cases' && Math.abs(stat.mean) < 2 ? 'case' : unit
  const suffix = unit === '' ? '' : unit === '%' ? ' %' : ` ${word}`
  const spread = stat.spread > 0 ? ` ± ${statNumber.format(stat.spread)}` : ''
  const sign = (unit === '%' || unit === 'cases') && stat.mean > 0 ? '+' : ''
  return `${sign}${statNumber.format(stat.mean)}${spread}${suffix}`
}

/** Inventions : faites, en cours ou possibles, avec leur coût et ce qui les bloque. */
function inventionViews(state: GameState): InventionView[] {
  const inv = state.inventions
  const monthly = workPerMonth(state.tribe.population) * (1 + inventionBoost(state))
  return INVENTION_KINDS.map((kind) => {
    const rules = INVENTION_RULES[kind]
    const stat = inventionStat(inv, kind)
    const cost = nextCost(inv, kind)
    const current = inv.current?.kind === kind ? inv.current : null
    // Un savoir secret ne livre ni son nom ni son effet : seulement le geste qui le révélera.
    const secret = isSecret(inv, kind)
    return {
      kind,
      name: secret ? 'Savoir secret' : rules.name,
      description: secret
        ? 'Votre tribu ne sait pas encore ce qu’elle pourrait inventer ici.'
        : rules.description,
      rank: inv.ranks[kind] ?? null,
      property: propertyText(propertyOf(state.world.seed, kind, inv.ranks[kind])),
      stat: stat ? `${rules.stat} ${formatStat(stat, rules.unit)}` : null,
      progress: current ? Math.min(1, current.progress / current.work) : null,
      monthsLeft: current
        ? Math.ceil((current.work - current.progress) / Math.max(monthly, 1e-9))
        : null,
      cost: RESOURCE_KINDS.filter((k) => cost.materials[k] !== undefined).map(
        (k) => `${cost.materials[k]} ${RESOURCE_RULES[k].name.toLowerCase()}`,
      ),
      blocked: current
        ? null
        : inv.current
          ? cannotQueue(inv, kind)
          : cannotStart(inv, kind, state.tribe.materials),
      era: rules.era,
      branch: rules.branch,
      key: rules.key === true,
      requires: [...(rules.requires ?? [])],
      queued: inv.queue.includes(kind) ? inv.queue.indexOf(kind) + 1 : null,
      practice: rules.practice
        ? {
            name: PRACTICE_RULES[rules.practice].name,
            short: PRACTICE_RULES[rules.practice].short,
            level: practiceLevel(inv, rules.practice),
            full: practiceFull(inv, kind),
          }
        : null,
      practiced: current || inv.ranks[kind] ? 0 : practicedShare(inv, kind),
      secret,
      discovery: discoveryOf(inv, kind),
      ...diceOf(state, kind),
      path: planPath(inv, kind, state.tribe.materials),
    }
  })
}

/** Dés du prochain tirage du rang, ce qui les donne, et la chance d'un bon rang. */
function diceOf(
  state: GameState,
  kind: InventionKind,
): Pick<InventionView, 'dice' | 'diceReasons' | 'goodOdds'> {
  const { dice, material, practice, perfect } = inventionDice(state, kind)
  const reasons: string[] = []
  if (material) reasons.push(`un gisement ${DICE_RULES.materialRank} ou mieux tenu`)
  if (practice) reasons.push('la pratique pleine')
  if (perfect) reasons.push('perfectionner')
  const odds = rankOdds(dice)
  const good = RANKS.slice(RANKS.indexOf(DICE_RULES.materialRank)).reduce((s, r) => s + odds[r], 0)
  return { dice, diceReasons: reasons, goodOdds: good }
}

/** Ères et branches de l'arbre des savoirs, avec le palier de chaque ère. */
function treeView(state: GameState): TreeView {
  const inv = state.inventions
  const now = knowledgeEra(inv)
  return {
    eras: ERAS.map((era) => {
      const key = keyOf(era.id)
      const gate = eraGate(inv, era.id)
      return {
        id: era.id,
        name: era.name,
        sub: era.sub,
        reached: eraReached(inv, era.id),
        current: era.id === now,
        gate: key && gate ? { key, keyName: INVENTION_RULES[key].name, ...gate } : null,
      }
    }),
    branches: BRANCHES.map((b) => ({ id: b.id, name: b.name })),
    queueSize: INVENTION_WORK.queue,
  }
}

/**
 * Cellules découvertes au-delà desquelles on a exploré : au départ, la bande en voit environ
 * 600 ; il faut l'avoir un peu promenée pour en connaître le double.
 */
const HINT_EXPLORED_CELLS = 1200

/**
 * Conseil du moment pour qui découvre le jeu : la première étape pas encore franchie, ou
 * null une fois les bases acquises.
 */
export function hintOf(state: GameState): string | null {
  const camps = state.camps.filter((c) => c.owner === PLAYER)
  const home = camps[0]
  // Durable : une fois assez de terres découvertes, le conseil ne revient pas quand la bande
  // s'arrête. Un ordre en cours suffit pour réagir tout de suite.
  const explored =
    camps.length > 1 ||
    home?.target != null ||
    (home !== undefined && state.fog.known >= HINT_EXPLORED_CELLS)
  if (!explored)
    return 'Choisissez la bande (clic sur le camp) puis clic droit sur la carte : elle y marche, et ce qu’elle voit se dévoile.'
  const { ranks, current } = state.inventions
  if (Object.keys(ranks).length === 0 && !current)
    return 'Lancez une invention sur l’arbre des savoirs (touche T) : le panier nourrit mieux, la lance rend la chasse plus sûre.'
  if (camps.length < 2 && bandAbundance(state, home!) < 0.8)
    return 'La bande épuise ses terres : choisissez-la (clic sur le camp) puis clic droit plus loin pour la déplacer, ou laissez-la « migrer seule ».'
  if (camps.length < 2)
    return `Une bande cueille au mieux jusqu’à ${BAND_RULES.comfortSize} personnes : au-delà, scindez-la (camp choisi, « Scinder ») pour exploiter deux terres.`
  if (villageCount(state) === 0 && ranks.agriculture)
    return 'Faites d’un campement un village (« + » des villages) : ses champs nourrissent bien plus de monde.'
  if (villageCount(state) === 0)
    return 'Inventez l’agriculture (après le panier, la taille du silex et deux autres savoirs du Paléolithique), puis faites d’un campement un village (« + » des villages).'
  return null
}
