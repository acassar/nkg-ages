// @vitest-environment jsdom
import { ending } from '../outcome'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createInMemoryClient } from '@/client/inMemoryClient'
import { createSaveSlot, memoryStorage, type SaveSlot } from '@/client/saveSlot'
import { ManualScheduler } from '@/host/scheduler'
import StartScreen from '@/ui/components/StartScreen.vue'
import AlertsPanel from '@/ui/components/AlertsPanel.vue'
import CampList from '@/ui/components/CampList.vue'
import CampSheet from '@/ui/components/CampSheet.vue'
import GameScreen from '@/ui/components/GameScreen.vue'
import GoalsPanel from '@/ui/components/GoalsPanel.vue'
import HintBox from '@/ui/components/HintBox.vue'
import FieldsLegend from '@/ui/components/FieldsLegend.vue'
import InventionsPanel from '@/ui/components/InventionsPanel.vue'
import OutcomeDialog from '@/ui/components/OutcomeDialog.vue'
import PeoplesPanel from '@/ui/components/PeoplesPanel.vue'
import SelectionBar from '@/ui/components/SelectionBar.vue'
import TopBar from '@/ui/components/TopBar.vue'
import TreePlate from '@/ui/components/TreePlate.vue'
import {
  AUTOSAVE_MS,
  TOAST_MS,
  useClientFactory,
  useGameStore,
  useSaveSlotFactory,
} from '@/ui/stores/game'
import { BIOME_IDS, type GameView, type PeopleView } from '@/views/types'

let scheduler: ManualScheduler
let slot: SaveSlot

beforeEach(() => {
  setActivePinia(createPinia())
  scheduler = new ManualScheduler()
  useClientFactory(() => createInMemoryClient(scheduler))
  slot = createSaveSlot(memoryStorage(), () => 0)
  useSaveSlotFactory(() => slot)
})

describe('écran de départ', () => {
  it('lance une partie avec la graine et l’option de placement', async () => {
    const wrapper = mount(StartScreen)
    await wrapper.find('input[name=seed]').setValue('chauvet')
    await wrapper.find('input[name=randomStart]').setValue(false)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    const game = useGameStore()
    expect(game.world?.seed).toBe('chauvet')
    // La bande de départ est choisie d'emblée : un clic droit suffit pour la faire marcher.
    expect(game.selectedCamp).toBe(game.view!.camps.find((c) => c.mine)!.id)
  })

  it('transmet le nom, la couleur et l’emblème du peuple', async () => {
    const wrapper = mount(StartScreen)
    await wrapper.find('input[name=seed]').setValue('niaux')
    // Un nom est proposé d’emblée, et « Autre » en donne un différent.
    const name = wrapper.find<HTMLInputElement>('input[name=peopleName]')
    const first = name.element.value
    expect(first).not.toBe('')
    await name.element.parentElement!.querySelector('button')!.click()
    await flushPromises()
    expect(name.element.value).not.toBe(first)
    await name.setValue('Peuple des Ocres')
    await wrapper.find('input[name=color][value=sapin]').setValue(true)
    await wrapper.find('input[name=emblem][value=lune]').setValue(true)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    const game = useGameStore()
    expect(game.view?.identity).toMatchObject({ name: 'Peuple des Ocres', color: '#24573a' })
    const bar = mount(TopBar)
    expect(bar.find('[data-testid=people-name]').text()).toBe('Peuple des Ocres')
  }, 30_000)

  it('transmet la taille du monde, le nombre de voisins et les événements rares', async () => {
    const wrapper = mount(StartScreen)
    await wrapper.find('input[name=seed]').setValue('lascaux')
    await wrapper.find('select[name=size]').setValue('petit')
    await wrapper.find('select[name=peoples]').setValue('0')
    await wrapper.find('input[name=rareEvents]').setValue(false)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    const game = useGameStore()
    expect(game.world).toMatchObject({ seed: 'lascaux', width: 384, height: 192 })
    expect(game.view?.peoples).toEqual([])
    await game.saveNow()
    expect(slot.read()?.options).toMatchObject({ peoples: 0, rareEvents: false })
  }, 30_000)
})

describe('conseils et succès', () => {
  it('affiche le conseil du moment, qu’on peut taire, et le compte des succès', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'conseil', randomStart: false, width: 128, height: 64 })
    const hint = mount(HintBox)
    expect(hint.find('[data-testid=hint]').text()).toMatch(/bande/)
    await hint.find('[data-testid=hint-close]').trigger('click')
    expect(hint.find('[data-testid=hint]').exists()).toBe(false)
    const goals = mount(GoalsPanel)
    expect(goals.find('[data-testid=achievements]').text()).toBe('0')
  })
})

