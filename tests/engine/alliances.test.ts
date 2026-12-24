import { describe, expect, it } from 'vitest'
import { ALLY_RULES, RELATION_RULES } from '@/engine/content/relations'
import { campDefense, createGame, launchRaid, step, type GameState } from '@/engine/game'
import { Visibility } from '@/engine/fog/fog'
import { loadGame, saveGame } from '@/engine/save/save'
import { PLAYER } from '@/engine/territory/territory'
import { buildGameView } from '@/views/selectors'
import { home } from '../home'

const options = { seed: 'voisins', randomStart: false, width: 320, height: 160, rareEvents: false }

/** Le premier voisin, rencontré, sédentaire, à 20 cases du campement du joueur. */
function neighbours(relation: number): GameState {
  const g = createGame(options)
  const p = g.peoples[0]!
  p.met = true
  p.settlesAt = 0
  p.tribe.population = 60
  p.tribe.food = 500
  p.relation = relation
  const theirs = g.camps.find((c) => c.owner === p.owner)!
  const mine = g.camps.find((c) => c.owner === PLAYER)!
  Object.assign(theirs, { x: mine.x + 40, y: mine.y, village: true })
  home(g).food = 60
  return g
}

const theirCell = (g: GameState): number => {
  const c = g.camps.find((c) => c.owner === g.peoples[0]!.owner)!
  return g.fog.cells[Math.floor(c.y) * g.world.width + Math.floor(c.x)]!
}

describe('alliances', () => {
  it('se noue au plus haut, tient un temps, puis se défait', () => {
    const g = neighbours(RELATION_RULES.max)
    const p = g.peoples[0]!
    step(g)
    expect(p.ally).toBe(true)
    expect(g.events.some((e) => e.type === 'alliance')).toBe(true)
    p.relation = ALLY_RULES.keep + 5
    step(g)
    expect(p.ally).toBe(true)
    p.relation = 0
    step(g)
    expect(p.ally).toBeUndefined()
    expect(g.journal.filter((e) => e.event.type === 'alliance')).toHaveLength(2)
  })

  it('un allié montre ses terres et vient défendre', () => {
    const g = neighbours(RELATION_RULES.max)
    const mine = g.camps.find((c) => c.owner === PLAYER)!
    const alone = campDefense(g, mine)
    expect(theirCell(g)).not.toBe(Visibility.Visible)
    step(g)
    expect(theirCell(g)).toBe(Visibility.Visible)
    expect(
      campDefense(
        g,
        g.camps.find((c) => c.owner === PLAYER)!,
      ),
    ).toBeGreaterThan(alone)
    const view = buildGameView(loadGame(saveGame(g))).peoples[0]!
    expect(view.mood).toBe('Allié')
    expect(view.ally).not.toBeNull()
  })

  it('un peuple hostile qui pille emporte aussi les matériaux', () => {
    const g = neighbours(RELATION_RULES.min)
    const p = g.peoples[0]!
    p.tribe.population = 300
    g.tribe.materials = { silex: 500 }
    launchRaid(g, p)
    for (let i = 0; i < 40 && g.raids.length > 0; i++) step(g)
    const raid = g.journal.find((e) => e.event.type === 'raid')!.event
    expect(raid).toMatchObject({ goods: { silex: expect.any(Number) } })
    // Ce qu'ils ont pris est passé chez eux (nos gisements, eux, continuent de produire).
    expect(p.tribe.materials.silex).toBeGreaterThan(0)
  })
})
