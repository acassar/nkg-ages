/** Les campements : leurs gens, leurs noms, leurs zones. */
import { HUNT_RULES } from '../content/fauna'
import { createLarder, type Larder } from '../tribe/tribe'
import { PLAYER, type Seat } from '../territory/territory'
import { BAND_NAMES, VILLAGE_NAMES } from '../content/identity'
import { pickName } from '../tribe/identity'
import { bandEfficiency, refreshZones } from '../bands/bands'
import { BAND_RULES } from '../content/bands'
import { RELATION_RULES } from '../content/relations'
import type { WorkKind } from '../content/works'
import type { BuildingKind } from '../content/buildings'
import { CAMP_RULES } from '../content/camps'
import { VILLAGE_RULES } from '../content/villages'
import { CITY_RULES } from '../content/cities'
import type { Camp, GameState, People } from './state'

/** Chasseurs qu'un campement a envoyés le dernier mois. */
export function huntersIn(camp: Camp): number {
  return camp.hunters ?? 0
}

/** Gens d'un campement en âge de chasser : ce sont eux qui le défendent d'un pillage. */
export function defendersIn(camp: Camp): number {
  return Math.floor(atCamp(camp) * HUNT_RULES.share + 1e-9)
}

/** Gens présents au campement : les siens, moins ceux partis en mission. */
export function atCamp(camp: Camp): number {
  return Math.max(0, (camp.members ?? 0) - (camp.away ?? 0))
}

/** Réserve d'un campement du joueur (vide s'il n'en avait pas encore). */
export function larderOf(camp: Camp): Larder {
  return (camp.larder ??= createLarder(0))
}

/** Chasseurs de toute la tribu au dernier mois. */
export function huntersOf(state: GameState): number {
  let hunters = 0
  for (const c of state.camps) if (c.owner === PLAYER) hunters += huntersIn(c)
  return hunters
}

/** Ce campement porte-t-il déjà un nom de village (il l'a été, ou l'est) ? */
export function isSettled(camp: Camp): boolean {
  return camp.village === true || camp.convoy !== undefined
}

/** Donne à un campement du joueur un nom que les autres ne portent pas. */
export function nameCamp(state: GameState, camp: Camp): void {
  const taken = new Set(
    state.camps.filter((c) => c !== camp && c.owner === PLAYER).map((c) => c.name ?? ''),
  )
  const names = isSettled(camp) ? VILLAGE_NAMES : BAND_NAMES
  camp.name = pickName(names, taken, `${state.world.seed}:${camp.id}`)
}

/** Nomme les campements du joueur qui n'ont pas encore de nom (sauvegardes d'avant les noms). */
export function nameCamps(state: GameState): void {
  for (const camp of state.camps)
    if (camp.owner === PLAYER && camp.name === undefined) nameCamp(state, camp)
}

/** Une bande du joueur, prête à marcher, avec tant de rations. */
export function newBand(
  state: GameState,
  x: number,
  y: number,
  members: number,
  food: number,
): Camp {
  return {
    id: state.nextId++,
    // Présent dès la création : tous les campements gardent la même forme (vitesse du moteur).
    name: undefined,
    owner: PLAYER,
    x,
    y,
    members,
    larder: createLarder(food),
    target: null,
    path: [],
    plannedFog: 0,
    patience: 0,
  }
}

/** Bandes du joueur : ses campements qui ne sont pas (encore) des villages. */
export function bandsOf(state: GameState): Camp[] {
  return bandsOwnedBy(state, PLAYER)
}

/** Bandes nomades d'un propriétaire (le joueur ou un peuple voisin). */
export function bandsOwnedBy(state: GameState, owner: number): Camp[] {
  return state.camps.filter((c) => c.owner === owner && !c.village)
}

/** Une bande d'un peuple voisin : ses vivres sont ceux du peuple, elle n'a pas de réserve. */
export function peopleBand(
  state: GameState,
  owner: number,
  x: number,
  y: number,
  members: number,
): Camp {
  return {
    id: state.nextId++,
    // Présent dès la création : tous les campements gardent la même forme (vitesse du moteur).
    name: undefined,
    owner,
    x,
    y,
    members,
    target: null,
    path: [],
    plannedFog: 0,
    patience: 0,
  }
}

/** Les zones des bandes d'un peuple suivent leurs bandes. */
export function refreshPeopleZone(state: GameState, people: People): void {
  people.zone = refreshZones(
    state.territory,
    state.world,
    bandsOwnedBy(state, people.owner),
    people.zone ?? [],
    BAND_RULES.radius,
    people.owner,
  )
}

/** La bande du joueur portant cet identifiant, ou undefined. */
export function bandOf(state: GameState, campId: number): Camp | undefined {
  return bandsOf(state).find((c) => c.id === campId)
}

