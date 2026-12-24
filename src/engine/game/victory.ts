/** Les voies de réussite et la fin de partie gagnée. */
import { VICTORIES, VICTORY_ERA, type VictoryFact, type VictoryRules } from '../content/victories'
import { BIOMES, type BiomeId } from '../content/biomes'
import { WORK_KINDS } from '../content/works'
import { PLAYER } from '../territory/territory'
import { sameLand } from '../units/path'
import type { World } from '../world/world'
import type { CommandResult } from '../commands'
import { wonderHeld } from './bonuses'
import { cityCount, workCount } from './camps'
import { currentScore, tallyOf } from './milestones'
import { emit } from './news'
import type { GameState, People } from './state'

export interface VictoryStep {
  fact: VictoryFact
  have: number
  need: number
}

export interface VictoryProgress {
  rules: VictoryRules
  steps: VictoryStep[]
  /** Toutes les conditions sont réunies en ce moment. */
  met: boolean
  /** Mois de suite où elles ont tenu. */
  months: number
}

/** Les voies sont-elles ouvertes (la tribu est à l'Antiquité) ? */
export const victoriesOpen = (state: GameState): boolean =>
  state.inventions.entered[VICTORY_ERA] !== undefined

const lands = new WeakMap<World, number>()

/** Cellules de terre du monde, celles qu'on peut tenir : comptées une fois, il ne change pas. */
function landCells({ world }: GameState): number {
  let land = lands.get(world)
  if (land === undefined) {
    land = 0
    for (const biome of world.biome) if (!BIOMES[biome as BiomeId].water) land++
    lands.set(world, land)
  }
  return land
}

function have(state: GameState, fact: VictoryFact): number {
  switch (fact) {
    case 'inventions':
      return Object.keys(state.inventions.ranks).length
    case 'temples':
      return workCount(state, 'temple')
    case 'land':
      return Math.floor((100 * (state.territory.ownerCells[PLAYER] ?? 0)) / landCells(state))
    case 'cities':
      return cityCount(state)
    case 'allies':
      return reachablePeoples(state).filter((p) => p.ally).length
    case 'works':
      return WORK_KINDS.reduce((sum, kind) => sum + workCount(state, kind), 0)
    case 'wonders':
      return state.wonders.filter((w) => wonderHeld(state, w)).length
  }
}

/**
 * Les peuples en vie que la concorde demande d'allier : ceux qu'on a rencontrés (un présent
 * les atteint où qu'ils soient) et ceux qui vivent sur la même terre qu'un campement du joueur,
 * qu'on peut donc aller trouver. Un peuple inconnu d'outre-mer ne compte pas : rien n'y mène.
 */
export function reachablePeoples(state: GameState): People[] {
  const mine = state.camps.filter((c) => c.owner === PLAYER)
  return state.peoples.filter(
    (p) =>
      p.tribe.population > 0 &&
      (p.met ||
        state.camps.some(
          (theirs) =>
            theirs.owner === p.owner && mine.some((c) => sameLand(state.world, c, theirs)),
        )),
  )
}

/** Les conditions d'une voie sur ce monde ; une merveille n'est demandée que s'il y en a. */
function stepsOf(state: GameState, rules: VictoryRules): VictoryStep[] {
  return rules.needs
    .filter((n) => n.fact !== 'wonders' || state.wonders.length > 0)
    .map(({ fact, atLeast }) => ({
      fact,
      have: have(state, fact),
      need: fact === 'allies' ? Math.max(atLeast, reachablePeoples(state).length) : atLeast,
    }))
}

export function victoryProgress(state: GameState): VictoryProgress[] {
  return VICTORIES.map((rules) => {
    const steps = stepsOf(state, rules)
    return {
      rules,
      steps,
      met: steps.every((s) => s.have >= s.need),
      months: state.paths[rules.id] ?? 0,
    }
  })
}

/** Un mois : compte les voies tenues, et clôt la partie à la première qui l'a été assez. */
export function judgeVictory(state: GameState): void {
  if (state.outcome || !victoriesOpen(state)) return
  for (const { rules, met, months } of victoryProgress(state)) {
    if (!met) {
      // Un an au moins de tenu : sa perte se dit.
      if (months >= 12) emit(state, { type: 'pathBroken', path: rules.id })
      delete state.paths[rules.id]
      continue
    }
    if (months === 0) emit(state, { type: 'pathStarted', path: rules.id })
    state.paths[rules.id] = months + 1
    if (months + 1 >= rules.years * 12) return win(state, rules)
  }
}

function win(state: GameState, rules: VictoryRules): void {
  const tick = state.clock.tick
  const watched = !state.options.autopilot && !state.options.spectator
  // Le bonus de victoire entre dans le score dès que `outcome` est posé.
  state.outcome = { type: 'victory', path: rules.id, tick, score: 0, closed: !watched }
  state.outcome.score = currentScore(state)
  if (watched) state.clock.paused = true
  emit(state, { type: 'victory', path: rules.id })
}

/** Commande « closeEnding » : on continue à jouer après la victoire. */
export function closeEnding(state: GameState): CommandResult {
  if (state.outcome?.type !== 'victory' || state.outcome.closed)
    return { ok: false, reason: 'Aucun écran de fin à fermer' }
  state.outcome.closed = true
  return { ok: true }
}

/** Relevé annuel, pour les courbes de l'écran de fin. */
export function recordYear(state: GameState): void {
  if (state.clock.tick % 12 !== 0) return
  const tally = tallyOf(state)
  state.annals.push({
    tick: state.clock.tick,
    population: tally.population,
    territory: tally.territoryCells,
    inventions: tally.inventions.length,
  })
}
