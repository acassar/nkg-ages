// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EpidemicView, GameView } from '@/views/types'
import EpidemicPanel from '@/ui/components/EpidemicPanel.vue'
import { useGameStore } from '@/ui/stores/game'

const epidemic: EpidemicView = {
  places: 2,
  target: { x: 1, y: 2 },
  killed: 14,
  responses: [
    { id: 'soigner', label: 'Soigner', effect: 'Moins de morts', done: false, blocked: 'Faim' },
    { id: 'isoler', label: 'Fermer les chemins', effect: 'Moins vite', done: false, blocked: null },
  ],
}

describe('panneau d’épidémie', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('n’apparaît qu’avec une épidémie, grise l’impossible et envoie la réponse', async () => {
    const game = useGameStore()
    const send = vi.spyOn(game, 'send').mockResolvedValue(true)
    const panel = mount(EpidemicPanel)
    expect(panel.find('[data-testid="epidemic"]').exists()).toBe(false)
    game.view = { epidemic } as unknown as GameView
    await flushPromises()
    expect(panel.text()).toContain('2 villages atteints')
    expect(panel.get('[data-testid="epidemic-soigner"]').attributes('disabled')).toBeDefined()
    await panel.get('[data-testid="epidemic-isoler"]').trigger('click')
    expect(send).toHaveBeenCalledWith({ type: 'fightEpidemic', response: 'isoler' })
  })
})