describe('alertes', () => {
  it('liste les alertes, se replie, et une alerte située centre la carte', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'alertes', randomStart: false, width: 128, height: 64 })
    // Une alerte située (comme une bande sur des terres épuisées), ajoutée à la vue.
    const here = { id: 'essai', level: 'info' as const, text: 'Ici', target: { x: 3, y: 4 } }
    game.view = { ...game.view!, alerts: [...game.view!.alerts, here] }
    const wrapper = mount(AlertsPanel)
    const count = game.view!.alerts.length
    expect(count).toBeGreaterThan(0)
    expect(wrapper.find('[data-testid=alerts-count]').text()).toBe(String(count))
    expect(wrapper.find('[data-testid=alert-recherche]').text()).toBe('Aucune invention en cours')

    const situated = game.view!.alerts.find((a) => a.target)!
    await wrapper.find(`[data-testid=alert-${situated.id}]`).trigger('click')
    expect(game.focus).toMatchObject(situated.target!)

    await wrapper.find('[data-testid=alerts-toggle]').trigger('click')
    expect(wrapper.find('[data-testid=alert-recherche]').exists()).toBe(false)
    // Replié, le compte reste visible.
    expect(wrapper.find('[data-testid=alerts-count]').text()).toBe(String(count))
  })
})

describe('barre du haut', () => {
  it('affiche la date et pilote la vitesse et la pause par le client', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'barre', randomStart: false, width: 128, height: 64 })
    const wrapper = mount(TopBar)
    expect(wrapper.find('[data-testid=date]').text()).toContain('12 000 av. J.-C.')
    expect(wrapper.find('[data-testid=season]').text()).toMatch(
      /^Hiver · \d+ %( · (bonne année|année maigre))?$/,
    )
    expect(wrapper.find('[data-testid=population]').text()).toBe('12')
    // Les vivres et les chasseurs sont propres à chaque bande : pas de total en haut.
    expect(wrapper.find('[data-testid=food]').exists()).toBe(false)
    expect(wrapper.find('[data-testid=hunters]').exists()).toBe(false)
    expect(wrapper.find('[data-testid=recruit]').exists()).toBe(false)
    await wrapper.find('[data-testid=speed-4]').trigger('click')
    await flushPromises()
    expect(game.view?.speed).toBe(4)
    await wrapper.find('[data-testid=pause]').trigger('click')
    await flushPromises()
    expect(game.view?.paused).toBe(false)
    scheduler.advance(1000)
    await flushPromises()
    expect(wrapper.find('[data-testid=date]').text()).not.toContain('janvier 12')
  })

  it('montre le refus du jeu sans planter', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'refus', randomStart: false, width: 128, height: 64 })
    game.selectCamp(null)
    await game.moveSelectedTo(1, 1)
    expect(game.error).toBeNull()
    game.selectCamp(game.view!.camps[0]!.id)
    await game.moveSelectedTo(-5, -5)
    expect(game.error).not.toBeNull()
  })
})

