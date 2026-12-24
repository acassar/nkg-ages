/** Relations avec les voisins : présents, échanges, alliances et fêtes. */
import {
  ALLY_RULES,
  BUYABLE_KINDS,
  MOODS,
  RELATION_RULES,
  type BuyableKind,
} from '../content/relations'
import { TRIBE_RULES } from '../content/tribe'
import { inventionMean } from '../inventions/inventions'
import { PERSONALITIES, type Personality } from '../content/personalities'
import { personalityKind } from '../peoples/personality'
import { MATERIAL_CAP } from '../content/resources'
import { PLAYER } from '../territory/territory'
import { FEAST_RULES, MATERIAL_USES } from '../content/usages'
import { feastCost } from '../usages/usages'
import type { CommandResult } from '../commands'
import { addMaterial } from '../tribe/tribe'
import { orientationBonus } from './bonuses'
import { larderOf, syncMembers } from './camps'
import { campCapacity, richestCamp, roomiestCamp, storedFood } from './larders'
import { campOf, emit } from './news'
import type { CommandOf, GameState, People } from './state'

/** Pourquoi le joueur ne peut pas faire de présent à ce peuple, ou null. */
export function cannotGift(state: GameState, people: People | undefined): string | null {
  if (!people || !people.met || people.tribe.population <= 0) return 'Peuple inconnu'
  if (dealTooSoon(state, people)) return 'Un seul présent ou échange par mois'
  const donor = richestCamp(state)
  if (!donor || larderOf(donor).food < RELATION_RULES.giftFood)
    return `Il faut ${RELATION_RULES.giftFood} rations dans la réserve d’un campement`
  return null
}

/** Pourquoi le joueur ne peut pas échanger avec ce peuple, ou null. */
export function cannotTrade(state: GameState, people: People | undefined): string | null {
  if (!people || !people.met || people.tribe.population <= 0) return 'Peuple inconnu'
  if (people.relation < RELATION_RULES.tradeMinRelation + personalityOf(state, people).tradeMin)
    return 'Ils ne vous font pas assez confiance'
  if (dealTooSoon(state, people)) return 'Un seul présent ou échange par mois'
  if ((state.tribe.materials.silex ?? 0) < RELATION_RULES.tradeSilex)
    return `Il faut ${RELATION_RULES.tradeSilex} silex`
  const food = tradeFood(state, people)
  const keep =
    people.tribe.population * TRIBE_RULES.rationPerPerson * RELATION_RULES.tradeReserveMonths
  if (people.tribe.food - food < keep) return 'Leurs réserves sont trop maigres'
  // Sans place pour leurs vivres, l'échange payerait du silex pour rien.
  const room = roomiestCamp(state)
  if (!room || campCapacity(state, room) - larderOf(room).food < food)
    return 'Vos réserves sont pleines'
  return null
}

/** Ce que vaut la monnaie dans un échange : 1, plus sa statistique (+20 % à +80 %). */
export function tradeRate(state: GameState): number {
  return 1 + inventionMean(state.inventions, 'monnaie') / 100 + orientationBonus(state, 'trade')
}

/** Rations reçues pour un échange de silex : plus avec la monnaie. */
export function tradeFood(state: GameState, people?: People): number {
  const temper = people ? personalityOf(state, people).trade : 1
  return Math.round(RELATION_RULES.tradeFood * tradeRate(state) * temper)
}

/** Le caractère d'un peuple voisin. */
export function personalityOf(state: GameState, people: People): Personality {
  return PERSONALITIES[personalityKind(state.world.seed, people.owner)]
}

/** Rations à payer pour un achat de cuivre ou d'étain : moins avec une meilleure monnaie. */
export function buyPrice(state: GameState): number {
  return Math.round(RELATION_RULES.buyFood / tradeRate(state))
}

/** Pourquoi on ne peut pas acheter ce métal à ce peuple, ou null. */
export function cannotBuy(
  state: GameState,
  people: People | undefined,
  kind: BuyableKind,
): string | null {
  if (!state.inventions.ranks.monnaie) return 'Il faut la monnaie'
  if (!BUYABLE_KINDS.includes(kind)) return 'Ils n’en vendent pas'
  if (!people || !people.met || people.tribe.population <= 0) return 'Peuple inconnu'
  if (people.relation < RELATION_RULES.tradeMinRelation + personalityOf(state, people).tradeMin)
    return 'Ils ne vous font pas assez confiance'
  if (dealTooSoon(state, people)) return 'Un seul présent ou échange par mois'
  if ((state.tribe.materials[kind] ?? 0) >= (MATERIAL_CAP[kind] ?? Infinity))
    return 'La réserve est pleine'
  const richest = richestCamp(state)
  if (!richest || larderOf(richest).food < buyPrice(state))
    return `Il faut ${buyPrice(state)} rations dans une réserve`
  return null
}

function dealTooSoon(state: GameState, people: People): boolean {
  return (
    people.lastDeal !== undefined && state.clock.tick - people.lastDeal < RELATION_RULES.dealMonths
  )
}

export function shiftRelation(people: People, delta: number): void {
  people.relation = Math.max(
    RELATION_RULES.min,
    Math.min(RELATION_RULES.max, people.relation + delta),
  )
}

/** Paires de campements (les leurs, les nôtres) assez proches pour créer des tensions. */
export function closeCamps(state: GameState, owner: number): number {
  const theirs = state.camps.filter((c) => c.owner === owner)
  const mine = state.camps.filter((c) => c.owner === PLAYER)
  let pairs = 0
  for (const a of theirs)
    for (const b of mine)
      if (Math.hypot(a.x - b.x, a.y - b.y) < RELATION_RULES.tensionDistance) pairs++
  return pairs
}

