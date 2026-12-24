import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import {
  applyCommand,
  campDefense,
  createGame,
  inventionBoost,
  PLAYER,
  POSTURE_RULES,
  POSTURES,
  SPREAD_RULES,
  spreadOf,
  step,
  type GameState,
  type PostureId,
} from '@/engine'
import { loadGame, saveGame } from '@/engine/save/save'

const game = () => createGame({ seed: 'posture', randomStart: false, width: 96, height: 48 })

/** Donne au joueur tant de villages (posés autour de son premier campement). */
function settle(state: GameState, villages: number, cities = 0) {
  const home = state.camps.find((c) => c.owner === PLAYER)!
  home.village = true
  home.city = cities > 0
  for (let k = 1; k < villages; k++)
    state.camps.push({ ...structuredClone(home), id: state.nextId++, city: k < cities })
}

const take = (state: GameState, posture: PostureId) =>
  applyCommand(state, { type: 'setPosture', posture })

describe('la posture du peuple', () => {
  it('attend assez de villages', () => {
    const state = game()
    settle(state, POSTURE_RULES.minVillages - 1)
    expect(take(state, 'apprendre').ok).toBe(false)
    settle(state, 2)
    expect(take(state, 'apprendre').ok).toBe(true)
    expect(state.journal.at(-1)?.event).toEqual({ type: 'postured', posture: 'apprendre' })
  })

  it('ne change pas avant le délai, et refuse une posture inconnue ou déjà prise', () => {
    const state = game()
    settle(state, 3)
    expect(take(state, 'rien' as PostureId).ok).toBe(false)
    expect(take(state, 'equilibre').ok).toBe(false)
    expect(take(state, 'defendre').ok).toBe(true)
    expect(take(state, 'prosperer').ok).toBe(false)
    state.clock.tick += POSTURE_RULES.cooldownMonths
    expect(take(state, 'defendre').ok).toBe(false)
    expect(take(state, 'prosperer').ok).toBe(true)
  })

  it('pèse sur la défense et les recherches', () => {
    const state = game()
    settle(state, 3)
    const camp = state.camps.find((c) => c.owner === PLAYER)!
    const defense = campDefense(state, camp)
    const boost = inventionBoost(state)
    take(state, 'defendre')
    expect(campDefense(state, camp)).toBeGreaterThan(defense)
    expect(inventionBoost(state)).toBeLessThan(boost)
  })

  it('se retrouve après une sauvegarde', () => {
    const state = game()
    step(state)
    settle(state, 3)
    take(state, 'prosperer')
    expect(loadGame(saveGame(state)).posture).toEqual(state.posture)
  })
})

describe('le coût de l’étalement', () => {
  it('ne coûte rien sous la limite, puis freine naissances et recherches', () => {
    const state = game()
    settle(state, SPREAD_RULES.freeSettlements)
    expect(spreadOf(state)).toMatchObject({ births: 1, research: 1 })
    settle(state, 5)
    const spread = spreadOf(state)
    expect(spread.births).toBeLessThan(1)
    expect(spread.research).toBeLessThan(1)
    expect(inventionBoost(state)).toBeCloseTo(spread.research - 1)
  })

  it('les cités repoussent la limite', () => {
    const villages = game()
    settle(villages, 20)
    const cities = game()
    settle(cities, 20, 6)
    expect(spreadOf(cities).capacity).toBeGreaterThan(spreadOf(villages).capacity)
    expect(spreadOf(cities).births).toBeGreaterThan(spreadOf(villages).births)
  })

  it('reste borné, et plus de villages ne coûtent jamais moins', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 80 }), fc.integer({ min: 0, max: 20 }), (n, c) => {
        const state = game()
        settle(state, n, Math.min(n, c))
        const before = spreadOf(state)
        settle(state, 2, c > 0 ? 1 : 0)
        const after = spreadOf(state)
        for (const s of [before, after]) {
          expect(s.births).toBeGreaterThanOrEqual(SPREAD_RULES.birthsFloor)
          expect(s.research).toBeGreaterThanOrEqual(SPREAD_RULES.researchFloor)
          expect(s.births).toBeLessThanOrEqual(1)
        }
        expect(POSTURES.length).toBe(4)
      }),
      { numRuns: 25 },
    )
  })
})
