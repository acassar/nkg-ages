/** Les missions : un groupe se détache d'un campement, marche, agit au loin et rentre. */
import { MISSIONS, MISSION_KINDS, MISSION_RULES, type MissionKind } from '../content/missions'
import { INVENTION_EFFECTS, INVENTION_RULES } from '../content/inventions'
import { ANIMAL_RULES } from '../content/fauna'
import { RESOURCE_RULES } from '../content/resources'
import { RELATION_RULES } from '../content/relations'
import { RIVER_RULES } from '../content/rivers'
import { bandSight, herdsSeenBy, safePrey } from '../bands/sight'
import { depositYield, type Deposit } from '../resources/deposits'
import { addMaterial } from '../tribe/tribe'
import { findPath, knownPassable, sameLand, type Point } from '../units/path'
import { moveAlong, stopMover } from '../units/units'
import { STEPS_PER_MONTH } from '../core/clock'
import { PLAYER } from '../territory/territory'
import { inBounds } from '../world/world'
import type { CommandResult } from '../commands'
import { depositBonus, resourceKnown } from './bonuses'
import { larderOf, loseMember, syncMembers } from './camps'
import { knownCell } from './grid'
import { campCapacity } from './larders'
import { riverCrossCost } from './movement'
import { emit } from './news'
import { personalityOf, shiftRelation } from './relations'
import type { Camp, CommandOf, GameState, MissionParty, People } from './state'

/** Les missions se débloquent avec ce savoir. */
export function missionsOpen(state: GameState): boolean {
  return state.inventions.ranks[MISSION_RULES.requires] !== undefined
}

/** Le groupe parti de ce campement, s'il y en a un. */
export function missionOf(state: GameState, campId: number): MissionParty | undefined {
  return state.missions.find((m) => m.campId === campId)
}

/** Vivres qu'un présent emporte, en plus des provisions. */
function presentFood(kind: MissionKind): number {
  return kind === 'present' ? RELATION_RULES.giftFood : 0
}

/** Pourquoi ce campement ne peut pas détacher un groupe pour cette mission, ou null. */
export function cannotSendMission(
  state: GameState,
  camp: Camp | undefined,
  kind: MissionKind,
): string | null {
  if (!camp || camp.owner !== PLAYER) return 'Aucun campement choisi'
  if (!missionsOpen(state))
    return `Il faut le savoir « ${INVENTION_RULES[MISSION_RULES.requires].name} »`
  if (camp.convoy) return 'Pas en plein déménagement'
  if (missionOf(state, camp.id)) return 'Un groupe est déjà parti d’ici'
  if (state.missions.length >= MISSION_RULES.max)
    return `${MISSION_RULES.max} groupes sont déjà en route`
  if ((camp.members ?? 0) < MISSION_RULES.minCamp)
    return `Il faut ${MISSION_RULES.minCamp} personnes dans le campement`
  if (kind === 'present' && !state.peoples.some((p) => p.met && p.tribe.population > 0))
    return 'Aucun peuple rencontré'
  if (larderOf(camp).food < presentFood(kind) + MISSION_RULES.size)
    return 'Pas assez de vivres pour la route'
  return null
}

/** Le gisement de matériaux connu le plus proche du point visé, à portée de visée. */
function depositAt(state: GameState, x: number, y: number): Deposit | undefined {
  let best: Deposit | undefined
  let bestDistance: number = MISSION_RULES.aimRadius
  for (const d of state.deposits) {
    if (RESOURCE_RULES[d.kind].category !== 'material' || !resourceKnown(state, d.kind)) continue
    if (!knownCell(state, d.x + 0.5, d.y + 0.5)) continue
    const distance = Math.hypot(d.x + 0.5 - x, d.y + 0.5 - y)
    if (distance <= bestDistance) {
      best = d
      bestDistance = distance
    }
  }
  return best
}

