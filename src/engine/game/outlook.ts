/** Lectures pour l’affichage : naissances à venir et facteurs de la cueillette. */
import { BUILDING_EFFECTS } from '../content/buildings'
import { TRIBE_RULES } from '../content/tribe'
import { growthFactor } from '../tribe/tribe'
import { dateOfTick } from '../core/clock'
import { seasonalYield } from '../climate/seasons'
import { inventionMean } from '../inventions/inventions'
import { growthBonus, orientationBonus, perk } from './bonuses'
import { campEfficiency, larderOf } from './camps'
import { campClimate, climateFactor, playerYearAt, startYear } from './climate'
import { campCrowding } from './comfort'
import { bandAbundance } from './movement'
import { postureBonus, spreadOf } from './posture'
import type { Camp, GameState } from './state'

/** Ce qui permet, ou empêche, les prochaines naissances d'un campement. */
export interface BirthOutlook {
  /** Famine en cours, réserve sous le seuil de confort, ou réserve qui a fondu ; sinon null. */
  blocked: 'famine' | 'reserve' | 'fond' | null
  /** Mois de repas en réserve. */
  reserveMonths: number
  /** Mois avant la prochaine naissance à ce rythme, ou null si rien ne l'annonce. */
  nextIn: number | null
}

/** Les mêmes règles que le mois de la tribu (voir tickTribe), lues sans rien changer. */
export function birthOutlook(state: GameState, camp: Camp): BirthOutlook {
  const larder = larderOf(camp)
  const members = camp.members ?? 0
  const eaten = members * TRIBE_RULES.rationPerPerson
  const reserveMonths = eaten > 0 ? larder.food / eaten : 0
  const net = larder.lastProduction + larder.lastMeat + larder.lastCrops - larder.lastConsumption
  const blocked =
    larder.starvingMonths > 0
      ? 'famine'
      : reserveMonths < TRIBE_RULES.comfortMonths
        ? 'reserve'
        : net < -1e-9
          ? 'fond'
          : null
  const rate =
    members *
    TRIBE_RULES.growthPerMonth *
    (1 +
      growthBonus(state) +
      (camp.buildings?.includes('sanctuaire') ? BUILDING_EFFECTS.sanctuaireBirths : 0)) *
    campCrowding(state, camp) *
    spreadOf(state).births *
    growthFactor(larder.food, eaten)
  const nextIn =
    blocked === null && rate > 0 ? Math.max(1, Math.ceil((1 - larder.growth) / rate)) : null
  return { blocked, reserveMonths, nextIn }
}

/** Ce qui pèse ce mois-ci sur la cueillette d'un campement (1 : sans effet). */
export interface ForageFactors {
  season: number
  year: number
  /** Grand froid ou réchauffement. */
  climate: number
  /** Abondance des terres autour d'une bande ; 1 pour un village, qui n'use pas les siennes. */
  land: number
  /** Efficacité selon la taille de la bande. */
  crowd: number
  /** Paniers et outils de bronze (en moyenne, le panier étant tiré chaque mois). */
  tools: number
}

export function forageFactors(state: GameState, camp: Camp): ForageFactors {
  const { month } = dateOfTick(state.clock.tick, startYear())
  return {
    season: seasonalYield(month, campClimate(state, camp)),
    year: playerYearAt(state, camp.x, camp.y),
    climate: climateFactor(state),
    land: camp.village ? 1 : bandAbundance(state, camp),
    crowd: campEfficiency(camp),
    tools:
      1 +
      Math.max(0, inventionMean(state.inventions, 'panier')) / 100 +
      inventionMean(state.inventions, 'bronze') / 100 +
      perk(state, 'gather') +
      orientationBonus(state, 'harvest') +
      postureBonus(state, 'harvest'),
  }
}
