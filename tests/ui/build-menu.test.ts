// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BuildingsView } from '@/views/types'
import BuildMenu from '@/ui/components/BuildMenu.vue'
import { useGameStore } from '@/ui/stores/game'

const option = { description: '', cost: '40 rations', built: false, blocked: null }
const buildings: BuildingsView = {
  places: 2,
  used: 1,
  options: [
    { ...option, id: 'grenier', name: 'Grenier', built: true, blocked: 'Déjà bâti' },
    { ...option, id: 'atelier', name: 'Atelier' },
    { ...option, id: 'palissade', name: 'Palissade', blocked: 'Il faut 30 silex' },
  ],
}

describe('menu « Bâtir »', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('montre les places, grise l’impossible et envoie la commande', async () => {
    const game = useGameStore()
    const construct = vi.spyOn(game, 'construct').mockResolvedValue(true)
    const menu = mount(BuildMenu, { props: { campId: 7, buildings } })
    expect(menu.text()).toContain('Bâtir 1/2')
    await menu.get('[data-testid="open-build"]').trigger('click')
    expect(menu.get('[data-testid="build-grenier"]').text()).toContain('✓ Grenier')
    expect(menu.get('[data-testid="build-palissade"]').attributes('disabled')).toBeDefined()
    await menu.get('[data-testid="build-atelier"]').trigger('click')
    expect(construct).toHaveBeenCalledWith(7, 'atelier')
  })
})
