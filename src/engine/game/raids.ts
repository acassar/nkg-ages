/** Les pillards : départ, marche, assaut et tribut. */
import { RAID_RULES, TRIBUTE_KINDS, type TributeKind } from '../content/raids'
import { CONTEST_RULES, type VictoryId } from '../content/victories'
import {
  armedDefense,
  assault,
  defenseOf,
  exposureOf,
  fightersOf,
  raidChance,
  raidRatio,
  raidSize,
  tributeFor,
} from '../raids/raids'
import { ALLY_RULES, RELATION_RULES } from '../content/relations'
import { findPath, sameLand } from '../units/path'
import { RIVER_RULES } from '../content/rivers'
import { PLAYER } from '../territory/territory'
import { STEPS_PER_MONTH } from '../core/clock'
import { WORK_EFFECTS, type WorkKind } from '../content/works'
import { BUILDING_EFFECTS, BUILDING_PLACES, type BuildingKind } from '../content/buildings'
import { armsBonus } from '../usages/usages'
import { RESOURCE_RULES, type ResourceKind } from '../content/resources'
import { moveAlong } from '../units/units'
import type { CommandResult } from '../commands'
import { orientationBonus } from './bonuses'
import { larderOf, loseMember, syncMembers } from './camps'
import { knowledgeOf } from './grid'
import { richestCamp } from './larders'
import { judge } from './milestones'
import { emit } from './news'
import { postureBonus } from './posture'
import { personalityOf, shiftRelation } from './relations'
import { contestedPath } from './victory'
import type { Camp, CommandOf, GameState, People, RaidParty } from './state'

/**
 * Un peuple qui n'est pas amical peut partir piller : sa troupe se met en marche vers le
 * campement du joueur le plus proche des siens, et apparaît à quelque distance de lui.
 * Jamais en mode paisible, ni les premières années, ni deux troupes à la fois.
 * Quand une voie de victoire est disputée, seuls les alliés (et ceux qu'un tribut retient)
 * restent chez eux : l'amitié ne suffit plus.
 */
export function planRaid(state: GameState, people: People): void {
  if (state.options.peaceful || state.raids.length > 0) return
  if (state.clock.tick < RAID_RULES.graceYears * 12) return
  if (people.tribe.population < RAID_RULES.minPopulation) return
  if (state.tribe.population < RAID_RULES.shelter.sparedBelow) return
  if (people.truceUntil !== undefined && state.clock.tick < people.truceUntil) return
  const aim = (!people.ally && contestedPath(state)) || undefined
  const cooldown = aim ? CONTEST_RULES.raid.cooldownMonths : RAID_RULES.cooldownMonths
  if (people.lastRaid !== undefined && state.clock.tick - people.lastRaid < cooldown) return
  const chance =
    Math.max(
      raidChance(people.relation, RELATION_RULES.raidBelow),
      aim ? CONTEST_RULES.raid.chance : 0,
    ) * personalityOf(state, people).raid
  if (chance > 0 && state.peopleRng.next() < chance) launchRaid(state, people, aim)
}

/** Met une troupe en marche, s'il existe un campement à portée de marche ; rend la troupe. */
export function launchRaid(state: GameState, people: People, aim?: VictoryId): RaidParty | null {
  const found = raidTarget(state, people, aim)
  if (!found) return null
  const { camp, from } = found
  if (!sameLand(state.world, from, camp)) return null
  const route = findPath(
    state.world,
    knowledgeOf(state, people.owner),
    from,
    camp,
    RAID_RULES.maxRange,
    RIVER_RULES.crossCost,
  )
  if (!route) return null
  const start = backFrom(from, route.points, RAID_RULES.approach)
  const party: RaidParty = {
    id: state.nextId++,
    owner: people.owner,
    campId: camp.id,
    size: raidSize(
      people.tribe.population,
      defenders(state, camp).reduce((sum, c) => sum + fightersOf(c), 0),
      raidRatio(
        // Venus briser une voie, ils sortent leurs forces comme un peuple hostile.
        aim ? RELATION_RULES.raidBelow : people.relation,
        RELATION_RULES.raidBelow,
        exposureOf(state.tribe.population),
      ),
    ),
    since: state.clock.tick,
    x: start.at.x,
    y: start.at.y,
    target: { x: camp.x, y: camp.y },
    path: start.rest,
    plannedFog: 0,
    patience: Infinity,
    ...(aim ? { aim } : {}),
  }
  // Une patience infinie ne survivrait pas à une sauvegarde : la poursuite a sa propre limite.
  party.patience = 0
  state.raids.push(party)
  people.lastRaid = state.clock.tick
  if (!people.met) {
    people.met = true
    emit(state, { type: 'peopleMet', name: people.name }, start.at)
  }
  emit(
    state,
    {
      type: 'raidComing',
      name: people.name,
      size: party.size,
      months: raidMonths(state, party),
      ...(aim ? { aim } : {}),
    },
    start.at,
  )
  return party
}

