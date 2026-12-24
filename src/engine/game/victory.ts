/** Les voies de réussite et la fin de partie gagnée. */
import {
  CONTEST_RULES,
  VICTORIES,
  VICTORY_ERA,
  type VictoryFact,
  type VictoryId,
  type VictoryRules,
} from '../content/victories'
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
  /** Une condition est tombée : mois qu'il reste pour la rétablir (null : rien à réparer). */
  repairLeft: number | null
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
      repairLeft:
        state.perils[rules.id] === undefined
          ? null
          : CONTEST_RULES.repairMonths - state.perils[rules.id]!,
    }
  })
}

/**
 * La voie que les voisins disputent : tenue depuis un an au moins, la plus avancée s'il y en
 * a plusieurs. Null tant qu'aucune n'en est là, ou la partie déjà jugée.
 */
export function contestedPath(state: GameState): VictoryId | null {
  if (state.outcome) return null
  let best: VictoryId | null = null
  let most = 0
  for (const { id, years } of VICTORIES) {
    const months = state.paths[id] ?? 0
    const share = months / (years * 12)
    if (months >= CONTEST_RULES.afterMonths && share > most) {
      best = id
      most = share
    }
  }
  return best
}

/** Un mois : compte les voies tenues, et clôt la partie à la première qui l'a été assez. */
export function judgeVictory(state: GameState): void {
  if (state.outcome || !victoriesOpen(state)) return
  for (const { rules, met, months } of victoryProgress(state)) {
    if (!met) {
      losePath(state, rules.id, months)
      continue
    }
    delete state.perils[rules.id]
    if (months === 0) emit(state, { type: 'pathStarted', path: rules.id })
    state.paths[rules.id] = months + 1
    if (months + 1 >= rules.years * 12) return win(state, rules)
  }
  updateRival(state)
  announceContest(state)
}

/**
 * Une condition manque. Tenue depuis un an, la voie est « en péril » : le décompte attend
 * qu'on la rétablisse, et n'est perdu qu'au bout de `repairMonths`. Plus jeune, il s'efface.
 */
function losePath(state: GameState, path: VictoryId, months: number): void {
  if (months >= CONTEST_RULES.afterMonths) {
    const lost = (state.perils[path] ?? 0) + 1
    if (lost <= CONTEST_RULES.repairMonths) {
      if (lost === 1) emit(state, { type: 'pathPeril', path, months: CONTEST_RULES.repairMonths })
      state.perils[path] = lost
      return
    }
    emit(state, { type: 'pathBroken', path })
  }
  delete state.paths[path]
  delete state.perils[path]
}

/**
 * Le rival : quand une voie autre que la concorde est disputée, le plus peuplé des voisins de
 * la même terre se dresse contre la tribu. Allié ou non, il rompt, et ne se ralliera qu'après
 * un tribut ; la voie jugée ou perdue, il redevient un voisin comme un autre.
 */
function updateRival(state: GameState): void {
  const path = contestedPath(state)
  const wanted = path !== null && path !== 'concorde' && !state.options.peaceful
  const mine = state.camps.filter((c) => c.owner === PLAYER)
  const neighbour = (p: People) =>
    p.tribe.population > 0 &&
    state.camps.some(
      (theirs) => theirs.owner === p.owner && mine.some((c) => sameLand(state.world, c, theirs)),
    )
  const current = state.peoples.find((p) => p.rival)
  if (current && wanted && neighbour(current)) return
  if (current) delete current.rival
  if (!wanted) return
  const rival = state.peoples
    .filter(neighbour)
    .sort((a, b) => b.tribe.population - a.tribe.population)[0]
  if (!rival) return
  rival.rival = true
  rival.relation = Math.min(rival.relation, 0)
  if (rival.ally) {
    delete rival.ally
    emit(state, { type: 'alliance', name: rival.name, broken: true })
  }
  // La dispute déjà annoncée change de main (l'ancien rival a disparu) : on le redit.
  if (path && (state.paths[path] ?? 0) > CONTEST_RULES.afterMonths)
    emit(state, { type: 'pathContested', path, rival: rival.name })
}

/** Le mois où une voie atteint un an, on dit qui va la disputer. */
function announceContest(state: GameState): void {
  const path = contestedPath(state)
  if (!path || state.paths[path] !== CONTEST_RULES.afterMonths) return
  if (state.perils[path] !== undefined) return
  const rival = state.peoples.find((p) => p.rival)
  if (path === 'concorde' ? !state.peoples.some((p) => p.ally) : !rival) return
  emit(state, { type: 'pathContested', path, ...(rival ? { rival: rival.name } : {}) })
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
