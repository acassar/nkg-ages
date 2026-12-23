import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { SIGN_RULES } from '@/engine/content/signs'
import { createGame, smokeOf, step, type GameState } from '@/engine'
import { loadGame, saveGame } from '@/engine/save/save'
import { directionTo, smokeSpot } from '@/engine/signs/signs'
import { PLAYER } from '@/engine/territory/territory'
import { sameLand } from '@/engine/units/path'

const make = (seed: string) => createGame({ seed, randomStart: false })
const mine = (g: GameState) => g.camps.find((c) => c.owner === PLAYER)!
const theirs = (g: GameState) => g.camps.find((c) => c.owner === g.peoples[0]!.owner)!

describe('premier voisin', () => {
  it('naît à portée d’exploration, sur la même terre, sauf départ sans place', () => {
    let near = 0
    const seeds = Array.from({ length: 20 }, (_, i) => `voisin-${i}`)
    for (const seed of seeds) {
      const g = make(seed)
      const a = mine(g)
      const b = theirs(g)
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      if (d <= SIGN_RULES.neighbour.max + 2 && sameLand(g.world, a, b)) near++
      // Jamais au point de se disputer les terres dès le premier mois.
      expect(d).toBeGreaterThan(32)
    }
    expect(near).toBeGreaterThanOrEqual(16)
  }, 120_000)
})

describe('signes d’une présence', () => {
  it('annonce les fumées une seule fois, et les situe à peu près', () => {
    const g = make('voisin-1')
    const smokes: unknown[] = []
    for (let m = 0; m < 24; m++) {
      step(g)
      smokes.push(...g.events.filter((e) => e.type === 'smoke'))
      g.events = []
    }
    expect(smokes.length).toBeGreaterThanOrEqual(1)
    expect(smokes).toHaveLength(g.peoples.filter((p) => p.smoke).length)
    const people = g.peoples[0]!
    const smoke = smokeOf(g, people)!
    const camp = theirs(g)
    expect(Math.hypot(smoke.at.x - camp.x, smoke.at.y - camp.y)).toBeLessThanOrEqual(
      SIGN_RULES.smokeGrain,
    )
    people.met = true
    expect(smokeOf(g, people)).toBeNull()
  })

  it('fait reconnaître les camps abandonnés quand on y passe, sans les répéter', () => {
    const g = make('voisin-1')
    expect(g.traces.length).toBeGreaterThan(0)
    const band = mine(g)
    const trace = g.traces[0]!
    Object.assign(band, { x: trace.x, y: trace.y, roaming: false })
    let found = 0
    for (let m = 0; m < 3; m++) {
      step(g)
      found += g.events.filter((e) => e.type === 'abandonedCamp').length
      g.events = []
    }
    expect(found).toBeGreaterThanOrEqual(1)
    expect(found).toBeLessThanOrEqual(g.traces.length)
    expect(g.peoples[0]!.traces).toContain(0)
    const again = loadGame(saveGame(g))
    expect(again.traces).toEqual(g.traces)
    expect(again.peoples[0]!.traces).toEqual(g.peoples[0]!.traces)
  })

  it('dit les directions (l’axe des y descend)', () => {
    const o = { x: 0, y: 0 }
    expect(directionTo(o, { x: 5, y: 0 })).toBe('l’est')
    expect(directionTo(o, { x: 0, y: -5 })).toBe('le nord')
    expect(directionTo(o, { x: -5, y: 0 })).toBe('l’ouest')
    expect(directionTo(o, { x: 3, y: 3 })).toBe('le sud-est')
    fc.assert(
      fc.property(fc.integer(), fc.integer(), (x, y) => {
        expect(directionTo(o, { x, y })).toBeTypeOf('string')
        const spot = smokeSpot({ x, y })
        expect(Math.abs(spot.x - x)).toBeLessThanOrEqual(SIGN_RULES.smokeGrain / 2)
      }),
    )
  })
})