describe('écran de jeu', () => {
  afterEach(() => vi.useRealTimers())

  it('montre un refus de commande en jeu, puis l’efface seul', async () => {
    vi.useFakeTimers()
    const game = useGameStore()
    await game.newGame({ seed: 'avis', randomStart: false, width: 128, height: 64 })
    // La carte WebGL n'existe pas sous jsdom : on ne monte que l'avis.
    const wrapper = mount(GameScreen, { global: { stubs: { MapView: true } } })
    game.selectCamp(game.view!.camps[0]!.id)
    await game.moveSelectedTo(-5, -5)
    await flushPromises()
    expect(wrapper.find('[data-testid=notice]').text()).toContain('hors du monde')
    vi.advanceTimersByTime(TOAST_MS + 100)
    await flushPromises()
    expect(wrapper.find('[data-testid=notice]').exists()).toBe(false)
  })

  it('une bande choisie se déplace au clic droit, se scinde et migre seule', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'bande', randomStart: false, width: 128, height: 64 })
    const wrapper = mount(SelectionBar)
    const camp = game.view!.camps.find((c) => c.mine)!
    game.selectCamp(camp.id)
    await flushPromises()
    expect(wrapper.find('[data-testid=camp-selection]').text()).toContain(
      `${camp.name} · ${camp.members} personnes`,
    )
    expect(wrapper.find('[data-testid=band-state]').text()).toContain('terres abondantes')
    // Trop petite pour se scinder : le bouton le dit.
    const split = wrapper.find('[data-testid=band-split]')
    expect(split.attributes('disabled')).toBeDefined()
    expect(split.attributes('title')).toMatch(/personnes/)
    // Sa propre réserve, et qui cueille ou chasse : la bande en décide seule.
    expect(wrapper.find('[data-testid=camp-larder]').text()).toMatch(/36 \/ \d+ vivres/)
    expect(wrapper.find('[data-testid=camp-work]').text()).toMatch(/cueillent/)
    expect(wrapper.find('[data-testid=camp-hunting]').exists()).toBe(false)
    // Migrer seule : un interrupteur.
    await wrapper.find('[data-testid=band-roaming]').trigger('click')
    await flushPromises()
    expect(game.view!.camps.find((c) => c.id === camp.id)!.band!.roaming).toBe(true)
    // Le clic droit envoie la bande choisie, sur une terre en vue.
    const world = game.world!
    const water = [BIOME_IDS.Ocean, BIOME_IDS.DeepOcean] as number[]
    const dx = [3, -3, 2, -2, 4, -4].find(
      (d) =>
        !water.includes(world.biome[Math.floor(camp.y) * world.width + Math.floor(camp.x) + d]!),
    )!
    await game.moveSelectedTo(camp.x + dx, camp.y)
    await flushPromises()
    expect(game.error).toBeNull()
    expect(game.view!.camps.find((c) => c.id === camp.id)!.band!.target).not.toBeNull()
  })

  it('des mammouths en vue proposent la grande chasse, qui passe par le client', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'colons', randomStart: false, width: 128, height: 64 })
    const wrapper = mount(SelectionBar)
    const camp = game.view!.camps.find((c) => c.mine)!
    game.selectCamp(camp.id)
    await flushPromises()
    expect(wrapper.find('[data-testid=hunt-mammoth]').exists()).toBe(false)
    const mammoth = {
      hunters: 12,
      chance: 55,
      low: 40,
      high: 70,
      meat: 150,
      room: 80,
      deathsSuccess: 0.4,
      deathsFailure: 1.4,
      blocked: null,
    }
    const view = game.view!
    game.view = {
      ...view,
      camps: view.camps.map((c) => (c.id === camp.id ? { ...c, mammoth } : c)),
    }
    await flushPromises()
    const button = wrapper.find('[data-testid=hunt-mammoth]')
    expect(button.text()).toContain('55 %')
    expect(button.attributes('title')).toContain('de 40 à 70 %')
    expect(button.attributes('title')).toContain('place que pour 80')
    // Le moteur n'a pas de mammouth ici : il refuse, et l'interface le dit.
    await button.trigger('click')
    await flushPromises()
    expect(game.error).toMatch(/mammouth/)
  })

  it('un village choisi montre « Lever des colons », qui passe par le client', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'colons', randomStart: false, width: 128, height: 64 })
    const wrapper = mount(SelectionBar)
    const camp = game.view!.camps.find((c) => c.mine)!
    expect(wrapper.find('[data-testid=raise-colonists]').exists()).toBe(false)
    // Une vue où ce campement est un village qui peut lever des colons.
    const village = {
      ...camp,
      village: true,
      band: null,
      colonists: { count: 20, cost: '20 habitants et 100 rations', blocked: null },
    }
    game.view = {
      ...game.view!,
      camps: game.view!.camps.map((c) => (c.id === camp.id ? village : c)),
    }
    game.selectCamp(camp.id)
    await flushPromises()
    expect(wrapper.find('[data-testid=camp-selection]').text()).toContain('Village')
    const button = wrapper.find('[data-testid=raise-colonists]')
    expect(button.attributes('disabled')).toBeUndefined()
    await button.trigger('click')
    await flushPromises()
    // Le moteur sait que ce n'est pas un village : il refuse, et le refus s'affiche.
    expect(game.error).toMatch(/village/)
  })

  it('« Déménager » attend un clic droit sur la carte, qui passe par le client', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'demenager', randomStart: false, width: 128, height: 64 })
    const wrapper = mount(SelectionBar)
    const camp = game.view!.camps.find((c) => c.mine)!
    expect(wrapper.find('[data-testid=relocate]').exists()).toBe(false)
    const village = {
      ...camp,
      village: true,
      band: null,
      relocation: { cost: '90 rations', blocked: null, reach: 30, spacing: 16, blockers: [] },
    }
    game.view = {
      ...game.view!,
      camps: game.view!.camps.map((c) => (c.id === camp.id ? village : c)),
    }
    game.selectCamp(camp.id)
    await flushPromises()
    await wrapper.find('[data-testid=relocate]').trigger('click')
    expect(game.relocating).toBe(camp.id)
    expect(wrapper.find('[data-testid=relocation-hint]').text()).toMatch(/Clic droit/)
    expect(wrapper.find('[data-testid=relocate]').text()).toBe('Annuler')
    // Le clic droit donne le site au moteur, qui refuse (ce n'est pas un village pour lui).
    await game.moveSelectedTo(camp.x + 20, camp.y)
    await flushPromises()
    expect(game.relocating).toBeNull()
    expect(game.error).toMatch(/village/)
    // Choisir un autre campement annule aussi l'attente.
    game.startRelocation(camp.id)
    game.selectCamp(null)
    expect(game.relocating).toBeNull()
  })

  it('un clic sur un campement le choisit : on voit ce qu’il peut devenir', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'camp-choisi', randomStart: false, width: 128, height: 64 })
    const wrapper = mount(SelectionBar)
    const camp = game.view!.camps.find((c) => c.mine)!
    game.selectCamp(camp.id)
    await flushPromises()
    const panel = wrapper.find('[data-testid=camp-selection]')
    expect(panel.text()).toContain('Bande')
    // Sans agriculture, le village est refusé, et la raison est dite.
    expect(wrapper.find('[data-testid=camp-upgrade]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid=camp-why]').text()).toMatch(/Agriculture/)
    // Plus d'éclaireur ni de chasseur à former : la bande fait tout elle-même.
    expect(wrapper.find('[data-testid=camp-scout]').exists()).toBe(false)
    expect(wrapper.find('[data-testid=camp-hunter]').exists()).toBe(false)
    game.selectCamp(null)
    await flushPromises()
    expect(wrapper.find('[data-testid=camp-selection]').exists()).toBe(false)
  })

  it('retour au menu : plus d’erreur ni de sélection', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'menu', randomStart: false, width: 128, height: 64 })
    game.selectCamp(game.view!.camps[0]!.id)
    await game.moveSelectedTo(-5, -5)
    expect(game.error).not.toBeNull()
    game.quit()
    expect(game.error).toBeNull()
    expect(game.selectedCamp).toBeNull()
    expect(game.world).toBeNull()
  })

  it('un refus se ferme avec le bouton', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'fermer', randomStart: false, width: 128, height: 64 })
    const wrapper = mount(GameScreen, { global: { stubs: { MapView: true } } })
    game.selectCamp(game.view!.camps[0]!.id)
    await game.moveSelectedTo(-5, -5)
    await flushPromises()
    await wrapper.find('[data-testid=notice] button').trigger('click')
    expect(game.error).toBeNull()
  })

  it('ignore la réponse d’une commande arrivée après le retour au menu', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'tardif', randomStart: false, width: 128, height: 64 })
    game.selectCamp(game.view!.camps[0]!.id)
    const pending = game.moveSelectedTo(-5, -5)
    game.quit()
    await pending
    expect(game.error).toBeNull()
  })

  it('montre un message du jeu (bande qui renonce), puis l’efface seul', async () => {
    vi.useFakeTimers()
    // Client en mémoire dont on peut pousser une vue à la main.
    let push: ((view: GameView) => void) | null = null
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
    await game.newGame({ seed: 'avis-jeu', randomStart: false, width: 128, height: 64 })
    const wrapper = mount(GameScreen, { global: { stubs: { MapView: true } } })
    push!({ ...game.view!, notices: ['La bande s’arrête : aucun chemin connu.'] })
    await flushPromises()
    expect(wrapper.find('[data-testid=notice]').text()).toContain('La bande s’arrête')
    vi.advanceTimersByTime(TOAST_MS + 100)
    await flushPromises()
    expect(wrapper.find('[data-testid=notice]').exists()).toBe(false)
  })

  it('la planche des savoirs lance une invention, puis en met en file', async () => {
    const game = useGameStore()
    await game.newGame({
      seed: 'inventer',
      randomStart: false,
      width: 128,
      height: 64,
      secrets: false,
    })
    const panel = mount(InventionsPanel)
    const plate = mount(TreePlate)
    expect(plate.find('[data-testid=tree]').exists()).toBe(false)
    await panel.find('[data-testid=open-tree]').trigger('click')
    expect(plate.find('[data-testid=tree]').exists()).toBe(true)
    // Les quatre ères en colonnes, la première atteinte.
    expect(plate.find('[data-testid=era-paleolithique]').classes()).toContain('now')
    expect(plate.find('[data-testid=gate-neolithique]').text()).toContain('Agriculture + 4 savoirs')
    // Un savoir faute de matériaux, puis un savoir dont le prérequis manque.
    await plate.find('[data-testid=tree-lance]').trigger('click')
    const action = plate.find('[data-testid=tree-action]')
    expect(action.attributes('disabled')).toBeDefined()
    expect(plate.find('[data-testid=tree-why]').text()).toBe('Il faut 15 silex')
    // La lance naît de la chasse, et son rang se tire avec un dé tant qu'aucun atout n'aide.
    expect(plate.find('[data-testid=tree-practice]').text()).toContain('Pratique : chasser')
    expect(plate.find('[data-testid=tree-dice]').text()).toContain('avec 1 dé')
    // Un savoir déjà fait se perfectionne, avec un dé de plus.
    const panier = game.view!.inventions.find((i) => i.kind === 'panier')!
    Object.assign(panier, { rank: 'D', dice: 2, diceReasons: ['perfectionner'] })
    await plate.find('[data-testid=tree-panier]').trigger('click')
    expect(plate.find('[data-testid=tree-action]').text()).toBe('Perfectionner')
    expect(plate.find('[data-testid=tree-dice]').text()).toContain('2 dés (perfectionner)')
    Object.assign(panier, { rank: null, dice: 1, diceReasons: [] })
    await plate.find('[data-testid=tree-fumage]').trigger('click')
    // Un savoir à prérequis se cherche avec eux : les étapes sont annoncées et numérotées.
    expect(plate.find('[data-testid=tree-action]').text()).toBe('Chercher avec 1 prérequis')
    expect(plate.find('[data-testid=tree-path]').text()).toMatch(/Feu maîtrisé.*Fumage/)
    expect(plate.find('[data-testid=tree-step-feu]').text()).toBe('1')
    expect(plate.find('[data-testid=tree-req-feu]').classes()).toContain('missing')
    // On lance le feu, puis le fumage se met en file derrière lui.
    await plate.find('[data-testid=tree-feu]').trigger('click')
    expect(plate.find('[data-testid=tree-action]').text()).toBe('Inventer')
    await plate.find('[data-testid=tree-action]').trigger('click')
    await flushPromises()
    expect(game.view!.inventions.find((i) => i.kind === 'feu')!.progress).toBe(0)
    expect(panel.find('[data-testid=research-current]').text()).toContain('Feu maîtrisé')
    await plate.find('[data-testid=tree-fumage]').trigger('click')
    expect(plate.find('[data-testid=tree-action]').text()).toBe('Mettre en file')
    await plate.find('[data-testid=tree-action]').trigger('click')
    await flushPromises()
    expect(panel.find('[data-testid=research-queue]').text()).toContain('Fumage')
    expect(plate.find('[data-testid=tree-action]').text()).toBe('Retirer de la file')
    await panel.find('[data-testid=unqueue-fumage]').trigger('click')
    await flushPromises()
    expect(panel.find('[data-testid=research-queue]').exists()).toBe(false)
    // Échap referme la planche.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))
    await flushPromises()
    expect(plate.find('[data-testid=tree]').exists()).toBe(false)
    plate.unmount()
  })

  it('planche : un clic choisit, un second relâche, un double-clic cherche prérequis compris', async () => {
    const game = useGameStore()
    await game.newGame({
      seed: 'inventer',
      randomStart: false,
      width: 128,
      height: 64,
      secrets: false,
    })
    game.toggleTree(true)
    const plate = mount(TreePlate)
    const node = () => plate.find('[data-testid=tree-fumage]')
    expect(plate.find('[data-testid=tree-feu]').attributes('data-state')).toBe('open')
    expect(node().attributes('data-state')).toBe('locked')
    expect(node().text()).toContain('1 avant')
    await node().trigger('click')
    expect(node().classes()).toContain('sel')
    expect(plate.find('[data-testid=tree-detail]').text()).toContain('Fumage')
    await node().trigger('click')
    expect(node().classes()).not.toContain('sel')
    expect(plate.find('[data-testid=tree-action]').exists()).toBe(false)
    // Le second clic d'un double-clic est ignoré ; le double-clic choisit et cherche.
    const click = async (detail: number) => {
      node().element.dispatchEvent(new MouseEvent('click', { detail, bubbles: true }))
      await flushPromises()
    }
    await click(1)
    await click(2)
    expect(node().classes()).toContain('sel')
    await node().trigger('dblclick')
    await flushPromises()
    expect(game.view!.inventions.find((i) => i.kind === 'feu')!.progress).toBe(0)
    expect(game.view!.inventions.find((i) => i.kind === 'fumage')!.queued).toBe(1)
    expect(node().attributes('data-state')).toBe('queued')
    // File vide avant : rien n'a été remplacé, pas de message.
    expect(plate.find('[data-testid=tree-toast]').exists()).toBe(false)
    // Un double-clic sur un savoir en file ne le retire pas.
    await node().trigger('dblclick')
    await flushPromises()
    expect(game.view!.inventions.find((i) => i.kind === 'fumage')!.queued).toBe(1)
    // En cours et en file : des bandes défilent sur le savoir.
    expect(plate.find('[data-testid=tree-busy-feu]').exists()).toBe(true)
    expect(plate.find('[data-testid=tree-busy-fumage]').exists()).toBe(true)
    expect(plate.find('[data-testid=tree-busy-panier]').exists()).toBe(false)
    // Un double-clic sur un autre savoir est une nouvelle recherche : la file est remplacée,
    // la recherche en cours continue.
    await plate.find('[data-testid=tree-propulseur]').trigger('dblclick')
    await flushPromises()
    const queue = game.view!.inventions.filter((i) => i.queued !== null).map((i) => i.kind)
    expect(queue.sort()).toEqual(['lance', 'propulseur'])
    expect(game.view!.inventions.find((i) => i.kind === 'feu')!.progress).not.toBeNull()
    expect(plate.find('[data-testid=tree-busy-fumage]').exists()).toBe(false)
    // Le joueur est prévenu de ce qui a quitté la file.
    expect(plate.find('[data-testid=tree-toast]').text()).toBe('File remplacée : Fumage retiré.')
    plate.unmount()
  })

  it('planche : un chemin trop long pour la file n’en lance que le début, et le dit', async () => {
    const game = useGameStore()
    await game.newGame({
      seed: 'inventer',
      randomStart: false,
      width: 128,
      height: 64,
      secrets: false,
    })
    game.toggleTree(true)
    const plate = mount(TreePlate)
    await plate.find('[data-testid=tree-bronze]').trigger('click')
    expect(plate.find('[data-testid=tree-overflow]').text()).toContain('relancez ensuite')
    expect(plate.find('[data-testid=tree-path] li.later').exists()).toBe(true)
    plate.unmount()
  })

  it('planche : un clic dans le vide relâche le savoir, pas un clic dans sa fiche', async () => {
    const game = useGameStore()
    await game.newGame({
      seed: 'inventer',
      randomStart: false,
      width: 128,
      height: 64,
      secrets: false,
    })
    game.toggleTree(true)
    const plate = mount(TreePlate)
    const node = () => plate.find('[data-testid=tree-fumage]')
    await node().trigger('click')
    // Un clic dans la fiche (texte, étapes) garde le savoir choisi.
    await plate.find('[data-testid=tree-path]').trigger('click')
    expect(node().classes()).toContain('sel')
    // Un clic dans le vide de la planche (fond, bandes) le relâche.
    await plate.find('.band').trigger('click')
    expect(node().classes()).not.toContain('sel')
    expect(plate.find('[data-testid=tree-action]').exists()).toBe(false)
    await node().trigger('click')
    await plate.find('.top').trigger('click')
    expect(node().classes()).not.toContain('sel')
    // La planche reste ouverte.
    expect(plate.find('[data-testid=tree]').exists()).toBe(true)
    plate.unmount()
  })

  it('planche : un savoir secret montre « ? » et son indice, sa fiche dit comment le découvrir', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'secrets', randomStart: false, width: 128, height: 64 })
    game.toggleTree(true)
    const plate = mount(TreePlate)
    const harpon = plate.find('[data-testid=tree-harpon]')
    expect(harpon.attributes('data-state')).toBe('secret')
    expect(harpon.find('.name').text()).toBe('?')
    expect(harpon.find('.sub').text()).toBe('pêcher')
    expect(plate.find('[data-testid=tree-feu]').attributes('data-state')).not.toBe('secret')
    await harpon.trigger('click')
    const detail = plate.find('[data-testid=tree-detail]')
    expect(detail.find('h3').text()).toBe('Savoir secret')
    expect(plate.find('[data-testid=tree-discover]').text()).toContain('Pêcher')
    expect(detail.text()).not.toContain('Harpon')
    expect(plate.find('[data-testid=tree-dice]').exists()).toBe(false)
    expect(plate.find('[data-testid=tree-action]').attributes('disabled')).toBeDefined()
    expect(plate.find('[data-testid=tree-action]').text()).toBe('Encore secret')
    // Le ruban de pratique ne trahit pas un savoir secret.
    Object.assign(
      game.view!.inventions.find((i) => i.kind === 'harpon')!,
      { practiced: 0.3 },
    )
    Object.assign(
      game.view!.inventions.find((i) => i.kind === 'feu')!,
      { practiced: 0.3 },
    )
    // Choisir un autre savoir redessine la planche.
    await plate.find('[data-testid=tree-feu]').trigger('click')
    expect(plate.find('[data-testid=tree-head-harpon]').exists()).toBe(false)
    expect(plate.find('[data-testid=tree-head-feu]').exists()).toBe(true)
    plate.unmount()
  })
})

