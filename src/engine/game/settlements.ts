/** Villages, cités, colons, déménagements et ouvrages. */
import { RELOCATION_RULES, VILLAGE_RULES } from '../content/villages'
import { NO_OWNER, PLAYER, claim, frontierOf } from '../territory/territory'
import { inBounds } from '../world/world'
import { knownPassable } from '../units/path'
import { isPassable, stopMover, type Mover } from '../units/units'
import { BAND_RULES } from '../content/bands'
import { INVENTION_RULES } from '../content/inventions'
import { TRIBE_RULES } from '../content/tribe'
import { CITY_RULES } from '../content/cities'
import { WORK_RULES, type WorkKind } from '../content/works'
import { BUILDING_PLACES, BUILDING_RULES, type BuildingKind } from '../content/buildings'
import { RESOURCE_RULES, type ResourceKind } from '../content/resources'
import type { CommandResult } from '../commands'
import {
  cityCount,
  isSettled,
  larderOf,
  nameCamp,
  newBand,
  refreshBands,
  syncMembers,
} from './camps'
import { orderBand } from './movement'
import { emit } from './news'
import type { Camp, CommandOf, GameState } from './state'

/**
 * Pourquoi cette bande ne peut pas se fixer en village, ou null. Avec l'agriculture, chaque
 * bande devient des colons : il lui faut assez de gens, ses vivres et un site libre.
 */
export function cannotSettle(state: GameState, camp: Camp): string | null {
  // Un village en route a payé sa réinstallation au départ : il ne lui faut qu'un site libre.
  if (camp.convoy)
    return tooCloseToSettlement(state, camp.x, camp.y)
      ? `Trop près d’un autre village (${VILLAGE_RULES.foundDistance} cases au moins)`
      : null
  if ((camp.members ?? 0) < VILLAGE_RULES.minSettlers)
    return `Il faut ${VILLAGE_RULES.minSettlers} personnes pour fonder un village`
  if (larderOf(camp).food < VILLAGE_RULES.foodCost)
    return `Il faut ${VILLAGE_RULES.foodCost} rations dans la réserve de la bande`
  if (tooCloseToSettlement(state, camp.x, camp.y))
    return `Trop près d’un autre village (${VILLAGE_RULES.foundDistance} cases au moins)`
  return null
}

/**
 * Un village, une cité ou un camp voisin se trouve trop près de ce point pour en fonder un
 * (`except` : le village qui déménage, qui ne se gêne pas lui-même).
 */
function tooCloseToSettlement(state: GameState, x: number, y: number, except?: Camp): boolean {
  return state.camps.some(
    (c) =>
      c !== except &&
      (c.owner !== PLAYER || c.village) &&
      Math.hypot(c.x - x, c.y - y) < VILLAGE_RULES.foundDistance,
  )
}

/** Ce que coûte le déménagement de ce village : rations (et cuivre pour une cité). */
export function relocationCost(camp: Camp): { food: number; copper: number } {
  return {
    food:
      RELOCATION_RULES.foodBase + Math.ceil((camp.members ?? 0) * RELOCATION_RULES.foodPerPerson),
    copper: camp.city ? RELOCATION_RULES.cityCopper : 0,
  }
}

/**
 * Pourquoi ce village ne peut pas déménager (vers ce point, s'il est donné), ou null. Sans
 * destination, on ne regarde que le village et ses ressources : c'est ce qu'affiche le bouton.
 */
export function cannotRelocate(
  state: GameState,
  camp: Camp | undefined,
  to?: { x: number; y: number },
): string | null {
  if (!camp || camp.owner !== PLAYER || !camp.village) return 'Aucun village choisi'
  const cost = relocationCost(camp)
  if (larderOf(camp).food < cost.food)
    return `Il faut ${cost.food} rations dans la réserve du village`
  if ((state.tribe.materials.cuivre ?? 0) < cost.copper) return `Il faut ${cost.copper} cuivre`
  if (!to) return null
  const { x, y } = to
  if (!Number.isFinite(x) || !Number.isFinite(y) || !inBounds(state.world, x, y))
    return 'Destination hors du monde'
  if (!knownPassable(state.world, state.fog, x, y)) return 'Destination infranchissable'
  if (Math.hypot(x - camp.x, y - camp.y) > RELOCATION_RULES.reach)
    return `Trop loin : ${RELOCATION_RULES.reach} cases au plus`
  if (tooCloseToSettlement(state, x, y, camp))
    return `Trop près d’un autre village (${VILLAGE_RULES.foundDistance} cases au moins)`
  return null
}

