import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { Biome } from '@/engine/content/biomes'
import { BAND_RULES } from '@/engine/content/bands'
import { ANIMAL_RULES } from '@/engine/content/fauna'
import { INVENTION_EFFECTS, INVENTION_KINDS, INVENTION_RULES } from '@/engine/content/inventions'
import { createRng } from '@/engine/core/random'
import { regrow, wander, type Herd } from '@/engine/fauna/fauna'
import {
  clearDirty,
  createGame,
  foodCapacity,
  larderOf,
  poolLarders,
  rearedMeat,
  shareDistance,
  step,
  type Camp,
  type GameState,
} from '@/engine/game'
import { allDiscovered, createInventions, eraGate } from '@/engine/inventions/inventions'
import { loadGame, saveGame } from '@/engine/save/save'
import { PLAYER } from '@/engine/territory/territory'
import { createLarder } from '@/engine/tribe/tribe'
import type { World } from '@/engine/world/world'

// Sans peuples ni événements rares : la tribu du joueur seule, mois après mois.
const options = {
  seed: 'élevage',
  randomStart: false,
  width: 192,
  height: 96,
  peoples: 0,
  secrets: false,
  rareEvents: false,
}

const known = () => ({ ...createInventions(), discovered: allDiscovered() })

/** Un troupeau posé à côté d'un campement, qui ne bouge pas de lui-même. */
function herdNear(camp: Camp, kind: Herd['kind'] = 'cerf', id = 1, dx = 2): Herd {
  const at = { x: camp.x + dx, y: camp.y }
  return { id, kind, ...at, size: ANIMAL_RULES[kind].herdSize, goal: { ...at } }
}

/** La bande de départ devenue village, avec l'agriculture et, si demandé, l'élevage. */
function villageGame(elevage = true): { g: GameState; village: Camp } {
  const g = createGame(options)
  g.inventions.ranks.agriculture = 'E'
  if (elevage) g.inventions.ranks.elevage = 'E'
  const village = g.camps[0]!
  village.village = true
  return { g, village }
}

/** Une plaine sans eau : les troupeaux peuvent aller partout. */
function plain(width = 40, height = 40): World {
  const size = width * height
  const zeros = new Float32Array(size)
  return {
    seed: 'plaine',
    width,
    height,
    elevation: zeros,
    moisture: zeros,
    temperature: zeros,
    biome: new Uint8Array(size).fill(Biome.Plain),
    river: new Uint8Array(size),
  }
}

describe('élevage et roue : données', () => {
  it('l’élevage est du Néolithique (chasse), la roue de l’Âge des métaux (terre)', () => {
    expect(INVENTION_RULES.elevage).toMatchObject({
      era: 'neolithique',
      branch: 'chasse',
      practice: 'troupeaux',
      requires: ['agriculture'],
    })
    expect(INVENTION_RULES.roue).toMatchObject({
      era: 'metaux',
      branch: 'terre',
      practice: 'villages',
      requires: ['portage', 'agriculture'],
    })
    // Des chemins pour les chariots.
    expect(INVENTION_RULES.routes.requires).toEqual(['roue'])
  })

  it('le palier de l’Âge des métaux reste à 4 savoirs, sur 6 du Néolithique', () => {
    const neo = INVENTION_KINDS.filter((k) => INVENTION_RULES[k].era === 'neolithique')
    expect(neo).toHaveLength(6)
    expect(eraGate(known(), 'metaux')!.need).toBe(4)
    // Avec la roue et l'araire, l'Âge des métaux compte 5 savoirs : l'Antiquité en demande 4.
    expect(eraGate(known(), 'antiquite')!.need).toBe(4)
  })

  it('une sauvegarde qui avait déjà les routes reçoit la roue', () => {
    const g = createGame(options)
    g.inventions.ranks.routes = 'C'
    const copy = loadGame({ ...JSON.parse(JSON.stringify(saveGame(g))), version: 1 })
    expect(copy.inventions.ranks.roue).toBe('E')
  })
})

