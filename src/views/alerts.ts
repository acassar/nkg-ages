import {
  BAND_RULES,
  bandAbundance,
  bandsOf,
  campEfficiency,
  cannotStart,
  campCapacity,
  cannotBuildVillage,
  cannotHuntMammoth,
  mammothOdds,
  INVENTION_KINDS,
  larderOf,
  PLAYER,
  raidMonths,
  RELATION_RULES,
  seasonOf,
  type Camp,
  type GameState,
} from '@/engine'
import { campPhrase } from './names'
import type { AlertView } from './types'

/** Seuils des alertes : réglages d'affichage, pas des règles de jeu. */
export const ALERT_RULES = {
  /** En deçà de tant de mois de vivres (à ce rythme), la réserve inquiète. */
  lowFoodMonths: 3,
  /** Mois d'hiver que la réserve doit couvrir quand l'automne finit. */
  winterMonths: 3,
  /** Rations gâtées en un mois au-delà desquelles on prévient. */
  spoiledWorth: 5,
  /** Chances à partir desquelles la chasse au mammouth vaut d'être signalée. */
  mammothChance: 0.4,
  /** Part de cueillette perdue à partir de laquelle une bande trop grande est signalée. */
  crowdedLoss: 0.05,
  /** À partir de tant de campements dans le même cas, une seule ligne les rassemble. */
  groupFrom: 3,
} as const

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * Les alertes d'un même cas : une par campement tant qu'il y en a peu, une seule au-delà (elle
 * montre le premier). Un grand peuple ne noie pas les autres alertes.
 */
function grouped(cases: AlertView[], id: string, text: (count: number) => string): AlertView[] {
  const first = cases[0]
  if (!first || cases.length < ALERT_RULES.groupFrom) return cases
  return [{ ...first, id, text: text(cases.length) }]
}

/**
 * Pourquoi un campement du joueur attend un ordre, ou null s'il a de quoi faire. Une bande qui
 * cueille sur de bonnes terres travaille : elle n'est pas désœuvrée.
 */
export function idleReason(
  state: GameState,
  camp: Camp,
): { kind: 'convoi' | 'colons' | 'terres'; text: string } | null {
  if (camp.owner !== PLAYER || camp.village || camp.target) return null
  if (camp.convoy)
    return { kind: 'convoi', text: 'Village en route à l’arrêt : menez-le à son nouveau site' }
  if (cannotBuildVillage(state, camp.id) === null)
    return {
      kind: 'colons',
      text: 'Colons à l’arrêt : fondez un village ici, ou menez-les plus loin',
    }
  if (!camp.roaming && bandAbundance(state, camp) < BAND_RULES.exhausted)
    return { kind: 'terres', text: 'Terres épuisées : déplacez la bande' }
  return null
}

/**
 * Ce qui demande l'attention du joueur maintenant, du plus grave au plus anodin.
 * Chaque système ajoute les siennes ici ; l'interface n'en connaît que la forme.
 */