/**
 * Le village lève le camp : il rend les terres qui étaient les siennes (celles plus proches de
 * lui que de tout autre village du joueur, hors zones des bandes) et devient un convoi.
 */
function abandonLands(state: GameState, village: Camp): void {
  const { width } = state.world
  const { owner } = state.territory
  const others = state.camps.filter((c) => c.owner === PLAYER && c.village && c !== village)
  const zones = new Set(state.bandCells)
  for (let i = 0; i < owner.length; i++) {
    if (owner[i] !== PLAYER || zones.has(i)) continue
    const x = (i % width) + 0.5
    const y = Math.floor(i / width) + 0.5
    const mine = Math.hypot(x - village.x, y - village.y)
    if (others.some((o) => Math.hypot(x - o.x, y - o.y) < mine)) continue
    claim(state.territory, i % width, Math.floor(i / width), NO_OWNER)
  }
}

/**
 * Un campement s'installe en village là où il est : il ne marche plus, et sa zone de bande
 * devient la terre du village, d'où il poussera. Un convoi redevient ce qu'il était (cité).
 */
export function settle(state: GameState, site: Camp): void {
  // Une bande qui se fixe prend un nom de village ; un village en route garde le sien.
  const founding = !isSettled(site)
  site.village = true
  if (founding) nameCamp(state, site)
  if (site.convoy === 'city') site.city = true
  delete site.convoy
  site.roaming = false
  stopMover(site as Mover)
  const { width } = state.world
  const r = BAND_RULES.radius + 1
  const near = (i: number) =>
    Math.hypot((i % width) + 0.5 - site.x, Math.floor(i / width) + 0.5 - site.y) <= r
  // Ces cellules deviennent terres du village : il pourra pousser depuis elles.
  frontierOf(state.territory, PLAYER).push(...state.bandCells.filter(near))
  state.bandCells = state.bandCells.filter((i) => !near(i))
  refreshBands(state)
}

/** Pourquoi la tribu ne peut pas bâtir de village (sur ce campement), ou null. */
export function cannotBuildVillage(state: GameState, campId?: number): string | null {
  if (!state.inventions.ranks.agriculture)
    return `Il faut d'abord : ${INVENTION_RULES.agriculture.name}`
  const camp = villageSite(state, campId)
  if (!camp)
    return campId === undefined
      ? 'Tous les campements sont déjà des villages'
      : 'Aucun campement choisi'
  return cannotSettle(state, camp)
}

/**
 * Ce qu'exigent les colons d'un peuple qui compte `settlements` foyers : habitants au village
 * de départ, et rations d'équipement, dépensées en plus des vivres qu'ils emportent.
 */
export function colonistDemand(settlements: number): { minVillage: number; outfit: number } {
  const beyond = Math.max(0, settlements - VILLAGE_RULES.freeSettlements)
  return {
    minVillage: VILLAGE_RULES.colonistMinVillage + beyond * VILLAGE_RULES.colonistMinPerSettlement,
    outfit: beyond * VILLAGE_RULES.colonistOutfitPerSettlement,
  }
}

/** La demande pour le joueur : une bande partie compte déjà, avant même d'avoir bâti. */
export function playerColonistDemand(state: GameState): { minVillage: number; outfit: number } {
  return colonistDemand(state.camps.filter((c) => c.owner === PLAYER).length)
}

/**
 * Rations qu'il faut au village pour lever des colons : leurs vivres, leur équipement et la
 * réserve de ceux qui restent.
 */
export function colonistFoodNeed(camp: Camp, outfit = 0): number {
  const staying = Math.max(0, (camp.members ?? 0) - VILLAGE_RULES.colonists)
  return (
    VILLAGE_RULES.colonistFood +
    outfit +
    Math.ceil(staying * TRIBE_RULES.rationPerPerson * VILLAGE_RULES.colonistReserveMonths)
  )
}

/** Pourquoi ce village ne peut pas lever de colons maintenant, ou null. */
export function cannotRaiseColonists(state: GameState, camp: Camp | undefined): string | null {
  if (!camp || camp.owner !== PLAYER || !camp.village) return 'Aucun village choisi'
  const { minVillage, outfit } = playerColonistDemand(state)
  if ((camp.members ?? 0) < minVillage) return `Il faut ${minVillage} habitants au village`
  const need = colonistFoodNeed(camp, outfit)
  if (larderOf(camp).food < need)
    return `Il faut ${need} rations dans la réserve du village (${VILLAGE_RULES.colonistFood + outfit} pour les colons, ${VILLAGE_RULES.colonistReserveMonths} mois de repas pour ceux qui restent)`
  return null
}

