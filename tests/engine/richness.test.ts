import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { Biome, BIOMES, isWater, type BiomeId } from '@/engine/content/biomes'
import { RICHNESS_RULES as R } from '@/engine/content/richness'
import { FERTILITY } from '@/engine/content/villages'
import { generateWorld } from '@/engine/world/generate'
import { falloff, fertilityOf, foodRichness } from '@/engine/world/richness'
import type { World } from '@/engine/world/world'

/** Un monde de plaine, à modeler cellule par cellule. */
function plain(width: number, height: number): World {
  const size = width * height
  return {
    seed: 'test',
    width,
    height,
    elevation: new Float32Array(size).fill(0.3),
    moisture: new Float32Array(size).fill(0.5),
    temperature: new Float32Array(size).fill(0.5),
    biome: new Uint8Array(size).fill(Biome.Plain),
    river: new Uint8Array(size),
  }
}

const PLAIN = BIOMES[Biome.Plain].food

describe('richesse des terres', () => {
  it('un bonus vaut tout sur place, décroît, et s’éteint au-delà de sa portée', () => {
    expect(falloff(0, 3)).toBe(1)
    expect(falloff(1, 3)).toBeLessThan(1)
    expect(falloff(3, 3)).toBeGreaterThan(0)
    expect(falloff(3, 3)).toBeLessThan(falloff(2, 3))
    expect(falloff(4, 3)).toBe(0)
    expect(falloff(Infinity, 3)).toBe(0)
  })

  it('une plaine loin de tout ne vaut que son biome', () => {
    const w = plain(20, 20)
    expect(foodRichness(w)[10 * 20 + 10]).toBeCloseTo(PLAIN)
  })

  it('les terres près d’un fleuve nourrissent davantage, de moins en moins en s’éloignant', () => {
    const w = plain(30, 9)
    for (let y = 0; y < 9; y++) w.river[y * 30 + 15] = 100
    const food = foodRichness(w)
    const at = (x: number) => food[4 * 30 + x]!
    expect(at(15)).toBeCloseTo(PLAIN + R.river)
    for (let d = 1; d <= R.riverReach; d++) {
      expect(at(15 + d)).toBeLessThan(at(15 + d - 1))
      expect(at(15 + d)).toBeGreaterThan(PLAIN)
      expect(at(15 - d)).toBeCloseTo(at(15 + d))
    }
    expect(at(15 + R.riverReach + 1)).toBeCloseTo(PLAIN)
  })

  it('le rivage nourrit (coquillages, pêche à pied), la mer elle-même ne compte pas', () => {
    const w = plain(20, 5)
    for (let y = 0; y < 5; y++) {
      w.biome[y * 20] = Biome.Ocean
      w.elevation[y * 20] = -0.2
    }
    const food = foodRichness(w)
    const at = (x: number) => food[2 * 20 + x]!
    expect(at(0)).toBe(0)
    expect(at(1)).toBeCloseTo(PLAIN + R.coast)
    expect(at(2)).toBeLessThan(at(1))
    expect(at(2)).toBeGreaterThan(PLAIN)
    expect(at(1 + R.coastReach + 1)).toBeCloseTo(PLAIN)
  })

  it('la lisière entre plaine et forêt nourrit un peu plus ; pas celle d’un désert', () => {
    const w = plain(20, 3)
    for (let y = 0; y < 3; y++) for (let x = 10; x < 20; x++) w.biome[y * 20 + x] = Biome.Forest
    for (let y = 0; y < 3; y++) w.biome[y * 20 + 2] = Biome.Desert
    const food = foodRichness(w)
    const at = (x: number) => food[20 + x]!
    expect(at(9)).toBeCloseTo(PLAIN + R.edge)
    expect(at(10)).toBeCloseTo(BIOMES[Biome.Forest].food + R.edge)
    expect(at(5)).toBeCloseTo(PLAIN)
    // Le désert ne fait pas de lisière : la plaine qui le touche reste une plaine.
    expect(at(1)).toBeCloseTo(PLAIN)
    expect(at(2)).toBeCloseTo(BIOMES[Biome.Desert].food)
  })

  it('les limons d’un fleuve rendent les champs plus fertiles alentour', () => {
    const w = plain(20, 3)
    for (let y = 0; y < 3; y++) w.river[y * 20 + 10] = 100
    const fertility = fertilityOf(w)
    const at = (x: number) => fertility[20 + x]!
    expect(at(10)).toBeCloseTo(FERTILITY[Biome.Plain] + R.riverFertility)
    expect(at(11)).toBeLessThan(at(10))
    expect(at(11)).toBeGreaterThan(FERTILITY[Biome.Plain])
    expect(at(0)).toBeCloseTo(FERTILITY[Biome.Plain])
  })

  it('invariant : sur tout monde, la richesse va du biome au biome plus tous les bonus, 0 sur l’eau', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 8 }), (seed) => {
        const w = generateWorld({ seed, width: 64, height: 32 })
        const food = foodRichness(w)
        const fertility = fertilityOf(w)
        for (let i = 0; i < food.length; i++) {
          const b = w.biome[i]! as BiomeId
          if (isWater(b)) {
            expect(food[i]).toBe(0)
            continue
          }
          const base = BIOMES[b].food
          expect(food[i]!).toBeGreaterThanOrEqual(base - 1e-6)
          expect(food[i]!).toBeLessThanOrEqual(base + R.river + R.coast + R.edge + 1e-6)
          if (w.river[i]) expect(food[i]!).toBeGreaterThanOrEqual(base + R.river - 1e-6)
          expect(fertility[i]!).toBeGreaterThanOrEqual(FERTILITY[b] - 1e-6)
          if (FERTILITY[b] === 0) expect(fertility[i]).toBe(0)
        }
      }),
      { numRuns: 15 },
    )
  })
})
