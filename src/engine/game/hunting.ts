/** Chasse, grande chasse et troupeaux. */
import { ANIMAL_RULES, HUNT_RULES, MAMMOTH_HUNT } from '../content/fauna'
import type { TribeBonus } from '../tribe/tribe'
import { herdsSeenBy, safePrey } from '../bands/sight'
import { TRIBE_RULES } from '../content/tribe'
import { inventionMean, inventionStat } from '../inventions/inventions'
import { huntSafety, hunterPower, mammothChance, mammothHunters } from '../hunting/mammoth'
import { rollStat } from '../rarity/rarity'
import { INVENTION_EFFECTS, INVENTION_WORK } from '../content/inventions'
import { flee, regrow, type Herd, type Pasture } from '../fauna/fauna'
import { PLAYER } from '../territory/territory'
import { Visibility } from '../fog/fog'
import type { CommandResult } from '../commands'
import { perk } from './bonuses'
import { larderOf, loseMember, syncMembers } from './camps'
import { campCapacity } from './larders'
import { emit } from './news'
import type { Camp, CommandOf, GameState } from './state'

/**
 * Chasseurs qu'une bande envoie ce mois-ci, si elle voit du gibier sans danger. Elle cueille
 * et chasse à la fois : une part de ses gens (`HUNT_RULES.share`) chasse toujours, et quand
 * ses terres ne suffisent pas à remplir la réserve, tous les bras que la cueillette n'occupe
 * pas partent chasser aussi, jusqu'à `maxShare`. S'il ne manque rien, personne ne sort.
 * `room` : rations qui manquent pour finir le mois réserve pleine ; `land` : ce que ses
 * terres offrent ce mois-ci ; `rate` : ce que cueille une personne.
 */
export function plannedHunters(members: number, room: number, land: number, rate: number): number {
  if (members <= 0 || room <= 0) return 0
  const base = Math.floor(members * HUNT_RULES.share + 1e-9)
  const able = Math.floor(members * HUNT_RULES.maxShare + 1e-9)
  if (land >= room || rate <= 0) return Math.min(base, able)
  // Les terres ne suffisent pas : la cueillette prend tout ce qu'elles offrent, le reste chasse.
  const busy = Math.ceil(land / rate - 1e-9)
  return Math.min(able, Math.max(base, members - busy))
}

/**
 * Un campement envoie ses chasseurs (voir plannedHunters) : chacun tente sa chance sur le
 * plus proche des troupeaux qu'il voit (pas les plus dangereux), et la viande va à sa
 * réserve. Ils rentrent dès qu'elle suffit à finir le mois réserve pleine.
 *
 * Une bande qui voit du gibier chasse d'abord, même réserve pleine : la viande fait les repas
 * du mois et la cueillette ne prend que le reste, ce qui ménage ses terres (elle migre
 * moins). Un village, réserve pleine, laisse ses chasseurs au camp : ses terres ne s'usent
 * pas. Rend le nombre de chasseurs partis (ils ne cueillent pas ce mois-ci).
 */
