/**
 * Journal de la partie : ce qui est arrivé, quand et où. Le moteur ne rédige rien ; il garde
 * l'événement tel quel, les vues le racontent. Générique pour ne pas dépendre du jeu.
 */
export interface JournalEntry<E> {
  /** Croissant d'une entrée à l'autre : sert à ne rien compter deux fois. */
  id: number
  tick: number
  /** Lieu à revoir sur la carte, ou null (un savoir, une ère). */
  at: { x: number; y: number } | null
  event: E
}

/** Entrées gardées au plus : les plus anciennes s'effacent. */
export const JOURNAL_SIZE = 300

export function record<E>(
  journal: JournalEntry<E>[],
  tick: number,
  event: E,
  at: { x: number; y: number } | null,
): JournalEntry<E> {
  const entry = {
    id: (journal.at(-1)?.id ?? 0) + 1,
    tick,
    at: at ? { x: at.x, y: at.y } : null,
    event,
  }
  journal.push(entry)
  if (journal.length > JOURNAL_SIZE) journal.splice(0, journal.length - JOURNAL_SIZE)
  return entry
}