/** Cités que la population permet de tenir. */
export function maxCities(state: GameState): number {
  return Math.floor(state.tribe.population / CITY_RULES.peoplePerCity)
}

/** Pourquoi la tribu ne peut pas bâtir de cité (sur ce village), ou null. */
export function cannotBuildCity(state: GameState, campId?: number): string | null {
  if (!state.inventions.ranks.ecriture) return `Il faut d'abord : ${INVENTION_RULES.ecriture.name}`
  const camp = citySite(state, campId)
  if (!camp)
    return campId === undefined ? 'Aucun village à changer en cité' : 'Aucun village choisi'
  // Une cité en route garde sa place : elle redevient cité à l'arrivée.
  const moving = state.camps.filter((c) => c.owner === PLAYER && c.convoy === 'city').length
  if (cityCount(state) + moving >= maxCities(state))
    return `Une cité pour ${CITY_RULES.peoplePerCity} habitants`
  if (larderOf(camp).food < CITY_RULES.foodCost)
    return `Il faut ${CITY_RULES.foodCost} rations dans la réserve du village`
  if ((state.tribe.materials.cuivre ?? 0) < CITY_RULES.copperCost)
    return `Il faut ${CITY_RULES.copperCost} cuivre`
  return null
}

/** Pourquoi on ne peut pas bâtir cet ouvrage dans ce village, ou null. */
export function cannotBuildWork(state: GameState, campId: number, work: WorkKind): string | null {
  const rules = WORK_RULES[work]
  if (!rules) return 'Ouvrage inconnu'
  const camp = state.camps.find((c) => c.id === campId && c.owner === PLAYER)
  if (!camp?.village) return 'Aucun village choisi'
  if (!state.inventions.ranks[rules.requires])
    return `Il faut d'abord : ${INVENTION_RULES[rules.requires].name}`
  if (camp.works?.includes(work)) return 'Déjà bâti'
  if (rules.cityOnly && !camp.city) return 'Il faut une cité'
  for (const [kind, need] of Object.entries(rules.cost) as [ResourceKind, number][])
    if ((state.tribe.materials[kind] ?? 0) < need)
      return `Il faut ${need} ${RESOURCE_RULES[kind].name.toLowerCase()}`
  return null
}

/** Places à bâtir de ce village ou de cette cité. */
export function buildingPlaces(camp: Camp): number {
  if (!camp.village) return 0
  return camp.city ? BUILDING_PLACES.city : BUILDING_PLACES.village
}

/** Pourquoi on ne peut pas bâtir ce bâtiment dans ce village, ou null. */
export function cannotConstruct(
  state: GameState,
  campId: number,
  building: BuildingKind,
): string | null {
  const rules = BUILDING_RULES[building]
  if (!rules) return 'Bâtiment inconnu'
  const camp = state.camps.find((c) => c.id === campId && c.owner === PLAYER)
  if (!camp?.village) return 'Aucun village choisi'
  if (camp.buildings?.includes(building)) return 'Déjà bâti'
  if (building === 'palissade' && camp.works?.includes('rempart'))
    return 'Les remparts la remplacent'
  if ((camp.buildings?.length ?? 0) >= buildingPlaces(camp))
    return camp.city ? 'Plus de place à bâtir' : 'Plus de place : une cité en a une de plus'
  if (larderOf(camp).food < rules.food)
    return `Il faut ${rules.food} rations dans la réserve du village`
  for (const [kind, need] of Object.entries(rules.cost) as [ResourceKind, number][])
    if ((state.tribe.materials[kind] ?? 0) < need)
      return `Il faut ${need} ${RESOURCE_RULES[kind].name.toLowerCase()}`
  return null
}

/** Commande « construct ». */
export function construct(state: GameState, command: CommandOf<'construct'>): CommandResult {
  const reason = cannotConstruct(state, command.campId, command.building)
  if (reason) return { ok: false, reason }
  const site = state.camps.find((c) => c.id === command.campId)!
  const rules = BUILDING_RULES[command.building]
  const { materials } = state.tribe
  for (const [kind, need] of Object.entries(rules.cost))
    materials[kind as ResourceKind] = (materials[kind as ResourceKind] ?? 0) - need
  larderOf(site).food -= rules.food
  site.buildings = [...(site.buildings ?? []), command.building]
  return { ok: true }
}

/** Le village à changer en cité : celui demandé, ou le plus ancien qui ne l'est pas. */
function citySite(state: GameState, campId?: number): Camp | undefined {
  return state.camps.find(
    (c) => c.owner === PLAYER && c.village && !c.city && (campId === undefined || c.id === campId),
  )
}

