import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { Biome } from '@/engine/content/biomes'
import { INVENTION_EFFECTS, INVENTION_KINDS, INVENTION_RULES } from '@/engine/content/inventions'
import { RIVER_RULES } from '@/engine/content/rivers'
import { Visibility } from '@/engine/fog/fog'
import {
  campCapacity,
  createGame,
  playerYearAt,
  refreshFertility,
  refreshYear,
  riverCrossCost,
  seaFoodOf,
  step,
  yearAt,
} from '@/engine/game'
import {
  cannotStart,
  createInventions,
  eraGate,
  type InventionsState,
  allDiscovered,
} from '@/engine/inventions/inventions'
import { loadGame, saveGame } from '@/engine/save/save'
import { findPath } from '@/engine/units/path'
import { moveAlong, type Mover } from '@/engine/units/units'
import { fertilityOf } from '@/engine/world/richness'
import type { World } from '@/engine/world/world'
import type { InventionKind } from '@/engine/content/inventions'

/** Inventions de départ, arbre entièrement découvert (les secrets ont leurs propres tests). */
const known = () => ({ ...createInventions(), discovered: allDiscovered() })

const options = {
  secrets: false,
  seed: 'néolithique',
  randomStart: false,
  width: 192,
  height: 96,
  rareEvents: false,
  peoples: 0,
}

const NEW: InventionKind[] = ['poterie', 'pirogue', 'irrigation', 'calendrier']
const ALL_MATERIALS = { silex: 99, cuivre: 99, etain: 99 }

function knowing(...kinds: InventionKind[]): InventionsState {
  const inv = known()
  for (const k of kinds) inv.ranks[k] = 'E'
  return inv
}

/** Une plaine coupée en son milieu par un fleuve, du nord au sud. */
function riverWorld(width = 9, height = 3): World {
  const size = width * height
  const river = new Uint8Array(size)
  for (let y = 0; y < height; y++) river[y * width + Math.floor(width / 2)] = 1
  const zeros = new Float32Array(size)
  return {
    seed: 'fleuve',
    width,
    height,
    elevation: zeros,
    moisture: zeros,
    temperature: zeros,
    biome: new Uint8Array(size).fill(Biome.Plain),
    river,
  }
}

describe('savoirs du Néolithique : données et palier', () => {
  it('poterie, pirogue, irrigation et calendrier sont du Néolithique, dans leurs branches', () => {
    expect(NEW.map((k) => INVENTION_RULES[k].era)).toEqual(Array(4).fill('neolithique'))
    expect(NEW.map((k) => INVENTION_RULES[k].branch)).toEqual(['feu', 'eau', 'eau', 'savoir'])
    expect(INVENTION_RULES.poterie.requires).toEqual(['feu'])
    expect(INVENTION_RULES.pirogue.requires).toEqual(['harpon', 'taille'])
    expect(INVENTION_RULES.irrigation.requires).toEqual(['agriculture'])
    expect(INVENTION_RULES.calendrier.requires).toEqual(['agriculture'])
  })

  it('la métallurgie demande la poterie, l’écriture le calendrier', () => {
    expect(INVENTION_RULES.metallurgie.requires).toContain('poterie')
    expect(INVENTION_RULES.ecriture.requires).toContain('calendrier')
    const inv = knowing(
      ...INVENTION_KINDS.filter((k) => INVENTION_RULES[k].era === 'paleolithique'),
      'agriculture',
      'pirogue',
      'irrigation',
      'calendrier',
    )
    expect(cannotStart(inv, 'metallurgie', ALL_MATERIALS)).toMatch(/Poterie/)
    inv.ranks.poterie = 'E'
    expect(cannotStart(inv, 'metallurgie', ALL_MATERIALS)).toBeNull()
    inv.ranks.metallurgie = 'E'
    inv.ranks.bronze = 'E'
    inv.ranks.routes = 'E'
    delete inv.ranks.calendrier
    expect(cannotStart(inv, 'ecriture', ALL_MATERIALS)).toMatch(/Calendrier/)
  })

  it('le palier du Néolithique laisse un savoir de côté : 4 sur 5', () => {
    const paleo = INVENTION_KINDS.filter((k) => INVENTION_RULES[k].era === 'paleolithique')
    // Agriculture et poterie (prérequis) ne suffisent pas : il en faut deux autres.
    const inv = knowing(...paleo, 'agriculture', 'poterie', 'pirogue')
    expect(eraGate(inv, 'metaux')).toEqual({ have: 3, need: 4 })
    expect(cannotStart(inv, 'metallurgie', ALL_MATERIALS)).toMatch(/4 savoirs du Néolithique/)
    // N'importe lequel des trois restants fait l'affaire.
    for (const fourth of ['irrigation', 'calendrier'] as const) {
      const with4 = knowing(...paleo, 'agriculture', 'poterie', 'pirogue', fourth)
      expect(cannotStart(with4, 'metallurgie', ALL_MATERIALS)).toBeNull()
    }
    const without = knowing(...paleo, 'agriculture', 'poterie', 'irrigation', 'calendrier')
    expect(cannotStart(without, 'metallurgie', ALL_MATERIALS)).toBeNull()
  })
})

