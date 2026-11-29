import type { SoundCue } from '@/views/types'

/**
 * Sons du jeu, en données : chacun est une courte suite de notes synthétisées (aucun fichier
 * à charger). Fréquences en hertz, temps en secondes depuis le début du son.
 */
export interface SoundNote {
  /** Fréquence de départ. */
  freq: number
  /** Fréquence d'arrivée (glissando), sinon la note reste droite. */
  to?: number
  at: number
  duration: number
  wave: OscillatorType
  /** Force de la note, de 0 à 1 (avant le volume du joueur). */
  gain: number
}

export interface SoundPreset {
  notes: readonly SoundNote[]
}

const note = (
  freq: number,
  at: number,
  duration: number,
  wave: OscillatorType = 'triangle',
  gain = 0.5,
  to?: number,
): SoundNote => ({ freq, at, duration, wave, gain, ...(to ? { to } : {}) })

// Gamme pentatonique de la (220 Hz) : des intervalles doux, sans dissonance.
const A3 = 220
const C4 = 261.63
const D4 = 293.66
const E4 = 329.63
const G4 = 392
const A4 = 440
const C5 = 523.25
const E5 = 659.25
const A5 = 880

export const SOUND_PRESETS: Readonly<Record<SoundCue, SoundPreset>> = {
  // Victoire et défaite : rares, on les veut marquantes.
  victoire: {
    notes: [
      note(A4, 0, 0.18),
      note(C5, 0.16, 0.18),
      note(E5, 0.32, 0.18),
      note(A5, 0.48, 0.7, 'triangle', 0.55),
      note(A3, 0.48, 0.7, 'sine', 0.35),
    ],
  },
  defaite: {
    notes: [
      note(E4, 0, 0.4, 'sine', 0.45),
      note(C4, 0.35, 0.4, 'sine', 0.45),
      note(A3, 0.7, 0.9, 'sine', 0.5, 196),
    ],
  },
  // Nouvelle ère : un appel de corne, grave puis haut.
  ere: {
    notes: [
      note(A3, 0, 0.35, 'sawtooth', 0.18),
      note(E4, 0.3, 0.6, 'sawtooth', 0.2),
      note(A4, 0.3, 0.6, 'triangle', 0.3),
    ],
  },
  // Invention achevée : une petite montée claire.
  invention: {
    notes: [note(E4, 0, 0.12), note(A4, 0.1, 0.12), note(C5, 0.2, 0.3, 'triangle', 0.45)],
  },
  // Danger (famine, raid, chasseur tué) : deux coups de tambour sourds.
  danger: {
    notes: [note(140, 0, 0.22, 'sine', 0.8, 60), note(140, 0.22, 0.3, 'sine', 0.8, 55)],
  },
  // Coup du sort (tempête, maladie) : une note qui tombe.
  coupDuSort: {
    notes: [note(E4, 0, 0.5, 'triangle', 0.4, A3)],
  },
  // Rencontre d'un peuple : deux notes de corne lointaine.
  rencontre: {
    notes: [note(D4, 0, 0.25, 'sawtooth', 0.15), note(A4, 0.22, 0.45, 'sawtooth', 0.15)],
  },
  // Succès : un tintement.
  succes: {
    notes: [note(A5, 0, 0.4, 'sine', 0.3), note(E5, 0.08, 0.4, 'sine', 0.25)],
  },
  // Aubaine (abondance, filon, étoile filante) : deux notes qui montent.
  aubaine: {
    notes: [note(G4, 0, 0.15, 'triangle', 0.4), note(C5, 0.13, 0.3, 'triangle', 0.4)],
  },
  // Avertissement (bande trop grande, terres épuisées) : un bois frappé deux fois.
  avertissement: {
    notes: [note(A4, 0, 0.08, 'square', 0.12), note(E4, 0.12, 0.12, 'square', 0.12)],
  },
}

/** Durée totale d'un son, en secondes. */
export function presetDuration(preset: SoundPreset): number {
  return Math.max(...preset.notes.map((n) => n.at + n.duration))
}
