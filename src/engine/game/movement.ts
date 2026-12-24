/** Chemins et migration des bandes. */
import { NO_OWNER, PLAYER } from '../territory/territory'
import { BAND_RULES } from '../content/bands'
import { bandEfficiency, forageAround } from '../bands/bands'
import { inBounds } from '../world/world'
import { findPath, knownPassable, sameLand } from '../units/path'
import { TRIBE_RULES } from '../content/tribe'
import { RIVER_RULES } from '../content/rivers'
import { moveAlong, stopMover, type Mover } from '../units/units'
import { frontierTarget } from '../units/explore'
import { INVENTION_EFFECTS } from '../content/inventions'
import { bandsOf, bandsOwnedBy, nearStrangers } from './camps'
import { cellOf, knowledgeOf, knownCell } from './grid'
import { emit } from './news'
import type { Camp, GameState } from './state'

/** Pourquoi cette bande ne peut pas se scinder maintenant, ou null. */
export function cannotSplit(state: GameState, camp: Camp | undefined): string | null {
  if (!camp || camp.owner !== PLAYER) return 'Aucune bande choisie'
  if (camp.village) return 'Un village ne se scinde pas'
  if (camp.convoy) return 'Un village en route ne se scinde pas'
  if (camp.away) return 'Attendez le retour du groupe parti en mission'
  if ((camp.members ?? 0) < BAND_RULES.minSplit * 2)
    return `Il faut ${BAND_RULES.minSplit * 2} personnes dans la bande`
  return null
}

/**
 * Meilleur site connu où migrer depuis un point : parmi des points à quelques rayons de là,
 * celui dont les terres offrent le plus, loin des autres bandes. Il doit offrir plus que
 * `floor` (par défaut, ce qu'offrent les terres actuelles). null si aucun ne convient.
 */
export function migrationSite(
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

/** Une autre bande est-elle (ou va-t-elle) trop près de ce point ? Deux bandes sur les mêmes terres s'affament l'une l'autre. */
function crowdedBy(others: readonly Camp[], x: number, y: number): boolean {
  const r = BAND_RULES.radius
  return others.some((o) => Math.hypot((o.target?.x ?? o.x) - x, (o.target?.y ?? o.y) - y) < 2 * r)
}

/**
 * Pourquoi une bande qui migre seule devrait partir, ou null : terres épuisées, terres qui
 * ne la nourrissent pas (même intactes mais pauvres), ou une autre bande collée à elle.
 */
export function restless(state: GameState, band: Camp): 'épuisées' | 'pauvres' | 'serrées' | null {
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
export function orderBand(state: GameState, band: Camp, x: number, y: number): boolean {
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

/**
 * Les bandes des peuples voisins en route avancent, sans savoirs pour les presser. Leurs
 * zones suivent une fois par mois (roamPeople) : elles vivent sous le brouillard, et les
 * recalculer à chaque pas doublait le coût d'un tick.
 */
export function marchPeoples(state: GameState): void {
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
export function replanBand(state: GameState, band: Camp): void {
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
export function roam(state: GameState): void {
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

/** Coût en plus d'un fleuve pour les bandes : le gué, ou presque rien en pirogue. */
export function riverCrossCost(state: GameState): number {
  return state.inventions.ranks.pirogue
    ? INVENTION_EFFECTS.pirogue.riverCrossCost
    : RIVER_RULES.crossCost
}