export function hunt(state: GameState, camp: Camp, available: number, bonus: TribeBonus): number {
  const { world, rng, faunaRng } = state
  const larder = larderOf(camp)
  camp.hunters = 0
  const members = camp.members ?? 0
  const stocked = larder.food >= campCapacity(state, camp)
  if (stocked && camp.village) return 0
  // Les troupeaux ne bougent pas pendant la chasse : on ne les cherche qu'une fois.
  const seen = herdsSeenBy(state, camp)
  if (!seen.some(safePrey)) return 0
  // Ce qu'il faut rapporter pour finir le mois réserve pleine, repas compris.
  const full = () => campCapacity(state, camp) + (camp.members ?? 0) * TRIBE_RULES.rationPerPerson
  const rate = TRIBE_RULES.gatherPerPerson * (bonus.efficiency ?? 1) * (1 + bonus.gather)
  const planned = plannedHunters(
    members,
    full() - larder.food,
    available * (1 + bonus.gather),
    rate,
  )
  camp.hunters = planned
  for (let i = planned; i > 0 && (camp.members ?? 0) > 0; i--) {
    const target = full()
    if (larder.food >= target) break
    const prey = seen.find((herd) => herd.size > 0 && safePrey(herd))
    if (!prey) break
    const rules = ANIMAL_RULES[prey.kind]
    // Le propulseur éloigne le chasseur de la bête : le danger baisse.
    const thrower = inventionStat(state.inventions, 'propulseur')
    const safety = Math.min(
      0.95,
      huntSafety(state.inventions, thrower ? rollStat(thrower, rng) : 0) + perk(state, 'safety'),
    )
    if (rng.next() < rules.danger * (1 - safety)) {
      loseMember(state, camp)
      camp.hunters--
      emit(state, { type: 'hunterKilled', animal: prey.kind }, camp)
      continue
    }
    // Dégâts de l'arme du moment, rapportés à ceux des mains nues.
    const weapon = inventionStat(state.inventions, 'lance') ?? INVENTION_WORK.bareDamage
    const bow = inventionStat(state.inventions, 'arc')
    const power =
      hunterPower(state.inventions, rollStat(weapon, rng), bow ? rollStat(bow, rng) : 0) *
      (1 + perk(state, 'hunt'))
    if (rng.next() < rules.catchChance * power) {
      prey.size--
      const lost = Math.floor(larder.food + rules.meat - target)
      const kept = Math.min(rules.meat, target - larder.food)
      larder.food += kept
      larder.lastMeat += kept
      // Partis réserve pleine, ils ne chassaient que les repas : le surplus n'étonne personne.
      if (lost >= 1 && !stocked) emit(state, { type: 'meatLost', amount: lost })
      flee(prey, world, faunaRng, camp, HUNT_RULES.fleeDistance)
    }
  }
  return camp.hunters
}

/** Le plus proche des troupeaux de mammouths que ce campement voit, s'il y en a un. */
export function mammothSeenBy(state: GameState, camp: Camp): Herd | undefined {
  return herdsSeenBy(state, camp).find((h) => h.kind === 'mammouth' && h.tamedBy === undefined)
}

/** Pourquoi ce campement ne peut pas partir chasser le mammouth maintenant, ou null. */
export function cannotHuntMammoth(state: GameState, camp: Camp | undefined): string | null {
  if (!camp || camp.owner !== PLAYER) return 'Aucun campement choisi'
  if (camp.convoy) return 'Pas en plein déménagement'
  if (!mammothSeenBy(state, camp)) return 'Aucun mammouth en vue'
  if (mammothHunters(camp.members ?? 0) < MAMMOTH_HUNT.minHunters)
    return `Il faut au moins ${MAMMOTH_HUNT.minHunters} chasseurs (${MAMMOTH_HUNT.minHunters * 2} personnes)`
  const rest = (camp.mammothAt ?? -Infinity) + MAMMOTH_HUNT.restMonths - state.clock.tick
  if (rest > 0) return `Les chasseurs se refont (encore ${rest} mois)`
  return null
}

/**
 * La grande chasse : la lance et l'arc sont tirés pour ce coup-ci, chaque chasseur risque sa
 * vie (davantage si la bête charge). Réussie, elle remplit la réserve et fait naître.
 */
function huntMammoth(state: GameState, camp: Camp): void {
  const { world, rng, faunaRng, inventions } = state
  const prey = mammothSeenBy(state, camp)!
  const hunters = mammothHunters(camp.members ?? 0)
  const spear = inventionStat(inventions, 'lance') ?? INVENTION_WORK.bareDamage
  const bow = inventionStat(inventions, 'arc')
  const power = hunterPower(inventions, rollStat(spear, rng), bow ? rollStat(bow, rng) : 0)
  const success = rng.next() < mammothChance(hunters, power)
  const thrower = inventionStat(inventions, 'propulseur')
  const risk =
    (success ? MAMMOTH_HUNT.dangerSuccess : MAMMOTH_HUNT.dangerFailure) *
    (1 - huntSafety(inventions, thrower ? rollStat(thrower, rng) : 0))
  let killed = 0
  for (let i = 0; i < hunters; i++) if (rng.next() < risk) killed++
  // Il reste toujours quelqu'un au camp.
  killed = Math.min(killed, (camp.members ?? 0) - 1)
  for (let i = 0; i < killed; i++) loseMember(state, camp)
  let meat = 0
  let lost = 0
  if (success) {
    const larder = larderOf(camp)
    meat = Math.floor(
      Math.max(0, Math.min(MAMMOTH_HUNT.meat, campCapacity(state, camp) - larder.food)),
    )
    lost = MAMMOTH_HUNT.meat - meat
    larder.food += meat
    larder.growth += (camp.members ?? 0) * MAMMOTH_HUNT.feastGrowth
    prey.size--
    state.herds = state.herds.filter((h) => h.size > 0)
  }
  flee(prey, world, faunaRng, camp, HUNT_RULES.fleeDistance)
  camp.mammothAt = state.clock.tick
  emit(state, { type: 'mammothHunt', success, hunters, killed, meat, lost }, camp)
}

