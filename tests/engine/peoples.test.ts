import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { PEOPLE_RULES } from '@/engine/content/peoples'
import { peopleStage } from '@/engine/tribe/peopleStage'
import { Visibility } from '@/engine/fog/fog'
import { bandsOf, bandsOwnedBy, createGame, step, type GameState } from '@/engine/game'
import { BAND_RULES } from '@/engine/content/bands'
import { VILLAGE_RULES } from '@/engine/content/villages'
import { RELATION_RULES } from '@/engine/content/relations'
import { isWater } from '@/engine/content/biomes'
import { NO_OWNER, PLAYER } from '@/engine/territory/territory'
import { buildGameView } from '@/views/selectors'

const options = { seed: 'voisins', randomStart: false, width: 320, height: 160, rareEvents: false }

function run(g: GameState, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(g)
}

/** Comptes par propriétaire, relus sur la grille. */
function recount(g: GameState): Map<number, number> {
  const counts = new Map<number, number>()
  for (const o of g.territory.owner) if (o !== NO_OWNER) counts.set(o, (counts.get(o) ?? 0) + 1)
  return counts
}

describe('peuples voisins', () => {
  it('s’installent loin du joueur et les uns des autres, chacun sur ses terres', () => {
    const g = createGame(options)
    expect(g.peoples.length).toBeGreaterThan(0)
    expect(g.peoples.length).toBeLessThanOrEqual(PEOPLE_RULES.count)
    const homes = g.camps
    for (const a of homes)
      for (const b of homes)
        if (a !== b)
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(PEOPLE_RULES.spacing)
    for (const p of g.peoples) {
      const camp = g.camps.find((c) => c.owner === p.owner)!
      expect(g.territory.owner[Math.floor(camp.y) * g.world.width + Math.floor(camp.x)]).toBe(
        p.owner,
      )
      expect(p.met).toBe(false)
    }
  })

  it('option peoples: 0, la tribu est seule', () => {
    const g = createGame({ ...options, peoples: 0 })
    expect(g.peoples).toEqual([])
    expect(g.camps).toHaveLength(1)
  })

  it('leurs campements n’éclairent pas la carte du joueur', () => {
    const g = createGame(options)
    for (const c of g.camps.filter((c) => c.owner !== PLAYER)) {
      const i = Math.floor(c.y) * g.world.width + Math.floor(c.x)
      expect(g.fog.cells[i]).toBe(Visibility.Unknown)
    }
  })

  it('nomades au départ, comme le joueur : une bande qui cueille, migre et se scinde', () => {
    const g = createGame(options)
    const { min, max } = PEOPLE_RULES.settleYears
    for (const p of g.peoples) {
      expect(p.settlesAt).toBeGreaterThanOrEqual(min * 12)
      expect(p.settlesAt).toBeLessThanOrEqual(max * 12)
      const camps = g.camps.filter((c) => c.owner === p.owner)
      expect(camps).toHaveLength(1)
      expect(camps[0]!.village).toBeFalsy()
    }
    const starts = new Map(g.camps.map((c) => [c.id, { x: c.x, y: c.y }]))
    run(g, min * 12 - 1)
    const { width } = g.world
    for (const p of g.peoples) {
      const bands = bandsOwnedBy(g, p.owner)
      expect(bands.length).toBeGreaterThan(0)
      // Chaque cellule d'un peuple nomade appartient à la zone d'une de ses bandes.
      g.territory.owner.forEach((o, i) => {
        if (o !== p.owner) return
        const x = (i % width) + 0.5
        const y = Math.floor(i / width) + 0.5
        const near = Math.min(...bands.map((b) => Math.hypot(b.x - x, b.y - y)))
        // La zone suit sa bande une fois par mois : une bande en route a pu s'en écarter.
        expect(near).toBeLessThanOrEqual(BAND_RULES.radius + BAND_RULES.speed * 8 + 1)
      })
      // Elles ont bougé (terres épuisées) ou se sont scindées.
      const moved = bands.some((b) => {
        const s0 = starts.get(b.id)
        return !s0 || Math.hypot(s0.x - b.x, s0.y - b.y) > 1
      })
      expect(moved).toBe(true)
      // Leurs gens sont ceux du peuple.
      expect(bands.reduce((sum, b) => sum + (b.members ?? 0), 0)).toBe(
        Math.round(p.tribe.population),
      )
    }
  }, 60_000)

  it('sédentarisés, leurs bandes deviennent des villages dont les terres s’étendent', () => {
    const g = createGame(options)
    const { max } = PEOPLE_RULES.settleYears
    run(g, max * 12 + 1)
    for (const p of g.peoples.filter((q) => q.tribe.population > 0)) {
      expect(bandsOwnedBy(g, p.owner)).toHaveLength(0)
      expect(p.zone).toEqual([])
    }
    const before = new Map(g.peoples.map((p) => [p.owner, g.territory.ownerCells[p.owner] ?? 0]))
    run(g, 24)
    for (const p of g.peoples.filter((q) => q.tribe.population > 0))
      expect(g.territory.ownerCells[p.owner] ?? 0).toBeGreaterThan(before.get(p.owner)!)
  }, 60_000)

  it('sédentarisés, leurs villages moissonnent leurs champs, comme ceux du joueur', () => {
    const g = createGame(options)
    for (const p of g.peoples) p.settlesAt = 0
    // Jusqu'en juillet : les bandes s'installent, puis vivent de leurs terres.
    run(g, 5)
    const p = g.peoples[0]!
    expect(bandsOwnedBy(g, p.owner)).toHaveLength(0)
    // Réserve vide en juillet puis en août : seul août, mois de moisson, rentre les champs.
    p.tribe.food = 0
    run(g, 1)
    const july = p.tribe.food
    p.tribe.food = 0
    run(g, 1)
    expect(p.tribe.food - july).toBeGreaterThan(10)
  })

  it('un village assez peuplé lève des colons, qui fondent un village plus loin', () => {
    const g = createGame(options)
    for (const p of g.peoples) p.settlesAt = 0
    run(g, 1)
    const p = g.peoples[0]!
    const home = g.camps.find((c) => c.owner === p.owner)!
    p.tribe.population = VILLAGE_RULES.colonistMinVillage + 10
    home.members = p.tribe.population
    p.tribe.food = 1000
    run(g, 3)
    const camps = g.camps.filter((c) => c.owner === p.owner)
    expect(camps.length).toBe(2)
    const young = camps.find((c) => c !== home)!
    expect(young.village).toBe(true)
    expect(Math.hypot(young.x - home.x, young.y - home.y)).toBeGreaterThanOrEqual(
      PEOPLE_RULES.campDistance.min - 1,
    )
    expect(camps.reduce((sum, c) => sum + (c.members ?? 0), 0)).toBe(Math.round(p.tribe.population))
  })

  it('leurs bandes et leurs colons ne s’installent pas sous le nez d’un autre, et restent en nombre borné', () => {
    // Bande d'un peuple qui campe ou colons qui fondent près d'un camp étranger : tensions
    // (et raids) que personne n'a voulus. On vérifie chaque nouvelle destination et chaque
    // nouveau village au moment où ils apparaissent.
    const g = createGame(options)
    const near = (owner: number, x: number, y: number): boolean =>
      g.camps.some(
        (c) => c.owner !== owner && Math.hypot(c.x - x, c.y - y) < RELATION_RULES.tensionDistance,
      )
    const seen = new Set(g.camps.map((c) => c.id))
    const targets = new Map<number, string>()
    let checked = 0
    for (let month = 0; month < 12 * 40; month++) {
      run(g, 1)
      for (const c of g.camps) {
        if (c.owner === PLAYER) continue
        if (!seen.has(c.id) && c.village) {
          expect(near(c.owner, c.x, c.y)).toBe(false)
          checked++
        }
        seen.add(c.id)
        const key = c.target ? `${c.target.x},${c.target.y}` : ''
        if (c.target && targets.get(c.id) !== key) {
          expect(near(c.owner, c.target.x, c.target.y)).toBe(false)
          checked++
        }
        targets.set(c.id, key)
      }
      for (const p of g.peoples) {
        const camps = g.camps.filter((c) => c.owner === p.owner)
        expect(camps.filter((c) => !c.village).length).toBeLessThanOrEqual(PEOPLE_RULES.maxBands)
        expect(camps.filter((c) => c.village).length).toBeLessThanOrEqual(
          peopleStage(g.clock.tick).maxVillages,
        )
      }
    }
    expect(checked).toBeGreaterThan(0)
  }, 120_000)

  it('ils grandissent, s’étendent et fondent des campements', () => {
    const g = createGame(options)
    const start = recount(g)
    run(g, 12 * 40)
    const later = recount(g)
    const grew = g.peoples.filter((p) => (later.get(p.owner) ?? 0) > (start.get(p.owner) ?? 0))
    expect(grew.length).toBe(g.peoples.length)
    expect(g.peoples.some((p) => g.camps.filter((c) => c.owner === p.owner).length > 1)).toBe(true)
    expect(g.peoples.every((p) => p.tribe.population > PEOPLE_RULES.startPopulation)).toBe(true)
  }, 60_000)

  it('invariant : les comptes par propriétaire suivent la grille, nul ne prend la terre d’un autre', () => {
    fc.assert(
      fc.property(
        fc.string({ maxLength: 6 }),
        fc.integer({ min: 1, max: 300 }),
        fc.array(fc.tuple(fc.nat(191), fc.nat(95)), { maxLength: 6 }),
        (seed, ticks, spots) => {
          const g = createGame({ ...options, seed, width: 192, height: 96 })
          // Peuples sédentaires : leurs terres ne bougent plus (celles des nomades suivent
          // leurs bandes, voir le test des bandes des peuples).
          for (const p of g.peoples) p.settlesAt = 0
          g.tribe.population = 200
          const before = new Uint8Array(g.territory.owner)
          // La bande se pose n'importe où, terres voisines comprises, et y cueille.
          const band = bandsOf(g)[0]!
          for (const [x, y] of spots) {
            if (isWater(g.world.biome[y * g.world.width + x]!)) continue
            Object.assign(band, { x: x + 0.5, y: y + 0.5, target: null, path: [] })
            run(g, 1)
          }
          run(g, ticks)
          const counts = recount(g)
          for (let o = 1; o < g.territory.ownerCells.length; o++)
            expect(g.territory.ownerCells[o] ?? 0).toBe(counts.get(o) ?? 0)
          // Une terre d'un peuple ne change jamais de maître (pas encore de conquête) ;
          // le joueur, lui, rend les terres que sa bande quitte.
          for (let i = 0; i < before.length; i++)
            if (before[i] !== NO_OWNER && before[i] !== PLAYER)
              expect(g.territory.owner[i]).toBe(before[i])
        },
      ),
      { numRuns: 6 },
    )
  }, 60_000)

  it('les voisins ne changent rien à la croissance du joueur tant qu’ils ne le touchent pas', () => {
    const alone = createGame({ ...options, peoples: 0 })
    const crowded = createGame(options)
    run(alone, 200)
    run(crowded, 200)
    const mine = (g: GameState) => g.territory.owner.map((o) => (o === PLAYER ? 1 : 0))
    expect(mine(crowded)).toEqual(mine(alone))
  })

  it('sur 40 ans, ils ne font jamais grandir le joueur plus vite que seul', () => {
    for (const seed of ['a', 'b']) {
      const alone = createGame({ ...options, seed, peoples: 0 })
      const crowded = createGame({ ...options, seed })
      run(alone, 480)
      run(crowded, 480)
      expect(crowded.territory.ownerCells[PLAYER]).toBeLessThanOrEqual(
        alone.territory.ownerCells[PLAYER]!,
      )
    }
  }, 60_000)

  it('une bande posée contre leur camp ne prend rien de leurs terres', () => {
    const g = createGame(options)
    const people = g.peoples[0]!
    const camp = g.camps.find((c) => c.owner === people.owner)!
    const theirs = g.territory.ownerCells[people.owner]!
    const band = bandsOf(g)[0]!
    Object.assign(band, { x: camp.x + 1, y: camp.y, target: null, path: [] })
    run(g, 2)
    const w = g.world.width
    expect(g.territory.owner[Math.floor(camp.y) * w + Math.floor(camp.x) + 1]).toBe(people.owner)
    expect(g.territory.ownerCells[people.owner]!).toBeGreaterThanOrEqual(theirs)
  })

  it('le joueur les rencontre en voyant leurs terres, une seule fois', () => {
    const g = createGame(options)
    const people = g.peoples[0]!
    const camp = g.camps.find((c) => c.owner === people.owner)!
    // La bande arrive en vue de leur camp.
    Object.assign(g.camps[0]!, { x: camp.x + 3, y: camp.y })
    step(g)
    expect(people.met).toBe(true)
    expect(g.events.filter((e) => e.type === 'peopleMet')).toEqual([
      { type: 'peopleMet', name: people.name },
    ])
    g.events = []
    step(g)
    expect(g.events.some((e) => e.type === 'peopleMet')).toBe(false)
  })

  it('la vue ne trahit pas leurs terres ni leurs camps sous le brouillard', () => {
    const g = createGame(options)
    const full = buildGameView(g, true)
    expect(full.camps.filter((c) => !c.mine)).toEqual([])
    const rival = full.territory!.data.some((o) => o > PLAYER)
    expect(rival).toBe(false)
    // Une fois la bande passée près de chez eux, leurs terres et leur camp paraissent.
    const people = g.peoples[0]!
    const camp = g.camps.find((c) => c.owner === people.owner)!
    Object.assign(g.camps[0]!, { x: camp.x + 3, y: camp.y })
    step(g)
    const view = buildGameView(g)
    expect(view.camps.find((c) => !c.mine)).toMatchObject({ people: people.name, mine: false })
    expect(view.territory!.data.some((o) => o === people.owner)).toBe(true)
  })

  it('un peuple affamé disparaît, et ses camps avec lui', () => {
    const g = createGame(options)
    const people = g.peoples[0]!
    people.met = true
    people.tribe.population = 1
    people.tribe.food = 0
    people.settlesAt = 0
    // Des terres qui n'offrent plus rien (hors des mois de moisson).
    g.territory.weights!.fill(0)
    g.territory.ownerWeight[people.owner] = 0
    g.territory.ownerWater[people.owner] = 0
    step(g)
    expect(people.tribe.population).toBe(0)
    expect(g.camps.some((c) => c.owner === people.owner)).toBe(false)
    expect(g.events).toContainEqual({ type: 'peopleGone', name: people.name })
    // Ses terres redeviennent libres.
    expect(g.territory.owner.some((o) => o === people.owner)).toBe(false)
    expect(g.territory.ownerCells[people.owner]).toBe(0)
  })

  it('avec son époque, un village voisin fait plus de naissances', () => {
    const births = (year: number): number => {
      const g = createGame({ ...options, climateActs: false })
      const p = g.peoples[0]!
      p.settlesAt = 0
      g.clock.tick = year * 12 + 4 // en mai, les deux fois
      p.tribe.population = 20
      p.tribe.food = 100
      for (const c of g.camps) if (c.owner === p.owner) c.members = 20
      step(g)
      return p.tribe.growth
    }
    expect(births(0)).toBeGreaterThan(0)
    expect(births(40)).toBeGreaterThan(births(0) * 1.3)
  })
})

describe('brouille entre voisins', () => {
  /** Ce que perd la relation en un mois quand `pairs` campements du joueur serrent le leur. */
  function loss(pairs: number): number {
    const g = createGame(options)
    const people = g.peoples[0]!
    people.met = true
    people.relation = 0
    const theirs = g.camps.find((c) => c.owner === people.owner)!
    for (let i = 0; i < pairs; i++)
      g.camps.push({ ...theirs, id: 900 + i, owner: PLAYER, village: true, members: 10 })
    step(g)
    return -people.relation
  }

  it('s’aggrave avec un deuxième campement, puis plafonne', () => {
    const one = loss(1)
    const two = loss(2)
    expect(two).toBeGreaterThan(one)
    expect(loss(12)).toBeCloseTo(two)
    expect(two).toBeLessThanOrEqual(RELATION_RULES.tensionMaxPerMonth * 1.5)
  })
})
