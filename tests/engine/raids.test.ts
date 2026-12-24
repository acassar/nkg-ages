import { tributeFor } from '@/engine/raids/raids'
import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { createBot } from '@/bot/bot'
import { RAID_RULES } from '@/engine/content/raids'
import {
  applyCommand,
  createGame,
  launchRaid,
  planRaid,
  step,
  type GameEvent,
  type GameState,
  type NewGameOptions,
} from '@/engine/game'
import {
  assault,
  defenseOf,
  exposureOf,
  fightersOf,
  raidChance,
  raidSize,
  repelOdds,
} from '@/engine/raids/raids'
import { loadGame, saveGame } from '@/engine/save/save'
import { PLAYER } from '@/engine/territory/territory'
import { buildGameView } from '@/views/selectors'
import { home } from '../home'

const options = { seed: 'voisins', randomStart: false, width: 320, height: 160, rareEvents: false }

/** Le premier peuple, hostile, installé à `distance` cellules du camp du joueur. */
function threatened(extra: Partial<NewGameOptions> = {}, distance = 20): GameState {
  const g = createGame({ ...options, ...extra })
  const p = g.peoples[0]!
  p.settlesAt = 0
  p.tribe.population = 30
  p.tribe.food = 100
  p.relation = -100
  const theirs = g.camps.find((c) => c.owner === p.owner)!
  const mine = g.camps.find((c) => c.owner === PLAYER)!
  Object.assign(theirs, { x: mine.x + distance, y: mine.y, village: true })
  home(g).food = 60
  return g
}

/** Joue jusqu'à la fin de la troupe ; rend ce qui s'est passé. */
function playOut(g: GameState): GameEvent[] {
  const seen: GameEvent[] = []
  for (let i = 0; i < 40 && g.raids.length > 0; i++) {
    step(g)
    seen.push(...g.events)
    g.events = []
  }
  return seen
}

