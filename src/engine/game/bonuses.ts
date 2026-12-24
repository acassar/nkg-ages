/** Les bonus de la tribu : savoirs, propriétés, voies et merveilles. */
import { orientationRules, type OrientationEffect } from '../content/orientations'
import type { PropertyEffect } from '../content/properties'
import { propertyBonus } from '../inventions/properties'
import { inventionMean } from '../inventions/inventions'
import type { ResourceKind } from '../content/resources'
import { revealerOf } from '../content/inventions'
import { VILLAGE_RULES } from '../content/villages'
import { CITY_RULES } from '../content/cities'
import type { Wonder } from '../wonders/wonders'
import { PLAYER } from '../territory/territory'
import { WONDER_RULES } from '../content/wonders'
import { WORK_EFFECTS } from '../content/works'
import { BUILDING_EFFECTS } from '../content/buildings'
import { toolsBonus } from '../usages/usages'
import { heldBy, type Deposit } from '../resources/deposits'
import { buildingCount, cityCount, workCount } from './camps'
import { postureBonus, spreadOf } from './posture'
import type { Camp, GameState } from './state'

/** Somme d'un effet sur les voies choisies. */
export function orientationBonus(state: GameState, effect: OrientationEffect): number {
  let sum = 0
  for (const id of Object.values(state.orientations))
    sum += orientationRules(id)?.effects[effect] ?? 0
  return sum
}

/** Somme d'un effet des propriétés des savoirs rares. */
export function perk(state: GameState, effect: PropertyEffect): number {
  return propertyBonus(state.world.seed, state.inventions.ranks, effect)
}

/** Natalité en plus (0,2 = +20 %) : le feu, la merveille qui en donne et les propriétés. */
export function growthBonus(state: GameState): number {
  return (
    inventionMean(state.inventions, 'feu') / 100 +
    wonderEffect(state, 'growth') +
    perk(state, 'growth') +
    orientationBonus(state, 'growth') +
    postureBonus(state, 'growth')
  )
}

/** Rendement en plus d'un gisement, selon les inventions (0,2 = +20 %). */
export function depositBonus(state: GameState, kind: ResourceKind): number {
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
export function storageBonus(state: GameState, camp: Camp): number {
  return (
    inventionMean(state.inventions, 'fumage') +
    inventionMean(state.inventions, 'poterie') +
    inventionMean(state.inventions, 'brique') +
    perk(state, 'storage') +
    orientationBonus(state, 'storage') +
    // Un village en route emporte ses greniers.
    (camp.village || camp.convoy ? VILLAGE_RULES.storageMonths : 0) +
    (camp.city || camp.convoy === 'city' ? CITY_RULES.storageMonths : 0) +
    wonderEffect(state, 'storageMonths') +
    (camp.buildings?.includes('grenier') ? BUILDING_EFFECTS.grenierMonths : 0)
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

/**
 * Travail d'invention en plus (0,2 = +20 %) : écriture et scribes des cités. L'étalement en
 * retire une part ; la posture peut le rendre négatif.
 */
export function inventionBoost(state: GameState): number {
  const boost =
    (inventionMean(state.inventions, 'ecriture') + inventionMean(state.inventions, 'alphabet')) /
      100 +
    cityCount(state) * CITY_RULES.workBonus +
    workCount(state, 'temple') * WORK_EFFECTS.templeWork +
    Math.min(
      BUILDING_EFFECTS.atelierWorkMax,
      buildingCount(state, 'atelier') * BUILDING_EFFECTS.atelierWork,
    ) +
    wonderEffect(state, 'work') +
    perk(state, 'research') +
    orientationBonus(state, 'research') +
    toolsBonus(state.usage) +
    postureBonus(state, 'research')
  return (1 + boost) * spreadOf(state).research - 1
}

/** Le gisement est-il exploité par le joueur ? */
export function depositHeld(state: GameState, deposit: Deposit): boolean {
  const { owner, width, height } = state.territory
  return heldBy(owner, width, height, deposit, PLAYER)
}
