// @vitest-environment jsdom
import { ending } from '../outcome'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createInMemoryClient } from '@/client/inMemoryClient'
import { chaptersOf, keyMoments } from '@/ui/chronicle'
import EraPlate from '@/ui/components/EraPlate.vue'
import JournalPanel from '@/ui/components/JournalPanel.vue'
import OutcomeDialog from '@/ui/components/OutcomeDialog.vue'
import { useClientFactory, useGameStore } from '@/ui/stores/game'
import type { GameView, JournalEntryView } from '@/views/types'

const entry = (id: number, chapter: string, major: boolean): JournalEntryView => ({
  id,
  date: `été, an ${id}`,
  category: 'savoir',
  kind: 'eraReached',
  text: `ligne ${id}`,
  target: null,
  year: `an ${id}`,
  chapter,
  story: { text: `récit ${id}`, major },
})

const origin = { year: 'an 0', chapter: 'Paléolithique', text: 'Le commencement.' }

describe('chapitres', () => {
  it('suivent les ères et ignorent les nouvelles sans récit', () => {
    const chapters = chaptersOf(origin, [
      entry(1, 'Paléolithique', false),
      { ...entry(2, 'Paléolithique', false), story: null },
      entry(3, 'Néolithique', true),
    ])
    expect(chapters.map((c) => [c.name, c.lines.map((l) => l.id)])).toEqual([
      ['Paléolithique', [0, 1]],
      ['Néolithique', [3]],
    ])
  })
})

describe('passage d’ère', () => {
  let push: (view: GameView) => void
  beforeEach(() => {
    setActivePinia(createPinia())
    useClientFactory(() => {
      const inner = createInMemoryClient()
      return {
        ...inner,
        subscribe: (listener: (view: GameView) => void) => {
          push = listener
          return inner.subscribe(listener)
        },
      }
    })
  })

  const start = async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'fin', randomStart: false, width: 128, height: 64 })
    return game
  }

  it('met en pause, se montre, puis mène à la chronique', async () => {
    const game = await start()
    await game.setPaused(false)
    const plate = mount(EraPlate)
    const journal = mount(JournalPanel)
    const sent = vi.spyOn(game, 'closePassage')
    push({
      ...game.view!,
      paused: false,
      journalFull: false,
      journal: [entry(1, 'Néolithique', true)],
      passage: {
        era: 'neolithique',
        name: 'Néolithique',
        sub: 'villages',
        dateLabel: '9 000 av. J.-C.',
        previous: 'Paléolithique',
        population: 40,
        inventions: 6,
        historyGap: -500,
        opens: ['Poterie'],
        choices: [{ id: 'semeurs', name: 'Les semeurs', gain: 'Champs +10 %' }],
        chosen: null,
      },
    })
    await flushPromises()
    expect(plate.text()).toContain('500 ans de retard')
    expect(plate.text()).toContain('Poterie')
    expect(game.view!.paused).toBe(true)
    // Pas de suite tant que la voie n'est pas choisie.
    const button = () => plate.find('[data-testid=era-chronicle]')
    expect(button().attributes('disabled')).toBeDefined()
    const passage = game.view!.passage!
    push({ ...game.view!, journal: [], passage: { ...passage, chosen: 'semeurs' } })
    await flushPromises()
    expect(plate.find('[data-testid=orient-semeurs]').classes()).toContain('taken')
    await button().trigger('click')
    await flushPromises()
    expect(sent).toHaveBeenCalledWith(true)
    expect(plate.find('[data-testid=era-plate]').exists()).toBe(false)
    expect(journal.find('[data-testid=chronicle]').text()).toContain('récit 1')
    await journal.find('[data-testid=journal-tab-journal]').trigger('click')
    expect(journal.find('[data-testid=chronicle]').exists()).toBe(false)
  })

  it('un peuple disparu laisse ses grands moments', async () => {
    const game = await start()
    game.chronicle = [entry(1, 'Paléolithique', true), entry(2, 'Paléolithique', false)]
    game.view = { ...game.view!, outcome: ending('defeat') }
    const dialog = mount(OutcomeDialog)
    expect(dialog.findAll('[data-testid=remembered] li')).toHaveLength(1)
  })
})

describe('grands moments de la fin de partie', () => {
  const entry = (id: number, major = true) =>
    ({ id, story: { text: `${id}`, major } }) as unknown as JournalEntryView

  it('garde le premier et le dernier, répartis entre les deux', () => {
    const all = Array.from({ length: 21 }, (_, i) => entry(i))
    expect(keyMoments([...all, entry(99, false)], 5).map((e) => e.id)).toEqual([0, 5, 10, 15, 20])
    expect(keyMoments(all.slice(0, 3), 5)).toHaveLength(3)
  })
})