describe('chasse d’abord près des troupeaux', () => {
  it('une bande qui voit du gibier chasse même réserve pleine, et ménage ses terres', () => {
    const run = (withHerd: boolean) => {
      const g = createGame(options)
      const band = g.camps[0]!
      let meat = 0
      let hunted = 0
      for (let month = 0; month < 6; month++) {
        g.herds = withHerd ? [herdNear(band)] : []
        larderOf(band).food = foodCapacity(g)
        step(g)
        meat += larderOf(band).lastMeat
        hunted += band.hunters ?? 0
        clearDirty(g)
      }
      const land = g.abundance.reduce((a, b) => a + b, 0)
      return { meat, hunted, land }
    }
    const hunting = run(true)
    const gathering = run(false)
    expect(hunting.hunted).toBeGreaterThan(0)
    expect(hunting.meat).toBeGreaterThan(0)
    expect(gathering.meat).toBe(0)
    // La viande a fait une part des repas : la cueillette a moins usé les terres.
    expect(hunting.land).toBeGreaterThan(gathering.land)
  })

  it('la viande ne passe jamais la réserve pleine plus les repas du mois (fast-check)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 40 }),
        fc.constantFrom('cerf', 'sanglier'),
        (n, kind) => {
          const g = createGame({ ...options, seed: `chasse-${n}` })
          const band = g.camps[0]!
          g.herds = [herdNear(band, kind)]
          larderOf(band).food = foodCapacity(g)
          step(g)
          expect(larderOf(band).food).toBeLessThanOrEqual(foodCapacity(g) + 1e-9)
          expect(larderOf(band).lastMeat).toBeLessThanOrEqual(
            (band.members ?? 0) + foodCapacity(g) + 1e-9,
          )
        },
      ),
      { numRuns: 12 },
    )
  })

  it('partie réserve pleine, la viande en trop ne remplit pas le journal', () => {
    const g = createGame(options)
    const band = g.camps[0]!
    for (let month = 0; month < 24; month++) {
      g.herds = [herdNear(band)]
      larderOf(band).food = foodCapacity(g)
      g.events.length = 0
      step(g)
      expect(g.events.filter((e) => e.type === 'meatLost')).toEqual([])
      clearDirty(g)
    }
  })
})