describe('raids visibles', () => {
  it('une troupe se met en marche : annoncée, vue, et le peuple rencontré', () => {
    const g = threatened()
    const p = g.peoples[0]!
    g.tribe.population = RAID_RULES.shelter.exposedFrom
    const party = launchRaid(g, p)!
    const target = g.camps.find((c) => c.id === party.campId)!
    expect(party.size).toBe(raidSize(p.tribe.population, fightersOf(target)))
    expect(p.met).toBe(true)
    expect(g.events.map((e) => e.type)).toEqual(['peopleMet', 'raidComing'])
    const view = buildGameView(g)
    expect(view.raids).toHaveLength(1)
    expect(view.raids[0]!.months).toBeGreaterThan(1)
    expect(view.alerts[0]!.id).toBe(`raid-${party.id}`)
  })

  it('elle avance puis frappe : vivres emportés ou pillards repoussés', () => {
    const g = threatened()
    launchRaid(g, g.peoples[0]!)
    const events = playOut(g)
    const raid = events.find((e) => e.type === 'raid')
    expect(raid).toBeDefined()
    expect(g.raids).toEqual([])
  })

  it('le tribut la renvoie, contre des vivres', () => {
    const g = threatened()
    const p = g.peoples[0]!
    const party = launchRaid(g, p)!
    home(g).food = 100
    expect(applyCommand(g, { type: 'payRaid', raidId: party.id })).toEqual({ ok: true })
    expect(home(g).food).toBe(100 - tributeFor(party.size))
    expect(g.raids).toEqual([])
    expect(p.relation).toBeGreaterThan(-100)
  })

  it('le tribut se paie aussi en silex, que le peuple emporte', () => {
    const g = threatened()
    const p = g.peoples[0]!
    const party = launchRaid(g, p)!
    home(g).food = 0
    g.tribe.materials.silex = 100
    expect(applyCommand(g, { type: 'payRaid', raidId: party.id, with: 'silex' })).toEqual({
      ok: true,
    })
    expect(g.tribe.materials.silex).toBe(100 - tributeFor(party.size, 'silex'))
    expect(p.tribe.materials.silex).toBe(tributeFor(party.size, 'silex'))
    expect(g.raids).toEqual([])
  })

  it('la fiche des pillards propose les matériaux que la tribu détient, en plus des vivres', () => {
    const g = threatened()
    launchRaid(g, g.peoples[0]!)
    g.tribe.materials = { silex: 50 }
    const tributes = buildGameView(g).raids[0]!.tributes
    expect(tributes.map((t) => t.kind)).toEqual(['vivres', 'silex'])
    expect(tributes[1]!.cost).toMatch(/silex$/)
  })

  it('sans le métal demandé, on ne paie pas avec', () => {
    const g = threatened()
    const party = launchRaid(g, g.peoples[0]!)!
    expect(applyCommand(g, { type: 'payRaid', raidId: party.id, with: 'cuivre' })).toMatchObject({
      ok: false,
      reason: expect.stringContaining('cuivre'),
    })
    expect(g.raids).toHaveLength(1)
  })

  it('un tribut d’une nature inconnue est refusé, pas gratuit', () => {
    const g = threatened()
    const party = launchRaid(g, g.peoples[0]!)!
    const kind = 'sel' as unknown as 'silex'
    expect(applyCommand(g, { type: 'payRaid', raidId: party.id, with: kind })).toMatchObject({
      ok: false,
    })
    expect(g.raids).toHaveLength(1)
  })

  it('sans assez de vivres, on ne peut pas payer', () => {
    const g = threatened()
    const party = launchRaid(g, g.peoples[0]!)!
    home(g).food = 1
    expect(applyCommand(g, { type: 'payRaid', raidId: party.id })).toMatchObject({ ok: false })
    expect(applyCommand(g, { type: 'payRaid', raidId: 9999 })).toMatchObject({ ok: false })
    expect(g.raids).toHaveLength(1)
  })

  it('une bande qui a pris assez d’avance sème ses poursuivants', () => {
    const g = threatened()
    launchRaid(g, g.peoples[0]!)
    g.camps.find((c) => c.owner === PLAYER)!.x -= RAID_RULES.escapeDistance
    expect(playOut(g).some((e) => e.type === 'raidEscaped')).toBe(true)
  })

  it('jamais en mode paisible, ni pendant les premières années, ni entre amis', () => {
    const cases: [Partial<NewGameOptions>, number, number][] = [
      [{ peaceful: true }, 100 * 12, -100],
      [{}, RAID_RULES.graceYears * 12 - 1, -100],
      [{}, 100 * 12, RAID_RULES.friendlyFrom],
    ]
    for (const [extra, tick, relation] of cases) {
      const g = threatened(extra)
      const p = g.peoples[0]!
      p.relation = relation
      g.clock.tick = tick
      for (let i = 0; i < 2000; i++) planRaid(g, p)
      expect(g.raids).toEqual([])
    }
  })

  it('passé la grâce, un peuple hostile finit par venir, et une seule troupe à la fois', () => {
    const g = threatened()
    g.tribe.population = RAID_RULES.shelter.sparedBelow
    g.clock.tick = RAID_RULES.graceYears * 12
    for (let i = 0; i < 500; i++) planRaid(g, g.peoples[0]!)
    expect(g.raids).toHaveLength(1)
  })

  it('même débordée, la dernière bande d’une petite tribu survit', () => {
    const g = threatened()
    const mine = g.camps.find((c) => c.owner === PLAYER)!
    mine.members = 1
    g.tribe.population = 1
    g.peoples[0]!.tribe.population = 200
    launchRaid(g, g.peoples[0]!)
    home(g).food = 0
    expect(playOut(g).some((e) => e.type === 'raid')).toBe(true)
    expect(g.outcome?.type).not.toBe('defeat')
    expect(g.tribe.population).toBeGreaterThan(0)
  })

  it('la troupe en marche se sauvegarde et reprend à l’identique', () => {
    const g = threatened()
    launchRaid(g, g.peoples[0]!)
    step(g)
    const again = loadGame(JSON.parse(JSON.stringify(saveGame(g))))
    expect(again.raids).toEqual(g.raids)
    playOut(g)
    playOut(again)
    expect(saveGame(again)).toEqual(saveGame(g))
  })
})

