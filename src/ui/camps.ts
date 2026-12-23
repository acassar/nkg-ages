import type { CampView } from '@/views/types'

/**
 * Campement du joueur à montrer après `current` (avant, avec -1), dans un ordre stable.
 * `idle` : seulement ceux qui attendent un ordre. Null s'il n'y en a aucun.
 */
export function nextCamp(
  camps: readonly CampView[],
  current: number | null,
  step: 1 | -1,
  idle = false,
): CampView | null {
  const list = camps.filter((c) => c.mine && (!idle || c.idle)).sort((a, b) => a.id - b.id)
  if (list.length === 0) return null
  // Sans campement choisi (ou hors de la liste), on part de sa place dans l'ordre.
  const from = current ?? (step === 1 ? -Infinity : Infinity)
  const found =
    step === 1 ? list.find((c) => c.id > from) : [...list].reverse().find((c) => c.id < from)
  return found ?? (step === 1 ? list[0]! : list.at(-1)!)
}
