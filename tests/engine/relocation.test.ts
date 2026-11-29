import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { RELOCATION_RULES } from '@/engine/content/villages'
import {
  applyCommand,
  campCapacity,
  campEfficiency,
  cannotBuildVillage,
  cannotRelocate,
  cannotSplit,
  createGame,
  relocationCost,
  step,
  type Camp,
  type GameState,
} from '@/engine/game'
import { Visibility } from '@/engine/fog/fog'
import { PLAYER } from '@/engine/territory/territory'
import { isPassable } from '@/engine/units/units'
import { createLarder } from '@/engine/tribe/tribe'
import { home } from '../home'

const options = { seed: 'village', randomStart: false, width: 192, height: 96, rareEvents: false }

/** Un village de 80 habitants bien pourvu, sur une carte tout entière connue. */
function village(): { g: GameState; v: Camp } {
  const g = createGame(options)
  g.inventions.ranks.agriculture = 'E'
  g.tribe.population = 40
  home(g).food = 200
  expect(applyCommand(g, { type: 'buildVillage' })).toEqual({ ok: true })
  const v = g.camps[0]!
  g.tribe.population = 80
  v.members = 80
  v.share = 80
  home(g).food = 400
  g.fog.cells.fill(Visibility.Visible)
  // Le village a eu le temps de prendre ses terres.
  for (let m = 0; m < 12; m++) {
    home(g).food = 400
    step(g)
  }
  return { g, v }
}

/** Un site où ce village peut déménager, entre `min` et `max` cases de lui. */
function siteFor(g: GameState, v: Camp, min = 18, max = RELOCATION_RULES.reach - 2) {
  for (let r = min; r <= max; r++)
    for (let a = 0; a < 32; a++) {
      const x = Math.floor(v.x + r * Math.cos((a / 32) * 2 * Math.PI)) + 0.5
      const y = Math.floor(v.y + r * Math.sin((a / 32) * 2 * Math.PI)) + 0.5
      if (isPassable(g.world, x, y) && cannotRelocate(g, v, { x, y }) === null) return { x, y }
    }
  throw new Error('Aucun site pour déménager')
}

/** Cellules du joueur, hors zones des bandes, plus proches de ce point que de `from`. */
function landNear(g: GameState, at: { x: number; y: number }, from: { x: number; y: number }) {
  const zones = new Set(g.bandCells)
  let n = 0
  g.territory.owner.forEach((o, i) => {
    if (o !== PLAYER || zones.has(i)) return
    const x = (i % g.world.width) + 0.5
    const y = Math.floor(i / g.world.width) + 0.5
    if (Math.hypot(x - at.x, y - at.y) < Math.hypot(x - from.x, y - from.y)) n++
  })
  return n
}

/** Fait marcher le convoi (nourri) jusqu'à ce qu'il soit réinstallé, en mois. */
function walk(g: GameState, c: Camp, months = 24): number {
  for (let m = 1; m <= months; m++) {
    c.larder!.food = Math.min(c.larder!.food, campCapacity(g, c))
    c.larder!.food = Math.max(c.larder!.food, 200)
    step(g)
    if (!c.convoy) return m
  }
  return Infinity
}