/** Pourquoi on ne peut pas donner de grande fête, ou null. */
export function cannotFeast(state: GameState): string | null {
  const { feastAt } = state.usage
  if (feastAt !== null && state.clock.tick - feastAt < FEAST_RULES.cooldown) {
    const years = Math.ceil((FEAST_RULES.cooldown - (state.clock.tick - feastAt)) / 12)
    return `Encore ${years} an${years > 1 ? 's' : ''} avant la prochaine fête`
  }
  const cost = feastCost(state.tribe.population)
  if ((state.tribe.materials.silex ?? 0) < cost.silex) return `Il faut ${cost.silex} silex`
  if (storedFood(state) < cost.food) return `Il faut ${cost.food} rations en réserve`
  return null
}

/**
 * La grande fête : chaque campement donne sa part des vivres, des gens de passage restent,
 * et les voisins rencontrés s'en souviennent.
 */
function holdFeast(state: GameState): void {
  const cost = feastCost(state.tribe.population)
  state.tribe.materials.silex = state.tribe.materials.silex! - cost.silex
  const share = cost.food / storedFood(state)
  for (const camp of state.camps) if (camp.owner === PLAYER) larderOf(camp).food *= 1 - share
  const newcomers = Math.ceil(state.tribe.population * FEAST_RULES.newcomers)
  const host = roomiestCamp(state)!
  syncMembers(state)
  host.members = (host.members ?? 0) + newcomers
  host.share = host.members
  state.tribe.population += newcomers
  for (const people of state.peoples) if (people.met) shiftRelation(people, FEAST_RULES.relation)
  state.usage.feastAt = state.clock.tick
  emit(state, { type: 'feast', newcomers })
}

/** Humeur d'un peuple envers le joueur, d'après sa relation. */
export function moodOf(relation: number): string {
  return MOODS.find((m) => relation >= m.from)!.name
}

/** L'alliance se noue quand la relation est au plus haut, et se défait quand elle retombe. */
export function updateAlliance(state: GameState, people: People): void {
  if (!people.met) return
  const defiant =
    people.rival && (people.truceUntil === undefined || state.clock.tick >= people.truceUntil)
  if (!people.ally && !defiant && people.relation >= ALLY_RULES.from) people.ally = true
  else if (people.ally && people.relation < ALLY_RULES.keep) delete people.ally
  else return
  emit(
    state,
    { type: 'alliance', name: people.name, ...(people.ally ? {} : { broken: true }) },
    campOf(state, people.owner) ?? null,
  )
}

/** Commande « setMaterialUse ». */
export function setMaterialUse(
  state: GameState,
  command: CommandOf<'setMaterialUse'>,
): CommandResult {
  if (!MATERIAL_USES.includes(command.use)) return { ok: false, reason: 'Usage inconnu' }
  if (command.use !== state.usage.use)
    // La nouvelle dotation se paie au mois suivant : elle n'aide pas avant.
    state.usage = { ...state.usage, use: command.use, power: 0, bronze: 0 }
  return { ok: true }
}

/** Commande « feast ». */
export function feast(state: GameState): CommandResult {
  const reason = cannotFeast(state)
  if (reason) return { ok: false, reason }
  holdFeast(state)
  return { ok: true }
}

/** Commande « gift ». */
export function gift(state: GameState, command: CommandOf<'gift'>): CommandResult {
  const people = state.peoples.find((p) => p.owner === command.people)
  const reason = cannotGift(state, people)
  if (reason || !people) return { ok: false, reason: reason ?? 'Peuple inconnu' }
  // Le campement le mieux pourvu fait le présent.
  larderOf(richestCamp(state)!).food -= RELATION_RULES.giftFood
  people.tribe.food += RELATION_RULES.giftFood
  people.lastDeal = state.clock.tick
  shiftRelation(people, RELATION_RULES.giftRelation * personalityOf(state, people).gift)
  return { ok: true }
}

/** Commande « trade ». */
export function trade(state: GameState, command: CommandOf<'trade'>): CommandResult {
  const people = state.peoples.find((p) => p.owner === command.people)
  const reason = cannotTrade(state, people)
  if (reason || !people) return { ok: false, reason: reason ?? 'Peuple inconnu' }
  state.tribe.materials.silex = (state.tribe.materials.silex ?? 0) - RELATION_RULES.tradeSilex
  const food = tradeFood(state, people)
  people.tribe.food -= food
  larderOf(roomiestCamp(state)!).food += food
  people.lastDeal = state.clock.tick
  shiftRelation(people, RELATION_RULES.tradeRelation)
  return { ok: true }
}

/** Commande « buy ». */
export function buy(state: GameState, command: CommandOf<'buy'>): CommandResult {
  const people = state.peoples.find((p) => p.owner === command.people)
  const reason = cannotBuy(state, people, command.kind)
  if (reason || !people) return { ok: false, reason: reason ?? 'Peuple inconnu' }
  larderOf(richestCamp(state)!).food -= buyPrice(state)
  people.tribe.food += buyPrice(state)
  const { materials } = state.tribe
  addMaterial(materials, command.kind, RELATION_RULES.buyAmount)
  people.lastDeal = state.clock.tick
  shiftRelation(people, RELATION_RULES.tradeRelation)
  return { ok: true }
}
