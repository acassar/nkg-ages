import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { INVENTION_KINDS, INVENTION_RULES } from '@/engine/content/inventions'
import { PERSONALITY_KINDS } from '@/engine/content/personalities'
import { CROWDING_RULES, WORK_KINDS, WORK_RULES } from '@/engine/content/works'
import {
  applyCommand,
  campCrowding,
  campDefense,
  cannotBuildWork,
  createGame,
  currentScore,
  inventionDice,
  personalityOf,
  poolLarders,
  refreshFertility,
  step,
  type Camp,
  type GameState,
} from '@/engine/game'
import { Biome } from '@/engine/content/biomes'
import { Visibility } from '@/engine/fog/fog'
import { workPerMonth } from '@/engine/inventions/inventions'
import { personalityKind } from '@/engine/peoples/personality'
import { loadGame, saveGame } from '@/engine/save/save'
import { PLAYER } from '@/engine/territory/territory'
import { comfortOf, crowdingFactor } from '@/engine/works/crowding'
import { buildGameView } from '@/views/selectors'
import { home } from '../home'

const options = {
  seed: 'antiquite',
  randomStart: false,
  width: 320,
  height: 160,
  rareEvents: false,
}

/** Partie dont le premier campement est un village bien pourvu en matériaux. */
function town(city = false): { g: GameState; camp: Camp } {
  const g = createGame(options)
  const camp = home(g) && g.camps.find((c) => c.owner === PLAYER)!
  camp.village = true
  camp.city = city
  g.tribe.materials = { silex: 1000, cuivre: 100 }
  return { g, camp }
}

describe('ouvrages', () => {
  it('il faut le savoir, puis les matériaux ; on ne bâtit qu’une fois', () => {
    const { g, camp } = town()
    expect(cannotBuildWork(g, camp.id, 'rempart')).toMatch(/Brique/)
    g.inventions.ranks.brique = 'C'
    g.tribe.materials.silex = 10
    expect(cannotBuildWork(g, camp.id, 'rempart')).toMatch(/silex/)
    g.tribe.materials.silex = 100
    const build = { type: 'buildWork', campId: camp.id, work: 'rempart' } as const
    expect(applyCommand(g, build)).toEqual({ ok: true })
    expect(g.tribe.materials.silex).toBe(100 - WORK_RULES.rempart.cost.silex!)
    expect(applyCommand(g, build)).toEqual({ ok: false, reason: 'Déjà bâti' })
  })

  it('le temple et l’aqueduc demandent une cité', () => {
    const { g, camp } = town()
    g.inventions.ranks.mathematiques = 'C'
    g.inventions.ranks.aqueduc = 'C'
    expect(cannotBuildWork(g, camp.id, 'temple')).toBe('Il faut une cité')
    camp.city = true
    const before = currentScore(g)
    expect(applyCommand(g, { type: 'buildWork', campId: camp.id, work: 'temple' }).ok).toBe(true)
    expect(currentScore(g)).toBeGreaterThan(before)
  })

  it('les remparts renforcent la défense', () => {
    const { g, camp } = town()
    camp.members = 100
    const bare = campDefense(g, camp)
    camp.works = ['rempart']
    expect(campDefense(g, camp)).toBeCloseTo(bare * 1.5)
  })

  it('la vue propose les ouvrages permis, et la sauvegarde les garde', () => {
    const { g, camp } = town(true)
    const view = () => buildGameView(g).camps.find((c) => c.id === camp.id)!
    expect(view().works).toEqual([])
    for (const k of WORK_KINDS) g.inventions.ranks[WORK_RULES[k].requires] = 'C'
    expect(view().works!.map((w) => w.id)).toEqual(WORK_KINDS)
    camp.works = ['aqueduc']
    const back = loadGame(JSON.parse(JSON.stringify(saveGame(g))))
    expect(back.camps.find((c) => c.id === camp.id)!.works).toEqual(['aqueduc'])
  })
})

