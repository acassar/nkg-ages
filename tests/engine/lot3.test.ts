import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { CHALLENGES } from '@/engine/content/challenges'
import { CLIMATE_ACTS } from '@/engine/content/climateActs'
import { ERAS, FIRST_ERA } from '@/engine/content/eras'
import { INVENTION_KINDS } from '@/engine/content/inventions'
import { PROPERTIES } from '@/engine/content/properties'
import { RANKS } from '@/engine/content/rarity'
import { climatePhase, climateStrength, climateSwing, climateYield } from '@/engine/climate/acts'
import {
  applyCommand,
  climatePhaseOf,
  createGame,
  currentScore,
  goalEra,
  openChallenges,
  step,
  yearOfHistory,
  type GameState,
} from '@/engine/game'
import { propertyBonus, propertyOf } from '@/engine/inventions/properties'
import { loadGame, saveGame } from '@/engine/save/save'

const options = { seed: 'lot3', randomStart: false, width: 192, height: 96, rareEvents: false }

/** Le mois qui précède l'année historique donnée, pour une tribu restée au Paléolithique. */
const tickBefore = (year: number) =>
  Math.ceil(((year - ERAS[0]!.startYear) / ERAS[0]!.yearsPerYear) * 12) - 1

/** Une partie bien nourrie, dont les gens ne meurent pas de faim pendant l'essai. */
function fed(extra: object = {}): GameState {
  const g = createGame({ ...options, ...extra })
  g.camps[0]!.larder!.food = 1000
  return g
}

describe('actes du climat', () => {
  it('répit, grand froid puis réchauffement, avec une force tirée de la graine', () => {
    expect(climatePhase(CLIMATE_ACTS.coldYear - 1)).toBe('repit')
    expect(climatePhase(CLIMATE_ACTS.coldYear)).toBe('froid')
    expect(climatePhase(CLIMATE_ACTS.warmYear)).toBe('chaud')
    fc.assert(
      fc.property(fc.string(), fc.double({ min: -12000, max: 100, noNaN: true }), (seed, year) => {
        const s = climateStrength(seed)
        expect(s).toBeGreaterThanOrEqual(CLIMATE_ACTS.strength.min)
        expect(s).toBeLessThanOrEqual(CLIMATE_ACTS.strength.max)
        expect(climateStrength(seed)).toBe(s)
        const y = climateYield(year, s)
        expect(y).toBeGreaterThanOrEqual(1 - CLIMATE_ACTS.coldLoss * s - 1e-9)
        expect(y).toBeLessThanOrEqual(1 + CLIMATE_ACTS.warmGain * s + 1e-9)
        const swing = climateSwing(0.5, year, s)
        expect(swing).toBeGreaterThanOrEqual(0)
        expect(swing).toBeLessThanOrEqual(CLIMATE_ACTS.maxAmplitude)
      }),
    )
  })

  it('le réchauffement s’installe en quelques mois, sans saut', () => {
    const at = (d: number) => climateYield(CLIMATE_ACTS.warmYear + d, 1)
    expect(at(0)).toBeCloseTo(1 - CLIMATE_ACTS.coldLoss)
    expect(at(CLIMATE_ACTS.rampYears / 2)).toBeGreaterThan(at(0))
    expect(at(CLIMATE_ACTS.rampYears)).toBeCloseTo(1 + CLIMATE_ACTS.warmGain)
  })

  it('annonce chaque bascule une fois ; au chaud, les mammouths quittent les plaines', () => {
    for (const [year, phase] of [
      [CLIMATE_ACTS.coldYear, 'froid'],
      [CLIMATE_ACTS.warmYear, 'chaud'],
    ] as const) {
      const g = fed()
      g.clock.tick = tickBefore(year)
      const herds = g.herds.length
      step(g)
      expect(yearOfHistory(g)).toBeGreaterThanOrEqual(year)
      expect(g.events).toContainEqual({ type: 'climate', phase })
      if (phase === 'chaud') expect(g.herds.length).toBeGreaterThan(herds)
      g.events.length = 0
      step(g)
      expect(g.events.filter((e) => e.type === 'climate')).toEqual([])
      expect(new Set(g.herds.map((h) => h.id)).size).toBe(g.herds.length)
    }
  })

  it('une partie sans actes garde son climat', () => {
    const g = fed({ climateActs: false })
    g.clock.tick = tickBefore(CLIMATE_ACTS.warmYear)
    step(g)
    expect(climatePhaseOf(g)).toBeNull()
    expect(g.events.filter((e) => e.type === 'climate')).toEqual([])
  })
})