/** Le point d'un chemin à `distance` de son arrivée, et ce qu'il reste à parcourir. */
function backFrom(
  from: { x: number; y: number },
  points: readonly { x: number; y: number }[],
  distance: number,
): { at: { x: number; y: number }; rest: { x: number; y: number }[] } {
  const all = [{ x: from.x, y: from.y }, ...points]
  let left = distance
  for (let i = all.length - 1; i > 0; i--) {
    const a = all[i - 1]!
    const b = all[i]!
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (length >= left && length > 0) {
      const t = left / length
      const at = { x: b.x + (a.x - b.x) * t, y: b.y + (a.y - b.y) * t }
      return { at, rest: all.slice(i).map((p) => ({ x: p.x, y: p.y })) }
    }
    left -= length
  }
  return { at: all[0]!, rest: all.slice(1) }
}

/** Ce campement porte-t-il cette voie : un temple, des ouvrages, une cité ? */
export function bears(camp: Camp, path: VictoryId): boolean {
  if (path === 'savoir') return camp.works?.includes('temple') === true
  if (path === 'batisseurs') return (camp.works?.length ?? 0) > 0
  return camp.city === true
}

/**
 * Le campement du joueur le plus proche des leurs, et d'où partent leurs gens. Pour briser
 * une voie, ils visent d'abord un campement qui la porte.
 */
function raidTarget(
  state: GameState,
  people: People,
  aim?: VictoryId,
): { camp: Camp; from: { x: number; y: number } } | null {
  const bearing = aim && nearestCamp(state, people, (c) => bears(c, aim))
  return bearing || nearestCamp(state, people, () => true)
}

function nearestCamp(
  state: GameState,
  people: People,
  wanted: (camp: Camp) => boolean,
): { camp: Camp; from: { x: number; y: number } } | null {
  let best: { camp: Camp; from: Camp } | null = null
  let bestDistance = Infinity
  for (const c of state.camps) {
    if (c.owner !== PLAYER || (c.members ?? 0) <= 0 || !wanted(c)) continue
    for (const t of state.camps) {
      if (t.owner !== people.owner || !sameLand(state.world, t, c)) continue
      const d = Math.hypot(c.x - t.x, c.y - t.y)
      if (d < bestDistance) {
        best = { camp: c, from: t }
        bestDistance = d
      }
    }
  }
  return best
}

/** Mois avant que la troupe n'atteigne sa cible, à terrain égal. */
export function raidMonths(state: GameState, party: RaidParty): number {
  const camp = state.camps.find((c) => c.id === party.campId)
  if (!camp) return 0
  const distance = Math.hypot(camp.x - party.x, camp.y - party.y)
  return Math.max(1, Math.ceil(distance / (RAID_RULES.speed * STEPS_PER_MONTH)))
}

/** Les campements qui défendraient celui-ci : lui, et ceux du joueur tout proches. */
function defenders(state: GameState, camp: Camp): Camp[] {
  return state.camps.filter(
    (c) => c.owner === PLAYER && Math.hypot(c.x - camp.x, c.y - camp.y) <= RAID_RULES.helpDistance,
  )
}

/** Ce que les murs ajoutent à la défense : remparts, ou à défaut palissade. */
function wallsOf(camp: Camp): number {
  if (camp.works?.includes('rempart')) return WORK_EFFECTS.rempartDefense
  return camp.buildings?.includes('palissade') ? BUILDING_EFFECTS.palissadeDefense : 1
}

/** Force qui défendrait ce campement. */
export function campDefense(state: GameState, camp: Camp): number {
  let defense = 0
  for (const c of defenders(state, camp)) defense += defenseOf(c) * wallsOf(c)
  return (
    armedDefense(state.inventions, defense) *
      (1 + armsBonus(state.usage)) *
      (1 + orientationBonus(state, 'defense') + postureBonus(state, 'defense')) +
    allySupport(state, camp)
  )
}

