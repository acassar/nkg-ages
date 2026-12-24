/**
 * Avancer jusqu’au prochain événement : le temps file, puis s’arrête à la première nouvelle
 * qui mérite un regard.
 */
export const SKIP_RULES = {
  /** Mois sautés au plus : sans nouvelle d’ici là, on rend la main. */
  maxMonths: 120,
  /** Mois par seconde réelle pendant le saut (quatre fois la vitesse 5). */
  monthsPerSecond: 36,
  /** Nouvelles trop courantes pour arrêter le temps. */
  quiet: ['year', 'winter', 'meatLost', 'hunterKilled', 'achievement'],
} as const