describe('lavis des moissons', () => {
  it('se montre seul quand des colons choisis cherchent où s’installer', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'filtres', randomStart: false, width: 128, height: 64 })
    const wrapper = mount(FieldsLegend)
    expect(game.mapWash).toBe('aucun')
    expect(wrapper.find('[data-testid=fields-legend]').exists()).toBe(false)
    const view = game.view!
    game.view = {
      ...view,
      camps: view.camps.map((c) => ({ ...c, band: c.band && { ...c.band, settlers: true } })),
    }
    await flushPromises()
    expect(game.mapWash).toBe('champs')
    expect(wrapper.find('[data-testid=fields-legend]').text()).toContain('par mois de moisson')
    game.selectCamp(null)
    await flushPromises()
    expect(wrapper.find('[data-testid=fields-legend]').exists()).toBe(false)
  })
})

describe('fin de partie', () => {
  it('montre l’objectif et le score', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'objectif', randomStart: false, width: 128, height: 64 })
    const wrapper = mount(GoalsPanel)
    expect(wrapper.text()).toContain('Objectif du Paléolithique')
    expect(wrapper.find('ul').findAll('li')).toHaveLength(3)
    expect(wrapper.find('li').text()).toMatch(/Habitants\s*12 \/ 40/)
    expect(wrapper.find('[data-testid=challenges]').findAll('li')).toHaveLength(3)
    expect(Number(wrapper.find('[data-testid=score]').text())).toBe(game.view!.score)
  })

  it('un clic sur une voie de victoire montre ce qui manque et comment avancer', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'voies', randomStart: false, width: 128, height: 64 })
    const temples = { label: 'Grands temples', have: 1, need: 5, done: false, hint: 'Gardez.' }
    const inventions = { label: 'Savoirs', have: 9, need: 9, done: true, hint: 'Cherchez.' }
    game.view = {
      ...game.view!,
      victories: [
        {
          id: 'savoir',
          name: 'Les sages',
          years: 30,
          held: 0,
          met: false,
          contest: null,
          repairLeft: null,
          steps: [inventions, temples],
        },
      ],
    }
    const wrapper = mount(GoalsPanel)
    const row = wrapper.find('[data-testid=victory-savoir]')
    expect(row.text()).toContain('1 / 2 conditions')
    expect(wrapper.find('[data-testid=victory-detail]').exists()).toBe(false)
    await row.trigger('click')
    const detail = wrapper.find('[data-testid=victory-detail]')
    expect(detail.text()).toContain('30 ans de suite')
    expect(detail.text()).toContain('Gardez.')
    // Une condition remplie n'a plus besoin de conseil.
    expect(detail.text()).not.toContain('Cherchez.')
    await row.trigger('click')
    expect(wrapper.find('[data-testid=victory-detail]').exists()).toBe(false)
  })

  it('le bilan d’ère se ferme pour de bon, une défaite ne propose que le menu', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'fin', randomStart: false, width: 128, height: 64 })
    const wrapper = mount(OutcomeDialog)
    expect(wrapper.find('[data-testid=report]').exists()).toBe(false)
    const report = {
      era: 'du Paléolithique',
      dateLabel: '9 000 av. J.-C.',
      population: 40,
      inventions: 6,
      score: 1500,
    }
    game.view = { ...game.view!, paused: true, report }
    await flushPromises()
    expect(wrapper.find('h2').text()).toBe('Objectif du Paléolithique atteint')
    const sent = vi.spyOn(game, 'closeReport')
    await wrapper.find('[data-testid=keep-playing]').trigger('click')
    await flushPromises()
    expect(sent).toHaveBeenCalledOnce()
    game.view = { ...game.view!, report, outcome: ending('victory') }
    await flushPromises()
    expect(wrapper.find('h2').text()).toBe('Le peuple des sages')
    expect(wrapper.findAll('[data-testid=curves] figure')).toHaveLength(3)
    const closed = vi.spyOn(game, 'closeEnding')
    await wrapper.find('[data-testid=keep-playing]').trigger('click')
    await flushPromises()
    expect(closed).toHaveBeenCalledOnce()
    // Victoire fermée : le bilan d'ère reprend sa place.
    game.view = { ...game.view!, report, outcome: ending('victory', true) }
    await flushPromises()
    expect(wrapper.find('[data-testid=report]').exists()).toBe(true)
    const defeat = ending('defeat')
    game.view = { ...game.view!, report, outcome: defeat }
    await flushPromises()
    expect(wrapper.find('h2').text()).toBe('Défaite')
    expect(wrapper.find('[data-testid=keep-playing]').exists()).toBe(false)
    await wrapper.findAll('button').at(-1)!.trigger('click')
    expect(game.world).toBeNull()
  })
})

