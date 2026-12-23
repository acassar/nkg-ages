import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { HUNT_RULES } from '@/engine/content/fauna'
import { RELATION_RULES } from '@/engine/content/relations'
import {
  applyCommand,
  cannotTrade,
  closeCamps,
  defendersIn,
  raid,
  type GameEvent,
  createGame,
  foodCapacity,
  moodOf,
  step,
  type GameState,
} from '@/engine/game'
import { loadGame, saveGame } from '@/engine/save/save'
import { createRng } from '@/engine/core/random'
import { PLAYER } from '@/engine/territory/territory'
import { buildGameView } from '@/views/selectors'
import { home } from '../home'

function run(g: GameState, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(g)
}

const options = { seed: 'voisins', randomStart: false, width: 320, height: 160, rareEvents: false }

/** Partie où le joueur a rencontré le premier peuple, avec de quoi donner et échanger. */
function neighbours(): GameState {
  const g = createGame(options)
  // Peuples sédentaires : leurs camps restent où on les pose (les bandes nomades, elles,
  // migreraient et changeraient les distances que ces tests mesurent).
  for (const p of g.peoples) p.settlesAt = 0
  for (const c of g.camps) if (c.owner !== PLAYER) c.village = true
  g.peoples[0]!.met = true
  g.peoples[0]!.tribe.food = 200
  home(g).food = 40
  g.tribe.materials.silex = 50
  return g
}

describe('relations', () => {
  it('un présent coûte des vivres et rapproche', () => {
    const g = neighbours()
    const p = g.peoples[0]!
    expect(applyCommand(g, { type: 'gift', people: p.owner })).toEqual({ ok: true })
    expect(home(g).food).toBe(40 - RELATION_RULES.giftFood)
    expect(p.relation).toBe(RELATION_RULES.giftRelation)
  })

  it('on ne traite pas avec un peuple jamais rencontré', () => {
    const g = neighbours()
    const stranger = g.peoples[1]
    if (!stranger) return
    expect(applyCommand(g, { type: 'gift', people: stranger.owner })).toEqual({
      ok: false,
      reason: 'Peuple inconnu',
    })
    expect(applyCommand(g, { type: 'gift', people: 99 })).toMatchObject({ ok: false })
  })

  it('l’échange demande de la confiance, du silex, et des réserves chez eux', () => {
    const g = neighbours()
    const p = g.peoples[0]!
    expect(cannotTrade(g, p)).toMatch(/confiance/)
    p.relation = RELATION_RULES.tradeMinRelation
    expect(cannotTrade(g, p)).toBeNull()
    g.tribe.materials.silex = RELATION_RULES.tradeSilex - 1
    expect(cannotTrade(g, p)).toMatch(/silex/)
    g.tribe.materials.silex = 50
    p.tribe.food = p.tribe.population
    expect(cannotTrade(g, p)).toMatch(/maigres/)
  })

  it('un échange fait passer le silex chez eux et les vivres chez nous, sans déborder', () => {
    const g = neighbours()
    const p = g.peoples[0]!
    p.relation = 50
    const theirs = p.tribe.food
    expect(applyCommand(g, { type: 'trade', people: p.owner })).toEqual({ ok: true })
    expect(g.tribe.materials.silex).toBe(50 - RELATION_RULES.tradeSilex)
    expect(p.tribe.food).toBe(theirs - RELATION_RULES.tradeFood)
    expect(home(g).food).toBeLessThanOrEqual(foodCapacity(g))
  })

  it('réserve pleine : l’échange est refusé, sans payer de silex pour rien', () => {
    const g = neighbours()
    const p = g.peoples[0]!
    p.relation = 50
    home(g).food = foodCapacity(g) - RELATION_RULES.tradeFood + 1
    const before = { silex: g.tribe.materials.silex, theirs: p.tribe.food, relation: p.relation }
    expect(applyCommand(g, { type: 'trade', people: p.owner })).toEqual({
      ok: false,
      reason: 'Vos réserves sont pleines',
    })
    expect(g.tribe.materials.silex).toBe(before.silex)
    expect(p.tribe.food).toBe(before.theirs)
    expect(p.relation).toBe(before.relation)
  })

  it('un seul présent ou échange par mois et par peuple', () => {
    const g = neighbours()
    const p = g.peoples[0]!
    p.relation = 50
    expect(applyCommand(g, { type: 'gift', people: p.owner })).toEqual({ ok: true })
    const soon = { ok: false, reason: 'Un seul présent ou échange par mois' }
    expect(applyCommand(g, { type: 'gift', people: p.owner })).toEqual(soon)
    expect(applyCommand(g, { type: 'trade', people: p.owner })).toEqual(soon)
    step(g)
    expect(applyCommand(g, { type: 'trade', people: p.owner })).toEqual({ ok: true })
  })

  it('négligée, la relation revient vers la neutralité sans la dépasser', () => {
    fc.assert(
      fc.property(fc.integer({ min: -100, max: 100 }), fc.integer({ min: 1, max: 400 }), (r, t) => {
        const g = neighbours()
        const p = g.peoples[0]!
        p.relation = r
        for (let i = 0; i < t; i++) step(g)
        expect(Math.abs(p.relation)).toBeLessThanOrEqual(Math.abs(r))
        expect(Math.sign(p.relation) * Math.sign(r)).toBeGreaterThanOrEqual(0)
      }),
      { numRuns: 10 },
    )
  }, 30_000)

  it('la relation reste dans ses bornes, présents répétés compris', () => {
    const g = neighbours()
    home(g).food = 100000
    const p = g.peoples[0]!
    for (let i = 0; i < 20; i++) {
      delete p.lastDeal
      applyCommand(g, { type: 'gift', people: p.owner })
    }
    expect(p.relation).toBe(RELATION_RULES.max)
  })

  it('humeurs', () => {
    expect(moodOf(80)).toBe('Allié')
    expect(moodOf(20)).toBe('Amical')
    expect(moodOf(0)).toBe('Neutre')
    expect(moodOf(-10)).toBe('Méfiant')
    expect(moodOf(-100)).toBe('Hostile')
  })

  it('la sauvegarde garde la relation, et une ancienne sauvegarde part de 0', () => {
    const g = neighbours()
    g.peoples[0]!.relation = 42
    const data = saveGame(g)
    expect(loadGame(data).peoples[0]!.relation).toBe(42)
    const old = JSON.parse(JSON.stringify(data))
    delete old.peoples[0].relation
    old.version = 1
    expect(loadGame(old).peoples[0]!.relation).toBe(0)
  })
})

