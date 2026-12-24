import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { EPIDEMIC_RULES } from '@/engine/content/epidemics'
import {
  careCost,
  densityOf,
  monthlyToll,
  outbreakChance,
  spreadChance,
} from '@/engine/epidemics/epidemics'
import {
  applyCommand,
  createGame,
  startEpidemic,
  step,
  type Camp,
  type GameEvent,
  type GameState,
  type NewGameOptions,
} from '@/engine/game'
import { loadGame, saveGame } from '@/engine/save/save'
import { PLAYER } from '@/engine/territory/territory'
import { buildGameView } from '@/views/selectors'
import { home } from '../home'

const options = { seed: 'fièvres', randomStart: false, width: 320, height: 160, rareEvents: false }

/** Une tribu de villages serrés : `villages` villages de `members` gens, côte à côte. */
function crowded(
  villages = 4,
  members = 150,
  extra: Partial<NewGameOptions> = {},
  apart = 12,
): GameState {
  const g = createGame({ ...options, ...extra })
  const first = g.camps.find((c) => c.owner === PLAYER)!
  first.village = true
  first.members = members
  home(g).food = 100_000
  for (let i = 1; i < villages; i++)
    g.camps.push({
      ...first,
      id: g.nextId++,
      x: first.x + i * apart,
      members,
      larder: { ...first.larder!, food: 0 },
      path: [],
    })
  g.tribe.population = villages * members
  return g
}

const villages = (g: GameState): Camp[] => g.camps.filter((c) => c.owner === PLAYER)

/** Joue jusqu'à la fin de l'épidémie ; rend ce qui s'est passé. */
function playOut(g: GameState, months = 200): GameEvent[] {
  const seen: GameEvent[] = []
  for (let i = 0; i < months && g.epidemics.current; i++) {
    step(g)
    seen.push(...g.events)
    g.events = []
  }
  return seen
}

/** Morts d'une épidémie, selon les réponses données dès le premier jour. */
function toll(responses: ('soigner' | 'isoler')[]): number {
  let killed = 0
  for (let seed = 0; seed < 3; seed++) {
    // Un petit monde : seuls comptent ici les villages serrés, pas la carte.
    const g = crowded(6, 150, { seed: `fièvres-${seed}`, width: 128, height: 64 })
    startEpidemic(g, villages(g)[0]!)
    for (const response of responses)
      expect(applyCommand(g, { type: 'fightEpidemic', response }).ok).toBe(true)
    for (const e of playOut(g)) if (e.type === 'epidemicEnded') killed += e.killed
  }
  return killed
}

describe('règles des épidémies', () => {
  it('épargne les petites tribus et grossit avec le nombre et l’entassement', () => {
    expect(outbreakChance(EPIDEMIC_RULES.minPopulation - 1, 2)).toBe(0)
    expect(outbreakChance(2000, 1)).toBeGreaterThan(outbreakChance(1000, 1))
    expect(outbreakChance(1000, 2)).toBeGreaterThan(outbreakChance(1000, 1))
    expect(outbreakChance(1_000_000, 2)).toBe(EPIDEMIC_RULES.maxChance)
    expect(densityOf(1000)).toBe(EPIDEMIC_RULES.density.max)
    expect(densityOf(1)).toBe(EPIDEMIC_RULES.density.min)
    expect(densityOf(150, true)).toBeLessThan(densityOf(150))
    expect(spreadChance(1, true)).toBeLessThan(spreadChance(1, false))
    expect(careCost(800)).toBe(800 * EPIDEMIC_RULES.care.rationsPerPerson)
  })

  it('ne prend jamais le dernier habitant, et les soins ne tuent jamais plus', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 5000 }),
        fc.double({ min: 0.4, max: 2, noNaN: true }),
        fc.double({ min: 0, max: 0.999, noNaN: true }),
        (members, density, roll) => {
          const alone = monthlyToll(members, density, false, roll)
          expect(alone).toBeGreaterThanOrEqual(0)
          expect(alone).toBeLessThanOrEqual(Math.max(0, members - 1))
          expect(monthlyToll(members, density, true, roll)).toBeLessThanOrEqual(alone)
        },
      ),
    )
  })
})

