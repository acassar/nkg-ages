/** La récolte du mois, campement par campement. */
import { BUILDING_EFFECTS } from '../content/buildings'
import { PLAYER } from '../territory/territory'
import { depositYield, heldBy } from '../resources/deposits'
import { RESOURCE_RULES } from '../content/resources'
import { addMaterial, tickTribe, type Group } from '../tribe/tribe'
import { seasonStarting, seasonalYield, spoilage } from '../climate/seasons'
import { YEAR_RULES } from '../content/years'
import { cellsRect, exploit, forageOf, playerCells } from '../bands/bands'
import { inventionMean, inventionStat } from '../inventions/inventions'
import { rollStat } from '../rarity/rarity'
import { toolsBonus } from '../usages/usages'
import { unionRect } from '../core/geometry'
import { BAND_RULES } from '../content/bands'
import { TRIBE_RULES } from '../content/tribe'
import {
  depositBonus,
  growthBonus,
  orientationBonus,
  perk,
  resourceKnown,
  storageBonus,
} from './bonuses'
import { atCamp, campEfficiency, larderOf } from './camps'
import { campClimate, climateFactor, climateOf, playerYearAt, tribeYear } from './climate'
import { campCrowding } from './comfort'
import { fieldsOf, nearestCamp, nearestCampByCell, seaFoodOf, villageForage } from './fields'
import { hunt, rearedMeat } from './hunting'
import { poolLarders } from './larders'
import { emit } from './news'
import { postureBonus, spreadOf } from './posture'
import { quarantineFactor } from '../epidemics/epidemics'
import type { GameState } from './state'

/**
 * Un mois de récolte, campement par campement : chacun chasse et cueille sur les terres du
 * joueur les plus proches de lui, répartit seul ses gens entre les deux, et vit de sa propre
 * réserve. Il ne rapporte que ce qu'il faut pour la remplir : réserve pleine, ses chasseurs
 * se reposent et la cueillette ne remplace que les repas.
 */