describe('tensions et raids', () => {
  /** Le premier peuple, rencontré et posé tout près du camp du joueur. */
  function close(): GameState {
    const g = neighbours()
    const p = g.peoples[0]!
    const home = g.camps.find((c) => c.owner === p.owner)!
    const mine = g.camps[0]!
    Object.assign(home, { x: mine.x + 10, y: mine.y })
    return g
  }

  it('des campements trop proches aigrissent la relation, mois après mois', () => {
    const g = close()
    const p = g.peoples[0]!
    expect(closeCamps(g, p.owner)).toBe(1)
    run(g, 24)
    expect(p.relation).toBeLessThan(-5)
    expect(buildGameView(g).peoples[0]!.tension).toMatch(/trop proches/)
  })

  it('avant la rencontre, pas de rancune : la relation reste neutre', () => {
    const g = close()
    const p = g.peoples[0]!
    p.met = false
    run(g, 24)
    expect(p.relation).toBe(0)
  })

  it('un peuple hostile pille la réserve ; les chasseurs en sauvent une part', () => {
    const g = close()
    const p = g.peoples[0]!
    p.tribe.population = 100
    p.relation = -100
    const raids: Extract<GameEvent, { type: 'raid' }>[] = []
    for (let i = 0; i < 120 && raids.length === 0; i++) {
      home(g).food = 100
      p.relation = -100
      step(g)
      for (const e of g.events) if (e.type === 'raid') raids.push(e)
      g.events = []
    }
    expect(raids.length).toBe(1)
    const r = raids[0]!
    expect(r.name).toBe(p.name)
    expect(r.stolen).toBeGreaterThan(0)
    // Deux chasseurs dans la bande de départ : 20 % du butin sauvé.
    expect(r.saved).toBeGreaterThan(0)
    expect(r.killed).toBe(0)
  })

  it('une réserve vide coûte une vie, jamais la dernière', () => {
    const g = close()
    const p = g.peoples[0]!
    let killed = 0
    for (let i = 0; i < 300; i++) {
      home(g).food = 0
      g.camps[0]!.members = i % 2 ? 10 : 1
      g.tribe.population = g.camps[0]!.members
      p.tribe.population = 50
      raid(g, p)
      for (const e of g.events) if (e.type === 'raid') killed += e.killed
      g.events = []
      expect(g.tribe.population).toBeGreaterThanOrEqual(1)
      expect(g.camps[0]!.members).toBe(g.tribe.population)
    }
    expect(killed).toBeGreaterThan(0)
  })

  it('plus de chasseurs ne fait jamais perdre plus, et une petite réserve défendue ne coûte pas de vie', () => {
    const g = close()
    const p = g.peoples[0]!
    const loss = (seed: number, food: number, hunters: number) => {
      // Une bande qui compte tant de gens en âge de chasser (et de la défendre).
      const members = Math.max(2, Math.round(hunters / HUNT_RULES.share))
      g.camps[0]!.members = members
      expect(defendersIn(g.camps[0]!)).toBe(hunters)
      g.peopleRng = createRng(`raid-${seed}`)
      home(g).food = food
      g.tribe.population = members
      p.tribe.population = 50
      g.events = []
      // Un raid à coup sûr : on rejoue jusqu'au tirage qui le déclenche, à graine égale.
      for (let i = 0; i < 100 && g.events.length === 0; i++) raid(g, p)
      const e = g.events.find((x) => x.type === 'raid')
      return e && e.type === 'raid' ? { stolen: e.stolen, killed: e.killed } : null
    }
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1000 }),
        fc.integer({ min: 0, max: 60 }),
        fc.integer({ min: 0, max: 8 }),
        fc.integer({ min: 0, max: 8 }),
        (seed, food, a, b) => {
          const few = loss(seed, food, Math.min(a, b))!
          const many = loss(seed, food, Math.max(a, b))!
          expect(many.stolen).toBeLessThanOrEqual(few.stolen)
          expect(many.killed).toBeLessThanOrEqual(few.killed)
          if (food >= 1) expect(many.killed).toBe(0)
        },
      ),
      { numRuns: 200 },
    )
  })

  it('un peuple jamais rencontré ou content ne pille pas', () => {
    for (const setup of [
      (p: GameState['peoples'][number]) => ((p.met = false), (p.relation = -100)),
      (p: GameState['peoples'][number]) => (p.relation = 0),
    ]) {
      const g = close()
      const p = g.peoples[0]!
      for (let i = 0; i < 200; i++) {
        setup(p)
        step(g)
        expect(g.events.some((e) => e.type === 'raid')).toBe(false)
        g.events = []
      }
    }
  }, 30_000)
})