/** Le peuple rencontré dont un camp est le plus proche du point visé, et ce camp. */
function peopleAt(state: GameState, x: number, y: number): { people: People; camp: Camp } | null {
  let best: { people: People; camp: Camp } | null = null
  let bestDistance: number = MISSION_RULES.aimRadius
  for (const camp of state.camps) {
    if (camp.owner === PLAYER) continue
    const people = state.peoples.find((p) => p.owner === camp.owner)
    if (!people?.met || people.tribe.population <= 0) continue
    const distance = Math.hypot(camp.x - x, camp.y - y)
    if (distance <= bestDistance) {
      best = { people, camp }
      bestDistance = distance
    }
  }
  return best
}

/** Chemin d'un groupe vers un point, ou null. */
function routeTo(state: GameState, from: Point, to: Point, maxCost: number) {
  if (!sameLand(state.world, from, to)) return null
  return findPath(state.world, state.fog, from, to, maxCost, riverCrossCost(state))
}

/** Mois d'un aller et retour de ce coût, à la vitesse d'un groupe. */
export function missionMonths(cost: number): number {
  return Math.max(1, Math.ceil((2 * cost) / (MISSION_RULES.speed * STEPS_PER_MONTH)))
}

/** Pourquoi ce peuple n'attend pas de présent porté en personne, ou null. */
function cannotVisit(state: GameState, people: People): string | null {
  if (state.missions.some((m) => m.people === people.owner))
    return 'Un présent est déjà en route vers ce peuple'
  const wait = (people.lastPresent ?? -Infinity) + MISSION_RULES.presentEvery - state.clock.tick
  return wait > 0 ? `Ce peuple a été visité : encore ${wait} mois` : null
}

/** Aucun chemin : la seule raison pour laquelle un point reste hors d'atteinte. */
export const NO_ROUTE = 'Trop loin, ou aucun chemin connu'

/** Commande « sendMission ». */
export function sendMission(state: GameState, command: CommandOf<'sendMission'>): CommandResult {
  const { mission: kind } = command
  if (!MISSION_KINDS.includes(kind)) return { ok: false, reason: 'Mission inconnue' }
  const camp = state.camps.find((c) => c.id === command.campId && c.owner === PLAYER)
  syncMembers(state)
  const blocked = cannotSendMission(state, camp, kind)
  if (blocked || !camp) return { ok: false, reason: blocked ?? 'Aucun campement choisi' }
  let { x, y } = command
  if (!Number.isFinite(x) || !Number.isFinite(y) || !inBounds(state.world, x, y))
    return { ok: false, reason: 'Destination hors du monde' }

  const target: { people?: number; deposit?: number } = {}
  if (kind === 'exploiter') {
    const deposit = depositAt(state, x, y)
    if (!deposit) return { ok: false, reason: 'Visez un gisement de matériaux connu' }
    const rest = (deposit.workedAt ?? -Infinity) + MISSION_RULES.depositRest - state.clock.tick
    if (rest > 0)
      return {
        ok: false,
        reason: `Ce gisement a été visité : rien à en tirer avant ${Math.ceil(rest / 12)} an(s)`,
      }
    target.deposit = deposit.id
    x = deposit.x + 0.5
    y = deposit.y + 0.5
  } else if (kind === 'present') {
    const found = peopleAt(state, x, y)
    if (!found) return { ok: false, reason: 'Visez le camp d’un peuple rencontré' }
    const early = cannotVisit(state, found.people)
    if (early) return { ok: false, reason: early }
    target.people = found.people.owner
    x = found.camp.x
    y = found.camp.y
  }
  if (!knownPassable(state.world, state.fog, x, y))
    return { ok: false, reason: 'Destination infranchissable' }
  const route = routeTo(state, camp, { x, y }, MISSION_RULES.maxCost)
  if (!route) return { ok: false, reason: NO_ROUTE }

  const provisions = Math.ceil(
    MISSION_RULES.size * MISSION_RULES.provisions * missionMonths(route.cost),
  )
  const carried = presentFood(kind)
  const larder = larderOf(camp)
  if (larder.food < provisions + carried)
    return { ok: false, reason: `Il faut ${provisions + carried} vivres pour cette route` }
  larder.food -= provisions + carried
  camp.away = MISSION_RULES.size
  state.missions.push({
    id: state.nextId++,
    campId: camp.id,
    kind,
    size: MISSION_RULES.size,
    goal: { x, y },
    returning: false,
    since: state.clock.tick,
    x: camp.x,
    y: camp.y,
    target: { x, y },
    path: route.points,
    plannedFog: state.fog.version,
    patience: 0,
    food: carried,
    killed: 0,
    ...target,
  })
  return { ok: true }
}