describe('propriétés des savoirs rares', () => {
  it('seulement aux rangs A et S, toujours la même pour la même graine', () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.constantFrom(...INVENTION_KINDS),
        fc.constantFrom(...RANKS),
        (seed, kind, rank) => {
          const property = propertyOf(seed, kind, rank)
          if (rank !== 'A' && rank !== 'S') {
            expect(property).toBeNull()
            return
          }
          expect(PROPERTIES[kind]).toContain(property)
          expect(propertyOf(seed, kind, 'S')).toBe(property)
          expect(propertyBonus(seed, { [kind]: rank }, property!.effect)).toBe(property!.value)
        },
      ),
    )
  })
})

/** Met la tribu à l'objectif de la première ère. */
function reachFirstGoal(g: GameState): void {
  const goal = FIRST_ERA.goal
  g.tribe.population = goal.population
  g.camps[0]!.members = goal.population - (goal.camps - 1)
  for (let i = 1; i < goal.camps; i++)
    g.camps.push({ ...g.camps[0]!, id: 100 + i, x: 1.5 + i, y: 1.5, members: 1 })
  for (const k of INVENTION_KINDS.slice(0, goal.inventions)) g.inventions.ranks[k] = 'E'
}

describe('objectifs d’ère', () => {
  it('présente un bilan, fermé pour de bon, puis vise l’ère suivante', () => {
    const g = fed()
    reachFirstGoal(g)
    step(g)
    expect(g.report?.era).toBe('paleolithique')
    expect(g.clock.paused).toBe(true)
    expect(goalEra(g)?.id).toBe('neolithique')
    expect(applyCommand(g, { type: 'closeReport' })).toEqual({ ok: true })
    expect(applyCommand(g, { type: 'closeReport' }).ok).toBe(false)
    const loaded = loadGame(saveGame(g))
    expect(loaded.report).toBeNull()
    expect(goalEra(loaded)?.id).toBe('neolithique')
    expect(currentScore(loaded)).toBe(currentScore(g))
  })

  it('un bilan pas encore fermé survit à la sauvegarde', () => {
    const g = fed()
    reachFirstGoal(g)
    step(g)
    expect(loadGame(saveGame(g)).report).toEqual(g.report)
  })

  it('chaque ère vise plus haut que la précédente', () => {
    for (let i = 1; i < ERAS.length; i++)
      for (const key of ['population', 'camps', 'inventions'] as const)
        expect(ERAS[i]!.goal[key]).toBeGreaterThan(ERAS[i - 1]!.goal[key])
    expect(ERAS.at(-1)!.goal.inventions).toBeLessThanOrEqual(INVENTION_KINDS.length)
  })
})

describe('défis', () => {
  it('n’ouvre que ceux des ères atteintes, et verse la récompense une fois', () => {
    const g = fed()
    expect(openChallenges(g).every((c) => c.era === 'paleolithique')).toBe(true)
    const calm = CHALLENGES.find((c) => c.id === 'hivers')!
    g.winter.calm = calm.atLeast
    const silex = g.tribe.materials.silex ?? 0
    step(g)
    expect(g.events).toContainEqual({ type: 'challenge', id: 'hivers', name: calm.name })
    expect(g.tribe.materials.silex!).toBeGreaterThanOrEqual(silex + calm.materials!.amount)
    g.events.length = 0
    step(g)
    expect(g.events.filter((e) => e.type === 'challenge' && e.id === 'hivers')).toEqual([])
  })

  it('compte les hivers sans famine, et repart de zéro après une famine', () => {
    const g = fed()
    // Janvier au départ : le premier printemps arrive au deuxième mois.
    step(g)
    step(g)
    expect(g.winter.calm).toBe(1)
    g.winter.hungry = true
    g.clock.tick = 13
    step(g)
    expect(g.winter.calm).toBe(0)
  })
})
