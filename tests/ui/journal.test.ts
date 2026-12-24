// @vitest-environment jsdom
import { ending } from '../outcome'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createInMemoryClient } from '@/client/inMemoryClient'
import { createSaveSlot, memoryStorage } from '@/client/saveSlot'
import { ManualScheduler } from '@/host/scheduler'
import { AUTO_PAUSE_DEFAULTS, autoPauseReason, loadAutoPause, storeAutoPause } from '@/ui/autoPause'
import { nextCamp } from '@/ui/camps'
import JournalPanel from '@/ui/components/JournalPanel.vue'
import TopBar from '@/ui/components/TopBar.vue'
import { TOAST_MAX, useClientFactory, useGameStore, useSaveSlotFactory } from '@/ui/stores/game'
import type { CampView, GameView, JournalEntryView, JournalKind } from '@/views/types'

const entry = (id: number, kind: JournalKind, extra: Partial<JournalEntryView> = {}) => ({
  id,
  date: 'été, 11 000 av. J.-C.',
  category: 'danger' as const,
  kind,
  text: `événement ${id}`,
  target: null,
  year: '11 000 av. J.-C.',
  chapter: 'Paléolithique',
  story: null,
  ...extra,
})

/** Partie dont on peut pousser les vues à la main. */
async function pushable(spectator = false) {
  let push: (view: GameView) => void = () => {}
  const scheduler = new ManualScheduler()
  useClientFactory(() => {
    const inner = createInMemoryClient(scheduler)
    return {
      ...inner,
      subscribe(listener) {
        push = listener
        return inner.subscribe(listener)
      },
    }
  })
  const game = useGameStore()
  await game.newGame({ seed: 'journal', randomStart: false, width: 128, height: 64, spectator })
  await game.setPaused(false)
  const send = async (over: Partial<GameView>) => {
    push({ ...game.view!, paused: false, journalFull: false, journal: [], notices: [], ...over })
    await flushPromises()
  }
  return { game, send }
}

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  useSaveSlotFactory(() => createSaveSlot(memoryStorage(), () => 0))
})

describe('avancer jusqu’au prochain événement', () => {
  it('le bouton lance le saut, un second clic l’arrête', async () => {
    const { game } = await pushable()
    await game.setPaused(true)
    const bar = mount(TopBar)
    const button = bar.get('[data-testid="skip"]')
    await button.trigger('click')
    await flushPromises()
    expect(game.view?.skipping).toBe(true)
    await button.trigger('click')
    await flushPromises()
    expect(game.view?.skipping).toBe(false)
    expect(game.view?.paused).toBe(true)
  })

  it('dit pourquoi le temps s’est arrêté', async () => {
    const { game, send } = await pushable()
    await send({ skipNote: 'Une bande est arrivée.' })
    expect(game.toasts.map((t) => t.text)).toContain('Une bande est arrivée.')
  })
})

describe('pause automatique', () => {
  it('par défaut sur un raid et une famine seulement', () => {
    const prefs = AUTO_PAUSE_DEFAULTS
    expect(autoPauseReason(prefs, [entry(1, 'raid'), entry(2, 'famine')], false)).toBe(
      'un raid, une famine',
    )
    expect(autoPauseReason(prefs, [entry(1, 'invented'), entry(2, 'year')], true)).toBeNull()
  })

  it('au choix : savoir trouvé, file vide', () => {
    const prefs = {
      choix: false,
      raid: false,
      famine: false,
      savoir: true,
      file: true,
      epidemie: false,
    }
    expect(autoPauseReason(prefs, [entry(1, 'raid'), entry(2, 'discovered')], true)).toBe(
      'un savoir trouvé, la file de recherches vide',
    )
  })

  it('retient le choix, et se remet d’une préférence illisible', () => {
    storeAutoPause({ ...AUTO_PAUSE_DEFAULTS, choix: false, raid: false })
    expect(loadAutoPause().raid).toBe(false)
    localStorage.setItem('nkg-ages.pause-auto', '{pas du json')
    expect(loadAutoPause()).toEqual(AUTO_PAUSE_DEFAULTS)
  })

  it('met le jeu en pause quand un raid arrive, et le dit', async () => {
    const { game, send } = await pushable()
    await send({ journal: [entry(1, 'raid')] })
    expect(game.view!.paused).toBe(true)
    expect(game.toasts.map((t) => t.text)).toContain('Pause : un raid.')
  })

  it('ne recommence pas pour une ligne déjà vue', async () => {
    const { game, send } = await pushable()
    await send({ journal: [entry(1, 'raid')] })
    await game.setPaused(false)
    await send({ journal: [entry(1, 'raid')] })
    expect(game.view!.paused).toBe(false)
    expect(game.journal).toHaveLength(1)
  })

  it('n’arrête jamais une partie qu’on regarde (spectateur)', async () => {
    const { game, send } = await pushable(true)
    await send({ journal: [entry(1, 'raid')] })
    expect(game.view!.paused).toBe(false)
  })

  it('met encore en pause après la victoire : la partie continue', async () => {
    const { game, send } = await pushable()
    const outcome = ending('victory', true)
    await send({ outcome, journal: [entry(1, 'raid')] })
    expect(game.view!.paused).toBe(true)
  })

  it('repère la file vide quand la recherche s’arrête sans suite', async () => {
    const { game, send } = await pushable()
    game.setAutoPause({ ...AUTO_PAUSE_DEFAULTS, file: true })
    const busy = game.view!.inventions.map((i, k) => ({ ...i, progress: k === 0 ? 0.5 : null }))
    await send({ inventions: busy })
    expect(game.view!.paused).toBe(false)
    await send({ inventions: busy.map((i) => ({ ...i, progress: null })) })
    expect(game.view!.paused).toBe(true)
  })
})

