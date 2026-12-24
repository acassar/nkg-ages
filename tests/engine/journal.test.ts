import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { clearDirty, createGame, emit, launchRaid, step } from '@/engine/game'
import { JOURNAL_SIZE, record, type JournalEntry } from '@/engine/journal/journal'
import { loadGame, saveGame } from '@/engine/save/save'

const options = { seed: 'journal', randomStart: false, width: 128, height: 64 }

describe('journal', () => {
  it('numérote les entrées en croissant et ne garde que les plus récentes', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: JOURNAL_SIZE * 2 }), (n) => {
        const journal: JournalEntry<number>[] = []
        for (let i = 0; i < n; i++) record(journal, i, i, null)
        expect(journal.length).toBe(Math.min(n, JOURNAL_SIZE))
        expect(journal.at(-1)?.event).toBe(n === 0 ? undefined : n - 1)
        for (let i = 1; i < journal.length; i++) expect(journal[i]!.id).toBe(journal[i - 1]!.id + 1)
      }),
      { numRuns: 30 },
    )
  })

  it('garde la date et le lieu (copié, pas partagé) d’un événement', () => {
    const g = createGame(options)
    const camp = g.camps[0]!
    emit(g, { type: 'famine', campId: camp.id }, camp)
    const [entry] = g.journal
    expect(entry).toMatchObject({ id: 1, tick: 0, at: { x: camp.x, y: camp.y } })
    camp.x += 5
    expect(entry!.at!.x).toBe(camp.x - 5)
    expect(g.fresh).toEqual([entry])
    clearDirty(g)
    expect(g.fresh).toEqual([])
    expect(g.journal).toHaveLength(1)
  })

  it('laisse passer les nouvelles trop fréquentes sans les inscrire', () => {
    const g = createGame(options)
    emit(g, { type: 'winter', yieldFactor: 0.5 })
    emit(g, { type: 'meatLost', amount: 3 })
    expect(g.events).toHaveLength(2)
    expect(g.journal).toEqual([])
  })

  it('situe un raid sur le camp pillé', () => {
    const g = createGame(options)
    const camp = g.camps[0]!
    const people = g.peoples[0]!
    const theirs = g.camps.find((c) => c.owner === people.owner)!
    Object.assign(theirs, { x: camp.x + 10, y: camp.y })
    people.met = true
    launchRaid(g, people)
    for (let i = 0; i < 40 && g.raids.length > 0; i++) step(g)
    const raid = g.journal.find((j) => j.event.type === 'raid')
    expect(raid).toMatchObject({ at: { x: camp.x, y: camp.y } })
  })

  it('suit la sauvegarde ; une sauvegarde d’avant le journal reprend avec un journal vide', () => {
    const g = createGame(options)
    for (let i = 0; i < 300; i++) step(g)
    emit(g, { type: 'eraReached', era: 'neolithique' })
    const data = JSON.parse(JSON.stringify(saveGame(g)))
    expect(loadGame(data).journal).toEqual(g.journal)
    delete data.journal
    data.version = 1
    const old = loadGame(data)
    expect(old.journal).toEqual([])
    expect(old.fresh).toEqual([])
  })
})