describe('élevage', () => {
  it('sans l’élevage, un village n’apprivoise rien', () => {
    const { g, village } = villageGame(false)
    g.herds = [herdNear(village)]
    step(g)
    expect(g.herds[0]!.tamedBy).toBeUndefined()
  })

  it('avec l’élevage, un village apprivoise un troupeau qu’il voit, un seul, jamais de mammouths', () => {
    const { g, village } = villageGame()
    g.herds = [
      herdNear(village, 'mammouth', 1, 1),
      herdNear(village, 'cerf', 2, 2),
      herdNear(village, 'sanglier', 3, 3),
    ]
    step(g)
    expect(g.herds.map((h) => h.tamedBy)).toEqual([undefined, village.id, undefined])
    expect(g.events).toContainEqual({
      type: 'herdTamed',
      campId: village.id,
      animal: 'cerf',
      camp: { name: village.name, village: true },
    })
  })

  it('une bande n’apprivoise pas, et ne chasse pas le troupeau d’un village', () => {
    const { g, village } = villageGame()
    g.herds = [herdNear(village)]
    step(g)
    const herd = g.herds[0]!
    expect(herd.tamedBy).toBe(village.id)
    // Une bande affamée campe à côté du troupeau gardé.
    const band: Camp = {
      id: g.nextId++,
      owner: PLAYER,
      x: herd.x - 1,
      y: herd.y,
      members: 12,
      share: 12,
      larder: createLarder(0),
    }
    g.camps.push(band)
    for (let month = 0; month < 12; month++) step(g)
    expect(band.hunters ?? 0).toBe(0)
    expect(g.herds[0]!.size).toBe(ANIMAL_RULES.cerf.herdSize)
  })

  it('le troupeau donne sa viande chaque mois, sans perdre de bêtes', () => {
    const { g, village } = villageGame()
    g.herds = [herdNear(village)]
    step(g)
    larderOf(village).food = 0
    const size = g.herds[0]!.size
    const expected = size * INVENTION_RULES.elevage.range.e.mean
    expect(rearedMeat(g, village)).toBe(expected)
    step(g)
    expect(larderOf(village).lastMeat).toBeGreaterThanOrEqual(expected)
    expect(g.herds[0]!.size).toBe(size)
  })

  it('un meilleur rang donne plus de viande par bête', () => {
    const { g, village } = villageGame()
    g.herds = [herdNear(village)]
    step(g)
    const low = rearedMeat(g, village)
    g.inventions.ranks.elevage = 'S'
    expect(rearedMeat(g, village)).toBe(low * 3)
  })

  it('le village disparu, son troupeau redevient sauvage', () => {
    const { g, village } = villageGame()
    g.herds = [herdNear(village)]
    step(g)
    expect(g.herds[0]!.tamedBy).toBe(village.id)
    village.village = false
    g.inventions.ranks.elevage = undefined
    step(g)
    expect(g.herds[0]!.tamedBy).toBeUndefined()
  })

  it('le troupeau gardé est sauvegardé avec son village', () => {
    const { g, village } = villageGame()
    g.herds = [herdNear(village)]
    step(g)
    const copy = loadGame(JSON.parse(JSON.stringify(saveGame(g))))
    expect(copy.herds[0]!.tamedBy).toBe(village.id)
  })

  it('un troupeau gardé finit toujours dans son pâturage (fast-check)', () => {
    const world = plain()
    fc.assert(
      fc.property(
        fc.double({ min: 5, max: 35, noNaN: true }),
        fc.double({ min: 5, max: 35, noNaN: true }),
        fc.integer({ min: 0, max: 1e6 }),
        (x, y, seed) => {
          const rng = createRng(seed)
          const pasture = { x: 20, y: 20, roam: INVENTION_EFFECTS.elevage.roam }
          const herd: Herd = { id: 1, kind: 'cerf', x, y, size: 8, goal: { x, y }, tamedBy: 1 }
          for (let i = 0; i < 400; i++) wander(herd, world, rng, pasture)
          // Une fois rentré, il ne quitte plus le disque : on le vérifie sur la suite.
          for (let i = 0; i < 100; i++) {
            wander(herd, world, rng, pasture)
            expect(Math.hypot(herd.x - pasture.x, herd.y - pasture.y)).toBeLessThanOrEqual(
              pasture.roam + 1e-9,
            )
          }
        },
      ),
      // Le départ qui sortait du disque quand les buts se tiraient dans un carré.
      { numRuns: 40, examples: [[14.315665010121515, 5.000000000000006, 989646]] },
    )
  })

  it('un troupeau gardé se reforme plus vite', () => {
    const count = (factor: number) => {
      const rng = createRng('repousse')
      let born = 0
      for (let i = 0; i < 4000; i++) {
        const herd: Herd = { id: 1, kind: 'cerf', x: 0, y: 0, size: 1, goal: { x: 0, y: 0 } }
        regrow(herd, rng, factor)
        born += herd.size - 1
      }
      return born
    }
    const wild = count(1)
    const kept = count(INVENTION_EFFECTS.elevage.regrowthFactor)
    expect(kept / wild).toBeGreaterThan(1.7)
    expect(kept / wild).toBeLessThan(2.3)
  })
})

describe('roue', () => {
  it('allonge la distance de mise en commun des réserves', () => {
    const g = createGame(options)
    expect(shareDistance(g)).toBe(BAND_RULES.shareDistance)
    g.inventions.ranks.roue = 'E'
    expect(shareDistance(g)).toBe(BAND_RULES.shareDistance + INVENTION_RULES.roue.range.e.mean)
    g.inventions.ranks.roue = 'S'
    expect(shareDistance(g)).toBe(BAND_RULES.shareDistance + INVENTION_RULES.roue.range.s.mean)
  })

  it('deux campements un peu trop loin l’un de l’autre partagent leurs vivres avec la roue', () => {
    const pooled = (wheel: boolean) => {
      const g = createGame(options)
      if (wheel) g.inventions.ranks.roue = 'E'
      const a = g.camps[0]!
      const b: Camp = {
        id: g.nextId++,
        owner: PLAYER,
        x: a.x + BAND_RULES.shareDistance + 1,
        y: a.y,
        members: a.members,
        share: a.members,
        larder: createLarder(0),
      }
      g.camps.push(b)
      larderOf(a).food = 100
      poolLarders(g)
      return larderOf(b).food
    }
    expect(pooled(false)).toBe(0)
    expect(pooled(true)).toBeGreaterThan(0)
  })
})
