import type { Speed } from '@/client'

/** Raccourcis clavier, sans effet de bord : on traduit une touche en intention. */
export type KeyIntent =
  | { kind: 'togglePause' }
  /** File jusqu'à la prochaine nouvelle. */
  | { kind: 'skip' }
  | { kind: 'speed'; speed: Speed }
  | { kind: 'pan'; dx: number; dy: number }
  /** Ouvre ou ferme la planche des savoirs. */
  | { kind: 'tree' }
  /** Ouvre ou ferme le journal. */
  | { kind: 'journal' }
  /** Passe au campement suivant (`idle` : au prochain qui attend un ordre). */
  | { kind: 'camp'; idle: boolean }
  /** Annule ce qui attend un clic sur la carte (choix d'un nouveau site). */
  | { kind: 'cancel' }

const PAN: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
}

/** Un raccourci du navigateur (Ctrl+R, Cmd+J, Alt+Tab…) lui reste. */
export function isBrowserShortcut(event: {
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
}): boolean {
  return event.ctrlKey || event.metaKey || event.altKey
}

/**
 * Tab ne passe d'un camp à l'autre que si rien n'a le focus (la carte) : sur un bouton ou un
 * champ, il garde son rôle au clavier.
 */
export function tabCyclesCamps(target: EventTarget | null, body: EventTarget): boolean {
  return target === null || target === body
}

/** `code` est la touche physique : ZQSD en AZERTY = WASD en QWERTY. */
export function intentOf(code: string): KeyIntent | null {
  if (code === 'Space') return { kind: 'togglePause' }
  // N aussi (« nouvelle suivante »).
  if (code === 'KeyN') return { kind: 'skip' }
  // T est à la même place en AZERTY et en QWERTY.
  if (code === 'KeyT') return { kind: 'tree' }
  // J, I et Tab sont aussi à la même place sur les deux claviers.
  if (code === 'KeyJ') return { kind: 'journal' }
  if (code === 'Tab') return { kind: 'camp', idle: false }
  if (code === 'KeyI') return { kind: 'camp', idle: true }
  if (code === 'Escape') return { kind: 'cancel' }
  const digit = /^(?:Digit|Numpad)([1-5])$/.exec(code)
  if (digit) return { kind: 'speed', speed: Number(digit[1]) as Speed }
  const pan = PAN[code]
  if (pan) return { kind: 'pan', dx: pan[0], dy: pan[1] }
  return null
}