describe('peuples voisins', () => {
  it('le panneau n’apparaît qu’après une rencontre, et ses boutons passent par le client', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'voisinage', randomStart: false, width: 128, height: 64 })
    const wrapper = mount(PeoplesPanel)
    expect(wrapper.find('[data-testid=peoples]').exists()).toBe(false)
    const people = {
      id: 7,
      name: 'Peuple du Héron',
      population: 40,
      relation: 0,
      temper: { name: 'Pacifique', hint: 'Pille rarement.' },
      mood: 'Neutre',
      ally: null,
      giftCost: '30 rations',
      giftBlocked: null,
      trade: '10 silex → 25 rations',
      tradeBlocked: 'Ils ne vous font pas assez confiance',
      buys: [] as PeopleView['buys'],
      tension: 'Vos campements sont trop proches des leurs',
    }
    game.view = { ...game.view!, peoples: [people] }
    await flushPromises()
    expect(wrapper.find('[data-testid=people-7]').text()).toContain('Neutre (0)')
    // Sans monnaie, pas d'achats.
    expect(wrapper.find('[data-testid=buy-cuivre]').exists()).toBe(false)
    expect(wrapper.find('[data-testid=trade]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid=tension]').text()).toMatch(/trop proches/)
    await wrapper.find('[data-testid=gift]').trigger('click')
    await flushPromises()
    // Le moteur ne connaît pas ce peuple : il refuse, et le refus s'affiche.
    expect(game.error).toBe('Peuple inconnu')
  })

  it('avec la monnaie, on achète cuivre et étain par le client', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'marché', randomStart: false, width: 128, height: 64 })
    const wrapper = mount(PeoplesPanel)
    const people: PeopleView = {
      id: 7,
      name: 'Peuple du Héron',
      population: 40,
      relation: 30,
      temper: { name: 'Pacifique', hint: 'Pille rarement.' },
      mood: 'Amical',
      ally: null,
      giftCost: '30 rations',
      giftBlocked: null,
      trade: '10 silex → 30 rations',
      tradeBlocked: null,
      buys: [
        { kind: 'cuivre', name: 'Cuivre', price: '33 rations → 4 cuivre', blocked: null },
        {
          kind: 'etain',
          name: 'Étain',
          price: '33 rations → 4 étain',
          blocked: 'Un seul présent ou échange par mois',
        },
      ],
      tension: null,
    }
    game.view = { ...game.view!, peoples: [people] }
    await flushPromises()
    expect(wrapper.find('[data-testid=buy-etain]').attributes('disabled')).toBeDefined()
    await wrapper.find('[data-testid=buy-cuivre]').trigger('click')
    await flushPromises()
    // Le moteur refuse (pas de monnaie dans cette partie), et le refus s'affiche.
    expect(game.error).toBe('Il faut la monnaie')
  })
})