describe('une épidémie dans la partie', () => {
  it('éclate, tue, gagne les villages voisins puis s’éteint', () => {
    const g = crowded()
    startEpidemic(g, villages(g)[0]!)
    expect(g.events.map((e) => e.type)).toEqual(['epidemicStarted'])
    const before = g.tribe.population
    const view = buildGameView(g)
    expect(view.epidemic?.places).toBe(1)
    expect(view.camps.filter((c) => c.sick)).toHaveLength(1)
    expect(view.alerts[0]!.id).toBe('epidemie')
    g.events = []
    const ended = playOut(g).find((e) => e.type === 'epidemicEnded')!
    expect(ended).toMatchObject({ places: 4 })
    expect(g.epidemics.current).toBeNull()
    expect(g.epidemics.last).not.toBeNull()
    expect(g.tribe.population).toBeLessThan(before)
    expect(villages(g).every((c) => (c.members ?? 0) > 0)).toBe(true)
    expect(buildGameView(g).epidemic).toBeNull()
  })

  it('ne franchit pas de trop grandes distances', () => {
    const g = crowded(3, 150, {}, EPIDEMIC_RULES.spreadRange * 2)
    startEpidemic(g, villages(g)[0]!)
    g.events = []
    expect(playOut(g).find((e) => e.type === 'epidemicEnded')).toMatchObject({ places: 1 })
  })

  it('les soins et la fermeture des chemins sauvent des vies', () => {
    const nothing = toll([])
    expect(toll(['soigner'])).toBeLessThan(nothing)
    expect(toll(['isoler'])).toBeLessThan(nothing)
    expect(toll(['soigner', 'isoler'])).toBeLessThan(toll(['soigner']))
  })

  it('les soins coûtent des vivres, une seule fois ; sans vivres, pas de soins', () => {
    const g = crowded()
    expect(applyCommand(g, { type: 'fightEpidemic', response: 'soigner' }).ok).toBe(false)
    startEpidemic(g, villages(g)[0]!)
    const before = home(g).food
    expect(applyCommand(g, { type: 'fightEpidemic', response: 'soigner' }).ok).toBe(true)
    expect(before - home(g).food).toBeCloseTo(careCost(g.tribe.population), 0)
    expect(applyCommand(g, { type: 'fightEpidemic', response: 'soigner' }).ok).toBe(false)
    expect(applyCommand(g, { type: 'fightEpidemic', response: 'prier' as never }).ok).toBe(false)
    const poor = crowded()
    home(poor).food = 0
    startEpidemic(poor, villages(poor)[0]!)
    expect(applyCommand(poor, { type: 'fightEpidemic', response: 'soigner' }).ok).toBe(false)
    expect(buildGameView(poor).epidemic!.responses[0]!.blocked).toMatch(/rations/)
  })

  it('éclate d’elle-même dans un grand peuple, jamais en mode paisible', () => {
    const born = (extra: Partial<NewGameOptions>) => {
      const g = crowded(12, 240, { rareEvents: true, ...extra })
      for (let month = 0; month < 600; month++) {
        // La tribu reste nombreuse : seule compte ici la naissance du foyer.
        for (const c of villages(g)) c.larder!.food = 10_000
        step(g)
        if (g.events.some((e) => e.type === 'epidemicStarted')) return true
        g.events = []
      }
      return false
    }
    expect(born({})).toBe(true)
    expect(born({ peaceful: true })).toBe(false)
  }, 60_000)

  it('survit à une sauvegarde : la suite est la même', () => {
    const g = crowded()
    startEpidemic(g, villages(g)[0]!)
    step(g)
    const copy = loadGame(saveGame(g))
    expect(copy.epidemics).toEqual(g.epidemics)
    for (let month = 0; month < 24; month++) {
      step(g)
      step(copy)
    }
    expect(saveGame(copy)).toEqual(saveGame(g))
  }, 60_000)
})