/** Commande « recallMission ». */
export function recallMission(
  state: GameState,
  command: CommandOf<'recallMission'>,
): CommandResult {
  const party = state.missions.find((m) => m.id === command.id)
  if (!party) return { ok: false, reason: 'Ce groupe est déjà rentré' }
  if (party.returning) return { ok: false, reason: 'Le groupe rentre déjà' }
  party.recalled = true
  turnBack(state, party)
  return { ok: true }
}

/** Le campement d'un groupe, ou undefined s'il n'existe plus. */
function homeOf(state: GameState, party: MissionParty): Camp | undefined {
  return state.camps.find((c) => c.id === party.campId && c.owner === PLAYER)
}

/** Le groupe prend le chemin du retour, vers là où est son campement maintenant. */
function turnBack(state: GameState, party: MissionParty): void {
  party.returning = true
  stopMover(party)
  headHome(state, party)
}

function headHome(state: GameState, party: MissionParty): void {
  const home = homeOf(state, party)
  if (!home) return
  const route = routeTo(state, party, home, Infinity)
  // Plus aucun chemin : ils retrouvent les leurs par des sentiers qu'eux seuls connaissent.
  if (!route) {
    party.x = home.x
    party.y = home.y
    stopMover(party)
    return
  }
  party.target = { x: home.x, y: home.y }
  party.path = route.points
}

/** Les groupes avancent d'un pas ; arrivés, ils agissent puis rentrent. */
export function marchMissions(state: GameState, pace: number): void {
  if (state.missions.length === 0) return
  const speed = MISSION_RULES.speed * pace
  const cross = state.inventions.ranks.pirogue
    ? INVENTION_EFFECTS.pirogue.riverCrossCost
    : RIVER_RULES.crossCost
  for (const party of [...state.missions]) {
    const home = homeOf(state, party)
    // Le campement a disparu : ses gens étaient comptés avec lui.
    if (!home) {
      state.missions = state.missions.filter((m) => m !== party)
      continue
    }
    if (party.target && !moveAlong(party, state.world, speed, cross)) {
      // Le terrain découvert coupe la route : on en cherche une autre, ou l'on renonce.
      if (party.returning) headHome(state, party)
      else {
        const route = routeTo(state, party, party.goal, MISSION_RULES.maxCost)
        if (route) party.path = route.points
        else turnBack(state, party)
      }
      continue
    }
    if (party.target) continue
    if (!party.returning) {
      accomplish(state, party)
      turnBack(state, party)
    } else if (Math.hypot(home.x - party.x, home.y - party.y) <= 1) welcome(state, party, home)
    // Le campement a bougé entre-temps : on le suit.
    else headHome(state, party)
  }
}

/** Au but : ce que le groupe y fait. */
function accomplish(state: GameState, party: MissionParty): void {
  if (party.kind === 'reconnaitre') {
    const sight = bandSight(state.inventions) + MISSION_RULES.scoutSight
    const near = (x: number, y: number) => Math.hypot(x - party.x, y - party.y) <= sight
    party.seen = {
      deposits: state.deposits.filter(
        (d) => resourceKnown(state, d.kind) && near(d.x + 0.5, d.y + 0.5),
      ).length,
      herds: state.herds.filter((h) => h.size > 0 && near(h.x, h.y)).length,
    }
  } else if (party.kind === 'chasser') {
    let room = party.size * MISSION_RULES.meatPerPerson
    for (const herd of herdsSeenBy(state, party).filter(safePrey)) {
      const meat = ANIMAL_RULES[herd.kind].meat
      while (herd.size > 0 && room >= meat) {
        herd.size--
        room -= meat
        party.food += meat
      }
    }
    state.herds = state.herds.filter((h) => h.size > 0)
  } else if (party.kind === 'exploiter') {
    const deposit = state.deposits.find((d) => d.id === party.deposit)
    // Un autre groupe est passé avant : il n'y a plus rien de bon à prendre.
    if (!deposit || state.clock.tick - (deposit.workedAt ?? -Infinity) < MISSION_RULES.depositRest)
      return
    const amount = Math.round(
      depositYield(deposit) *
        (1 + depositBonus(state, deposit.kind)) *
        MISSION_RULES.depositMonths *
        (party.size / MISSION_RULES.size),
    )
    party.goods = { [deposit.kind]: amount }
    deposit.workedAt = state.clock.tick
  } else {
    const people = state.peoples.find((p) => p.owner === party.people)
    // Le peuple a disparu : on rapporte le présent.
    if (!people || people.tribe.population <= 0) return
    people.tribe.food += party.food
    people.lastPresent = state.clock.tick
    party.food = 0
    shiftRelation(
      people,
      RELATION_RULES.giftRelation *
        personalityOf(state, people).gift *
        MISSION_RULES.presentRelation,
    )
  }
}

