/**
 * Calendrier historique : la simulation compte des mois, mais l'histoire compte des
 * millénaires. Chaque ère fixe combien d'années historiques passent par an de jeu
 * (`yearsPerYear`) : la date affichée file à la vitesse de l'ère où est la tribu. Une tribu
 * rapide devance donc l'histoire, une lente reste nomade quand l'histoire a déjà ses
 * villages : l'écart est mesuré par `historyGap`. Mais une tribu très en retard voit le temps
 * ralentir (`slowFrom`, `horizonYear`) : on ne reste pas à l'âge des métaux après J.-C.
 */
import { ERAS, type EraId, type EraRules } from '../content/eras'

/** Tick (mois) d'entrée dans chaque ère ; la première ère commence au tick 0. */
export type EraTicks = Partial<Record<EraId, number>>

/** Ère où est la tribu : la plus avancée de celles où elle est entrée. */
export function currentEra(entered: EraTicks, eras: readonly EraRules[] = ERAS): EraRules {
  let era = eras[0]!
  for (const e of eras) if (entered[e.id] !== undefined) era = e
  return era
}

/**
 * Avance de `raw` années au rythme plein depuis `year`. Au-delà de `slowFrom`, le temps
 * ralentit de plus en plus et n'atteint jamais `horizonYear`. Avancer en deux fois revient
 * au même qu'avancer d'un coup : la date ne dépend pas du découpage.
 */
function advance(year: number, raw: number, era: EraRules): number {
  const { slowFrom, horizonYear } = era
  let from = year
  let left = raw
  if (from < slowFrom) {
    if (left <= slowFrom - from) return from + left
    left -= slowFrom - from
    from = slowFrom
  }
  const margin = horizonYear - slowFrom
  const spent = (margin * (from - slowFrom)) / (horizonYear - from) + left
  return horizonYear - (margin * margin) / (spent + margin)
}

/**
 * Année historique (fractionnaire, négative avant notre ère, sans année 0 : on saute de
 * -1 à 1) au tick donné. Chaque tranche passée dans une ère avance au rythme de cette ère.
 */
export function historicalYear(
  tick: number,
  entered: EraTicks,
  eras: readonly EraRules[] = ERAS,
): number {
  const first = eras[0]!
  let year = first.startYear
  let from = 0
  let current = first
  // Les ères dans l'ordre où la tribu y est entrée (un tick plus tard que le précédent).
  const steps = eras
    .slice(1)
    .filter((e) => entered[e.id] !== undefined && entered[e.id]! <= tick)
    .sort((a, b) => entered[a.id]! - entered[b.id]!)
  for (const era of steps) {
    const at = Math.max(from, entered[era.id]!)
    year = advance(year, ((at - from) / 12) * current.yearsPerYear, current)
    from = at
    current = era
  }
  year = advance(year, ((Math.max(tick, from) - from) / 12) * current.yearsPerYear, current)
  // Pas d'année 0 : une fois passé le début de notre ère, on compte à partir de 1.
  return year >= 0 && first.startYear < 0 ? year + 1 : year
}

/** Ère que l'histoire avait atteinte à cette année. */
export function historicalEra(year: number, eras: readonly EraRules[] = ERAS): EraRules {
  let era = eras[0]!
  for (const e of eras) if (e.startYear <= year) era = e
  return era
}

/**
 * Écart à l'histoire, en années : positif si la tribu est en avance (elle est dans une ère
 * que l'histoire n'a pas encore atteinte), négatif si elle est en retard (l'histoire est
 * déjà passée à l'ère suivante), 0 si elle est dans l'ère de son temps.
 */
export function historyGap(year: number, era: EraRules, eras: readonly EraRules[] = ERAS): number {
  const own = eras.findIndex((e) => e.id === era.id)
  const history = eras.findIndex((e) => e.id === historicalEra(year, eras).id)
  if (own > history) return era.startYear - year
  if (own < history) {
    const next = eras[own + 1]!
    return -(year - next.startYear)
  }
  return 0
}