/** Le campement à changer en village : celui demandé, ou le plus ancien qui ne l'est pas. */
function villageSite(state: GameState, campId?: number): Camp | undefined {
  const bands = state.camps.filter(
    (c) => c.owner === PLAYER && !c.village && (campId === undefined || c.id === campId),
  )
  return bands.find((c) => cannotSettle(state, c) === null) ?? bands[0]
}

/** Commande « buildVillage ». */
export function buildVillage(state: GameState, command: CommandOf<'buildVillage'>): CommandResult {
  const reason = cannotBuildVillage(state, command.campId)
  if (reason) return { ok: false, reason }
  const site = villageSite(state, command.campId)!
  // Un village en route a déjà payé sa réinstallation.
  if (!site.convoy) larderOf(site).food -= VILLAGE_RULES.foodCost
  else emit(state, { type: 'relocated', campId: site.id, city: site.convoy === 'city' }, site)
  settle(state, site)
  return { ok: true }
}

/** Commande « raiseColonists ». */
export function raiseColonists(
  state: GameState,
  command: CommandOf<'raiseColonists'>,
): CommandResult {
  const village = state.camps.find((c) => c.id === command.campId)
  syncMembers(state)
  const reason = cannotRaiseColonists(state, village)
  if (reason || !village) return { ok: false, reason: reason ?? 'Aucun village choisi' }
  // L'équipement se compte avant le départ : les colons ne sont pas encore un foyer.
  larderOf(village).food -= VILLAGE_RULES.colonistFood + playerColonistDemand(state).outfit
  village.members! -= VILLAGE_RULES.colonists
  village.share = village.members
  // Les colons partent d'à côté du village ; le joueur les mène où fonder.
  const side = isPassable(state.world, village.x + 1, village.y) ? 1 : 0
  const colonists = newBand(
    state,
    village.x + side,
    village.y,
    VILLAGE_RULES.colonists,
    VILLAGE_RULES.colonistFood,
  )
  colonists.roaming = false
  colonists.share = VILLAGE_RULES.colonists
  state.camps.push(colonists)
  nameCamp(state, colonists)
  refreshBands(state)
  return { ok: true }
}

/** Commande « relocateVillage ». */
export function relocateVillage(
  state: GameState,
  command: CommandOf<'relocateVillage'>,
): CommandResult {
  const village = state.camps.find((c) => c.id === command.campId)
  const to = { x: command.x, y: command.y }
  const reason = cannotRelocate(state, village, to)
  if (reason || !village) return { ok: false, reason: reason ?? 'Aucun village choisi' }
  // Le chemin d'abord : rien n'est payé si aucun chemin connu n'y mène.
  if (!orderBand(state, village, to.x, to.y)) {
    stopMover(village as Mover)
    return { ok: false, reason: 'Aucun chemin connu vers ce site' }
  }
  const cost = relocationCost(village)
  larderOf(village).food -= cost.food
  if (cost.copper > 0)
    state.tribe.materials.cuivre = (state.tribe.materials.cuivre ?? 0) - cost.copper
  abandonLands(state, village)
  village.convoy = village.city ? 'city' : 'village'
  village.village = false
  village.city = false
  delete village.works
  delete village.buildings
  village.roaming = false
  refreshBands(state)
  return { ok: true }
}

/** Commande « buildCity ». */
export function buildCity(state: GameState, command: CommandOf<'buildCity'>): CommandResult {
  const reason = cannotBuildCity(state, command.campId)
  if (reason) return { ok: false, reason }
  const site = citySite(state, command.campId)!
  larderOf(site).food -= CITY_RULES.foodCost
  state.tribe.materials.cuivre = (state.tribe.materials.cuivre ?? 0) - CITY_RULES.copperCost
  site.city = true
  return { ok: true }
}

/** Commande « buildWork ». */
export function buildWork(state: GameState, command: CommandOf<'buildWork'>): CommandResult {
  const reason = cannotBuildWork(state, command.campId, command.work)
  if (reason) return { ok: false, reason }
  const site = state.camps.find((c) => c.id === command.campId)!
  const { materials } = state.tribe
  for (const [kind, need] of Object.entries(WORK_RULES[command.work].cost))
    materials[kind as ResourceKind] = (materials[kind as ResourceKind] ?? 0) - need
  site.works = [...(site.works ?? []), command.work]
  // Des remparts remplacent la palissade : sa place se libère.
  if (command.work === 'rempart' && site.buildings)
    site.buildings = site.buildings.filter((b) => b !== 'palissade')
  return { ok: true }
}
