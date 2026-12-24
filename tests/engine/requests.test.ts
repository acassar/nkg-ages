import { describe, expect, it } from 'vitest'
import { REQUEST_RULES, REQUESTS } from '@/engine/content/requests'
import { RELATION_RULES } from '@/engine/content/relations'
import { createBot } from '@/bot/bot'
import {
  applyCommand,
  createGame,
  requestCost,
  step,
  storedFood,
  type GameState,
} from '@/engine/game'
import { loadGame, saveGame } from '@/engine/save/save'
import { buildGameView } from '@/views/selectors'
import { home } from '../home'

const options = { seed: 'voisins', randomStart: false, width: 320, height: 160, rareEvents: false }

/** Une partie où le premier voisin, rencontré, attend une réponse. */
function asking(kind: 'vivres' | 'chasse' | 'silex' = 'vivres'): GameState {
  const g = createGame(options)
  const p = g.peoples[0]!
  p.met = true
  home(g).food = 100
  g.tribe.materials.silex = 40
  g.request = { owner: p.owner, kind, since: g.clock.tick }
  return g
}

describe('demandes des voisins', () => {
  it.each(['vivres', 'chasse', 'silex'] as const)('accorder (%s) coûte et rapproche', (kind) => {
    const g = asking(kind)
    const p = g.peoples[0]!
    const { food, silex } = requestCost(g)
    expect(food + silex).toBeGreaterThan(0)
    const stored = storedFood(g)
    expect(applyCommand(g, { type: 'choose', choice: 'accorder' })).toEqual({ ok: true })
    expect(storedFood(g)).toBeCloseTo(stored - food)
    expect(g.tribe.materials.silex).toBe(40 - silex)
    expect(p.relation).toBe(REQUESTS[kind].granted)
    expect(g.request).toBeNull()
  })

  it('refuser ne coûte que la relation', () => {
    const g = asking()
    const stored = storedFood(g)
    expect(applyCommand(g, { type: 'choose', choice: 'refuser' })).toEqual({ ok: true })
    expect(storedFood(g)).toBe(stored)
    expect(g.peoples[0]!.relation).toBe(-REQUESTS.vivres.refused)
  })

  it('sans de quoi payer, on ne peut que refuser', () => {
    const g = asking('silex')
    g.tribe.materials.silex = 0
    expect(applyCommand(g, { type: 'choose', choice: 'accorder' })).toMatchObject({ ok: false })
    expect(g.request).not.toBeNull()
  })

  it('sans réponse à temps, c’est un refus', () => {
    const g = asking()
    for (let i = 0; i < REQUEST_RULES.months; i++) step(g)
    expect(g.request).toBeNull()
    expect(g.peoples[0]!.relation).toBeLessThan(0)
    expect(g.journal.some((e) => e.event.type === 'requestAnswered')).toBe(true)
  })

  it('la demande s’affiche comme une question et survit à une sauvegarde', () => {
    const g = asking()
    const view = buildGameView(loadGame(saveGame(g))).dilemma!
    expect(view.title).toContain(g.peoples[0]!.name)
    expect(view.choices.map((c) => c.id)).toEqual(['accorder', 'refuser'])
    expect(view.rank).toBeNull()
  })

  it('les voisins rencontrés finissent par demander, jamais les hostiles ni avant l’heure', () => {
    const run = (relation: number): number[] => {
      const g = createGame(options)
      const bot = createBot(options.seed)
      const ticks: number[] = []
      for (let i = 0; i < 40 * 12; i++) {
        for (const p of g.peoples) {
          p.met = true
          p.relation = relation
        }
        bot.play(g)
        // Assez de monde pour qu'on vienne leur demander.
        g.tribe.population = Math.max(g.tribe.population, REQUEST_RULES.minPopulation)
        step(g)
        for (const e of g.events) if (e.type === 'request') ticks.push(g.clock.tick)
        g.events = []
      }
      return ticks
    }
    const asked = run(0)
    expect(asked.length).toBeGreaterThan(2)
    expect(Math.min(...asked)).toBeGreaterThanOrEqual(REQUEST_RULES.graceYears * 12)
    expect(run(RELATION_RULES.min)).toEqual([])
  }, 120_000)
})
