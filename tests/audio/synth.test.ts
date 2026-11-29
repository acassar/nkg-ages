import { describe, expect, it, vi } from 'vitest'
import { createSynth, presetDuration, SOUND_PRESETS, type AudioOut } from '@/audio'
import { SOUND_CUES } from '@/views/types'

/** Une fausse sortie WebAudio qui note les nœuds créés. */
function fakeAudio(state: AudioContextState = 'running') {
  const oscillators: { type: string; started: number; stopped: number; freq: number }[] = []
  const peaks: number[] = []
  const param = (onRamp?: (v: number) => void) => ({
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn((v: number) => onRamp?.(v)),
  })
  const out = {
    currentTime: 10,
    destination: {},
    state,
    resume: vi.fn(() => Promise.resolve()),
    createOscillator: () => {
      const o = { type: '', started: 0, stopped: 0, freq: 0 }
      oscillators.push(o)
      return {
        set type(t: string) {
          o.type = t
        },
        frequency: {
          ...param(),
          setValueAtTime: (v: number) => (o.freq = v),
        },
        connect: vi.fn(),
        start: (t: number) => (o.started = t),
        stop: (t: number) => (o.stopped = t),
      }
    },
    createGain: () => {
      let first = true
      return {
        gain: param((v) => {
          if (first) peaks.push(v)
          first = false
        }),
        connect: vi.fn(),
      }
    },
  }
  return { out: out as unknown as AudioOut, oscillators, peaks, resume: out.resume }
}

describe('synthétiseur', () => {
  it('joue chaque note du son, après l’instant présent', () => {
    const audio = fakeAudio()
    createSynth(() => audio.out).play('invention', 1)
    expect(audio.oscillators).toHaveLength(SOUND_PRESETS.invention.notes.length)
    for (const o of audio.oscillators) {
      expect(o.started).toBeGreaterThanOrEqual(10)
      expect(o.stopped).toBeGreaterThan(o.started)
    }
  })

  it('le volume règle la force des notes', () => {
    const loud = fakeAudio()
    const soft = fakeAudio()
    createSynth(() => loud.out).play('danger', 1)
    createSynth(() => soft.out).play('danger', 0.5)
    soft.peaks.forEach((p, i) => expect(p).toBeCloseTo(loud.peaks[i]! / 2))
  })

  it('volume nul : rien n’est créé, pas même la sortie', () => {
    const open = vi.fn(() => fakeAudio().out)
    createSynth(open).play('victoire', 0)
    expect(open).not.toHaveBeenCalled()
  })

  it('la sortie n’est ouverte qu’une fois, au premier son', () => {
    const audio = fakeAudio()
    const open = vi.fn(() => audio.out)
    const synth = createSynth(open)
    expect(open).not.toHaveBeenCalled()
    synth.play('succes', 1)
    synth.play('aubaine', 1)
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('une sortie mise en veille par le navigateur est réveillée', () => {
    const audio = fakeAudio('suspended')
    createSynth(() => audio.out).play('rencontre', 1)
    expect(audio.resume).toHaveBeenCalled()
  })

  it('sans audio (ou s’il refuse) : silence, sans erreur ni nouvel essai', () => {
    const none = vi.fn(() => null)
    const synth = createSynth(none)
    synth.play('ere', 1)
    synth.play('ere', 1)
    expect(none).toHaveBeenCalledTimes(1)
    const broken = createSynth(() => {
      throw new Error('refus')
    })
    expect(() => broken.play('ere', 1)).not.toThrow()
  })
})

describe('sons en données', () => {
  it('chaque son est court, audible et doux', () => {
    for (const cue of SOUND_CUES) {
      const preset = SOUND_PRESETS[cue]
      expect(preset.notes.length).toBeGreaterThan(0)
      expect(presetDuration(preset)).toBeLessThanOrEqual(2)
      for (const n of preset.notes) {
        expect(n.freq).toBeGreaterThanOrEqual(40)
        expect(n.freq).toBeLessThanOrEqual(4000)
        expect(n.gain).toBeGreaterThan(0)
        expect(n.gain).toBeLessThanOrEqual(1)
        expect(n.duration).toBeGreaterThan(0)
      }
    }
  })
})
