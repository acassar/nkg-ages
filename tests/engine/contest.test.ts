import { describe, expect, it } from 'vitest'
import {
  applyCommand,
  CONTEST_RULES,
  contestedPath,
  createGame,
  INVENTION_KINDS,
  PLAYER,
  RAID_RULES,
  RELATION_RULES,
  REQUESTS,
  step,
  type GameState,
  type NewGameOptions,
} from '@/engine'
import { launchRaid, marchRaids, planRaid } from '@/engine/game/raids'
import { diplomacy } from '@/engine/game/requests'
import { createLarder } from '@/engine/tribe/tribe'
import { buildGameView } from '@/views'

const year = RAID_RULES.graceYears + 40

/** Une tribu de l'Antiquité avec des cités à temples, un voisin rencontré, une voie en cours. */
function contested(extra: Partial<NewGameOptions> = {}): GameState {
  const g = createGame({
    seed: 'voisins',
    randomStart: false,
    width: 256,
    height: 128,
    rareEvents: false,
    ...extra,
  })
  g.clock.tick = year * 12
  g.inventions.entered.antiquite = 0
  for (const k of INVENTION_KINDS) g.inventions.ranks[k] = 'E'
  const home = g.camps.find((c) => c.owner === PLAYER)!
  Object.assign(home, { village: true, members: 30, larder: createLarder(2000) })
  for (let i = 1; i <= 5; i++)
    g.camps.push({
      ...home,
      id: 900 + i,
      x: home.x + i,
      city: true,
      works: ['temple'],
      larder: createLarder(2000),
    })
  g.tribe.population = 180
  g.peoples = g.peoples.slice(0, 1)
  Object.assign(g.peoples[0]!, { met: true, relation: 30 })
  g.peoples[0]!.tribe.population = 300
  g.paths.savoir = CONTEST_RULES.afterMonths
  return g
}

const cities = (g: GameState) => g.camps.filter((c) => c.owner === PLAYER && c.city)

/** Fait arriver la troupe, qui l'emporte à coup sûr. */
function overrun(g: GameState): void {
  const party = g.raids[0]!
  const camp = g.camps.find((c) => c.id === party.campId)!
  party.size = 10_000
  Object.assign(party, { x: camp.x, y: camp.y, path: [] })
  marchRaids(g)
}

