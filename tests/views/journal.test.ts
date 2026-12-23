import { describe, expect, it } from 'vitest'
import { clearDirty, createGame, emit } from '@/engine/game'
import { alertsOf, idleReason } from '@/views/alerts'
import { buildGameView } from '@/views/selectors'

const game = () => createGame({ seed: 'journal', randomStart: false, width: 128, height: 64 })

describe('journal vu par le joueur', () => {
  it('envoie tout à la première vue, puis seulement les lignes nouvelles', () => {
    const g = game()
    emit(g, { type: 'eraReached', era: 'neolithique' })
    clearDirty(g)
    emit(g, { type: 'raid', name: 'Peuple du Cerf', stolen: 4, saved: 0, killed: 0 }, g.camps[0]!)
    const full = buildGameView(g, true)
    expect(full.journalFull).toBe(true)
    expect(full.journal.map((e) => e.category)).toEqual(['savoir', 'danger'])
    const next = buildGameView(g)
    expect(next.journalFull).toBe(false)
    expect(next.journal).toHaveLength(1)
    expect(next.journal[0]).toMatchObject({
      id: 2,
      kind: 'raid',
      text: 'Raid du Peuple du Cerf : 4 rations volées.',
      target: { x: g.camps[0]!.x, y: g.camps[0]!.y },
    })
    expect(next.journal[0]!.date).toMatch(/^[a-zéè]+, .+ av\. J\.-C\.$/)
  })

  it('raconte un événement passé comme au jour où il est arrivé', () => {
    const g = game()
    emit(g, { type: 'famine', campId: 1, several: false })
    g.camps.push({ ...g.camps[0]!, id: 99 })
    g.inventions.ranks.lance = 'S'
    emit(g, { type: 'invented', invention: 'lance', rank: 'S' })
    const [famine, invented] = buildGameView(g, true).journal
    expect(famine!.text).toContain('les réserves sont vides')
    expect(invented!.text).not.toContain('obtenu avant')
  })

  it('range les événements rares selon qu’ils nuisent ou non', () => {
    const g = game()
    emit(g, { type: 'rare', event: 'tempete', amount: -3 })
    emit(g, { type: 'rare', event: 'abondance', amount: 3 })
    expect(buildGameView(g, true).journal.map((e) => e.category)).toEqual(['danger', 'monde'])
  })
})

describe('campements qui attendent un ordre', () => {
  it('une bande qui cueille sur de bonnes terres n’attend rien', () => {
    const g = game()
    expect(idleReason(g, g.camps[0]!)).toBeNull()
    expect(buildGameView(g).camps.find((c) => c.mine)!.idle).toBeNull()
  })

  it('des terres épuisées : la bande attend qu’on la déplace, sauf si elle migre seule', () => {
    const g = game()
    g.abundance.fill(0)
    const band = g.camps[0]!
    expect(idleReason(g, band)?.kind).toBe('terres')
    band.roaming = true
    expect(idleReason(g, band)).toBeNull()
  })

  it('des colons à l’arrêt qui peuvent fonder un village le font savoir', () => {
    const g = game()
    const band = g.camps[0]!
    g.inventions.ranks.agriculture = 'E'
    band.members = 60
    g.tribe.population = 60
    band.larder!.food = 10_000
    expect(idleReason(g, band)?.kind).toBe('colons')
    expect(alertsOf(g).map((a) => a.id)).toContain('attente-colons')
    // Deux bandes qui attendent : une seule ligne.
    g.camps.push({ ...band, id: 99, x: band.x + 40 })
    g.tribe.population = 120
    const waiting = alertsOf(g).filter((a) => a.id === 'attente-colons')
    expect(waiting).toHaveLength(1)
    expect(waiting[0]!.text).toContain('2 bandes de colons')
    g.camps.pop()
    band.target = { x: band.x + 3, y: band.y }
    expect(idleReason(g, band)).toBeNull()
  })

  it('un village en route arrêté attend son site', () => {
    const g = game()
    const band = g.camps[0]!
    band.convoy = 'village'
    expect(idleReason(g, band)?.kind).toBe('convoi')
  })
})
