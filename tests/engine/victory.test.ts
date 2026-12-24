import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  applyCommand,
  createGame,
  currentScore,
  loadGame,
  saveGame,
  step,
  victoryProgress,
  victoryRules,
  VICTORIES,
  INVENTION_KINDS,
  PLAYER,
  type GameState,
  type NewGameOptions,
} from '@/engine'
import { createLarder } from '@/engine/tribe/tribe'

/** Une tribu à l'Antiquité, seule, avec ses savoirs et trois cités à temples : la voie des sages. */
function sages(extra: Partial<NewGameOptions> = {}): GameState {
  const g = createGame({
    seed: 'voies',
    randomStart: false,
    width: 128,
    height: 64,
    peoples: 0,
    rareEvents: false,
    ...extra,
  })
  g.inventions.entered.antiquite = 0
  for (const k of INVENTION_KINDS) g.inventions.ranks[k] = 'E'
  const home = g.camps[0]!
  for (let i = 1; i <= 3; i++)
    g.camps.push({
      ...home,
      id: 100 + i,
      village: true,
      city: true,
      works: ['temple'],
      members: 30,
      larder: createLarder(30),
    })
  g.tribe.population = 120
  return g
}

/** Un mois, réserves pleines : la tribu ne risque pas de s'éteindre pendant l'essai. */
function month(g: GameState): void {
  g.report = null
  g.dilemma = null
  for (const camp of g.camps) if (camp.larder) camp.larder.food = 5000
  step(g)
}

const sageMonths = victoryRules('savoir').years * 12

describe('voies de réussite', () => {
  it('ne comptent pas avant l’Antiquité', () => {
    const g = sages()
    delete g.inventions.entered.antiquite
    month(g)
    expect(g.paths).toEqual({})
    expect(g.outcome).toBeNull()
  })

  it('gagnent la partie après des années tenues, une seule fois, et l’on peut continuer', () => {
    const g = sages()
    month(g)
    expect(g.events).toContainEqual({ type: 'pathStarted', path: 'savoir' })
    for (let i = 2; i < sageMonths; i++) month(g)
    expect(g.outcome).toBeNull()
    g.clock.paused = false
    month(g)
    expect(g.outcome).toMatchObject({ type: 'victory', path: 'savoir', closed: false })
    expect(g.clock.paused).toBe(true)
    expect(currentScore(g)).toBe(g.outcome!.score)
    expect(applyCommand(g, { type: 'skipAhead' }).ok).toBe(false)
    const loaded = loadGame(saveGame(g))
    expect(loaded.outcome).toEqual(g.outcome)
    expect(loaded.paths).toEqual(g.paths)
    expect(loaded.annals).toEqual(g.annals)
    expect(g.annals).toHaveLength(victoryRules('savoir').years)
    expect(applyCommand(g, { type: 'closeEnding' })).toEqual({ ok: true })
    expect(applyCommand(g, { type: 'closeEnding' }).ok).toBe(false)
    g.events = []
    for (let i = 0; i < 24; i++) month(g)
    expect(g.events.filter((e) => e.type === 'victory')).toEqual([])
  })

  it('une condition perdue remet le décompte à zéro, et le dit après un an', () => {
    const g = sages()
    for (let i = 0; i < 12; i++) month(g)
    delete g.camps[1]!.works
    month(g)
    expect(g.paths.savoir).toBeUndefined()
    expect(g.events).toContainEqual({ type: 'pathBroken', path: 'savoir' })
  })

  it('une partie jouée par les IA ne s’arrête pas sur la victoire', () => {
    const g = sages({ autopilot: true })
    g.paths.savoir = sageMonths - 1
    g.clock.paused = false
    month(g)
    expect(g.outcome).toMatchObject({ type: 'victory', closed: true })
    expect(g.clock.paused).toBe(false)
  })

  it('demandent tous les voisins en vie, et une merveille seulement s’il y en a', () => {
    const g = createGame({ seed: 'voisins', randomStart: false, width: 256, height: 128 })
    const needOf = (id: string, fact: string) =>
      victoryProgress(g)
        .find((v) => v.rules.id === id)!
        .steps.find((s) => s.fact === fact)?.need
    const living = g.peoples.filter((p) => p.tribe.population > 0).length
    expect(needOf('concorde', 'allies')).toBe(Math.max(2, living))
    g.wonders = []
    expect(needOf('batisseurs', 'wonders')).toBeUndefined()
  })

  it('le décompte ne dépasse jamais la durée, et ne croît que si tout est réuni', () => {
    fc.assert(
      fc.property(fc.array(fc.boolean(), { minLength: 1, maxLength: 30 }), (held) => {
        const g = sages()
        let streak = 0
        for (const ok of held) {
          for (const camp of g.camps) if (camp.city) camp.works = ok ? ['temple'] : []
          month(g)
          streak = ok ? streak + 1 : 0
          expect(g.paths.savoir ?? 0).toBe(streak)
        }
        expect(g.camps.some((c) => c.owner === PLAYER)).toBe(true)
        for (const v of VICTORIES) expect(g.paths[v.id] ?? 0).toBeLessThanOrEqual(v.years * 12)
      }),
      { numRuns: 15 },
    )
  })
})
