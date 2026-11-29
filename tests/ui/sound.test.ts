// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createInMemoryClient } from '@/client/inMemoryClient'
import { createSaveSlot, memoryStorage } from '@/client/saveSlot'
import { ManualScheduler } from '@/host/scheduler'
import GameScreen from '@/ui/components/GameScreen.vue'
import TopBar from '@/ui/components/TopBar.vue'
import { useClientFactory, useGameStore, useSaveSlotFactory } from '@/ui/stores/game'
import { DEFAULT_VOLUME, SOUND_KEY, useSoundDeps, useSoundStore } from '@/ui/stores/sound'
import type { GameView, SoundCue } from '@/views/types'

let scheduler: ManualScheduler
let played: { cue: SoundCue; volume: number }[]
let clock: number
let store: Map<string, string>

beforeEach(() => {
  setActivePinia(createPinia())
  scheduler = new ManualScheduler()
  useClientFactory(() => createInMemoryClient(scheduler))
  useSaveSlotFactory(() => createSaveSlot(memoryStorage(), () => 0))
  played = []
  clock = 0
  store = new Map()
  useSoundDeps({
    synth: () => ({ play: (cue, volume) => played.push({ cue, volume }) }),
    clock: () => clock,
    storage: () => ({
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => void store.set(k, v),
    }),
  })
})

const view = (cues: SoundCue[]) => ({ cues, alerts: [] }) as unknown as GameView

describe('son du jeu', () => {
  it('fait entendre un événement, au volume choisi', () => {
    const sound = useSoundStore()
    sound.hear(view(['invention']))
    expect(played).toEqual([{ cue: 'invention', volume: DEFAULT_VOLUME }])
  })

  it('muet : rien ne sonne', () => {
    const sound = useSoundStore()
    sound.toggleMute()
    sound.hear(view(['invention']))
    expect(played).toEqual([])
  })

  it('le réglage est gardé d’une séance à l’autre', async () => {
    const sound = useSoundStore()
    sound.setVolume(0.3)
    sound.toggleMute()
    await flushPromises()
    expect(JSON.parse(store.get(SOUND_KEY)!)).toEqual({ volume: 0.3, muted: true })
    setActivePinia(createPinia())
    const again = useSoundStore()
    expect(again.volume).toBe(0.3)
    expect(again.muted).toBe(true)
  })

  it('un réglage illisible ou hors bornes revient au défaut', () => {
    store.set(SOUND_KEY, '{pas du json')
    expect(useSoundStore().volume).toBe(DEFAULT_VOLUME)
    setActivePinia(createPinia())
    store.set(SOUND_KEY, JSON.stringify({ volume: 7, muted: 'oui' }))
    const sound = useSoundStore()
    expect(sound.volume).toBe(1)
    expect(sound.muted).toBe(false)
  })

  it('remonter le volume rétablit le son', () => {
    const sound = useSoundStore()
    sound.toggleMute()
    sound.setVolume(0.8)
    expect(sound.muted).toBe(false)
  })

  it('la barre du haut coupe le son et règle le volume', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'son', randomStart: false, width: 128, height: 64 })
    const sound = useSoundStore()
    const wrapper = mount(TopBar)
    await wrapper.find('[data-testid=mute]').trigger('click')
    expect(sound.muted).toBe(true)
    expect(wrapper.find('[data-testid=mute]').text()).toBe('🔇')
    await wrapper.find('[data-testid=volume]').setValue('40')
    expect(sound.volume).toBe(0.4)
    expect(sound.muted).toBe(false)
  })

  it('en partie, l’écran de jeu fait entendre les vues reçues', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'son', randomStart: false, width: 128, height: 64 })
    const wrapper = mount(GameScreen, { global: { stubs: { MapView: true } } })
    await game.setSpeed(5)
    await game.setPaused(false)
    // Des années passent : un peuple se montre, une alerte surgit… quelque chose sonne.
    for (let i = 0; i < 400 && played.length === 0; i++) {
      clock += 1000
      scheduler.advance(1000)
      await flushPromises()
    }
    expect(played.length).toBeGreaterThan(0)
    // Écran quitté : il n'écoute plus les vues.
    wrapper.unmount()
    const sound = useSoundStore()
    const hear = vi.spyOn(sound, 'hear')
    clock += 1000
    scheduler.advance(1000)
    await flushPromises()
    expect(hear).not.toHaveBeenCalled()
    game.quit()
  })
})
