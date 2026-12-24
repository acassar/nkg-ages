/**
 * Regroupement des villages et cités sur la carte : vus de loin, des voisins se fondent en un
 * seul pion qui dit combien ils sont. Géométrie pure : le dessin reste au peintre.
 */
import { worldToScreen, type Camera } from './camera'
import type { CampView } from '@/views/types'

/** En deçà de cet écart à l'écran (pixels), deux villages se regroupent. */
export const CLUSTER_RADIUS = 56

export interface CampCluster {
  /** Le campement dont le pion représente le groupe. */
  camp: CampView
  /** Foyers réunis (1 : un campement seul). */
  count: number
  /** Habitants de tout le groupe, ou null pour des voisins dont on ne les connaît pas. */
  members: number | null
  sick: boolean
  idle: boolean
}

/**
 * Les bandes restent seules (on les commande une à une), comme le campement choisi. Les
 * villages d'un même peuple se regroupent autour du plus grand, les cités d'abord.
 */
export function clusterCamps(
  camps: readonly CampView[],
  camera: Camera,
  selected: number | null = null,
): CampCluster[] {
  const rank = (c: CampView) => (c.id === selected ? 2 : c.city ? 1 : 0)
  const order = [...camps].sort(
    (a, b) => rank(b) - rank(a) || (b.members ?? 0) - (a.members ?? 0) || a.id - b.id,
  )
  const clusters: (CampCluster & { x: number; y: number })[] = []
  for (const camp of order) {
    const p = worldToScreen(camera, camp.x, camp.y)
    const host =
      camp.village && camp.id !== selected
        ? clusters.find(
            (c) =>
              c.camp.village &&
              c.camp.mine === camp.mine &&
              c.camp.people === camp.people &&
              Math.hypot(c.x - p.x, c.y - p.y) < CLUSTER_RADIUS,
          )
        : undefined
    if (!host) {
      clusters.push({
        camp,
        count: 1,
        members: camp.members,
        sick: camp.sick,
        idle: camp.idle !== null,
        x: p.x,
        y: p.y,
      })
      continue
    }
    host.count++
    if (host.members !== null) host.members += camp.members ?? 0
    host.sick ||= camp.sick
    host.idle ||= camp.idle !== null
  }
  // Dans l'ordre d'origine : le dessin ne change pas quand rien ne se regroupe.
  const at = new Map(camps.map((c, i) => [c.id, i]))
  return clusters
    .sort((a, b) => at.get(a.camp.id)! - at.get(b.camp.id)!)
    .map(({ camp, count, members, sick, idle }) => ({ camp, count, members, sick, idle }))
}
