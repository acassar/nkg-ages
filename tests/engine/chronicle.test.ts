import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { createGame, emit, type GameEvent } from '@/engine/game'
import { JOURNAL_SIZE } from '@/engine/journal/journal'
import { milestonesOf } from '@/engine/journal/milestones'
import { loadGame, saveGame } from '@/engine/save/save'
import { buildGameView } from '@/views/selectors'

const game = () => createGame({ seed: 'recit', randomStart: false, width: 128, height: 64 })
const raid: GameEvent = { type: 'raid', name: 'Peuple du Cerf', stolen: 4, saved: 0, killed: 0 }

describe('chronique', () => {
  it('ne retient que la première fois, et une famine par décennie', () => {
    const g = game()
    for (const tick of [1, 2, 130]) {
      g.clock.tick = tick
      emit(g, { type: 'famine', campId: 1 })
      emit(g, { type: 'invented', invention: 'poterie', rank: 'E' })
      emit(g, { type: 'year', yieldFactor: 1.2 })
    }
    const told = buildGameView(g, true).journal.filter((e) => e.story)
    expect(told.map((e) => e.kind)).toEqual(['famine', 'invented', 'famine'])
  })

  it('les jalons survivent au journal plein, même après une sauvegarde', () => {
    const g = game()
    emit(g, { type: 'eraReached', era: 'neolithique' })
    for (let i = 0; i < JOURNAL_SIZE + 20; i++) emit(g, { ...raid })
    expect(g.journal).toHaveLength(JOURNAL_SIZE)
    expect(g.journal.slice(0, 2).map((e) => e.event.type)).toEqual(['eraReached', 'raid'])
    const loaded = loadGame(saveGame(g))
    expect(buildGameView(loaded, true).journal[0]!.story?.text).toMatch(/entre dans le Néolithique/)
  })

  it('reste bornée et ordonnée quoi qu’il arrive', () => {
    const events: GameEvent[] = [
      raid,
      { type: 'famine', campId: 1 },
      { type: 'victory', path: 'savoir' },
      { type: 'winter', yieldFactor: 0.5 },
      { type: 'peopleMet', name: 'Peuple du Cerf' },
      { type: 'hunterKilled', animal: 'mammouth' },
    ]
    const g = game()
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...events), { maxLength: 400 }), (list) => {
        g.journal = []
        for (const event of list) {
          g.clock.tick += 7
          emit(g, { ...event })
        }
        const ids = g.journal.map((e) => e.id)
        expect(ids.length).toBeLessThanOrEqual(JOURNAL_SIZE)
        expect(ids).toEqual([...ids].sort((a, b) => a - b))
        const kept = list.filter((e) => e.type !== 'winter')
        if (kept.length) expect(g.journal.at(-1)!.event.type).toBe(kept.at(-1)!.type)
        const milestones = milestonesOf(g.journal)
        const victories = g.journal.filter(
          (e) => milestones.has(e.id) && e.event.type === 'victory',
        )
        expect(victories).toHaveLength(kept.some((e) => e.type === 'victory') ? 1 : 0)
      }),
      { numRuns: 25 },
    )
  })

  it('donne à voir l’entrée dans l’ère actuelle', () => {
    const g = game()
    expect(buildGameView(g, true).passage).toBeNull()
    g.clock.tick = 240
    g.inventions.entered.neolithique = 228
    const passage = buildGameView(g, true).passage!
    expect(passage).toMatchObject({ era: 'neolithique', previous: 'Paléolithique' })
    expect(passage.opens.length).toBeGreaterThan(0)
  })
})