describe('déménager un village', () => {
  it('coûte des rations selon les habitants, et du cuivre pour une cité', () => {
    const { v } = village()
    expect(relocationCost(v)).toEqual({ food: RELOCATION_RULES.foodBase + v.members!, copper: 0 })
    v.city = true
    expect(relocationCost(v).copper).toBe(RELOCATION_RULES.cityCopper)
  })

  it('il faut un village, ses vivres, et un site connu, libre et à portée', () => {
    const { g, v } = village()
    expect(cannotRelocate(g, undefined)).toMatch(/village/)
    const band = { ...v, id: 999, village: false }
    expect(cannotRelocate(g, band)).toMatch(/village/)
    home(g).food = relocationCost(v).food - 1
    expect(cannotRelocate(g, v)).toMatch(/rations/)
    home(g).food = 400
    expect(cannotRelocate(g, v)).toBeNull()
    v.city = true
    g.tribe.materials.cuivre = RELOCATION_RULES.cityCopper - 1
    expect(cannotRelocate(g, v)).toMatch(/cuivre/)
    v.city = false
    expect(cannotRelocate(g, v, { x: -5, y: 3 })).toMatch(/hors du monde/)
    expect(cannotRelocate(g, v, { x: Number.NaN, y: 3 })).toMatch(/hors du monde/)
    const site = siteFor(g, v)
    expect(cannotRelocate(g, v, site)).toBeNull()
    // Sur l'eau (s'il y en a sur la carte), ou trop loin.
    const water = g.world.biome.findIndex((_, i) => !isPassable(g.world, i % 192, i / 192))
    if (water >= 0)
      expect(
        cannotRelocate(g, v, { x: (water % 192) + 0.5, y: Math.floor(water / 192) + 0.5 }),
      ).toMatch(/infranchissable/)
    const far = { x: v.x + RELOCATION_RULES.reach + 1, y: v.y }
    if (isPassable(g.world, far.x, far.y)) expect(cannotRelocate(g, v, far)).toMatch(/Trop loin/)
    // Trop près d'un autre village : il ne se gêne pas lui-même, mais les autres comptent.
    expect(cannotRelocate(g, v, { x: v.x + 1, y: v.y })).toBeNull()
    const other: Camp = { id: 998, owner: PLAYER, x: site.x + 2, y: site.y, village: true }
    g.camps.push(other)
    expect(cannotRelocate(g, v, site)).toMatch(/Trop près/)
  })

  it('le village paie, abandonne ses terres et marche en convoi sans perdre ses greniers', () => {
    const { g, v } = village()
    const from = { x: v.x, y: v.y }
    const capacity = campCapacity(g, v)
    const site = siteFor(g, v)
    expect(landNear(g, from, site)).toBeGreaterThan(50)
    home(g).food = 400
    const cost = relocationCost(v).food
    expect(applyCommand(g, { type: 'relocateVillage', campId: v.id, ...site })).toEqual({
      ok: true,
    })
    expect(home(g).food).toBe(400 - cost)
    expect(v.village).toBe(false)
    expect(v.convoy).toBe('village')
    expect(v.target).toEqual(site)
    // Ses anciennes terres sont rendues : il ne garde que la zone qui le suit.
    expect(landNear(g, from, site)).toBe(0)
    expect(campEfficiency(v)).toBe(1)
    expect(campCapacity(g, v)).toBe(capacity)
    expect(cannotSplit(g, v)).toMatch(/ne se scinde pas/)
    expect(applyCommand(g, { type: 'setRoaming', campId: v.id, roaming: true }).ok).toBe(false)
    // Un convoi n'est plus un village : il ne déménage pas une deuxième fois.
    expect(applyCommand(g, { type: 'relocateVillage', campId: v.id, ...site }).ok).toBe(false)
  })

  it('à l’arrivée, il se réinstalle seul, sans payer, et ses terres repoussent là', () => {
    const { g, v } = village()
    const from = { x: v.x, y: v.y }
    const site = siteFor(g, v)
    applyCommand(g, { type: 'relocateVillage', campId: v.id, ...site })
    const months = walk(g, v)
    expect(months).toBeLessThan(12)
    expect(v.village).toBe(true)
    expect(v.convoy).toBeUndefined()
    expect(Math.hypot(v.x - site.x, v.y - site.y)).toBeLessThan(1)
    for (let m = 0; m < 6; m++) step(g)
    expect(landNear(g, site, from)).toBeGreaterThan(30)
    expect(landNear(g, from, site)).toBe(0)
  })

  it('une cité reste une cité, et garde sa place parmi les cités en route', () => {
    const { g, v } = village()
    v.city = true
    g.inventions.ranks.ecriture = 'E'
    g.tribe.materials.cuivre = 10
    const site = siteFor(g, v)
    applyCommand(g, { type: 'relocateVillage', campId: v.id, ...site })
    expect(g.tribe.materials.cuivre).toBe(10 - RELOCATION_RULES.cityCopper)
    expect(v.convoy).toBe('city')
    expect(v.city).toBe(false)
    walk(g, v)
    expect(v.city).toBe(true)
    expect(v.village).toBe(true)
    expect(g.events.some((e) => e.type === 'relocated' && e.city)).toBe(true)
  })

  it('si le site est pris à l’arrivée, il attend, puis s’installe ailleurs sans payer', () => {
    const { g, v } = village()
    const site = siteFor(g, v)
    applyCommand(g, { type: 'relocateVillage', campId: v.id, ...site })
    g.camps.push({ id: 997, owner: 2, x: site.x + 3, y: site.y })
    expect(walk(g, v, 12)).toBe(Infinity)
    expect(v.convoy).toBe('village')
    expect(cannotBuildVillage(g, v.id)).toMatch(/Trop près/)
    g.camps = g.camps.filter((c) => c.id !== 997)
    expect(cannotBuildVillage(g, v.id)).toBeNull()
    const food = v.larder!.food
    expect(applyCommand(g, { type: 'buildVillage', campId: v.id })).toEqual({ ok: true })
    expect(v.larder!.food).toBe(food)
    expect(v.village).toBe(true)
  })

  it('un ordre refusé ne coûte rien ; accepté, il ne change pas les gens de la tribu', () => {
    // Un seul monde, remis à l'identique à chaque exécution : en générer un est trop lent.
    const { g, v } = village()
    const owner = g.territory.owner.slice()
    const camps = g.camps.map((c) => ({ ...c }))
    const bandCells = [...g.bandCells]
    fc.assert(
      fc.property(
        fc.integer({ min: -40, max: 40 }),
        fc.integer({ min: -40, max: 40 }),
        fc.integer({ min: 0, max: 400 }),
        (dx, dy, food) => {
          g.territory.owner.set(owner)
          g.bandCells = [...bandCells]
          g.camps = camps.map((c) => ({ ...c, larder: c.larder && createLarder(c.larder.food) }))
          const me = g.camps.find((c) => c.id === v.id)!
          me.larder!.food = food
          const before = g.tribe.population
          const to = { x: me.x + dx, y: me.y + dy }
          const ok = applyCommand(g, { type: 'relocateVillage', campId: me.id, ...to }).ok
          const people = g.camps
            .filter((c) => c.owner === PLAYER)
            .reduce((a, c) => a + (c.members ?? 0), 0)
          expect(people).toBe(before)
          if (!ok) {
            expect(me.village).toBe(true)
            expect(me.target ?? null).toBeNull()
            expect(me.larder!.food).toBe(food)
          } else {
            expect(food).toBeGreaterThanOrEqual(relocationCost(me).food)
            expect(Math.hypot(dx, dy)).toBeLessThanOrEqual(RELOCATION_RULES.reach)
            expect(me.larder!.food).toBe(food - relocationCost(me).food)
          }
        },
      ),
      { numRuns: 40 },
    )
  }, 30_000)
})