describe('messages', () => {
  it('montre plusieurs nouvelles d’un même instant, trois au plus, puis les efface', async () => {
    vi.useFakeTimers()
    const { game, send } = await pushable()
    await send({ notices: ['un', 'deux', 'trois', 'quatre'] })
    expect(game.toasts).toHaveLength(TOAST_MAX)
    expect(game.toasts.map((t) => t.text)).toEqual(['deux', 'trois', 'quatre'])
    game.dismissToast(game.toasts[0]!.id)
    expect(game.toasts).toHaveLength(2)
    vi.advanceTimersByTime(10_000)
    expect(game.toasts).toHaveLength(0)
    vi.useRealTimers()
  })
})

describe('panneau du journal', () => {
  it('liste du plus récent au plus ancien, filtre, et montre le lieu d’un clic', async () => {
    const { game, send } = await pushable()
    const wrapper = mount(JournalPanel)
    expect(wrapper.find('[data-testid=journal]').exists()).toBe(false)
    await send({
      journal: [
        entry(1, 'raid', { target: { x: 4, y: 5 } }),
        entry(2, 'invented', { category: 'savoir' }),
      ],
    })
    game.toggleJournal()
    await flushPromises()
    const rows = () => wrapper.findAll('[data-testid=journal-entry]')
    expect(rows().map((r) => r.text())).toEqual([
      expect.stringContaining('événement 2'),
      expect.stringContaining('événement 1'),
    ])
    await rows()[1]!.find('button').trigger('click')
    expect(game.focus).toMatchObject({ x: 4, y: 5 })
    await wrapper.find('[data-testid=journal-filter-savoir]').trigger('click')
    expect(rows()).toHaveLength(1)
    await wrapper.find('[data-testid=journal-filter-monde]').trigger('click')
    expect(wrapper.text()).toContain('Rien pour l’instant')
    await wrapper.find('[data-testid=autopause-savoir]').setValue(true)
    expect(game.autoPause.savoir).toBe(true)
  })

  it('le bouton du journal compte les dangers pas encore lus', async () => {
    const { game, send } = await pushable()
    game.setAutoPause({
      choix: false,
      raid: false,
      famine: false,
      savoir: false,
      file: false,
      epidemie: false,
    })
    const bar = mount(TopBar)
    await send({ journal: [entry(1, 'raid'), entry(2, 'invented', { category: 'savoir' })] })
    expect(bar.find('[data-testid=journal-unread]').text()).toBe('1')
    await bar.find('[data-testid=open-journal]').trigger('click')
    expect(game.journalOpen).toBe(true)
    expect(bar.find('[data-testid=journal-unread]').exists()).toBe(false)
  })
})

describe('passer d’un camp à l’autre', () => {
  const camp = (id: number, mine = true, idle: string | null = null) =>
    ({ id, mine, idle }) as CampView
  const camps = [camp(5, true, 'attend'), camp(1), camp(3, false), camp(2)]

  it('fait le tour de ses camps dans l’ordre, dans les deux sens', () => {
    expect(nextCamp(camps, null, 1)!.id).toBe(1)
    expect(nextCamp(camps, 1, 1)!.id).toBe(2)
    expect(nextCamp(camps, 5, 1)!.id).toBe(1)
    expect(nextCamp(camps, 1, -1)!.id).toBe(5)
    expect(nextCamp(camps, null, -1)!.id).toBe(5)
  })

  it('peut ne viser que ceux qui attendent un ordre', () => {
    expect(nextCamp(camps, 2, 1, true)!.id).toBe(5)
    expect(nextCamp(camps, 5, 1, true)!.id).toBe(5)
    expect(nextCamp([camp(1)], null, 1, true)).toBeNull()
  })

  it('choisit le camp et le montre', async () => {
    const { game } = await pushable()
    game.selectCamp(null)
    game.cycleCamp(1)
    const mine = game.view!.camps.find((c) => c.mine)!
    expect(game.selectedCamp).toBe(mine.id)
    expect(game.focus).toMatchObject({ x: mine.x, y: mine.y })
  })
})
