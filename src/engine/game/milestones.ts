/** Objectifs, score, défis, succès et fin de partie. */
import { goalReached, scoreOf, type Tally } from '../score/score'
import type { Rank } from '../content/rarity'
import { PLAYER } from '../territory/territory'
import { WORK_EFFECTS } from '../content/works'
import { ERAS, FIRST_ERA, SCORE_RULES, type EraRules } from '../content/eras'
import { CHALLENGES, type ChallengeFact, type ChallengeRules } from '../content/challenges'
import { currentEra } from '../history/history'
import { addMaterial } from '../tribe/tribe'
import { SEASON_RULES } from '../content/seasons'
import { WONDER_PLACEMENT } from '../content/wonders'
import { type AchievementFacts, unlockAchievements } from '../achievements/achievements'
import { ACHIEVEMENTS } from '../content/achievements'
import type { CommandResult } from '../commands'
import { depositHeld, resourceKnown, wonderHeld } from './bonuses'
import { cityCount, villageCount, workCount } from './camps'
import { changeStocks } from './larders'
import { emit } from './news'
import type { GameState } from './state'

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
export function takeChallenges(state: GameState): void {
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
export function countWinter(state: GameState): void {
  const month = state.clock.tick % 12
  const hungry = state.camps.some((c) => c.owner === PLAYER && (c.larder?.starvingMonths ?? 0) > 0)
  if (SEASON_RULES.hiver.months.includes(month)) state.winter.hungry ||= hungry
  if (month !== SEASON_RULES.printemps.months[0]) return
  state.winter.calm = state.winter.hungry ? 0 : state.winter.calm + 1
  state.winter.hungry = false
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
export function reward(state: GameState): void {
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
export function judge(state: GameState): void {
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

/** Commande « closeReport ». */
export function closeReport(state: GameState): CommandResult {
  if (!state.report) return { ok: false, reason: 'Aucun bilan à fermer' }
  state.report = null
  return { ok: true }
}
