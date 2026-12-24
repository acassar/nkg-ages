import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { createBot } from '@/bot/bot'
import {
  BUILDING_EFFECTS,
  BUILDING_KINDS,
  BUILDING_PLACES,
  BUILDING_RULES,
} from '@/engine/content/buildings'
import {
  applyCommand,
  campCapacity,
  campDefense,
  cannotConstruct,
  createGame,
  inventionBoost,
  step,
  type Camp,
  type GameState,
} from '@/engine/game'
import { exposedWork } from '@/engine/game/raids'
import { loadGame, saveGame } from '@/engine/save/save'
import { PLAYER } from '@/engine/territory/territory'
import { buildGameView } from '@/views/selectors'
import { home } from '../home'

const options = {
  seed: 'batiments',
  randomStart: false,
  width: 192,
  height: 96,
  rareEvents: false,
}

/** Partie dont le premier campement est un village bien pourvu. */
function town(city = false): { g: GameState; camp: Camp } {
  const g = createGame(options)
  const camp = home(g) && g.camps.find((c) => c.owner === PLAYER)!
  camp.village = true
  camp.city = city
  camp.members = 40
  camp.larder!.food = 1000
  g.tribe.materials = { silex: 500 }
  return { g, camp }
}

const build = (g: GameState, camp: Camp, building: (typeof BUILDING_KINDS)[number]) =>
  applyCommand(g, { type: 'construct', campId: camp.id, building })

describe('bâtiments de village', () => {
  it('se paient en vivres du village et en silex de la tribu, une fois chacun', () => {
    const { g, camp } = town()
    expect(build(g, camp, 'atelier')).toEqual({ ok: true })
    expect(camp.larder!.food).toBe(1000 - BUILDING_RULES.atelier.food)
    expect(g.tribe.materials.silex).toBe(500 - BUILDING_RULES.atelier.cost.silex!)
    expect(build(g, camp, 'atelier')).toEqual({ ok: false, reason: 'Déjà bâti' })
  })

  it('refuse sans vivres, sans silex ou hors d’un village', () => {
    const { g, camp } = town()
    camp.larder!.food = 10
    expect(cannotConstruct(g, camp.id, 'grenier')).toMatch(/rations/)
    camp.larder!.food = 1000
    g.tribe.materials.silex = 0
    expect(cannotConstruct(g, camp.id, 'palissade')).toMatch(/silex/)
    camp.village = false
    expect(cannotConstruct(g, camp.id, 'grenier')).toBe('Aucun village choisi')
  })

  it('un village a deux places, une cité une de plus', () => {
    const { g, camp } = town()
    expect(build(g, camp, 'grenier').ok).toBe(true)
    expect(build(g, camp, 'atelier').ok).toBe(true)
    expect(cannotConstruct(g, camp.id, 'sanctuaire')).toMatch(/place/)
    camp.city = true
    expect(build(g, camp, 'sanctuaire').ok).toBe(true)
    expect(cannotConstruct(g, camp.id, 'palissade')).toMatch(/place/)
  })

  it('le grenier agrandit la réserve et la préserve', () => {
    const { g, camp } = town()
    const before = campCapacity(g, camp)
    camp.buildings = ['grenier']
    expect(campCapacity(g, camp)).toBeGreaterThan(before)
    const spoiled = (grenier: boolean) => {
      const t = town()
      t.camp.buildings = grenier ? ['grenier'] : []
      for (let k = 0; k < 8; k++) step(t.g)
      return t.camp.larder!.lastSpoiled / (t.camp.larder!.food + t.camp.larder!.lastSpoiled)
    }
    expect(spoiled(true)).toBeLessThan(spoiled(false) * BUILDING_EFFECTS.grenierSpoilage)
  })

  it('les ateliers avancent les inventions, jusqu’au plafond', () => {
    const { g, camp } = town()
    const bare = inventionBoost(g)
    camp.buildings = ['atelier']
    expect(inventionBoost(g)).toBeCloseTo(bare + BUILDING_EFFECTS.atelierWork)
    for (let k = 0; k < 30; k++) g.camps.push({ ...camp, id: 1000 + k })
    expect(inventionBoost(g)).toBeLessThanOrEqual(bare + BUILDING_EFFECTS.atelierWorkMax + 1e-9)
  })

  it('la palissade défend, les remparts la remplacent', () => {
    const { g, camp } = town()
    const bare = campDefense(g, camp)
    expect(build(g, camp, 'palissade').ok).toBe(true)
    expect(campDefense(g, camp)).toBeCloseTo(bare * BUILDING_EFFECTS.palissadeDefense)
    g.inventions.ranks.brique = 'C'
    expect(applyCommand(g, { type: 'buildWork', campId: camp.id, work: 'rempart' }).ok).toBe(true)
    expect(camp.buildings).toEqual([])
    expect(cannotConstruct(g, camp.id, 'palissade')).toMatch(/remparts/)
  })

  it('des pillards vainqueurs brûlent un ouvrage d’abord, puis un bâtiment', () => {
    const { camp } = town()
    camp.buildings = ['palissade', 'grenier']
    expect(exposedWork(camp)).toBe('grenier')
    camp.works = ['rempart']
    expect(exposedWork(camp)).toBe('rempart')
  })

  it('la vue les propose et la sauvegarde les garde', () => {
    const { g, camp } = town()
    build(g, camp, 'sanctuaire')
    const view = buildGameView(g).camps.find((c) => c.id === camp.id)!
    expect(view.buildings).toMatchObject({ places: BUILDING_PLACES.village, used: 1 })
    expect(view.buildings!.options.map((o) => o.id)).toEqual(BUILDING_KINDS)
    const back = loadGame(JSON.parse(JSON.stringify(saveGame(g))))
    expect(back.camps.find((c) => c.id === camp.id)!.buildings).toEqual(['sanctuaire'])
  })

  it('le robot bâtit sans dépasser les places', () => {
    const { g, camp } = town()
    createBot('batiments').play(g)
    expect(camp.buildings).toEqual(['grenier', 'atelier'])
  })

  it('quelles que soient les commandes, ni place dépassée, ni doublon, ni dette', () => {
    const command = fc.record({
      building: fc.constantFrom(...BUILDING_KINDS),
      city: fc.boolean(),
      food: fc.integer({ min: 0, max: 400 }),
      silex: fc.integer({ min: 0, max: 100 }),
    })
    const { g, camp } = town()
    fc.assert(
      fc.property(fc.array(command, { maxLength: 12 }), (commands) => {
        camp.buildings = []
        camp.city = false
        for (const c of commands) {
          camp.city ||= c.city
          camp.larder!.food = c.food
          g.tribe.materials.silex = c.silex
          build(g, camp, c.building)
          const built = camp.buildings!
          const places = camp.city ? BUILDING_PLACES.city : BUILDING_PLACES.village
          expect(built.length).toBeLessThanOrEqual(places)
          expect(new Set(built).size).toBe(built.length)
          expect(camp.larder!.food).toBeGreaterThanOrEqual(0)
          expect(g.tribe.materials.silex).toBeGreaterThanOrEqual(0)
        }
      }),
    )
  })
})