describe('entassement', () => {
  it('un village trop peuplé voit moins de naissances ; cité et aqueduc font de la place', () => {
    const { g, camp } = town()
    camp.members = CROWDING_RULES.village + 60
    const tight = campCrowding(g, camp)
    expect(tight).toBeLessThan(1)
    camp.city = true
    expect(campCrowding(g, camp)).toBe(1)
    expect(comfortOf({ city: true, works: ['aqueduc'] })).toBeGreaterThan(comfortOf({ city: true }))
    camp.city = false
    camp.village = false
    expect(campCrowding(g, camp)).toBe(1)
  })

  it('le frein reste entre le plancher et 1, et ne fait que croître avec la foule', () => {
    fc.assert(
      fc.property(fc.nat(5000), fc.nat(500), fc.integer({ min: 1, max: 800 }), (n, more, room) => {
        const f = crowdingFactor(n, room)
        expect(f).toBeGreaterThanOrEqual(CROWDING_RULES.floor)
        expect(f).toBeLessThanOrEqual(1)
        expect(crowdingFactor(n + more, room)).toBeLessThanOrEqual(f)
      }),
    )
  })
})

describe('savoirs de l’Antiquité', () => {
  it('huit savoirs de plus, tous après l’écriture ou en métaux', () => {
    const late = INVENTION_KINDS.filter((k) => INVENTION_RULES[k].era === 'antiquite')
    expect(late).toHaveLength(10)
  })

  it('une foule cherche moins vite par tête', () => {
    expect(workPerMonth(300)).toBe(31)
    expect(workPerMonth(1500)).toBe(61)
  })

  it('la voile rapporte le dessin des côtes, quand on la découvre', () => {
    const g = createGame(options)
    const unknownShore = () =>
      [...g.shore].filter((s, i) => s && g.fog.cells[i] === Visibility.Unknown).length
    expect(unknownShore()).toBeGreaterThan(0)
    g.inventions.ranks.ecriture = 'C'
    g.inventions.ranks.pirogue = 'C'
    g.inventions.current = { kind: 'voile', progress: 999, work: 1000 }
    while (g.inventions.current) step(g)
    expect(unknownShore()).toBe(0)
  })

  it('le fer défriche la forêt', () => {
    const g = createGame(options)
    const forest = g.world.biome.findIndex((b) => b === Biome.Forest)
    const before = g.fertility[forest]!
    g.inventions.ranks.fer = 'C'
    refreshFertility(g)
    expect(g.fertility[forest]!).toBeGreaterThan(before)
  })

  it('l’alphabet donne un dé de plus aux savoirs suivants', () => {
    const g = createGame(options)
    const before = inventionDice(g, 'lois').dice
    g.inventions.ranks.alphabet = 'C'
    expect(inventionDice(g, 'lois').dice).toBe(before + 1)
  })

  it('les lois font partager les réserves des villages, même éloignés', () => {
    const { g, camp } = town()
    camp.members = 50
    const far: Camp = { ...structuredClone(camp), id: 999, x: camp.x + 100 }
    far.larder!.food = 0
    camp.larder!.food = 100
    g.camps.push(far)
    poolLarders(g)
    expect(far.larder!.food).toBe(0)
    g.inventions.ranks.lois = 'C'
    poolLarders(g)
    expect(far.larder!.food).toBeCloseTo(50)
  })
})

describe('caractères des voisins', () => {
  it('déduits de la graine, et différents les uns des autres dans un monde', () => {
    fc.assert(
      fc.property(fc.string(), (seed) => {
        const kinds = [2, 3, 4].map((owner) => personalityKind(seed, owner))
        expect(new Set(kinds).size).toBe(3)
        for (const k of kinds) expect(PERSONALITY_KINDS).toContain(k)
      }),
    )
  })

  it('la vue les montre pour les peuples rencontrés', () => {
    const g = createGame(options)
    const p = g.peoples[0]!
    p.met = true
    expect(buildGameView(g).peoples[0]!.temper.name).toBe(personalityOf(g, p).name)
  })
})
