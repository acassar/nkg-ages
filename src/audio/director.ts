import { SOUND_CUES, type AlertView, type GameView, type SoundCue } from '@/views/types'

/** Réglages du chef d'orchestre : quand se taire pour ne pas devenir pénible. */
export const SOUND_RULES = {
  /** Écart minimal entre deux sons, en ms : à vitesse 5, les événements s'enchaînent. */
  minGapMs: 400,
  /** Un même son ne revient pas avant tant de ms (deux inventions à la suite : un seul). */
  sameCueMs: 1500,
  /** Une alerte qui disparaît puis revient ne sonne qu'une fois par tant de ms. */
  alertAgainMs: 60_000,
} as const

/** Le son d'une alerte qui apparaît, selon sa gravité ; les infos restent muettes. */
const ALERT_CUES: Readonly<Record<AlertView['level'], SoundCue | null>> = {
  danger: 'danger',
  warning: 'avertissement',
  info: null,
}

/** Rang d'un son : le plus petit l'emporte quand plusieurs arrivent ensemble. */
const PRIORITY = new Map<SoundCue, number>(SOUND_CUES.map((cue, i) => [cue, i]))
const rank = (cue: SoundCue) => PRIORITY.get(cue)!

export interface SoundDirector {
  /** Le son à jouer pour cette vue (au plus un), ou null. `now` en ms. */
  pick(view: GameView, now: number): SoundCue | null
  /** Oublie la partie : la prochaine vue sert de point de départ, sans son. */
  reset(): void
}

/**
 * Choisit, vue après vue, ce qui mérite d'être entendu : les sons des événements, et ceux des
 * alertes qui viennent d'apparaître. Un seul son à la fois, le plus important, et jamais en
 * rafale. Pur : le temps lui est donné.
 */
export function createSoundDirector(rules = SOUND_RULES): SoundDirector {
  /** Alertes de la vue précédente ; null : pas encore de vue (on ne sonne pas ce qui existait). */
  let shown: Set<string> | null = null
  const alertHeard = new Map<string, number>()
  const cueHeard = new Map<SoundCue, number>()
  let last = -Infinity
  let lastCue: SoundCue | null = null

  return {
    pick(view, now) {
      const candidates: SoundCue[] = [...view.cues]
      const ids = new Set(view.alerts.map((a) => a.id))
      if (shown) {
        for (const alert of view.alerts) {
          const cue = ALERT_CUES[alert.level]
          if (!cue || shown.has(alert.id)) continue
          const heard = alertHeard.get(alert.id)
          if (heard !== undefined && now - heard < rules.alertAgainMs) continue
          alertHeard.set(alert.id, now)
          candidates.push(cue)
        }
      } else for (const id of ids) alertHeard.set(id, now)
      shown = ids

      const ready = candidates.filter(
        (cue) => now - (cueHeard.get(cue) ?? -Infinity) >= rules.sameCueMs,
      )
      if (ready.length === 0) return null
      const cue = ready.reduce((a, b) => (rank(b) < rank(a) ? b : a))
      // Trop tôt après le précédent : seul un son plus important passe (la victoire juste
      // après une invention ne doit pas se perdre).
      if (now - last < rules.minGapMs && (lastCue === null || rank(cue) >= rank(lastCue)))
        return null
      cueHeard.set(cue, now)
      last = now
      lastCue = cue
      return cue
    },
    reset() {
      shown = null
      alertHeard.clear()
      cueHeard.clear()
      last = -Infinity
      lastCue = null
    },
  }
}