/** Force que les alliés proches ajoutent à la défense d'un campement. */
export function allySupport(state: GameState, camp: Camp): number {
  let support = 0
  for (const p of state.peoples) {
    if (!p.ally) continue
    const near = state.camps.some(
      (c) =>
        c.owner === p.owner && Math.hypot(c.x - camp.x, c.y - camp.y) <= ALLY_RULES.supportRange,
    )
    if (near) support += p.tribe.population * ALLY_RULES.support * RAID_RULES.fighterShare
  }
  return support
}

/** Ce qu'un ennemi emporte en plus des vivres ; rend ce qui a été pris. */
function lootGoods(
  state: GameState,
  people: People,
  raiders: number,
): Partial<Record<ResourceKind, number>> {
  const goods: Partial<Record<ResourceKind, number>> = {}
  for (const [kind, each] of Object.entries(ALLY_RULES.lootPerRaider) as [ResourceKind, number][]) {
    const taken = Math.min(Math.floor(state.tribe.materials[kind] ?? 0), Math.ceil(raiders * each))
    if (taken <= 0) continue
    state.tribe.materials[kind] = state.tribe.materials[kind]! - taken
    people.tribe.materials[kind] = (people.tribe.materials[kind] ?? 0) + taken
    goods[kind] = taken
  }
  return goods
}

/** Pourquoi on ne peut pas payer ces pillards, ou null. */
export function cannotPayRaid(
  state: GameState,
  party: RaidParty | undefined,
  kind: TributeKind = 'vivres',
): string | null {
  if (!party) return 'Aucun pillard à payer'
  // Une commande venue d'ailleurs pourrait nommer n'importe quoi : le tribut serait gratuit.
  if (!TRIBUTE_KINDS.includes(kind)) return 'Ils n’en veulent pas'
  const cost = tributeFor(party.size, kind)
  if (kind !== 'vivres')
    return (state.tribe.materials[kind] ?? 0) < cost
      ? `Il faut ${cost} ${RESOURCE_RULES[kind].name.toLowerCase()} en réserve`
      : null
  const richest = richestCamp(state)
  if (!richest || larderOf(richest).food < cost) return `Il faut ${cost} rations dans une réserve`
  return null
}

/** Les pillards marchent sur leur cible, la frappent, ou renoncent. */
export function marchRaids(state: GameState): void {
  for (const party of [...state.raids]) {
    const people = state.peoples.find((p) => p.owner === party.owner)
    const camp = state.camps.find((c) => c.id === party.campId && c.owner === PLAYER)
    // Cible disparue (ou peuple éteint) : la troupe rentre.
    if (!people || people.tribe.population <= 0 || !camp) {
      dropRaid(state, party)
      continue
    }
    const distance = Math.hypot(camp.x - party.x, camp.y - party.y)
    if (distance <= RAID_RULES.strikeDistance) {
      strike(state, people, party, camp)
      continue
    }
    const late = state.clock.tick - party.since > RAID_RULES.chaseMonths
    if (distance > RAID_RULES.escapeDistance || late) {
      escape(state, people, party)
      continue
    }
    if (!follow(state, party, camp)) escape(state, people, party)
  }
}

/** La troupe avance d'un pas, en recalculant sa route quand la cible a bougé. */
function follow(state: GameState, party: RaidParty, camp: Camp): boolean {
  const goal = party.target
  const moved = !goal || Math.hypot(goal.x - camp.x, goal.y - camp.y) > 2
  if (moved || party.path.length === 0) {
    const route = findPath(
      state.world,
      knowledgeOf(state, party.owner),
      party,
      camp,
      RAID_RULES.maxRange,
      RIVER_RULES.crossCost,
    )
    if (!route) return false
    party.target = { x: camp.x, y: camp.y }
    party.path = route.points
  }
  return moveAlong(party, state.world, RAID_RULES.speed, RIVER_RULES.crossCost)
}

function dropRaid(state: GameState, party: RaidParty): void {
  state.raids = state.raids.filter((r) => r !== party)
}

function escape(state: GameState, people: People, party: RaidParty): void {
  dropRaid(state, party)
  emit(state, { type: 'raidEscaped', name: people.name }, party)
}

