/**
 * Placement des écritures de la carte (noms, effectifs) : aucune n'en recouvre une autre.
 * Géométrie pure, en pixels d'écran : le dessin reste au peintre.
 */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export interface LabelRequest {
  /** La plus haute se place la première ; à égalité, l'ordre de la liste. */
  priority: number
  /** Emplacements possibles, du préféré au dernier recours. */
  candidates: readonly Box[]
  /** Toujours écrit, à son emplacement préféré (le campement choisi). */
  force?: boolean
}

export function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/**
 * Pour chaque demande, dans son ordre : l'emplacement retenu, ou null si tous sont pris.
 * Les `obstacles` (pions, pastilles) ne se recouvrent pas non plus.
 */
export function placeLabels(
  requests: readonly LabelRequest[],
  obstacles: readonly Box[] = [],
): (Box | null)[] {
  const taken: Box[] = [...obstacles]
  const placed: (Box | null)[] = requests.map(() => null)
  const order = requests
    .map((_, i) => i)
    .sort((a, b) => {
      const p = requests[a]!
      const q = requests[b]!
      return Number(q.force ?? false) - Number(p.force ?? false) || q.priority - p.priority || a - b
    })
  for (const i of order) {
    const { candidates, force } = requests[i]!
    const box = force ? candidates[0] : candidates.find((c) => !taken.some((t) => overlaps(c, t)))
    if (!box) continue
    taken.push(box)
    placed[i] = box
  }
  return placed
}