export function harvest(state: GameState): void {
  const { owner, width, height } = state.territory
  const { tribe } = state
  const camps = state.camps.filter((c) => c.owner === PLAYER)
  if (camps.length === 0) return
  // Les vivres d'un gisement vont au campement le plus proche ; les matériaux, à la tribu.
  const depositFood = camps.map(() => 0)
  for (const d of state.deposits) {
    if (!heldBy(owner, width, height, d, PLAYER) || !resourceKnown(state, d.kind)) continue
    const amount = depositYield(d) * (1 + depositBonus(state, d.kind))
    if (RESOURCE_RULES[d.kind].category === 'food')
      depositFood[nearestCamp(camps, d.x + 0.5, d.y + 0.5)]! += amount
    else if (tribe.population > 0) addMaterial(tribe.materials, d.kind, amount)
  }
  const month = state.clock.tick % 12
  const amplitude = climateOf(state)
  if (seasonStarting(month) === 'hiver')
    emit(state, { type: 'winter', yieldFactor: seasonalYield(month, amplitude) })
  if (month === 0) {
    const year = tribeYear(state)
    if (Math.abs(year - 1) >= YEAR_RULES.noticeAt) emit(state, { type: 'year', yieldFactor: year })
  }
  // Les terres cueillies sont celles du joueur, épuisées ou non : une bande qui reste
  // sur place voit sa cueillette fondre, et doit migrer. Chaque cellule nourrit le
  // campement le plus proche.
  const cells = playerCells(state.territory)
  const cellsOf: number[][] = camps.map(() => [])
  const nearest = nearestCampByCell(camps, width)
  for (const i of cells) cellsOf[nearest(i)]!.push(i)
  const fields = fieldsOf(state, month)
  const basket = inventionStat(state.inventions, 'panier')
  const inv = state.inventions
  // Panier (tiré chaque mois, pour toute la tribu) et outils de bronze s'ajoutent.
  const gather =
    (basket ? Math.max(0, rollStat(basket, state.rng)) / 100 : 0) +
    inventionMean(inv, 'bronze') / 100 +
    inventionMean(inv, 'fer') / 100 +
    perk(state, 'gather') +
    orientationBonus(state, 'harvest') +
    postureBonus(state, 'harvest') +
    toolsBonus(state.usage)
  const growth = growthBonus(state)
  const famineShield = Math.min(
    0.9,
    -(inventionMean(inv, 'peaux') + inventionMean(inv, 'lois')) / 100 + perk(state, 'shield'),
  )
  // Chemins fermés pendant une épidémie : une part des récoltes ne rentre pas.
  const climate = climateFactor(state) * quarantineFactor(state.epidemics)
  const spread = spreadOf(state).births
  // Les campements proches partagent leurs vivres avant le repas.
  poolLarders(state)
  // Changent ce mois : les cellules cueillies et toutes celles qui repoussent.
  for (const rect of [cellsRect(cells, width), cellsRect(state.depleted, width)])
    if (rect) state.abundanceDirty = unionRect(state.abundanceDirty, rect)
  camps.forEach((camp, k) => {
    const larder = larderOf(camp)
    // Une bande cueille ce qui reste de ses terres ; un village en tire sa part durable.
    const forage =
      (camp.village
        ? villageForage(state, cellsOf[k]!)
        : forageOf(cellsOf[k]!, state.territory.weights, state.abundance)) * BAND_RULES.yieldPerCell
    // Les gisements sont des vivres sûrs ; la cueillette suit la saison et l'année.
    const year = playerYearAt(state, camp.x, camp.y)
    const available =
      (forage * year * climate + depositFood[k]! + seaFoodOf(state, cellsOf[k]!)) *
      seasonalYield(month, campClimate(state, camp))
    const bonus = {
      gather,
      storageMonths: storageBonus(state, camp),
      growth: camp.buildings?.includes('sanctuaire')
        ? growth + BUILDING_EFFECTS.sanctuaireBirths
        : growth,
      famineShield,
      crowding: campCrowding(state, camp) * spread,
      // Ceux qui sont partis en mission ne cueillent pas.
      efficiency: campEfficiency(camp) * (camp.away ? atCamp(camp) / (camp.members || 1) : 1),
    }
    // Les moissons rentrent avant le repas du mois ; la réserve les borne comme le reste.
    const crops =
      (camp.members ?? 0) > 0
        ? (fields.get(camp) ?? 0) *
          year *
          climate *
          (1 +
            toolsBonus(state.usage) +
            orientationBonus(state, 'harvest') +
            postureBonus(state, 'harvest'))
        : 0
    larder.food += crops
    larder.lastCrops = crops
    // Le troupeau du village donne sa viande sans chasse.
    const reared = (camp.members ?? 0) > 0 ? rearedMeat(state, camp) : 0
    larder.food += reared
    larder.lastMeat = reared
    // La chasse d'abord : la viande remplit la réserve, la cueillette fait le reste.
    const hunters = hunt(state, camp, available, bonus)
    const group: Group = { ...larder, population: camp.members ?? 0 }
    if (tickTribe(group, available, bonus, hunters, larder.lastMeat + crops) === 'famineStarts')
      emit(state, { type: 'famine', campId: camp.id, several: camps.length > 1 }, camp)
    // Part de ce qu'offraient ses terres qui a été cueillie : c'est elle qui les épuise.
    // Les terres d'un village ne s'usent pas : elles repoussent, comme les autres.
    const gathered = group.lastProduction / (1 + bonus.gather)
    if (!camp.village)
      exploit(
        cellsOf[k]!,
        state.abundance,
        state.depleted,
        available > 0 ? gathered / available : 0,
        0,
      )
    // La réserve se gâte, surtout l'été ; la conservation (fumage) en sauve une part.
    const spoiled =
      group.food *
      spoilage(month, TRIBE_RULES.storageMonths, bonus.storageMonths) *
      (camp.buildings?.includes('grenier') ? BUILDING_EFFECTS.grenierSpoilage : 1)
    group.food -= spoiled
    group.lastSpoiled = spoiled
    const { population, ...rest } = group
    Object.assign(larder, rest)
    camp.members = population
    camp.share = population
  })
  // Toutes les terres entamées repoussent, au rythme de la saison.
  exploit([], state.abundance, state.depleted, 0, seasonalYield(month, amplitude))
  tribe.population = camps.reduce((sum, c) => sum + (c.members ?? 0), 0)
}
