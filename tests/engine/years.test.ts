import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { Biome } from '@/engine/content/biomes'
import { YEAR_RULES as Y } from '@/engine/content/years'
import { drawYear, yearAnomaly, yearExposure, yearFactor } from '@/engine/climate/years'
import { generateWorld } from '@/engine/world/generate'
import type { World } from '@/engine/world/world'
import { applyCommand, createGame, step, tribeYear } from '@/engine/game'
import { buildGameView } from '@/views/selectors'

function plain(width: number, height: number): World {
  const size = width * height
  return {
    seed: 'annees',
    width,
    height,
    elevation: new Float32Array(size).fill(0.3),
    moisture: new Float32Array(size).fill(1),
    temperature: new Float32Array(size).fill(1),
    biome: new Uint8Array(size).fill(Biome.Plain),
    river: new Uint8Array(size),
  }
}

describe('bonnes et mauvaises années', () => {
  it('une même graine donne les mêmes années ; deux années diffèrent', () => {
    const w = plain(120, 60)
    expect([...drawYear(w, 3).values]).toEqual([...drawYear(w, 3).values])
    expect([...drawYear(w, 3).values]).not.toEqual([...drawYear(w, 4).values])
  })

  it('l’écart reste entre -1 et 1, et s’équilibre sur la durée', () => {
    const w = plain(120, 60)
    let sum = 0
    let n = 0
    for (let k = 0; k < 300; k++) {
      const year = drawYear(w, k)
      for (const v of year.values) {
        expect(Math.abs(v)).toBeLessThanOrEqual(1)
        sum += v
        n++
      }
    }
    expect(Math.abs(sum / n)).toBeLessThan(0.03)
  })

  it('l’écart est lissé : deux points voisins vivent presque la même année', () => {
    const year = drawYear(plain(120, 60), 7)
    expect(Math.abs(yearAnomaly(year, 50, 30) - yearAnomaly(year, 51, 30))).toBeLessThan(0.1)
  })

  it('l’eau amortit les années ; le froid et le sec les creusent', () => {
    const w = plain(40, 5)
    for (let y = 0; y < 5; y++) w.river[y * 40 + 5] = 100
    for (let y = 0; y < 5; y++)
      for (let x = 30; x < 40; x++) {
        w.temperature[y * 40 + x] = 0
        w.moisture[y * 40 + x] = 0
      }
    const e = yearExposure(w)
    const at = (x: number) => e[2 * 40 + x]!
    expect(at(20)).toBeCloseTo(Y.baseExposure)
    expect(at(5)).toBeCloseTo(Y.baseExposure * (1 - Y.waterShield))
    expect(at(6)).toBeGreaterThan(at(5))
    expect(at(35)).toBeCloseTo(Y.baseExposure + Y.coldExposure + Y.dryExposure)
  })

  it('invariant : le multiplicateur reste positif et dans l’écart permis par l’exposition', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 6 }), fc.nat(500), (seed, index) => {
        const w = generateWorld({ seed, width: 64, height: 32 })
        const exposure = yearExposure(w)
        const year = drawYear(w, index)
        for (let k = 0; k < 40; k++) {
          const x = (k * 13) % 64
          const y = (k * 7) % 32
          const f = yearFactor(year, exposure, w, x + 0.5, y + 0.5)
          expect(f).toBeGreaterThanOrEqual(0)
          expect(Math.abs(f - 1)).toBeLessThanOrEqual(Y.spread * exposure[y * 64 + x]! + 1e-6)
        }
      }),
      { numRuns: 20 },
    )
  })

  it('une année maigre s’annonce en janvier, se voit dans la barre et réduit la cueillette', () => {
    const run = (anomaly: number) => {
      const g = createGame({ seed: 'annees', randomStart: false, width: 128, height: 64 })
      applyCommand(g, { type: 'setPaused', paused: false })
      // Le départ est au bord de l'eau, qui amortit l'année : on la prend loin de l'eau.
      g.exposure.fill(Y.baseExposure)
      // Onze mois, puis l'année suivante est imposée : partout maigre, ou partout faste.
      for (let i = 0; i < 11; i++) step(g)
      const next = drawYear(g.world, 1)
      next.values.fill(anomaly)
      g.year = next
      g.events = []
      while (g.clock.tick < 12) step(g)
      return g
    }
    const lean = run(-1)
    const good = run(1)
    expect(tribeYear(lean)).toBeLessThan(1 - Y.noticeAt)
    expect(tribeYear(good)).toBeGreaterThan(1 + Y.noticeAt)
    expect(lean.events).toContainEqual({ type: 'year', yieldFactor: tribeYear(lean) })
    const view = buildGameView(lean)
    expect(view.notices.some((n) => n.startsWith('Année maigre'))).toBe(true)
    expect(view.season.yearLabel).toBe('année maigre')
    expect(buildGameView(good).season.yearLabel).toBe('bonne année')
    expect(view.season.gather).toBeLessThan(buildGameView(good).season.gather)
  })
})

describe('année d’une partie reprise', () => {
  it('se retire du calendrier au chargement, et la vue ne la change pas', async () => {
    const { loadGame, saveGame } = await import('@/engine/save/save')
    const g = createGame({ seed: 'reprise', randomStart: false, width: 128, height: 64 })
    applyCommand(g, { type: 'setPaused', paused: false })
    for (let i = 0; i < 50; i++) step(g)
    expect(g.year.index).toBe(4)
    const back = loadGame(JSON.parse(JSON.stringify(saveGame(g))))
    expect(back.year.index).toBe(4)
    expect([...back.year.values]).toEqual([...g.year.values])
    const before = back.year
    buildGameView(back)
    expect(back.year).toBe(before)
  })
})
