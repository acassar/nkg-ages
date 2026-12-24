/** La marche des bandes du joueur et les commandes qui les mènent. */
import { inventionMean } from '../inventions/inventions'
import { isPassable, moveAlong, stopMover, type Mover } from '../units/units'
import { PLAYER } from '../territory/territory'
import { BAND_RULES } from '../content/bands'
import type { CommandResult } from '../commands'
import { inBounds } from '../world/world'
import { knownPassable } from '../units/path'
import { bandOf, bandsOf, larderOf, nameCamp, newBand, refreshBands, syncMembers } from './camps'
import { cellOf } from './grid'
import { cannotSplit, migrationSite, orderBand, replanBand, riverCrossCost } from './movement'
import { emit } from './news'
import { cannotSettle, settle } from './settlements'
import type { Camp, CommandOf, GameState } from './state'

/** Les bandes en route avancent ; rend true si l'une a bougé (sa zone doit suivre). */
export function marchBands(state: GameState, pace: number): boolean {
  const roads = 1 + inventionMean(state.inventions, 'routes') / 100
  const cross = riverCrossCost(state)
  let moved = false
  const arrived: Camp[] = []
  for (const band of bandsOf(state)) {
    if (!band.target) continue
    const mover = band as Mover
    // Sur ses propres terres, les routes (si on les a) font marcher plus vite.
    const home = state.territory.owner[cellOf(state, band.x, band.y)] === PLAYER
    const speed = BAND_RULES.speed * (home ? pace * roads : pace)
    if (!moveAlong(mover, state.world, speed, cross)) replanBand(state, band)
    else if (band.convoy && !band.target) arrived.push(band)
    state.inventions.walked++
    moved = true
    noteRiver(state, band)
  }
  // Un village en route arrivé à son site s'y réinstalle seul, si le site est encore libre ;
  // sinon il attend qu'on le mène ailleurs (ou qu'on l'installe là où il est).
  for (const convoy of arrived) {
    if (cannotSettle(state, convoy)) continue
    if (moved) refreshBands(state)
    emit(state, { type: 'relocated', campId: convoy.id, city: convoy.convoy === 'city' }, convoy)
    settle(state, convoy)
  }
  return moved
}

/** Parties dont le premier fleuve est déjà connu : de quoi ne pas relire le journal à chaque pas. */
const crossed = new WeakSet<GameState>()

/** Le premier passage d'un fleuve reste dans la chronique (les jalons ne s'effacent pas). */
function noteRiver(state: GameState, band: Camp): void {
  if (!state.world.river[cellOf(state, band.x, band.y)]) return
  if (crossed.has(state)) return
  crossed.add(state)
  // Une partie reprise a pu déjà le raconter : on ne relit le journal qu'une fois.
  if (state.journal.some((e) => e.event.type === 'riverCrossed')) return
  emit(state, { type: 'riverCrossed', campId: band.id }, band)
}

/** Commande « moveCamp ». */
export function moveCamp(state: GameState, command: CommandOf<'moveCamp'>): CommandResult {
  const band = bandOf(state, command.campId)
  if (!band) return { ok: false, reason: 'Aucune bande choisie' }
  const { x, y } = command
  if (!Number.isFinite(x) || !Number.isFinite(y) || !inBounds(state.world, x, y))
    return { ok: false, reason: 'Destination hors du monde' }
  if (!knownPassable(state.world, state.fog, x, y))
    return { ok: false, reason: 'Destination infranchissable' }
  if (!orderBand(state, band, x, y)) {
    stopMover(band as Mover)
    return { ok: false, reason: 'Aucun chemin connu vers cette destination' }
  }
  return { ok: true }
}

/** Commande « splitBand ». */
export function splitBand(state: GameState, command: CommandOf<'splitBand'>): CommandResult {
  const band = bandOf(state, command.campId)
  syncMembers(state)
  const reason = cannotSplit(state, band)
  if (reason || !band) return { ok: false, reason: reason ?? 'Aucune bande choisie' }
  const leaving = Math.floor(band.members! / 2)
  // Les partants emportent leur part des vivres.
  const larder = larderOf(band)
  const food = (larder.food * leaving) / band.members!
  larder.food -= food
  band.members! -= leaving
  const side = isPassable(state.world, band.x + 1, band.y) ? 1 : 0
  const young = newBand(state, band.x + side, band.y, leaving, food)
  young.roaming = band.roaming
  state.camps.push(young)
  nameCamp(state, young)
  // La nouvelle bande part d'elle-même vers d'autres terres, si elle en connaît : même
  // moins riches, elles valent mieux que celles qu'elle partage avec sa mère.
  const site = migrationSite(state, young, 0)
  if (site) orderBand(state, young, site.x, site.y)
  refreshBands(state)
  return { ok: true }
}

/** Commande « setRoaming ». */
export function setRoaming(state: GameState, command: CommandOf<'setRoaming'>): CommandResult {
  const band = bandOf(state, command.campId)
  if (!band) return { ok: false, reason: 'Aucune bande choisie' }
  if (band.convoy && command.roaming)
    return { ok: false, reason: 'Un village en route va où on l’envoie' }
  band.roaming = command.roaming
  return { ok: true }
}
