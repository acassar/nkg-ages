import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { MISSION_KINDS, MISSION_RULES } from '@/engine/content/missions'
import { RELATION_RULES } from '@/engine/content/relations'
import {
  applyCommand,
  atCamp,
  cannotSendMission,
  createGame,
  personalityOf,
  step,
  type GameEvent,
  type GameState,
} from '@/engine/game'
import { loadGame, saveGame } from '@/engine/save/save'
import { PLAYER } from '@/engine/territory/territory'
import { Visibility } from '@/engine/fog/fog'
import { buildGameView } from '@/views/selectors'

const options = {
  seed: 'missions',
  randomStart: false,
  width: 192,
  height: 96,
  rareEvents: false,
  peaceful: true,
}

/** Une bande de 30 personnes bien pourvue, qui connaît le portage et toute la carte. */
function ready(members = 30): GameState {
  const g = createGame(options)
  g.inventions.ranks.portage = 'C'
  g.tribe.population = members
  const camp = home(g)
  camp.members = members
  camp.larder!.food = 100
  g.fog.cells.fill(Visibility.Seen)
  return g
}

function home(g: GameState) {
  return g.camps.find((c) => c.owner === PLAYER)!
}

/** Un point à quelques jours de marche où un groupe peut aller. */
function reachable(g: GameState, kind: 'reconnaitre' | 'chasser' = 'reconnaitre') {
  const camp = home(g)
  for (let r = 24; r > 6; r -= 3)
    for (let k = 0; k < 16; k++) {
      const x = camp.x + Math.cos((k / 16) * Math.PI * 2) * r
      const y = camp.y + Math.sin((k / 16) * Math.PI * 2) * r
      const probe = structuredClone(saveGame(g))
      if (
        applyCommand(loadGame(probe), { type: 'sendMission', campId: camp.id, mission: kind, x, y })
          .ok
      )
        return { x, y }
    }
  throw new Error('aucun point atteignable')
}

/** Joue jusqu'au retour de tous les groupes ; rend ce qui s'est passé. */
function playOut(g: GameState): GameEvent[] {
  const seen: GameEvent[] = []
  for (let i = 0; i < 40 && g.missions.length > 0; i++) {
    step(g)
    seen.push(...g.events)
    g.events = []
  }
  return seen
}

function send(g: GameState, mission: (typeof MISSION_KINDS)[number], at: { x: number; y: number }) {
  return applyCommand(g, { type: 'sendMission', campId: home(g).id, mission, ...at })
}

