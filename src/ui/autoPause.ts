import type { GameView, JournalEntryView, JournalKind } from '@/views/types'

/** Les occasions de mettre le temps en pause tout seul, au choix du joueur. */
export const AUTO_PAUSE = [
  { id: 'choix', label: 'une décision à prendre' },
  { id: 'raid', label: 'un raid' },
  { id: 'epidemie', label: 'une épidémie' },
  { id: 'famine', label: 'une famine' },
  { id: 'savoir', label: 'un savoir trouvé' },
  { id: 'file', label: 'la file de recherches vide' },
] as const

export type AutoPauseId = (typeof AUTO_PAUSE)[number]['id']
export type AutoPausePrefs = Record<AutoPauseId, boolean>

export const AUTO_PAUSE_DEFAULTS: AutoPausePrefs = {
  choix: true,
  raid: true,
  epidemie: true,
  famine: true,
  savoir: false,
  file: false,
}

const KEY = 'nkg-ages.pause-auto'

export function loadAutoPause(): AutoPausePrefs {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<AutoPausePrefs>
    const prefs = { ...AUTO_PAUSE_DEFAULTS }
    for (const { id } of AUTO_PAUSE) if (typeof stored[id] === 'boolean') prefs[id] = stored[id]
    return prefs
  } catch {
    return { ...AUTO_PAUSE_DEFAULTS }
  }
}

export function storeAutoPause(prefs: AutoPausePrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    // Stockage indisponible (navigation privée) : la préférence ne dure que la session.
  }
}

/** Une recherche est-elle en cours ? */
export function researching(view: GameView): boolean {
  return view.inventions.some((i) => i.progress !== null)
}

/** Événements du journal qui répondent à chaque occasion. */
const KINDS: Readonly<Partial<Record<JournalKind, AutoPauseId>>> = {
  raidComing: 'raid',
  epidemicStarted: 'epidemie',
  dilemma: 'choix',
  request: 'choix',
  raid: 'raid',
  famine: 'famine',
  invented: 'savoir',
  discovered: 'savoir',
}

/**
 * Ce qui justifie de mettre en pause, en mots, ou null. `stopped` : la recherche vient de
 * s'arrêter faute de suite.
 */
export function autoPauseReason(
  prefs: AutoPausePrefs,
  fresh: readonly JournalEntryView[],
  stopped: boolean,
): string | null {
  const wanted = new Set<AutoPauseId>()
  for (const entry of fresh) {
    const id = KINDS[entry.kind]
    if (id && prefs[id]) wanted.add(id)
  }
  if (stopped && prefs.file) wanted.add('file')
  const reasons = AUTO_PAUSE.filter((a) => wanted.has(a.id)).map((a) => a.label)
  return reasons.length ? reasons.join(', ') : null
}
