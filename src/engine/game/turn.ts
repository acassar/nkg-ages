/** Le déroulement du temps : pas, mois, saut. */
import { SKIP_RULES } from '../content/skip'
import {
  advanceByPractice,
  inventionMean,
  startQueued,
  tickDiscoveries,
  tickInventions,
  tickPractice,
} from '../inventions/inventions'
import { wander } from '../fauna/fauna'
import { STEPS_PER_MONTH, isSpeed } from '../core/clock'
import { PLAYER, growTerritory, type Seat } from '../territory/territory'
import { CAMP_RULES } from '../content/camps'
import { wearOut } from '../usages/usages'
import { INVENTION_RULES } from '../content/inventions'
import type { CommandResult } from '../commands'
import { judgeVictory, recordYear } from './victory'
import { inventionBoost, perk } from './bonuses'
import { bandsOf, refreshBands, seatOf, syncMembers } from './camps'
import { refreshYear, turnClimate } from './climate'
import { fortune } from './dilemmas'
import { tickEpidemic } from './epidemics'
import { peopleForages, refreshFertility } from './fields'
import { harvest } from './harvest'
import { pastureOf, tendHerds } from './hunting'
import { marchBands } from './march'
import { countWinter, judge, reward, takeChallenges } from './milestones'
import { marchMissions, tickMissions } from './missions'
import { marchPeoples, roam } from './movement'
import { emit } from './news'
import { livePeople, settlePeople } from './peoples'
import { marchRaids } from './raids'
import { diplomacy } from './requests'
import { chart, inventionDice, practiceMeasures } from './research'
import { lookForSigns, meetPeoples, see } from './sight'
import type { Camp, CommandOf, GameEvent, GameState, Outcome, SkipStop } from './state'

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
  marchMissions(state, pace)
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

function month(state: GameState): void {
  state.clock.tick++
  refreshYear(state)
  turnClimate(state)
  // Chaque campement vit de ses gens : ils doivent compter toute la population.
  syncMembers(state)
  // Les groupes en route risquent leurs gens ; les camps savent qui leur manque.
  tickMissions(state)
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
  tickEpidemic(state)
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
  judgeVictory(state)
  recordYear(state)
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

function seatsOf(state: GameState): Seat[] {
  return state.camps.map(seatOf)
}

/** Commande « setSpeed ». */
export function setSpeed(state: GameState, command: CommandOf<'setSpeed'>): CommandResult {
  if (!isSpeed(command.speed)) return { ok: false, reason: 'Vitesse inconnue' }
  state.clock.speed = command.speed
  state.skip = null
  return { ok: true }
}

/** Commande « setPaused ». */
export function setPaused(state: GameState, command: CommandOf<'setPaused'>): CommandResult {
  state.clock.paused = command.paused
  state.skip = null
  return { ok: true }
}

/** Commande « togglePause ». */
export function togglePause(state: GameState): CommandResult {
  state.clock.paused = !state.clock.paused
  state.skip = null
  return { ok: true }
}

/** Commande « skipAhead ». */
export function skipAhead(state: GameState): CommandResult {
  const ending = state.outcome?.type === 'victory' && !state.outcome.closed
  if (state.dilemma || state.request || state.report || ending)
    return { ok: false, reason: 'Une décision vous attend d’abord' }
  state.skip = state.clock.tick + SKIP_RULES.maxMonths
  state.clock.paused = false
  return { ok: true }
}
