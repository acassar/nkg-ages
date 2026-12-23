import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { MAMMOTH_HUNT } from '@/engine/content/fauna'
import { applyCommand } from '@/engine/game'
import {
  cannotHuntMammoth,
  createGame,
  larderOf,
  mammothChance,
  mammothOdds,
  raidDefense,
} from '@/engine'
import { createInventions } from '@/engine/inventions/inventions'
import { loadGame, saveGame } from '@/engine/save/save'
import { PLAYER } from '@/engine/territory/territory'

/** Une bande de tant de gens, un troupeau de mammouths à côté. */
function facing(seed = 'mammouth', members = 24) {
  const g = createGame({ seed, randomStart: false, width: 192, height: 96, peoples: 0 })
  const band = g.camps.find((c) => c.owner === PLAYER)!
  band.members = members
  band.share = members
  g.tribe.population = members
  larderOf(band).food = 0
  const at = { x: band.x + 2, y: band.y }
  g.herds = [{ id: 1, kind: 'mammouth', ...at, size: 4, goal: { ...at } }]
  return { g, band }
}

describe('chances de la grande chasse', () => {
  it('montent avec le nombre et la force, sans jamais être sûres (fast-check)', () => {
    fc.assert(
      fc.property(fc.nat(100), fc.double({ min: 0, max: 8, noNaN: true }), (hunters, power) => {
        const p = mammothChance(hunters, power)
        expect(p).toBeGreaterThanOrEqual(MAMMOTH_HUNT.minChance)
        expect(p).toBeLessThanOrEqual(MAMMOTH_HUNT.maxChance)
        expect(mammothChance(hunters + 1, power)).toBeGreaterThanOrEqual(p)
        expect(mammothChance(hunters, power + 0.5)).toBeGreaterThanOrEqual(p)
      }),
    )
  })

  it('doivent à la lance : une lance S donne plus de chances et plus d’écart', () => {
    const bare = createInventions()
    const good = { ...createInventions(), ranks: { lance: 'S' as const } }
    const weak = mammothOdds(bare, 24)
    const strong = mammothOdds(good, 24)
    expect(strong.hunters).toBe(12)
    expect(strong.chance).toBeGreaterThan(weak.chance)
    expect(strong.high - strong.low).toBeGreaterThan(weak.high - weak.low)
    for (const odds of [weak, strong]) {
      expect(odds.low).toBeLessThanOrEqual(odds.chance)
      expect(odds.high).toBeGreaterThanOrEqual(odds.chance)
    }
  })

  it('profitent de l’arc et du chien, qui gardent aussi le camp', () => {
    const armed = { ...createInventions(), ranks: { arc: 'C' as const, chien: 'C' as const } }
    expect(mammothOdds(armed, 24).chance).toBeGreaterThan(
      mammothOdds(createInventions(), 24).chance,
    )
    const { g, band } = facing()
    const bare = raidDefense(g, band)
    g.inventions.ranks.arc = 'C'
    const bow = raidDefense(g, band)
    g.inventions.ranks.chien = 'C'
    expect(bow).toBeGreaterThanOrEqual(bare)
    expect(raidDefense(g, band)).toBeGreaterThan(bow)
    expect(raidDefense(g, band)).toBeLessThan(1)
  })
})

describe('ordre de chasser le mammouth', () => {
  it('se refuse sans mammouth en vue, à trop peu, ou avant de s’être refait', () => {
    const { g, band } = facing()
    expect(cannotHuntMammoth(g, undefined)).toBe('Aucun campement choisi')
    band.members = 8
    g.tribe.population = 8
    expect(cannotHuntMammoth(g, band)).toMatch('Il faut au moins 6 chasseurs')
    band.members = 24
    g.tribe.population = 24
    g.herds[0]!.kind = 'cerf'
    expect(applyCommand(g, { type: 'huntMammoth', campId: band.id })).toEqual({
      ok: false,
      reason: 'Aucun mammouth en vue',
    })
    g.herds[0]!.kind = 'mammouth'
    expect(applyCommand(g, { type: 'huntMammoth', campId: band.id }).ok).toBe(true)
    if (g.herds.length > 0) Object.assign(g.herds[0]!, { x: band.x + 2, y: band.y })
    expect(cannotHuntMammoth(g, band)).toBe('Les chasseurs se refont (encore 3 mois)')
    g.clock.tick += MAMMOTH_HUNT.restMonths
    expect(cannotHuntMammoth(g, band)).toBeNull()
  })

  it('rapporte beaucoup ou coûte des gens, sans fausser les comptes (fast-check)', () => {
    const seen = new Set<boolean>()
    fc.assert(
      fc.property(fc.string(), fc.integer({ min: 12, max: 60 }), (seed, members) => {
        const { g, band } = facing('mammouth', members)
        g.rng.next()
        for (let i = 0; i < seed.length; i++) g.rng.next()
        expect(applyCommand(g, { type: 'huntMammoth', campId: band.id }).ok).toBe(true)
        const event = g.events.find((e) => e.type === 'mammothHunt')
        if (event?.type !== 'mammothHunt') throw new Error('chasse non racontée')
        seen.add(event.success)
        expect(event.hunters).toBe(Math.floor(members / 2))
        expect(event.killed).toBeGreaterThanOrEqual(0)
        expect(event.killed).toBeLessThanOrEqual(event.hunters)
        expect(band.members).toBe(members - event.killed)
        expect(g.tribe.population).toBe(members - event.killed)
        expect(larderOf(band).food).toBe(event.meat)
        expect(event.meat + event.lost).toBe(event.success ? MAMMOTH_HUNT.meat : 0)
        expect(g.herds[0]!.size).toBe(event.success ? 3 : 4)
      }),
      { numRuns: 40 },
    )
    expect(seen).toEqual(new Set([true, false]))
  }, 60_000)

  it('laisse le repos à une sauvegarde reprise', () => {
    const { g, band } = facing()
    applyCommand(g, { type: 'huntMammoth', campId: band.id })
    const again = loadGame(saveGame(g))
    expect(again.camps.find((c) => c.id === band.id)!.mammothAt).toBe(g.clock.tick)
  })
})