export function alertsOf(state: GameState): AlertView[] {
  const alerts: AlertView[] = []
  const { tribe } = state
  const at = (p: { x: number; y: number } | null) => (p ? { x: p.x, y: p.y } : null)

  // Chaque campement vit de sa réserve : c'est lui qu'on montre quand elle s'épuise.
  const mine = state.camps.filter((c) => c.owner === PLAYER)
  const starving: AlertView[] = []
  const short: AlertView[] = []
  for (const camp of mine) {
    const larder = larderOf(camp)
    if (larder.starvingMonths > 0) {
      starving.push({
        id: `famine-${camp.id}`,
        level: 'danger',
        text: `Famine : ${mine.length === 1 ? 'la tribu' : campPhrase(camp)} perd des siens chaque mois`,
        target: at(camp),
      })
      continue
    }
    const balance =
      larder.lastProduction +
      larder.lastMeat +
      larder.lastCrops -
      larder.lastConsumption -
      larder.lastSpoiled
    const months = balance < 0 ? larder.food / -balance : Infinity
    if (months < ALERT_RULES.lowFoodMonths) {
      const whole = Math.floor(months)
      const left = whole < 1 ? 'moins d’un mois' : `${whole} mois`
      short.push({
        id: `vivres-${camp.id}`,
        level: 'danger',
        text: `${mine.length === 1 ? 'Vivres' : `${capital(campPhrase(camp))} : vivres`} pour ${left} à ce rythme`,
        target: at(camp),
      })
    }
  }
  alerts.push(
    ...grouped(
      starving,
      'famine-groupe',
      (n) => `Famine : ${n} campements perdent des leurs chaque mois`,
    ),
    ...grouped(
      short,
      'vivres-groupe',
      (n) => `${n} campements ont moins de ${ALERT_RULES.lowFoodMonths} mois de vivres à ce rythme`,
    ),
  )

  const epidemic = state.epidemics.current
  if (epidemic) {
    const sick = state.camps.filter((c) => epidemic.sick.some((s) => s.campId === c.id))
    alerts.unshift({
      id: 'epidemie',
      level: 'danger',
      text:
        sick.length > 1
          ? `Épidémie : ${sick.length} villages atteints`
          : `Épidémie à ${sick[0]?.name ?? 'un village'}`,
      target: at(sick[0] ?? null),
    })
  }

  for (const party of state.raids) {
    const people = state.peoples.find((p) => p.owner === party.owner)
    if (!people) continue
    alerts.unshift({
      id: `raid-${party.id}`,
      level: 'danger',
      text: `Pillards du ${people.name} : assaut dans ${raidMonths(state, party)} mois`,
      target: at(party),
    })
  }

  for (const people of state.peoples) {
    if (!people.met || people.tribe.population <= 0) continue
    if (people.relation >= RELATION_RULES.raidBelow) continue
    alerts.push({
      id: `raids-${people.owner}`,
      level: 'danger',
      text: `${people.name} : relation hostile, des raids menacent vos réserves`,
      target: at(state.camps.find((c) => c.owner === people.owner) ?? null),
    })
  }

  // L'automne finit : la réserve doit tenir l'hiver, où la cueillette s'effondre.
  const month = state.clock.tick % 12
  if (seasonOf(month) === 'automne' && seasonOf((month + 2) % 12) === 'hiver') {
    const hungry = mine.find(
      (c) => larderOf(c).food < larderOf(c).lastConsumption * ALERT_RULES.winterMonths,
    )
    if (hungry)
      alerts.push({
        id: 'hiver',
        level: 'warning',
        text:
          mine.length === 1
            ? 'L’hiver approche et les réserves sont maigres'
            : `L’hiver approche et la réserve de ${campPhrase(hungry)} est maigre`,
        target: at(hungry),
      })
  }

  const idle = !state.inventions.current
  const possible = INVENTION_KINDS.some(
    (k) => cannotStart(state.inventions, k, tribe.materials) === null,
  )
  if (idle && possible)
    alerts.push({
      id: 'recherche',
      level: 'warning',
      text: 'Aucune invention en cours',
      target: null,
    })

  const full = mine.find((c) => larderOf(c).food >= campCapacity(state, c) && c.members)
  const spoiled = mine.reduce((sum, c) => sum + larderOf(c).lastSpoiled, 0)
  if (full)
    alerts.push({
      id: 'reserves-pleines',
      level: 'info',
      text:
        mine.length === 1
          ? 'Réserves pleines : les chasseurs se reposent'
          : `${capital(campPhrase(full))} : réserve pleine, ses chasseurs se reposent`,
      target: at(full),
    })
  else if (spoiled >= ALERT_RULES.spoiledWorth)
    alerts.push({
      id: 'gaspillage',
      level: 'info',
      text: `${Math.round(spoiled)} rations gâtées le mois dernier`,
      target: null,
    })

  // La grande chasse se présente, avec des chances honnêtes et de la place pour la viande.
  const hunter = mine.find(
    (c) =>
      cannotHuntMammoth(state, c) === null &&
      mammothOdds(state.inventions, c.members ?? 0).chance >= ALERT_RULES.mammothChance &&
      larderOf(c).food < campCapacity(state, c) / 2,
  )
  if (hunter)
    alerts.push({
      id: 'mammouth',
      level: 'info',
      text: 'Des mammouths en vue : la grande chasse remplirait la réserve',
      target: at(hunter),
    })

  // Des colons ou un village en route qui attendent un ordre : le temps passe pour rien.
  // Une seule ligne pour tous les colons ; la touche I les passe en revue.
  // (Les terres épuisées ont leur propre alerte, plus bas.)
  for (const kind of ['convoi', 'colons'] as const) {
    const waiting = mine.filter((c) => idleReason(state, c)?.kind === kind)
    const first = waiting[0]
    if (!first) continue
    alerts.push({
      id: `attente-${kind}`,
      level: 'warning',
      text:
        waiting.length === 1
          ? idleReason(state, first)!.text
          : kind === 'colons'
            ? `${waiting.length} bandes de colons à l’arrêt (touche I pour les passer en revue)`
            : `${waiting.length} villages en route à l’arrêt (touche I pour les passer en revue)`,
      target: at(first),
    })
  }

  // Les bandes : trop grandes, elles cueillent mal ; sur des terres épuisées, elles doivent partir.
  const bands = bandsOf(state)
  const crowded: AlertView[] = []
  const exhausted: AlertView[] = []
  const stuck: AlertView[] = []
  for (const band of bands) {
    const name = bands.length > 1 ? capital(campPhrase(band)) : 'La bande'
    const loss = 1 - campEfficiency(band)
    if (loss >= ALERT_RULES.crowdedLoss)
      crowded.push({
        id: `bande-grande-${band.id}`,
        level: 'warning',
        text: `${name} trop grande : efficacité −${Math.round(loss * 100)} %, scindez-la`,
        target: at(band),
      })
    if (!band.target && bandAbundance(state, band) < BAND_RULES.exhausted)
      (band.roaming ? stuck : exhausted).push({
        id: `bande-epuisee-${band.id}`,
        level: 'warning',
        text: band.roaming
          ? `${name} : terres épuisées, aucun meilleur site connu alentour`
          : `${name} : terres épuisées ici, déplacez-la`,
        target: at(band),
      })
  }
  alerts.push(
    ...grouped(crowded, 'bandes-grandes', (n) => `${n} bandes trop grandes : scindez-les`),
    ...grouped(
      exhausted,
      'bandes-epuisees',
      (n) => `${n} bandes sur des terres épuisées : déplacez-les (touche I)`,
    ),
    ...grouped(
      stuck,
      'bandes-sans-site',
      (n) => `${n} bandes sur des terres épuisées, aucun meilleur site connu alentour`,
    ),
  )

  return alerts
}