/** Efficacité de cueillette d'un campement : les villages ne souffrent pas de leur taille. */
export function campEfficiency(camp: Camp): number {
  // Un convoi est un village organisé en marche : sa taille ne le gêne pas non plus.
  return camp.village || camp.convoy ? 1 : bandEfficiency(camp.members ?? 0)
}

/** Efficacité moyenne de la tribu, pondérée par les gens de chaque campement. */
export function tribeEfficiency(state: GameState): number {
  let people = 0
  let sum = 0
  for (const c of state.camps) {
    if (c.owner !== PLAYER) continue
    const m = c.members ?? 0
    people += m
    sum += m * campEfficiency(c)
  }
  return people > 0 ? sum / people : 1
}

/**
 * Accorde les gens des campements à la population de la tribu (naissances, morts, chasse,
 * événements la changent sans savoir où) : l'écart se répartit selon la taille de chacun.
 * Un campement vidé disparaît, sauf le dernier.
 */
export function syncMembers(state: GameState): void {
  const camps = state.camps.filter((c) => c.owner === PLAYER)
  if (camps.length === 0) return
  const total = Math.max(0, state.tribe.population)
  // Une part exacte qui ne colle plus aux gens (scission, ancienne partie) repart d'eux.
  const exact = camps.map((c) => {
    const m = c.members ?? 0
    return c.share !== undefined && Math.abs(c.share - m) < 1 ? c.share : m
  })
  const sum = exact.reduce((a, b) => a + b, 0)
  if (Math.abs(sum - total) > 1e-9) {
    // L'écart se répartit selon la part exacte de chacun : un petit campement finit par
    // gagner ses naissances, au lieu de les voir toujours arrondies au profit du plus gros.
    const shares = exact.map((e) => (sum > 0 ? (e * total) / sum : total / camps.length))
    const floors = shares.map(Math.floor)
    let rest = total - floors.reduce((a, b) => a + b, 0)
    // Le reste va aux plus grosses parts tronquées, dans l'ordre des campements à égalité.
    const order = shares
      .map((v, i) => ({ i, frac: v - floors[i]! }))
      .sort((a, b) => b.frac - a.frac || a.i - b.i)
    for (const { i } of order) {
      if (rest <= 0) break
      floors[i]!++
      rest--
    }
    camps.forEach((c, i) => {
      c.members = floors[i]!
      c.share = shares[i]!
    })
  } else camps.forEach((c, i) => (c.share = exact[i]!))
  const empty = camps.filter((c) => (c.members ?? 0) <= 0)
  if (empty.length > 0 && empty.length < camps.length)
    state.camps = state.camps.filter((c) => !empty.includes(c))
}

/** Les zones des bandes suivent leurs bandes. */
export function refreshBands(state: GameState): void {
  state.bandCells = refreshZones(state.territory, state.world, bandsOf(state), state.bandCells)
}

/** Un campement d'un autre propriétaire est-il assez près de ce point pour créer des tensions ? */
export function nearStrangers(state: GameState, self: number, x: number, y: number): boolean {
  return state.camps.some(
    (c) => c.owner !== self && Math.hypot(c.x - x, c.y - y) < RELATION_RULES.tensionDistance,
  )
}

/** Villages du joueur. */
export function villageCount(state: GameState): number {
  return state.camps.filter((c) => c.owner === PLAYER && c.village).length
}

/** Cités du joueur. */
export function cityCount(state: GameState): number {
  return state.camps.filter((c) => c.owner === PLAYER && c.city).length
}

/** Nombre d'ouvrages de ce genre dans la tribu. */
export function workCount(state: GameState, work: WorkKind): number {
  return state.camps.filter((c) => c.owner === PLAYER && c.works?.includes(work)).length
}

/** Nombre de villages et de cités du joueur qui ont ce bâtiment. */
export function buildingCount(state: GameState, building: BuildingKind): number {
  return state.camps.filter((c) => c.owner === PLAYER && c.buildings?.includes(building)).length
}

export function seatOf(camp: Camp): Seat {
  const reach =
    CAMP_RULES.reach +
    (camp.village ? VILLAGE_RULES.reachBonus : 0) +
    (camp.city ? CITY_RULES.reachBonus : 0)
  return { owner: camp.owner, x: camp.x, y: camp.y, reach }
}

/** Un campement perd une personne (chasse, raid) : la tribu aussi. */
export function loseMember(state: GameState, camp: Camp): void {
  if ((camp.members ?? 0) <= 0) return
  camp.members = camp.members! - 1
  if (camp.share !== undefined) camp.share = Math.max(0, camp.share - 1)
  state.tribe.population = Math.max(0, state.tribe.population - 1)
}
