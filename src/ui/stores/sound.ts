import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { browserAudio, createSoundDirector, createSynth, type Synth } from '@/audio'
import type { GameView } from '@/client'

/** Où l'on range le réglage du son (préférence du joueur, pas la partie). */
export const SOUND_KEY = 'nkg-ages:son'
/** Volume de départ, de 0 à 1. */
export const DEFAULT_VOLUME = 0.6

interface SoundSettings {
  volume: number
  muted: boolean
}

let synthFactory: () => Synth = () => createSynth(browserAudio)
let now: () => number = () => performance.now()
let storage: () => Pick<Storage, 'getItem' | 'setItem'> | null = () => {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** Pour les tests : remplace la sortie audio, l'horloge et le stockage. */
export function useSoundDeps(deps: {
  synth?: () => Synth
  clock?: () => number
  storage?: () => Pick<Storage, 'getItem' | 'setItem'> | null
}): void {
  if (deps.synth) synthFactory = deps.synth
  if (deps.clock) now = deps.clock
  if (deps.storage) storage = deps.storage
}

function readSettings(): SoundSettings {
  try {
    const raw = storage()?.getItem(SOUND_KEY)
    const saved = raw ? (JSON.parse(raw) as Partial<SoundSettings>) : {}
    const volume = Number(saved.volume)
    return {
      volume: Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : DEFAULT_VOLUME,
      muted: saved.muted === true,
    }
  } catch {
    return { volume: DEFAULT_VOLUME, muted: false }
  }
}

/**
 * Le son du jeu : il écoute les vues et fait entendre les événements importants. Il ne
 * touche jamais la partie ; muet et volume ne sont que des préférences d'affichage.
 */
export const useSoundStore = defineStore('sound', () => {
  const saved = readSettings()
  const volume = ref(saved.volume)
  const muted = ref(saved.muted)
  const director = createSoundDirector()
  let synth: Synth | null = null

  watch([volume, muted], () => {
    try {
      storage()?.setItem(SOUND_KEY, JSON.stringify({ volume: volume.value, muted: muted.value }))
    } catch {
      // Stockage refusé (navigation privée) : le réglage vaut pour la séance.
    }
  })

  /** À appeler pour chaque vue reçue. */
  function hear(view: GameView) {
    const cue = director.pick(view, now())
    if (!cue || muted.value || volume.value <= 0) return
    synth ??= synthFactory()
    synth.play(cue, volume.value)
  }

  /** Nouvelle partie ou partie reprise : ce qui est déjà là ne sonne pas. */
  const restart = () => director.reset()
  const toggleMute = () => (muted.value = !muted.value)
  function setVolume(value: number) {
    volume.value = Math.min(1, Math.max(0, value))
    if (volume.value > 0) muted.value = false
  }

  return { volume, muted, hear, restart, toggleMute, setVolume }
})
