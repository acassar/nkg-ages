import { describe, expect, it } from 'vitest'
import { EVENT_KINDS, EVENT_RULES, type GameEvent } from '@/engine'
import { createGame } from '@/engine/game'
import { buildGameView } from '@/views'
import { cueOf, cuesOf } from '@/views/sounds'
import { SOUND_CUES } from '@/views/types'

const game = () => createGame({ seed: 'sons', randomStart: false, width: 128, height: 64 })

describe('sons des événements', () => {
  it('les événements que le joueur doit remarquer ont chacun leur son', () => {
    expect(cueOf({ type: 'invented', invention: 'panier', rank: 'C' })).toBe('invention')
    expect(cueOf({ type: 'discovered', invention: 'harpon', way: 'pratique' })).toBe('aubaine')
    expect(cueOf({ type: 'relocated', campId: 1, city: false })).toBe('succes')
    expect(cueOf({ type: 'peopleMet', name: 'Peuple du Cerf' })).toBe('rencontre')
    expect(cueOf({ type: 'famine', campId: 1 })).toBe('danger')
    expect(cueOf({ type: 'raid', name: 'x', stolen: 3, saved: 0, killed: 0 })).toBe('danger')
    expect(cueOf({ type: 'hunterKilled', animal: 'cerf' })).toBe('danger')
    expect(cueOf({ type: 'victory', path: 'savoir' })).toBe('victoire')
    expect(cueOf({ type: 'defeat' })).toBe('defaite')
    expect(cueOf({ type: 'achievement', id: 'a', name: 'A' })).toBe('succes')
    expect(cueOf({ type: 'bandGaveUp', campId: 1 })).toBe('avertissement')
  })

  it('le quotidien passe sans bruit (saisons, années, viande perdue)', () => {
    expect(cueOf({ type: 'winter', yieldFactor: 0.5 })).toBeNull()
    expect(cueOf({ type: 'year', yieldFactor: 1.1 })).toBeNull()
    expect(cueOf({ type: 'meatLost', amount: 3 })).toBeNull()
    expect(cueOf({ type: 'peopleGone', name: 'x' })).toBeNull()
  })

  it('un événement rare sonne en aubaine ou en coup du sort selon ses règles', () => {
    for (const kind of EVENT_KINDS) {
      const cue = cueOf({ type: 'rare', event: kind, amount: 1 })
      expect(cue).toBe(EVENT_RULES[kind].harmful ? 'coupDuSort' : 'aubaine')
    }
  })

  it('chaque son est connu de la liste publique', () => {
    const all: GameEvent[] = [
      { type: 'victory', path: 'savoir' },
      { type: 'defeat' },
      { type: 'eraReached', era: 'neolithique' },
      ...EVENT_KINDS.map((event) => ({ type: 'rare', event, amount: 1 }) as GameEvent),
    ]
    for (const cue of cuesOf(all)) expect(SOUND_CUES).toContain(cue)
  })

  it('plusieurs fois le même son dans une vue : on ne le garde qu’une fois', () => {
    expect(
      cuesOf([
        { type: 'famine', campId: 1 },
        { type: 'famine', campId: 2 },
        { type: 'peopleMet', name: 'x' },
      ]),
    ).toEqual(['danger', 'rencontre'])
  })

  it('la vue porte les sons des événements nés depuis la précédente', () => {
    const state = game()
    expect(buildGameView(state).cues).toEqual([])
    state.events.push({ type: 'peopleMet', name: 'Peuple du Cerf' })
    expect(buildGameView(state).cues).toEqual(['rencontre'])
  })
})