/** L'assaut : la défense les met en fuite, ou ils emportent des vivres et des vies. */
function strike(state: GameState, people: People, party: RaidParty, camp: Camp): void {
  dropRaid(state, party)
  syncMembers(state)
  const larder = larderOf(camp)
  const outcome = assault(
    camp.members ?? 0,
    campDefense(state, camp),
    party.size,
    larder.food,
    state.peopleRng.next(),
    exposureOf(state.tribe.population),
  )
  larder.food -= outcome.stolen
  people.tribe.food += outcome.stolen
  people.tribe.population = Math.max(0, people.tribe.population - outcome.losses)
  for (let i = 0; i < outcome.killed; i++) loseMember(state, camp)
  // Repoussés, ils se calment ; repartis les mains pleines, ils reviendront.
  // La colère retombe sans jamais tourner à l'amitié.
  if (outcome.repelled)
    shiftRelation(people, Math.max(0, Math.min(RAID_RULES.relief, -people.relation)))
  else if (!party.aim)
    // Sauf venus pour une voie : leur rythme est déjà soutenu.
    people.lastRaid =
      state.clock.tick - RAID_RULES.cooldownMonths + RAID_RULES.returnAfterLootMonths
  const { stolen, saved, killed, repelled } = outcome
  const goods =
    !repelled && people.relation <= RELATION_RULES.raidBelow
      ? lootGoods(state, people, party.size)
      : {}
  const burned = repelled ? undefined : burnWork(camp, party.aim)
  const sacked = !repelled && (party.aim === 'territoire' || party.aim === 'concorde') && camp.city
  if (sacked) {
    delete camp.city
    // Un village a une place de moins qu'une cité : ce qui ne tient plus est perdu au sac.
    if (camp.buildings) camp.buildings = camp.buildings.slice(0, BUILDING_PLACES.village)
  }
  emit(
    state,
    {
      type: 'raid',
      name: people.name,
      stolen,
      saved,
      killed,
      ...(Object.keys(goods).length ? { goods } : {}),
      ...(repelled ? { repelled } : {}),
      ...(burned ? { burned } : {}),
      ...(sacked ? { sacked } : {}),
    },
    camp,
  )
  // Un campement vidé disparaît ; le dernier emporte la tribu avec lui.
  syncMembers(state)
  judge(state)
}

/**
 * Ce que des pillards vainqueurs incendieraient : un ouvrage d'abord (les remparts en
 * dernier ; le temple en tête s'ils en veulent à la voie des sages), sinon un bâtiment (la
 * palissade en dernier).
 */
export function exposedWork(camp: Camp, aim?: VictoryId): WorkKind | BuildingKind | undefined {
  if (aim === 'savoir' && camp.works?.includes('temple')) return 'temple'
  return (
    camp.works?.find((w) => w !== 'rempart') ??
    camp.works?.[0] ??
    camp.buildings?.find((b) => b !== 'palissade') ??
    camp.buildings?.[0]
  )
}

function burnWork(camp: Camp, aim?: VictoryId): WorkKind | BuildingKind | undefined {
  const burned = exposedWork(camp, aim)
  if (!burned) return undefined
  if (camp.works?.includes(burned as WorkKind)) camp.works = camp.works.filter((w) => w !== burned)
  else camp.buildings = camp.buildings!.filter((b) => b !== burned)
  return burned
}

/** Commande « payRaid ». */
export function payRaid(state: GameState, command: CommandOf<'payRaid'>): CommandResult {
  const party = state.raids.find((r) => r.id === command.raidId)
  const kind = command.with ?? 'vivres'
  const reason = cannotPayRaid(state, party, kind)
  const people = party && state.peoples.find((p) => p.owner === party.owner)
  if (reason || !party || !people) return { ok: false, reason: reason ?? 'Aucun pillard à payer' }
  const amount = tributeFor(party.size, kind)
  if (kind === 'vivres') {
    larderOf(richestCamp(state)!).food -= amount
    people.tribe.food += amount
  } else {
    state.tribe.materials[kind] = (state.tribe.materials[kind] ?? 0) - amount
    people.tribe.materials[kind] = (people.tribe.materials[kind] ?? 0) + amount
  }
  people.lastRaid = state.clock.tick
  shiftRelation(people, RAID_RULES.tributeRelation)
  dropRaid(state, party)
  emit(state, { type: 'raidPaid', name: people.name, amount, with: kind }, party)
  return { ok: true }
}
