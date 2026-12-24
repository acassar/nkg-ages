import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { createGame } from '@/engine/game'
import {
  familyOf,
  idleTime,
  observe,
  openChoices,
  play,
  summarize,
  summarizeSlow,
  SECONDS_PER_MONTH,
  type Game,
} from '../../scripts/plaisir'

const options = { seed: 'plaisir', randomStart: false, width: 128, height: 64 }

const blank = (): Game => ({
  earlyReveals: 0,
  lastYear: -12000,
  lastEra: 'paleolithique',
  seed: 'x',
  months: 5,
  defeat: false,
  decisions: [],
  offers: [],
  firstMeeting: null,
  meetings: 0,
  raids: 0,
  mammoths: { tried: 0, won: 0 },
  raidOutcomes: { pillaged: 0, repelled: 0, paid: 0, escaped: 0 },
  famineMonths: 0,
  villages: 0,
  neighbours: { months: 0, hostile: 0 },
  deaths: { total: 0, raids: 0, hunt: 0, sickness: 0, epidemic: 0 },
  epidemics: 0,
})

describe('temps sans décision', () => {
  it('mesure les vides, bords compris', () => {
    // Une minute vaut 15 mois à la vitesse 1.
    const idle = idleTime([10, 10, 40], 0, 120)
    expect(idle.longest).toBe(80 * SECONDS_PER_MONTH)
    expect(idle.median).toBe(30 * SECONDS_PER_MONTH)
    expect(idle.idleShare).toBeCloseTo(110 / 120)
    expect(idle.perMinute).toBeCloseTo(2 / 8)
  })

  it('sans aucune décision, tout est vide', () => {
    expect(idleTime([], 0, 120)).toMatchObject({ longest: 480, idleShare: 1, perMinute: 0 })
  })

  it('reste dans ses bornes quelles que soient les décisions', () => {
    fc.assert(
      fc.property(
        fc.array(fc.nat(800)),
        fc.nat(300),
        fc.integer({ min: 1, max: 400 }),
        (d, a, n) => {
          const idle = idleTime(d, a, a + n)
          expect(idle.idleShare).toBeGreaterThanOrEqual(0)
          expect(idle.idleShare).toBeLessThanOrEqual(1)
          expect(idle.median).toBeLessThanOrEqual(idle.p90)
          expect(idle.p90).toBeLessThanOrEqual(idle.longest)
          expect(idle.longest).toBeLessThanOrEqual(n * SECONDS_PER_MONTH)
        },
      ),
    )
  })
})

describe('ce que vit le joueur', () => {
  it('au départ, choisir une recherche est un choix ouvert', () => {
    const state = createGame(options)
    expect([...openChoices(state)]).toContain('recherche')
    expect(familyOf('village:12')).toBe('village')
  })

  it('relève rencontres, raids, morts et famine', () => {
    const state = createGame(options)
    const game = blank()
    state.events = [
      { type: 'peopleMet', name: 'Ours' },
      { type: 'raidComing', name: 'Ours', size: 5, months: 6 },
      { type: 'raid', name: 'Ours', stolen: 3, saved: 0, killed: 2 },
      { type: 'hunterKilled', animal: 'mammouth' },
      {
        type: 'chosen',
        event: 'maladie',
        choice: 'ecarter',
        expired: false,
        food: 0,
        people: -3,
        silex: 0,
        research: 0,
        herd: 0,
      },
    ]
    state.camps[0]!.larder!.starvingMonths = 1
    observe(game, state, state.tribe.population + 6)
    expect(game).toMatchObject({
      firstMeeting: 5,
      meetings: 1,
      raids: 1,
      famineMonths: 1,
      deaths: { total: 6, raids: 2, hunt: 1, sickness: 3 },
    })
  })

  it('compte au moins les morts connus, même quand les naissances les compensent', () => {
    const state = createGame(options)
    const game = blank()
    state.events = [{ type: 'hunterKilled' } as (typeof state.events)[number]]
    observe(game, state, state.tribe.population)
    expect(game.deaths).toMatchObject({ total: 1, hunt: 1 })
  })

  it('une partie mesurée deux fois donne les mêmes chiffres', () => {
    const game = play('plaisir', 6)
    expect(play('plaisir', 6)).toEqual(game)
    expect(game.months).toBe(72)
    expect(game.decisions.length).toBeGreaterThan(0)
    const report = summarize([game])
    expect(Object.keys(report.périodes)).toEqual(['ans 0 à 10'])
    expect(report.parties).toBe(1)
  }, 60_000)

  it('un joueur passif ne décide rien, et sa date reste dans son ère', () => {
    const game = play('plaisir', 6, 'passif')
    expect(game.decisions).toEqual([])
    expect(game.lastEra).toBe('paleolithique')
    const slow = summarizeSlow([game])
    // Au plus les quatre savoirs du Paléolithique sans prérequis, et non tout l'arbre.
    expect(slow['savoirs révélés en 2 ans']).toBeLessThanOrEqual(4)
    expect(slow['parties à date hors de leur ère']).toBe(0)
  }, 60_000)
})