describe('poterie', () => {
  it('ses greniers agrandissent la réserve de chaque campement, selon le rang', () => {
    const g = createGame(options)
    const camp = g.camps[0]!
    const before = campCapacity(g, camp)
    g.inventions.ranks.poterie = 'E'
    const e = campCapacity(g, camp)
    g.inventions.ranks.poterie = 'S'
    const s = campCapacity(g, camp)
    expect(e).toBeGreaterThan(before)
    expect(s).toBeGreaterThan(e)
  })
})

describe('pirogue', () => {
  it('les fleuves ne coûtent presque plus rien à traverser', () => {
    const g = createGame(options)
    expect(riverCrossCost(g)).toBe(RIVER_RULES.crossCost)
    g.inventions.ranks.pirogue = 'E'
    expect(riverCrossCost(g)).toBe(INVENTION_EFFECTS.pirogue.riverCrossCost)
    expect(INVENTION_EFFECTS.pirogue.riverCrossCost).toBeLessThan(RIVER_RULES.crossCost)
  })

  it('un chemin qui passe le fleuve coûte moins en pirogue, et suit le même tracé', () => {
    const w = riverWorld()
    const known = { cells: new Uint8Array(w.width * w.height).fill(Visibility.Seen) }
    const from = { x: 0.5, y: 1.5 }
    const to = { x: 8.5, y: 1.5 }
    const ford = findPath(w, known, from, to)!
    const boat = findPath(w, known, from, to, Infinity, INVENTION_EFFECTS.pirogue.riverCrossCost)!
    expect(boat.cost).toBeLessThan(ford.cost)
    expect(boat.points.at(-1)).toEqual(to)
    // Avec le plafond du gué moins un peu, seul le chemin en pirogue passe.
    expect(findPath(w, known, from, to, boat.cost + 0.01)).toBeNull()
  })

  it('une bande sur le fleuve avance plus vite en pirogue', () => {
    const w = riverWorld()
    const mover = (): Mover => ({
      x: 4.5,
      y: 1.5,
      target: { x: 8.5, y: 1.5 },
      path: [],
      plannedFog: 0,
      patience: 100,
    })
    const ford = mover()
    const boat = mover()
    moveAlong(ford, w, 1)
    moveAlong(boat, w, 1, INVENTION_EFFECTS.pirogue.riverCrossCost)
    expect(boat.x).toBeGreaterThan(ford.x)
  })

  it('la mer côtière nourrit les terres du rivage, et elles seules', () => {
    const g = createGame(options)
    const shore = [...g.shore.keys()].filter((i) => g.shore[i] === 1)
    const inland = [...g.shore.keys()].filter(
      (i) => g.shore[i] === 0 && g.world.biome[i] === Biome.Plain,
    )
    expect(shore.length).toBeGreaterThan(0)
    expect(seaFoodOf(g, shore)).toBe(0)
    g.inventions.ranks.pirogue = 'E'
    const e = seaFoodOf(g, shore)
    expect(e).toBeGreaterThan(shore.length * INVENTION_EFFECTS.pirogue.seaFoodPerShoreCell)
    expect(seaFoodOf(g, inland)).toBe(0)
    g.inventions.ranks.pirogue = 'S'
    expect(seaFoodOf(g, shore)).toBeGreaterThan(e)
  })
})