/**
 * Les troupeaux décimés disparaissent, les autres se reforment (plus vite s'ils sont gardés).
 * Un troupeau dont le village n'est plus redevient sauvage ; avec l'élevage, chaque village
 * apprivoise le plus proche des troupeaux qu'il voit (voir `INVENTION_EFFECTS.elevage`).
 */
export function tendHerds(state: GameState): void {
  state.herds = state.herds.filter((h) => h.size > 0)
  const { herdsPerVillage, regrowthFactor } = INVENTION_EFFECTS.elevage
  for (const herd of state.herds) {
    if (herd.tamedBy !== undefined && !herderOf(state, herd)) delete herd.tamedBy
    regrow(herd, state.faunaRng, herd.tamedBy === undefined ? 1 : regrowthFactor)
  }
  if (!state.inventions.ranks.elevage) return
  for (const camp of state.camps) {
    if (camp.owner !== PLAYER || !camp.village) continue
    let kept = state.herds.filter((h) => h.tamedBy === camp.id).length
    for (const herd of herdsSeenBy(state, camp)) {
      if (kept >= herdsPerVillage) break
      if (!safePrey(herd)) continue
      herd.tamedBy = camp.id
      kept++
      emit(state, { type: 'herdTamed', campId: camp.id, animal: herd.kind }, camp)
    }
  }
}

/** Le village du joueur qui garde ce troupeau, s'il existe encore. */
function herderOf(state: GameState, herd: Herd): Camp | undefined {
  if (herd.tamedBy === undefined) return undefined
  return state.camps.find((c) => c.id === herd.tamedBy && c.owner === PLAYER && c.village)
}

/** Où paît un troupeau apprivoisé (autour de son village) ; undefined s'il est sauvage. */
export function pastureOf(state: GameState, herd: Herd): Pasture | undefined {
  const home = herderOf(state, herd)
  return home && { x: home.x, y: home.y, roam: INVENTION_EFFECTS.elevage.roam }
}

/**
 * Viande que les troupeaux d'un village lui donnent ce mois-ci : tant de rations par bête
 * (la statistique de l'élevage). Les bêtes ne meurent pas : on prend les jeunes et le lait.
 */
export function rearedMeat(state: GameState, camp: Camp): number {
  const perHead = inventionMean(state.inventions, 'elevage')
  if (perHead <= 0) return 0
  let heads = 0
  for (const h of state.herds) if (h.tamedBy === camp.id) heads += h.size
  return heads * perHead
}

/** Le joueur voit-il ce troupeau en ce moment ? */
export function herdVisible(state: GameState, herd: Herd): boolean {
  const i = Math.floor(herd.y) * state.world.width + Math.floor(herd.x)
  return state.fog.cells[i] === Visibility.Visible
}

/** Commande « huntMammoth ». */
export function huntMammothCommand(
  state: GameState,
  command: CommandOf<'huntMammoth'>,
): CommandResult {
  const camp = state.camps.find((c) => c.id === command.campId && c.owner === PLAYER)
  syncMembers(state)
  const reason = cannotHuntMammoth(state, camp)
  if (reason || !camp) return { ok: false, reason: reason ?? 'Aucun campement choisi' }
  huntMammoth(state, camp)
  return { ok: true }
}
