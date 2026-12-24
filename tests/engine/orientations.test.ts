import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import {
  applyCommand,
  campDefense,
  createGame,
  inventionBoost,
  larderOf,
  ORIENTATIONS,
  orientationBonus,
  pendingOrientation,
  PLAYER,
  step,
  tradeRate,
  type EraId,
  type GameState,
} from '@/engine'
import { createBot } from '@/bot/bot'
import { ERAS } from '@/engine/content/eras'
import { loadGame, saveGame } from '@/engine/save/save'

const game = () => createGame({ seed: 'voies', randomStart: false, width: 192, height: 96 })

/** Fait entrer la tribu dans une ère sans jouer des années. */
function enter(state: GameState, era: EraId) {
  state.inventions.entered[era] = state.clock.tick
}

describe('les voies d’ère', () => {
  it('propose trois voies à chaque ère après la première', () => {
    for (const era of ERAS)
      expect(ORIENTATIONS.filter((o) => o.era === era.id)).toHaveLength(
        era.id === 'paleolithique' ? 0 : 3,
      )
  })

  it('ne propose rien au Paléolithique, puis une voie par ère, une seule fois', () => {
    const state = game()
    expect(pendingOrientation(state)).toBeNull()
    expect(applyCommand(state, { type: 'orient', orientation: 'semeurs' }).ok).toBe(false)
    enter(state, 'neolithique')
    expect(pendingOrientation(state)?.id).toBe('neolithique')
    // Une voie d'une autre ère, ou inconnue, est refusée.
    expect(applyCommand(state, { type: 'orient', orientation: 'legions' }).ok).toBe(false)
    expect(applyCommand(state, { type: 'orient', orientation: 'rien' as never }).ok).toBe(false)
    expect(applyCommand(state, { type: 'orient', orientation: 'semeurs' }).ok).toBe(true)
    expect(applyCommand(state, { type: 'orient', orientation: 'guetteurs' }).ok).toBe(false)
    expect(state.orientations).toEqual({ neolithique: 'semeurs' })
    expect(state.events.at(-1)).toEqual({ type: 'oriented', orientation: 'semeurs' })
    expect(state.journal.at(-1)?.event.type).toBe('oriented')
  })

  it('applique les effets et ajoute ceux des ères passées', () => {
    const state = game()
    const camp = state.camps.find((c) => c.owner === PLAYER)!
    const before = { defense: campDefense(state, camp), trade: tradeRate(state) }
    enter(state, 'neolithique')
    applyCommand(state, { type: 'orient', orientation: 'guetteurs' })
    expect(campDefense(state, camp)).toBeCloseTo(before.defense * 1.4)
    enter(state, 'metaux')
    applyCommand(state, { type: 'orient', orientation: 'marchands' })
    expect(tradeRate(state)).toBeCloseTo(before.trade + 0.5)
    const work = inventionBoost(state)
    enter(state, 'antiquite')
    applyCommand(state, { type: 'orient', orientation: 'lettres' })
    expect(inventionBoost(state)).toBeCloseTo(work + 0.2)
    expect(campDefense(state, camp)).toBeCloseTo(before.defense * 1.4)
  })

  it('les semeurs récoltent davantage', () => {
    const crops = (way: boolean) => {
      const state = game()
      enter(state, 'neolithique')
      if (way) applyCommand(state, { type: 'orient', orientation: 'semeurs' })
      step(state)
      return larderOf(state.camps.find((c) => c.owner === PLAYER)!).lastProduction
    }
    expect(crops(true)).toBeGreaterThan(crops(false))
  })

  it('les effets sont la somme des voies choisies, quels que soient les choix', () => {
    const ids = (era: EraId) => ORIENTATIONS.filter((o) => o.era === era).map((o) => o.id)
    fc.assert(
      fc.property(
        fc.constantFrom(...ids('neolithique')),
        fc.constantFrom(...ids('metaux')),
        fc.constantFrom(...ids('antiquite')),
        (a, b, c) => {
          const state = game()
          for (const [era, orientation] of [
            ['neolithique', a],
            ['metaux', b],
            ['antiquite', c],
          ] as const) {
            enter(state, era)
            expect(applyCommand(state, { type: 'orient', orientation }).ok).toBe(true)
          }
          for (const effect of ['harvest', 'growth', 'defense', 'research', 'trade'] as const) {
            const sum = ORIENTATIONS.filter((o) => [a, b, c].includes(o.id)).reduce(
              (total, o) => total + (o.effects[effect] ?? 0),
              0,
            )
            expect(orientationBonus(state, effect)).toBeCloseTo(sum)
          }
        },
      ),
      { numRuns: 10 },
    )
  })

  it('les voies sont sauvegardées', () => {
    const state = game()
    enter(state, 'neolithique')
    applyCommand(state, { type: 'orient', orientation: 'familles' })
    const again = loadGame(saveGame(state))
    expect(again.orientations).toEqual({ neolithique: 'familles' })
    expect(pendingOrientation(again)).toBeNull()
  })

  it('le joueur automatique choisit sa voie', () => {
    const state = game()
    enter(state, 'neolithique')
    createBot('voies').play(state)
    expect(state.orientations.neolithique).toBeDefined()
  })
})

describe('le premier fleuve', () => {
  it('ne se raconte qu’une fois', () => {
    const state = game()
    const band = state.camps.find((c) => c.owner === PLAYER)!
    const { width, height } = state.world
    // La bande marche sur place, au milieu d'un pays qui n'est qu'un fleuve.
    state.world.river.fill(1)
    for (let i = 0; i < 6; i++) {
      band.target ??= { x: Math.min(width - 1, band.x + 3), y: Math.min(height - 1, band.y) }
      band.path ??= [band.target]
      step(state)
    }
    expect(state.journal.filter((e) => e.event.type === 'riverCrossed')).toHaveLength(1)
  })
})
