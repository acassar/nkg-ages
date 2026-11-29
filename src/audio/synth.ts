import type { SoundCue } from '@/views/types'
import { SOUND_PRESETS, type SoundPreset } from './presets'

/** Ce que le synthétiseur demande à WebAudio : de quoi le remplacer dans les tests. */
export type AudioOut = Pick<
  AudioContext,
  'currentTime' | 'destination' | 'state' | 'resume' | 'createOscillator' | 'createGain'
>

/** Volume au-delà duquel on ne pousse pas la sortie (les notes se cumulent). */
const MASTER = 0.35
/** Attaque et relâche de chaque note, en secondes : sans elles, on entend un clic. */
const ATTACK = 0.01

export interface Synth {
  /** Joue un son ; `volume` de 0 à 1. Sans sortie audio, ne fait rien. */
  play(cue: SoundCue, volume: number): void
}

/**
 * Joue les sons du jeu en les synthétisant avec WebAudio. La sortie n'est créée qu'au premier
 * son (le navigateur la refuse avant un geste du joueur) ; `open` peut rendre null.
 */
export function createSynth(
  open: () => AudioOut | null,
  presets: Readonly<Record<SoundCue, SoundPreset>> = SOUND_PRESETS,
): Synth {
  let out: AudioOut | null = null
  let failed = false
  return {
    play(cue, volume) {
      if (volume <= 0 || failed) return
      if (!out) {
        try {
          out = open()
        } catch {
          out = null
        }
        if (!out) {
          failed = true
          return
        }
      }
      if (out.state === 'suspended') void out.resume().catch(() => {})
      const start = out.currentTime + 0.02
      for (const note of presets[cue].notes) {
        const osc = out.createOscillator()
        const gain = out.createGain()
        const t0 = start + note.at
        const t1 = t0 + note.duration
        const peak = Math.max(0.0001, note.gain * volume * MASTER)
        osc.type = note.wave
        osc.frequency.setValueAtTime(note.freq, t0)
        if (note.to) osc.frequency.exponentialRampToValueAtTime(note.to, t1)
        gain.gain.setValueAtTime(0.0001, t0)
        gain.gain.exponentialRampToValueAtTime(peak, t0 + ATTACK)
        gain.gain.exponentialRampToValueAtTime(0.0001, t1)
        osc.connect(gain)
        gain.connect(out.destination)
        osc.start(t0)
        osc.stop(t1 + 0.05)
      }
    },
  }
}

/** La sortie audio du navigateur, ou null s'il n'en a pas. */
export function browserAudio(): AudioOut | null {
  const Ctor =
    globalThis.AudioContext ??
    (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  return Ctor ? new Ctor() : null
}