describe('villages', () => {
  it('le bouton n’apparaît qu’une fois un village possible, et passe par le client', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'hameau', randomStart: false, width: 128, height: 64 })
    const wrapper = mount(TopBar)
    expect(wrapper.find('[data-testid=build-village]').exists()).toBe(false)
    const tribe = { ...game.view!.tribe, farming: true, villageBlocked: null }
    game.view = { ...game.view!, tribe }
    await flushPromises()
    const button = wrapper.find('[data-testid=build-village]')
    expect(button.attributes('disabled')).toBeUndefined()
    await button.trigger('click')
    await flushPromises()
    // Le moteur refuse (pas d'agriculture) : le refus s'affiche, rien n'a été bâti en douce.
    expect(game.error).toMatch(/Agriculture/)
  })
})

describe('sauvegarde automatique', () => {
  afterEach(() => vi.useRealTimers())

  it('range la partie en quittant, puis la reprend depuis l’accueil, en pause', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'reprise', randomStart: false, width: 128, height: 64 })
    await game.setPaused(false)
    scheduler.advance(8000)
    const tick = game.view!.tick
    const dateLabel = game.view!.dateLabel
    expect(tick).toBeGreaterThan(0)
    game.quit()
    expect(game.world).toBeNull()
    await flushPromises()
    expect(slot.summary()).toEqual({ seed: 'reprise', dateLabel, savedAt: 0 })

    const wrapper = mount(StartScreen)
    expect(wrapper.find('[data-testid=resume]').text()).toContain('reprise')
    await wrapper.find('[data-testid=resume]').trigger('click')
    await flushPromises()
    expect(game.world?.seed).toBe('reprise')
    expect(game.view!.tick).toBe(tick)
    expect(game.view!.paused).toBe(true)
  })

  it('sauvegarde d’elle-même à intervalle régulier', async () => {
    vi.useFakeTimers()
    const game = useGameStore()
    await game.newGame({ seed: 'minuterie', randomStart: false, width: 128, height: 64 })
    expect(slot.read()).toBeNull()
    await vi.advanceTimersByTimeAsync(AUTOSAVE_MS)
    expect(slot.read()?.options.seed).toBe('minuterie')
    expect(game.savedGame?.seed).toBe('minuterie')
  })

  it('une partie de mesure ne remplace pas la sauvegarde du joueur', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'mesure', randomStart: false, width: 128, height: 64 }, false)
    await game.saveNow()
    game.quit()
    await flushPromises()
    expect(slot.read()).toBeNull()
  })

  it('une défaite efface la sauvegarde', async () => {
    let push: ((view: GameView) => void) | null = null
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
    await game.newGame({ seed: 'perdue', randomStart: false, width: 128, height: 64 })
    await game.saveNow()
    expect(slot.read()).not.toBeNull()
    push!({ ...game.view!, outcome: ending('defeat') })
    expect(slot.read()).toBeNull()
    expect(game.savedGame).toBeNull()
    await game.saveNow()
    expect(slot.read()).toBeNull()
  })

  it('une sauvegarde illisible est gardée, avec un message', async () => {
    const game = useGameStore()
    slot.write({ version: -1, options: { seed: 'vieille' } } as never, 'hier')
    await game.resume()
    expect(game.world).toBeNull()
    expect(game.error).toMatch(/illisible/)
    expect(slot.read()).not.toBeNull()
  })
})