describe('missions', () => {
  it('demandent le portage et un campement assez peuplé', () => {
    const g = ready()
    delete g.inventions.ranks.portage
    expect(cannotSendMission(g, home(g), 'reconnaitre')).toMatch(/Portage/)
    expect(buildGameView(g).camps.find((c) => c.mine)!.missions).toBeNull()
    const small = ready(MISSION_RULES.minCamp - 1)
    expect(cannotSendMission(small, home(small), 'reconnaitre')).toMatch(/personnes/)
  })

  it('un groupe part avec des vivres, ne compte plus au camp, puis rentre et raconte', () => {
    const g = ready()
    const at = reachable(g)
    expect(send(g, 'reconnaitre', at)).toEqual({ ok: true })
    expect(home(g).larder!.food).toBeLessThan(100)
    expect(atCamp(home(g))).toBe(30 - MISSION_RULES.size)
    expect(buildGameView(g).missions).toHaveLength(1)
    expect(send(g, 'reconnaitre', at)).toMatchObject({ ok: false })
    expect(applyCommand(g, { type: 'splitBand', campId: home(g).id })).toMatchObject({ ok: false })
    const events = playOut(g)
    const back = events.find((e) => e.type === 'missionReturned')
    expect(back).toMatchObject({ mission: 'reconnaitre' })
    expect(back).toHaveProperty('seen')
    expect(home(g).away).toBeUndefined()
    expect(buildGameView(g).missions).toEqual([])
  })

  it('une chasse au loin rapporte la viande du troupeau visé', () => {
    const g = ready()
    const at = reachable(g, 'chasser')
    g.herds = [{ ...g.herds[0]!, kind: 'cerf', size: 8, x: at.x, y: at.y }]
    expect(send(g, 'chasser', at)).toEqual({ ok: true })
    // Le troupeau attend les chasseurs au point visé.
    let meat = 0
    for (let i = 0; i < 40 && g.missions.length > 0; i++) {
      for (const herd of g.herds) Object.assign(herd, { x: at.x, y: at.y })
      step(g)
      for (const e of g.events) if (e.type === 'missionReturned') meat = e.food
      g.events = []
    }
    expect(meat).toBeGreaterThan(0)
    expect(meat).toBeLessThanOrEqual(MISSION_RULES.size * MISSION_RULES.meatPerPerson)
  })

  it('un gisement visé rapporte ses matériaux ; sans gisement, le point est refusé', () => {
    const g = ready()
    const at = reachable(g)
    g.deposits = []
    expect(send(g, 'exploiter', at)).toMatchObject({ ok: false })
    g.deposits = [{ id: 1, kind: 'silex', x: Math.floor(at.x), y: Math.floor(at.y), rank: 'E' }]
    expect(send(g, 'exploiter', at)).toEqual({ ok: true })
    const back = playOut(g).find((e) => e.type === 'missionReturned')
    expect(back?.type === 'missionReturned' && back.goods?.silex).toBeGreaterThan(0)
    // Le gisement se repose : inutile d'y retourner tout de suite.
    expect(send(g, 'exploiter', at)).toMatchObject({ ok: false })
    g.clock.tick += MISSION_RULES.depositRest
    expect(send(g, 'exploiter', at)).toEqual({ ok: true })
  })

  it('un présent porté en personne vaut plus qu’un présent ordinaire', () => {
    const g = ready()
    const at = reachable(g)
    const people = g.peoples[0]!
    people.met = true
    people.relation = 0
    people.settlesAt = 0
    const camp = g.camps.find((c) => c.owner === people.owner)!
    Object.assign(camp, { x: at.x, y: at.y, village: true })
    expect(send(g, 'present', at)).toEqual({ ok: true })
    let after = 0
    for (let i = 0; i < 40 && g.missions.length > 0; i++) {
      step(g)
      after = Math.max(after, people.relation)
    }
    expect(after).toBeGreaterThan(RELATION_RULES.giftRelation * personalityOf(g, people).gift)
    // Pas d'enchaînement : le même peuple attend un an.
    home(g).larder!.food = 100
    expect(send(g, 'present', at)).toMatchObject({ ok: false })
    g.clock.tick += MISSION_RULES.presentEvery
    expect(send(g, 'present', at)).toEqual({ ok: true })
  })

  it('un groupe rappelé rentre sans avoir rien fait, et rapporte le présent', () => {
    const g = ready()
    const at = reachable(g)
    send(g, 'reconnaitre', at)
    step(g)
    const id = g.missions[0]!.id
    expect(applyCommand(g, { type: 'recallMission', id })).toEqual({ ok: true })
    expect(applyCommand(g, { type: 'recallMission', id })).toMatchObject({ ok: false })
    const back = playOut(g).find((e) => e.type === 'missionReturned')
    expect(back).toMatchObject({ recalled: true })
    expect(back).not.toHaveProperty('seen')
  })

  it('reprend une partie avec un groupe en route, à l’identique', () => {
    const g = ready()
    send(g, 'reconnaitre', reachable(g))
    step(g)
    const again = loadGame(saveGame(g))
    for (let i = 0; i < 12; i++) {
      step(g)
      step(again)
    }
    expect(saveGame(again)).toEqual(saveGame(g))
  })

  it('quoi qu’on demande, les gens au camp ne sont jamais plus que les siens ni négatifs', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            mission: fc.constantFrom(...MISSION_KINDS),
            dx: fc.integer({ min: -40, max: 40 }),
            dy: fc.integer({ min: -40, max: 40 }),
            months: fc.integer({ min: 0, max: 6 }),
            recall: fc.boolean(),
          }),
          { maxLength: 6 },
        ),
        fc.integer({ min: 12, max: 60 }),
        (orders, members) => {
          const g = ready(members)
          for (const o of orders) {
            const camp = g.camps.find((c) => c.owner === PLAYER)
            if (!camp) break
            applyCommand(g, {
              type: 'sendMission',
              campId: camp.id,
              mission: o.mission,
              x: camp.x + o.dx,
              y: camp.y + o.dy,
            })
            for (let i = 0; i < o.months; i++) step(g)
            const party = g.missions[0]
            if (o.recall && party) applyCommand(g, { type: 'recallMission', id: party.id })
            for (const c of g.camps.filter((c) => c.owner === PLAYER)) {
              expect(atCamp(c)).toBeGreaterThanOrEqual(0)
              expect(atCamp(c)).toBeLessThanOrEqual(c.members ?? 0)
              if (c.away) expect(g.missions.some((m) => m.campId === c.id)).toBe(true)
            }
            expect(g.missions.length).toBeLessThanOrEqual(MISSION_RULES.max)
          }
        },
      ),
      { numRuns: 25 },
    )
  })
})