describe('calculs des raids', () => {
  it('la chance suit l’humeur', () => {
    expect(raidChance(-100, -40)).toBe(RAID_RULES.chance.hostile)
    expect(raidChance(-1, -40)).toBe(RAID_RULES.chance.wary)
    expect(raidChance(0, -40)).toBe(RAID_RULES.chance.neutral)
    expect(raidChance(50, -40)).toBe(0)
  })

  it('un village se défend mieux qu’une bande', () => {
    expect(defenseOf({ members: 20, village: true })).toBeGreaterThan(defenseOf({ members: 20 }))
    expect(repelOdds(10, 10)).toBe(0.5)
    expect(repelOdds(0, 10)).toBe(0)
  })

  it('un assaut ne prend ni plus de gens ni plus de vivres qu’il n’y en a', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 200 }),
        fc.integer({ min: 4, max: 30 }),
        fc.integer({ min: 0, max: 500 }),
        fc.double({ min: 0, max: 0.999, noNaN: true }),
        (members, raiders, food, roll) => {
          const r = assault(members, defenseOf({ members }), raiders, food, roll)
          expect(r.killed).toBeGreaterThanOrEqual(0)
          expect(r.killed).toBeLessThanOrEqual(members)
          expect(r.stolen).toBeGreaterThanOrEqual(0)
          expect(r.stolen).toBeLessThanOrEqual(food * RAID_RULES.maxFoodShare)
          expect(r.losses).toBeLessThanOrEqual(raiders)
          if (r.repelled) {
            expect(r.stolen).toBe(0)
            expect(r.killed).toBeLessThanOrEqual(Math.round(members * RAID_RULES.repelledKillShare))
          }
        },
      ),
    )
  })
})

describe('le joueur automatique face aux pillards', () => {
  it('paie quand il est trop faible, et fuit quand il ne peut pas payer', () => {
    for (const [food, expected] of [
      [500, 'payé'],
      [1, 'fuite'],
    ] as const) {
      const g = threatened()
      g.peoples[0]!.tribe.population = 200
      launchRaid(g, g.peoples[0]!)
      home(g).food = food
      createBot('raid').play(g)
      if (expected === 'payé') expect(g.raids).toEqual([])
      else expect(g.camps.find((c) => c.owner === PLAYER)!.target).toBeTruthy()
    }
  })
})

describe('des raids qui comptent', () => {
  it('même repoussés, les pillards tuent quand la victoire était incertaine', () => {
    expect(assault(40, 20, 20, 100, 0).killed).toBe(7)
    expect(assault(40, 1000, 10, 100, 0).killed).toBe(0)
  })

  it('la rancune grossit la troupe', () => {
    const sizes = [5, -10, -100].map((relation) => {
      const g = threatened()
      const p = g.peoples[0]!
      p.tribe.population = 500
      p.relation = relation
      g.tribe.population = RAID_RULES.shelter.exposedFrom
      g.camps.find((c) => c.owner === PLAYER)!.members = 40
      return launchRaid(g, p)!.size
    })
    expect(sizes).toEqual([40, 60, 80])
  })

  it('des pillards vainqueurs incendient un ouvrage, les remparts en dernier', () => {
    const g = threatened()
    const mine = g.camps.find((c) => c.owner === PLAYER)!
    Object.assign(mine, { village: true, members: 4, works: ['rempart', 'temple'] })
    g.tribe.population = 40
    g.peoples[0]!.tribe.population = 500
    const burned: unknown[] = []
    for (let i = 0; i < 2; i++) {
      mine.members = 40
      launchRaid(g, g.peoples[0]!)!.size = 2000
      for (const e of playOut(g)) if (e.type === 'raid') burned.push(e.burned)
    }
    expect(burned).toEqual(['temple', 'rempart'])
    expect(mine.works).toEqual([])
  })

  it('la fiche annonce ce que coûterait l’assaut, gagné ou perdu', () => {
    const g = threatened()
    const mine = g.camps.find((c) => c.owner === PLAYER)!
    mine.members = 40
    g.tribe.population = 40
    g.peoples[0]!.tribe.population = 500
    launchRaid(g, g.peoples[0]!)
    home(g).food = 100
    const view = buildGameView(g).raids[0]!
    expect(view.odds).toBeGreaterThan(0)
    expect(view.odds).toBeLessThan(100)
    expect(view.ifOverrun.killed).toBeGreaterThan(view.ifRepelled.killed)
    expect(view.ifOverrun.stolen).toBeGreaterThan(0)
    expect(view.ifOverrun.burned).toBeNull()
  })
})