describe('irrigation', () => {
  it('ne retire jamais de fertilité, en ajoute près des fleuves, et rend cultivable le désert', () => {
    const g = createGame(options)
    const dry = fertilityOf(g.world)
    const wet = fertilityOf(g.world, undefined, 4)
    let gained = 0
    for (let i = 0; i < dry.length; i++) {
      expect(wet[i]!).toBeGreaterThanOrEqual(dry[i]!)
      if (wet[i]! > dry[i]!) gained++
      // Ni l'eau ni la montagne ne deviennent des champs.
      if (g.world.biome[i] === Biome.Mountain || g.world.biome[i] === Biome.Ocean)
        expect(wet[i]).toBe(0)
    }
    expect(gained).toBeGreaterThan(0)
    expect(fertilityOf(g.world, undefined, 0)).toEqual(dry)
  })

  it('les terres sèches au bord d’un fleuve deviennent cultivables', () => {
    // Fleuve en x = 6 : portée de 3 + 1 cases, le bord (x = 0) reste hors d'atteinte.
    const w = riverWorld(13)
    w.biome.fill(Biome.Desert)
    expect(fertilityOf(w).every((f) => f === 0)).toBe(true)
    const wet = fertilityOf(w, undefined, 1)
    expect(wet[Math.floor(w.width / 2)]).toBeGreaterThan(INVENTION_EFFECTS.irrigation.dryFertility)
    // Le désert hors de portée reste sec.
    expect(wet[0]).toBe(0)
  })

  it('la fertilité suit l’irrigation dès qu’elle est faite, et après une sauvegarde', () => {
    const g = createGame(options)
    const before = g.fertility.reduce((a, b) => a + b, 0)
    g.inventions.current = { kind: 'irrigation', progress: 1e9, work: 1 }
    step(g)
    expect(g.inventions.ranks.irrigation).toBeDefined()
    const after = g.fertility.reduce((a, b) => a + b, 0)
    expect(after).toBeGreaterThan(before)
    const copy = loadGame(JSON.parse(JSON.stringify(saveGame(g))))
    expect(copy.fertility).toEqual(g.fertility)
  })

  it('un monde sans irrigation garde la fertilité d’avant (même graine, mêmes champs)', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 6 }), (seed) => {
        const g = createGame({ ...options, seed })
        const fresh = g.fertility
        refreshFertility(g)
        expect(g.fertility).toEqual(fresh)
      }),
      { numRuns: 4 },
    )
  }, 60_000)
})

describe('calendrier', () => {
  it('amortit les mauvaises années sans toucher aux bonnes, selon le rang', () => {
    const g = createGame(options)
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 200 }),
        fc.integer({ min: 0, max: options.width - 1 }),
        fc.integer({ min: 0, max: options.height - 1 }),
        (yearIndex, x, y) => {
          g.clock.tick = yearIndex * 12
          refreshYear(g)
          delete g.inventions.ranks.calendrier
          const raw = yearAt(g, x, y)
          expect(playerYearAt(g, x, y)).toBe(raw)
          g.inventions.ranks.calendrier = 'E'
          const e = playerYearAt(g, x, y)
          g.inventions.ranks.calendrier = 'S'
          const s = playerYearAt(g, x, y)
          if (raw >= 1) {
            expect(e).toBe(raw)
            expect(s).toBe(raw)
          } else {
            expect(e).toBeGreaterThan(raw)
            expect(s).toBeGreaterThanOrEqual(e)
            expect(s).toBeLessThanOrEqual(1)
            // Au rang S, la moitié du manque est sauvée.
            expect(1 - s).toBeCloseTo((1 - raw) * 0.5, 6)
          }
        },
      ),
      { numRuns: 200 },
    )
  })
})

describe('sauvegardes d’avant le lot C', () => {
  it('qui a la métallurgie reçoit la poterie, qui a l’écriture reçoit le calendrier', () => {
    const g = createGame(options)
    g.inventions.ranks.agriculture = 'C'
    g.inventions.ranks.metallurgie = 'B'
    g.inventions.ranks.bronze = 'E'
    g.inventions.ranks.ecriture = 'E'
    const data = { ...JSON.parse(JSON.stringify(saveGame(g))), version: 1 }
    const copy = loadGame(data)
    expect(copy.inventions.ranks.poterie).toBe('E')
    expect(copy.inventions.ranks.calendrier).toBe('E')
    // Rien n'est donné à qui n'a pas encore ces savoirs.
    const young = loadGame(JSON.parse(JSON.stringify(saveGame(createGame(options)))))
    expect(young.inventions.ranks.poterie).toBeUndefined()
    expect(young.inventions.ranks.calendrier).toBeUndefined()
  })
})