describe('voisins qui disputent une victoire', () => {
  it('ne réagissent qu’après un an tenu', () => {
    const g = contested()
    g.paths.savoir = CONTEST_RULES.afterMonths - 1
    expect(contestedPath(g)).toBeNull()
    g.paths.savoir++
    expect(contestedPath(g)).toBe('savoir')
    g.paths.territoire = 100
    expect(contestedPath(g)).toBe('territoire')
  })

  it('pillent même amicaux, visent un temple et le brûlent', () => {
    const g = contested()
    for (let i = 0; i < 2000 && g.raids.length === 0; i++) planRaid(g, g.peoples[0]!)
    const party = g.raids[0]!
    expect(party.aim).toBe('savoir')
    expect(g.camps.find((c) => c.id === party.campId)!.works).toContain('temple')
    expect(buildGameView(g).raids[0]!.aim).toBe('Les sages')
    overrun(g)
    expect(g.events).toContainEqual(expect.objectContaining({ type: 'raid', burned: 'temple' }))
  })

  it('un ami ne pille pas hors contestation, un allié ou une trêve jamais pendant', () => {
    const calm = contested()
    calm.paths = {}
    const ally = contested()
    ally.peoples[0]!.ally = true
    const truce = contested()
    truce.peoples[0]!.truceUntil = truce.clock.tick + 1
    for (const g of [calm, ally, truce]) {
      for (let i = 0; i < 2000; i++) planRaid(g, g.peoples[0]!)
      expect(g.raids).toEqual([])
    }
  })

  it('mettent à sac une cité pour briser l’empire', () => {
    const g = contested()
    const before = cities(g).length
    expect(launchRaid(g, g.peoples[0]!, 'territoire')).not.toBeNull()
    overrun(g)
    expect(cities(g)).toHaveLength(before - 1)
    expect(g.events).toContainEqual(expect.objectContaining({ type: 'raid', sacked: true }))
  })

  it('une cité mise à sac perd le bâtiment qu’un village ne peut plus tenir', () => {
    const g = contested()
    for (const c of cities(g))
      Object.assign(c, { works: ['temple'], buildings: ['grenier', 'atelier', 'sanctuaire'] })
    const before = cities(g)
    launchRaid(g, g.peoples[0]!, 'territoire')
    overrun(g)
    const sacked = before.find((c) => !c.city)!
    expect(sacked.buildings).toEqual(['grenier', 'atelier'])
  })

  it('exigent un tribut : l’accorder achète la paix', () => {
    const g = contested()
    diplomacy(g)
    expect(g.request).toMatchObject({ kind: 'exigence' })
    expect(buildGameView(g).dilemma!.choices[0]!.effects.join(' ')).toContain('10 ans')
    expect(applyCommand(g, { type: 'choose', choice: 'accorder' }).ok).toBe(true)
    expect(g.peoples[0]!.truceUntil).toBe(g.clock.tick + CONTEST_RULES.truceMonths)
    // Ni nouvelle exigence, ni pillards.
    g.clock.tick += 1
    diplomacy(g)
    expect(g.request?.kind).not.toBe('exigence')
  })

  it('refusé, ils se fâchent et peuvent venir aussitôt', () => {
    const g = contested()
    g.peoples[0]!.lastRaid = g.clock.tick
    diplomacy(g)
    applyCommand(g, { type: 'choose', choice: 'refuser' })
    expect(g.peoples[0]!.relation).toBe(30 - REQUESTS.exigence.refused)
    expect(g.peoples[0]!.lastRaid).toBeUndefined()
  })

  it('en mode paisible, ni exigence ni pillards', () => {
    const g = contested({ peaceful: true })
    diplomacy(g)
    for (let i = 0; i < 2000; i++) planRaid(g, g.peoples[0]!)
    expect(g.request?.kind).not.toBe('exigence')
    expect(g.raids).toEqual([])
    expect(buildGameView(g).victories.find((v) => v.id === 'savoir')!.contest).toBeNull()
  })

  it('pendant la concorde, un refus blesse un allié deux fois plus', () => {
    const g = contested()
    g.paths = { concorde: CONTEST_RULES.afterMonths }
    Object.assign(g.peoples[0]!, { ally: true, relation: RELATION_RULES.max })
    g.request = { owner: g.peoples[0]!.owner, kind: 'vivres', since: g.clock.tick }
    applyCommand(g, { type: 'choose', choice: 'refuser' })
    expect(g.peoples[0]!.relation).toBe(
      RELATION_RULES.max - REQUESTS.vivres.refused * CONTEST_RULES.allies.refusedFactor,
    )
  })

  it('le disent au joueur au bout d’un an', () => {
    const g = contested()
    g.paths.savoir = CONTEST_RULES.afterMonths - 1
    step(g)
    const rival = g.peoples[0]!
    expect(g.events).toContainEqual({ type: 'pathContested', path: 'savoir', rival: rival.name })
    const view = buildGameView(g).victories.find((v) => v.id === 'savoir')!
    expect(view.contest).toContain('briser')
    expect(view.contest).toContain(rival.name)
  })

  it('le plus fort voisin devient le rival : l’alliance rompt et ne se renoue pas', () => {
    const g = contested()
    const rival = g.peoples[0]!
    Object.assign(rival, { ally: true, relation: RELATION_RULES.max })
    step(g)
    expect(rival.rival).toBe(true)
    expect(rival.ally).toBeUndefined()
    expect(rival.relation).toBeLessThanOrEqual(0)
    rival.relation = RELATION_RULES.max
    step(g)
    expect(rival.ally).toBeUndefined()
    // La voie perdue, il redevient un voisin comme un autre.
    g.paths = {}
    g.camps = g.camps.filter((c) => c.owner !== PLAYER || !c.works)
    step(g)
    expect(rival.rival).toBeUndefined()
  })

  it('quand le rival disparaît, on apprend qui reprend la dispute', () => {
    const base = contested()
    const second = createGame({ seed: 'voisins', randomStart: false, width: 256, height: 128 })
      .peoples[1]!
    base.paths.savoir = CONTEST_RULES.afterMonths + 6
    const home = base.camps.find((c) => c.owner === PLAYER)!
    // Un autre voisin, sur la même terre que la tribu, et pas encore rival.
    base.peoples.push(structuredClone(second))
    base.peoples[1]!.tribe.population = 100
    base.camps.push({ ...home, id: 999, owner: second.owner, x: home.x + 1, works: [] })
    step(base)
    expect(base.events).toContainEqual({
      type: 'pathContested',
      path: 'savoir',
      rival: base.peoples[0]!.name,
    })
  })

  it('pas de rival pour la concorde, ni en mode paisible', () => {
    const concorde = contested()
    concorde.paths = { concorde: CONTEST_RULES.afterMonths }
    Object.assign(concorde.peoples[0]!, { ally: true, relation: RELATION_RULES.max })
    const peaceful = contested({ peaceful: true })
    for (const g of [concorde, peaceful]) {
      step(g)
      expect(g.peoples[0]!.rival).toBeUndefined()
    }
  })
})