describe('troupe à la mesure de sa cible', () => {
  it('un grand peuple n’envoie pas une armée contre une petite bande', () => {
    const g = threatened()
    const p = g.peoples[0]!
    p.tribe.population = 1000
    const mine = g.camps.find((c) => c.owner === PLAYER)!
    mine.members = 30
    g.tribe.population = RAID_RULES.shelter.exposedFrom
    expect(launchRaid(g, p)!.size).toBe(Math.ceil(15 * RAID_RULES.perFighter.hostile))
  })

  it('la troupe reste bornée par la cible, le peuple et les limites', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 5000 }),
        fc.integer({ min: 0, max: 2000 }),
        (population, fighters) => {
          const size = raidSize(population, fighters)
          expect(size).toBeGreaterThanOrEqual(RAID_RULES.minSize)
          expect(size).toBeLessThanOrEqual(RAID_RULES.maxSize)
          expect(size).toBeLessThanOrEqual(
            Math.max(RAID_RULES.minSize, Math.ceil(fighters * RAID_RULES.perFighter.hostile)),
          )
          expect(size).toBeLessThanOrEqual(raidSize(population))
        },
      ),
    )
  })
})

describe('les petites tribus sont abritées', () => {
  const { shelter } = RAID_RULES

  it('l’exposition monte de 0 à 1 avec la tribu', () => {
    expect(exposureOf(shelter.below)).toBe(0)
    expect(exposureOf(shelter.exposedFrom)).toBe(1)
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 5000 }), (n) => {
        expect(exposureOf(n + 1)).toBeGreaterThanOrEqual(exposureOf(n))
      }),
    )
  })

  it('un assaut ne coûte que peu à une petite bande, et jamais son dernier habitant', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 40 }),
        fc.integer({ min: 1, max: 60 }),
        fc.integer({ min: 0, max: 200 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (members, raiders, food, roll) => {
          const defense = members * RAID_RULES.fighterShare
          const spared = assault(members, defense, raiders, food, roll, 0)
          expect(spared.killed).toBeLessThanOrEqual(members - 1)
          expect(spared.killed).toBeLessThanOrEqual(
            Math.max(1, Math.round(members * shelter.maxKillShare)),
          )
          expect(spared.killed).toBeLessThanOrEqual(
            assault(members, defense, raiders, food, roll, 1).killed,
          )
        },
      ),
    )
  })

  it('une bande de vingt n’affronte pas plus d’un pillard par combattant', () => {
    const g = threatened()
    g.peoples[0]!.tribe.population = 200
    const party = launchRaid(g, g.peoples[0]!)!
    const target = g.camps.find((c) => c.id === party.campId)!
    expect(party.size).toBeLessThanOrEqual(
      Math.max(RAID_RULES.minSize, Math.ceil(fightersOf(target) * shelter.perFighter)),
    )
  })

  it('personne ne pille une tribu qui n’a presque rien', () => {
    for (const [population, expected] of [
      [shelter.sparedBelow - 1, false],
      [shelter.sparedBelow + 10, true],
    ] as const) {
      const g = threatened()
      g.tribe.population = population
      g.clock.tick = RAID_RULES.graceYears * 12
      for (let i = 0; i < 2000 && g.raids.length === 0; i++) planRaid(g, g.peoples[0]!)
      expect(g.raids.length > 0).toBe(expected)
    }
  })
})