describe('lecture des campements', () => {
  it('ouvre la fiche « Pourquoi ? » depuis le campement choisi, et la referme', async () => {
    const game = useGameStore()
    await game.newGame({ seed: 'fiche', randomStart: false, width: 128, height: 64 })
    const bar = mount(SelectionBar)
    const sheet = mount(CampSheet)
    expect(sheet.find('[data-testid=camp-sheet]').exists()).toBe(false)
    await bar.find('[data-testid=camp-why-sheet]').trigger('click')
    expect(sheet.find('[data-testid=sheet-births]').text()).toMatch(/naissance/)
    expect(sheet.find('[data-testid=sheet-balance]').exists()).toBe(true)
    await sheet.find('[aria-label=Fermer]').trigger('click')
    expect(sheet.find('[data-testid=camp-sheet]').exists()).toBe(false)
  })

  it('liste les campements, et un clic choisit et montre', async () => {
    localStorage.removeItem('nkg-ages.camps-deplies')
    const game = useGameStore()
    await game.newGame({ seed: 'liste', randomStart: false, width: 128, height: 64 })
    const list = mount(CampList)
    expect(list.findAll('[data-testid=camp-row]')).toHaveLength(0)
    await list.find('[data-testid=camp-list-toggle]').trigger('click')
    const rows = list.findAll('[data-testid=camp-row]')
    expect(rows).toHaveLength(1)
    const camp = game.view!.camps.find((c) => c.mine)!
    expect(rows[0]!.text()).toContain(camp.name)
    game.selectCamp(null)
    await rows[0]!.trigger('click')
    expect(game.selectedCamp).toBe(camp.id)
    expect(game.focus).toMatchObject({ x: camp.x, y: camp.y })
  })
})
