import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import {
  advance,
  applyCommand,
  createGame,
  loadGame,
  saveGame,
  SKIP_RULES,
  STEPS_PER_MONTH,
  type GameState,
} from '@/engine'
import { emit } from '@/engine/game'
import { buildGameView } from '@/views/selectors'

const options = { seed: 'saut', randomStart: false, width: 128, height: 64 }
const LIMIT = (SKIP_RULES.maxMonths + 1) * STEPS_PER_MONTH

/** Joue jusqu'à la fin du saut ; rend le nombre de pas joués. */
function run(state: GameState): number {
  let steps = 0
  while (state.skip !== null && steps <= LIMIT) {
    advance(state)
    steps++
  }
  return steps
}

function start(seed = options.seed) {
  const state = createGame({ ...options, seed })
  expect(applyCommand(state, { type: 'skipAhead' })).toEqual({ ok: true })
  return state
}

describe('avancer jusqu’au prochain événement', () => {
  it('lance le temps et l’arrête à la nouvelle suivante', () => {
    const state = start()
    expect(state.clock.paused).toBe(false)
    run(state)
    expect(state.skip).toBeNull()
    expect(state.clock.paused).toBe(true)
    expect(state.skipStop).not.toBeNull()
    if (state.skipStop === 'nouvelle') expect(state.fresh.length).toBeGreaterThan(0)
  })

  it('s’arrête quand une bande envoyée arrive, et le dit', () => {
    const state = createGame(options)
    const band = state.camps[0]!
    // Un pas à côté, du premier côté où la terre le permet.
    const sides = [
      [3, 0],
      [-3, 0],
      [0, 3],
      [0, -3],
    ] as const
    const moved = sides.some(
      ([dx, dy]) =>
        applyCommand(state, { type: 'moveCamp', campId: band.id, x: band.x + dx, y: band.y + dy })
          .ok,
    )
    expect(moved).toBe(true)
    applyCommand(state, { type: 'skipAhead' })
    run(state)
    expect(state.skipStop).toBe('arrivee')
    expect(buildGameView(state).skipNote).toBe('Une bande est arrivée.')
  })

  it('ignore les nouvelles courantes', () => {
    const state = start()
    emit(state, { type: 'achievement', name: 'essai' } as never)
    advance(state)
    expect(state.skip).not.toBeNull()
  })

  it('rend la main après la limite', () => {
    const state = start()
    state.skip = state.clock.tick + 1
    for (let i = 0; i < STEPS_PER_MONTH; i++) advance(state)
    expect(state.clock.paused).toBe(true)
  })

  it.each([
    { type: 'togglePause' } as const,
    { type: 'setPaused', paused: true } as const,
    { type: 'setSpeed', speed: 2 } as const,
  ])('prend fin avec la commande $type', (command) => {
    const state = start()
    applyCommand(state, command)
    expect(state.skip).toBeNull()
  })

  it('est refusé tant qu’une décision attend', () => {
    const state = createGame(options)
    state.dilemma = { event: 'etranger', since: 0 } as never
    expect(applyCommand(state, { type: 'skipAhead' }).ok).toBe(false)
    expect(state.clock.paused).toBe(true)
  })

  it('n’est pas sauvegardé', () => {
    const loaded = loadGame(saveGame(start()))
    expect(loaded.skip).toBeNull()
  })

  it('ne change pas la partie et finit toujours, quelle que soit la graine', () => {
    fc.assert(
      fc.property(fc.string(), (seed) => {
        const skipped = start(seed)
        const steps = run(skipped)
        expect(steps).toBeLessThanOrEqual(LIMIT)
        const played = createGame({ ...options, seed })
        applyCommand(played, { type: 'setPaused', paused: false })
        for (let i = 0; i < steps; i++) advance(played)
        applyCommand(played, { type: 'setPaused', paused: true })
        expect(saveGame(skipped)).toEqual(saveGame(played))
      }),
      { numRuns: 8 },
    )
  })
})
