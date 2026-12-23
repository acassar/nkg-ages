/**
 * Signes d'une présence voisine : données pures. Ils donnent envie d'aller voir avant même
 * d'avoir rencontré qui que ce soit.
 */
export const SIGN_RULES = {
  /** Le premier voisin naît à cette distance du joueur, sur la même terre ferme. */
  neighbour: { min: 44, max: 64, tries: 600 },
  /** On aperçoit les fumées d'un camp inconnu jusqu'à cette distance d'un des siens. */
  smokeRadius: 72,
  /** La fumée ne situe le camp qu'à peu près : à cette maille. */
  smokeGrain: 8,
  /** Camps abandonnés semés entre le joueur et son voisin, en parts du chemin. */
  traces: [0.45, 0.7],
  /** Écart au plus d'un camp abandonné à la ligne droite, en cellules. */
  traceScatter: 6,
} as const
