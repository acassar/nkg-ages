import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { ERAS, type EraId } from '@/engine/content/eras'
import {
  currentEra,
  historicalEra,
  historicalYear,
  historyGap,
  type EraTicks,
} from '@/engine/history/history'
import { applyCommand, createGame, step } from '@/engine/game'
import { INVENTION_RULES } from '@/engine/content/inventions'

const IDS = ERAS.map((e) => e.id)
const era = (id: EraId) => ERAS.find((e) => e.id === id)!

/** Entrées dans les ères, dans l'ordre et à des ticks croissants. */
const enteredArb = fc
  .array(fc.integer({ min: 0, max: 600 }), { minLength: 0, maxLength: IDS.length - 1 })
  .map((gaps) => {
    const entered: EraTicks = { [IDS[0]!]: 0 }
    let tick = 0
    gaps.forEach((g, i) => {
      tick += g
      entered[IDS[i + 1]!] = tick
    })
    return entered
  })

describe('calendrier historique', () => {
  it('part de 12 000 av. J.-C. et file au rythme du Paléolithique', () => {
    const entered = { paleolithique: 0 }
    expect(historicalYear(0, entered)).toBe(-12000)
    expect(historicalYear(12, entered)).toBe(-12000 + era('paleolithique').yearsPerYear)
  })

  it('une partie au rythme médian de la sonde suit l’histoire', () => {
    // Agriculture an 19, métallurgie an 26, écriture an 35 (sonde 20×60, 2026-11-30).
    const entered = { paleolithique: 0, neolithique: 228, metaux: 312, antiquite: 420 }
    for (const id of ['neolithique', 'metaux', 'antiquite'] as const) {
      const year = historicalYear(entered[id], entered)
      expect(Math.abs(year - era(id).startYear)).toBeLessThan(150)
    }
  })

  it('le temps change de rythme en changeant d’ère', () => {
    const entered = { paleolithique: 0, neolithique: 12 }
    const y = (t: number) => historicalYear(t, entered)
    expect(y(12) - y(0)).toBeCloseTo(era('paleolithique').yearsPerYear)
    expect(y(24) - y(12)).toBeCloseTo(era('neolithique').yearsPerYear)
  })

  it('ne recule jamais et saute l’année 0 (fast-check)', () => {
    fc.assert(
      fc.property(enteredArb, fc.integer({ min: 0, max: 2000 }), (entered, tick) => {
        const a = historicalYear(tick, entered)
        const b = historicalYear(tick + 1, entered)
        expect(b).toBeGreaterThan(a)
        expect(Math.abs(a) >= 1 || a < 0).toBe(true)
        if (a < 0 && b >= 0) expect(b).toBeGreaterThanOrEqual(1)
      }),
    )
  })

  it('une entrée dans une ère après le tick demandé ne compte pas encore (fast-check)', () => {
    fc.assert(
      fc.property(enteredArb, fc.integer({ min: 0, max: 2000 }), (entered, tick) => {
        const past: EraTicks = {}
        for (const [id, t] of Object.entries(entered)) if (t <= tick) past[id as EraId] = t
        expect(historicalYear(tick, entered)).toBe(historicalYear(tick, past))
      }),
    )
  })

  it('une tribu très en retard ne file pas dans le futur', () => {
    // Deux siècles de jeu sans quitter le Paléolithique, puis sans quitter les métaux.
    expect(historicalYear(2400, { paleolithique: 0 })).toBeLessThan(
      era('paleolithique').horizonYear,
    )
    const stuck = { paleolithique: 0, neolithique: 600, metaux: 900 }
    expect(historicalYear(12 * 500, stuck)).toBeLessThan(era('metaux').horizonYear)
  })

  it('la date reste sous l’horizon de l’ère de la tribu (fast-check)', () => {
    fc.assert(
      fc.property(enteredArb, fc.integer({ min: 0, max: 20000 }), (entered, tick) => {
        const past = Object.fromEntries(Object.entries(entered).filter(([, t]) => t <= tick))
        expect(historicalYear(tick, entered)).toBeLessThan(currentEra(past).horizonYear)
      }),
    )
  })

  it('l’ère de la tribu est la plus avancée où elle est entrée', () => {
    expect(currentEra({ paleolithique: 0 }).id).toBe('paleolithique')
    expect(currentEra({ paleolithique: 0, neolithique: 3, metaux: 9 }).id).toBe('metaux')
  })

  it('mesure l’avance et le retard sur l’histoire', () => {
    expect(historicalEra(-9500).id).toBe('paleolithique')
    expect(historicalEra(-9000).id).toBe('neolithique')
    // Néolithique en 9 400 av. J.-C. : 400 ans d'avance.
    expect(historyGap(-9400, era('neolithique'))).toBe(400)
    // Paléolithique en 8 300 av. J.-C. : l'histoire a ses villages depuis 700 ans.
    expect(historyGap(-8300, era('paleolithique'))).toBe(-700)
    expect(historyGap(-7000, era('neolithique'))).toBe(0)
  })

  it('le signe de l’écart dit si l’ère de la tribu devance celle de l’histoire (fast-check)', () => {
    fc.assert(
      fc.property(fc.integer({ min: -12000, max: 1000 }), fc.constantFrom(...ERAS), (year, own) => {
        const gap = historyGap(year, own)
        const ahead = ERAS.indexOf(own) > ERAS.indexOf(historicalEra(year))
        const late = ERAS.indexOf(own) < ERAS.indexOf(historicalEra(year))
        expect(gap > 0).toBe(ahead)
        expect(gap < 0).toBe(late)
      }),
    )
  })
})

describe('entrée dans les ères', () => {
  it('date l’entrée dans une ère quand son savoir clé est fait', () => {
    const g = createGame({ seed: 'ères', randomStart: false, width: 96, height: 64 })
    expect(g.inventions.entered).toEqual({ paleolithique: 0 })
    applyCommand(g, { type: 'setPaused', paused: false })
    // On donne les savoirs d'avant et presque tout le travail de l'agriculture.
    for (const kind of ['panier', 'portage', 'taille', 'feu', 'lance', 'fumage'] as const)
      g.inventions.ranks[kind] = 'E'
    // Recherche presque finie (sans passer par le coût en silex, qui n'est pas testé ici).
    g.inventions.current = { kind: 'agriculture', progress: 299.999, work: 300 }
    while (g.inventions.ranks.agriculture === undefined) step(g)
    expect(INVENTION_RULES.agriculture.key).toBe(true)
    expect(g.inventions.entered.neolithique).toBe(g.clock.tick)
  })
})
