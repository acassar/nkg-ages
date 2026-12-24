// @vitest-environment jsdom
import { ending } from '../outcome'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DilemmaView, GameView } from '@/views/types'
import { autoPauseReason, AUTO_PAUSE_DEFAULTS } from '@/ui/autoPause'
import DilemmaPanel from '@/ui/components/DilemmaPanel.vue'
import { useGameStore } from '@/ui/stores/game'

const dilemma: DilemmaView = {
  id: 'maladie-12',
  title: 'Maladie',
  rank: 'C',
  story: 'La fièvre court.',
  choices: [
    { id: 'veiller', label: 'Veiller', effects: ['40 rations perdues'], blocked: 'Pas assez' },
    { id: 'ecarter', label: 'Écarter', effects: ['4 personnes de moins'], blocked: null },
  ],
  fallback: 'Écarter',
  monthsLeft: 6,
}

const view = (d: DilemmaView | null) => ({ dilemma: d, outcome: null }) as unknown as GameView

describe('panneau de décision', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('propose les réponses, grise l’impossible et envoie le choix', async () => {
    const game = useGameStore()
    const choose = vi.spyOn(game, 'choose').mockResolvedValue(true)
    const panel = mount(DilemmaPanel)
    expect(panel.find('[data-testid="dilemma"]').exists()).toBe(false)
    game.view = view(dilemma)
    await flushPromises()
    expect(panel.get('[data-testid="choice-veiller"]').attributes('disabled')).toBeDefined()
    await panel.get('[data-testid="choice-ecarter"]').trigger('click')
    expect(choose).toHaveBeenCalledWith('ecarter')
    expect(panel.text()).toContain('Sans réponse dans 6 mois : écarter.')
  })

  it('reste proposée après l’objectif atteint, et se cache sous le bilan et la défaite', async () => {
    const game = useGameStore()
    const panel = mount(DilemmaPanel)
    const shown = async (extra: object): Promise<boolean> => {
      game.view = { ...view(dilemma), ...extra } as GameView
      await flushPromises()
      return panel.find('[data-testid="dilemma"]').exists()
    }
    expect(await shown({ outcome: ending('victory', true), report: null })).toBe(true)
    expect(await shown({ outcome: ending('victory', true), report: { era: 'x' } })).toBe(false)
    expect(await shown({ outcome: ending('victory'), report: null })).toBe(false)
    expect(await shown({ outcome: ending('defeat'), report: null })).toBe(false)
  })

  it('se replie pour voir la carte, et se rouvre à la question suivante', async () => {
    const game = useGameStore()
    const panel = mount(DilemmaPanel)
    game.view = view(dilemma)
    await flushPromises()
    await panel.get('[data-testid="dilemma-toggle"]').trigger('click')
    expect(panel.find('[data-testid="choice-ecarter"]').exists()).toBe(false)
    game.view = view({ ...dilemma, id: 'maladie-99' })
    await flushPromises()
    expect(panel.find('[data-testid="choice-ecarter"]').exists()).toBe(true)
  })

  it('une question met le temps en pause par défaut', () => {
    const entry = { id: 1, kind: 'dilemma', date: '', category: 'monde', text: '', target: null }
    expect(autoPauseReason(AUTO_PAUSE_DEFAULTS, [entry as never], false)).toBe(
      'une décision à prendre',
    )
  })
})