/** Le groupe est rentré : ses vivres et ses matériaux vont au camp, et l'on raconte. */
function welcome(state: GameState, party: MissionParty, home: Camp): void {
  state.missions = state.missions.filter((m) => m !== party)
  delete home.away
  const larder = larderOf(home)
  const food = Math.floor(
    Math.max(0, Math.min(party.food, campCapacity(state, home) - larder.food)),
  )
  larder.food += food
  if (party.kind === 'chasser') larder.lastMeat += food
  for (const [kind, amount] of Object.entries(party.goods ?? {}))
    addMaterial(state.tribe.materials, kind as keyof typeof RESOURCE_RULES, amount)
  // Un présent non remis revient au camp, sans que ce soit un butin.
  const brought = party.kind === 'present' ? 0 : food
  const given =
    party.kind === 'present' && !party.recalled && party.food === 0
      ? state.peoples.find((p) => p.owner === party.people)?.name
      : undefined
  emit(
    state,
    {
      type: 'missionReturned',
      mission: party.kind,
      campId: home.id,
      food: brought,
      killed: party.killed,
      ...(party.goods ? { goods: party.goods } : {}),
      ...(party.seen ? { seen: party.seen } : {}),
      ...(given ? { name: given } : {}),
      ...(party.recalled ? { recalled: true as const } : {}),
    },
    home,
  )
}

/**
 * Un mois de route : chacun risque de ne pas revenir. Chaque campement note ensuite combien
 * de ses gens sont dehors (un campement qui a fondu n'en a pas plus qu'il n'en compte).
 */
export function tickMissions(state: GameState): void {
  const guard = state.inventions.ranks.chien ? 1 - INVENTION_EFFECTS.chien.huntSafety : 1
  for (const party of [...state.missions]) {
    const home = homeOf(state, party)
    if (!home) {
      state.missions = state.missions.filter((m) => m !== party)
      continue
    }
    // Le campement a fondu (famine, scission forcée) : le groupe aussi.
    party.size = Math.min(party.size, Math.max(0, (home.members ?? 0) - 1))
    for (let i = party.size; i > 0; i--) {
      if (state.rng.next() >= MISSION_RULES.lossPerMonth * guard) continue
      loseMember(state, home)
      party.size--
      party.killed++
    }
    if (party.size > 0) {
      home.away = party.size
      continue
    }
    state.missions = state.missions.filter((m) => m !== party)
    delete home.away
    if (party.killed > 0)
      emit(
        state,
        { type: 'missionLost', mission: party.kind, campId: home.id, killed: party.killed },
        party,
      )
  }
}

/** Ce qu'on emporte pour une mission, et ce qu'elle demande, pour le dire au joueur. */
export function missionHint(kind: MissionKind): string {
  const gift = presentFood(kind)
  const cost = gift
    ? ` Emporte ${gift} rations en présent et des vivres pour la route.`
    : ' Emporte des vivres pour la route.'
  return `${MISSIONS[kind].goal} ${MISSION_RULES.size} personnes partent : ils ne cueillent ni ne chassent au camp, et tous ne reviennent pas toujours.${cost}`
}
