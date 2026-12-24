/** Savoirs : commandes de recherche, pratique, dés et cartes dévoilées. */
import {
  INVENTION_EFFECTS,
  INVENTION_KINDS,
  INVENTION_RULES,
  type InventionKind,
} from '../content/inventions'
import { revealCells } from '../fog/fog'
import { DICE_RULES, type PracticeKind } from '../content/practice'
import { PLAYER } from '../territory/territory'
import { playerCells } from '../bands/bands'
import { Biome } from '../content/biomes'
import { depositYield, heldBy } from '../resources/deposits'
import type { Herd } from '../fauna/fauna'
import { herdsSeenBy } from '../bands/sight'
import { TRIBE_RULES } from '../content/tribe'
import { STEPS_PER_MONTH } from '../core/clock'
import { RANKS } from '../content/rarity'
import type { ResourceKind } from '../content/resources'
import {
  cannotQueue,
  cannotStart,
  followPath,
  planPath,
  practiceFull,
  queueInvention,
  startInvention,
  unqueueInvention,
} from '../inventions/inventions'
import type { CommandResult } from '../commands'
import { resourceKnown } from './bonuses'
import { bandsOf, huntersOf, villageCount } from './camps'
import type { CommandOf, GameState } from './state'

/**
 * Certains savoirs dévoilent la carte : la voile rapporte le dessin de toutes les côtes,
 * l'astronomie situe les merveilles.
 */
export function chart(state: GameState, kind: InventionKind): void {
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

export function advanceResearch(state: GameState, share: number): void {
  const current = state.inventions.current
  if (current) current.progress = Math.min(current.work, current.progress + share * current.work)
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

/** Commande « invent ». */
export function invent(state: GameState, command: CommandOf<'invent'>): CommandResult {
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

/** Commande « inventPath ». */
export function inventPath(state: GameState, command: CommandOf<'inventPath'>): CommandResult {
  if (!INVENTION_KINDS.includes(command.invention))
    return { ok: false, reason: 'Invention inconnue' }
  const replace = command.replace === true
  const { blocked } = planPath(state.inventions, command.invention, state.tribe.materials, replace)
  if (blocked) return { ok: false, reason: blocked }
  followPath(state.inventions, command.invention, state.tribe.materials, replace)
  return { ok: true }
}

/** Commande « unqueue ». */
export function unqueue(state: GameState, command: CommandOf<'unqueue'>): CommandResult {
  const removed = unqueueInvention(state.inventions, command.invention)
  if (removed.length === 0) return { ok: false, reason: 'Cette invention n’est pas en file' }
  return { ok: true }
}
