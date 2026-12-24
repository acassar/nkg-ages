import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  applyCommand,
  CONTEST_RULES,
  createGame,
  currentScore,
  loadGame,
  saveGame,
  step,
  victoryProgress,
  victoryRules,
  VICTORIES,
  INVENTION_KINDS,
  PLAYER,
  reachablePeoples,
  type GameState,
  type NewGameOptions,
} from '@/engine'
import { createLarder } from '@/engine/tribe/tribe'
import { BIOMES, type BiomeId } from '@/engine/content/biomes'

const temples = victoryRules('savoir').needs.find((n) => n.fact === 'temples')!.atLeast

/** Une tribu à l'Antiquité, seule, avec ses savoirs et ses cités à temples : la voie des sages. */
function sages(extra: Partial<NewGameOptions> = {}): GameState {
  const g = createGame({
    seed: 'voies',
    randomStart: false,
    width: 128,
    height: 64,
    peoples: 0,
    rareEvents: false,
    ...extra,
  })
  g.inventions.entered.antiquite = 0
  for (const k of INVENTION_KINDS) g.inventions.ranks[k] = 'E'
  const home = g.camps[0]!
  for (let i = 1; i <= temples; i++)
    g.camps.push({
      ...home,
      id: 100 + i,
      village: true,
      city: true,
      works: ['temple'],
      members: 30,
      larder: createLarder(30),
    })
  g.tribe.population = 30 * (temples + 1)
  return g
}

/** Un mois, réserves pleines : la tribu ne risque pas de s'éteindre pendant l'essai. */
function month(g: GameState): void {
  g.report = null
  g.dilemma = null
  for (const camp of g.camps) if (camp.larder) camp.larder.food = 5000
  step(g)
}

const sageMonths = victoryRules('savoir').years * 12

describe('voies de réussite', () => {
  it('ne comptent pas avant l’Antiquité', () => {
    const g = sages()
    delete g.inventions.entered.antiquite
    month(g)
    expect(g.paths).toEqual({})
    expect(g.outcome).toBeNull()
  })

  it('gagnent la partie après des années tenues, une seule fois, et l’on peut continuer', () => {
    const g = sages()
    month(g)
    expect(g.events).toContainEqual({ type: 'pathStarted', path: 'savoir' })
    for (let i = 2; i < sageMonths; i++) month(g)
    expect(g.outcome).toBeNull()
    g.clock.paused = false
    month(g)
    expect(g.outcome).toMatchObject({ type: 'victory', path: 'savoir', closed: false })
    expect(g.clock.paused).toBe(true)
    expect(currentScore(g)).toBe(g.outcome!.score)
    expect(applyCommand(g, { type: 'skipAhead' }).ok).toBe(false)
    const loaded = loadGame(saveGame(g))
    expect(loaded.outcome).toEqual(g.outcome)
    expect(loaded.paths).toEqual(g.paths)
    expect(loaded.annals).toEqual(g.annals)
    expect(g.annals).toHaveLength(victoryRules('savoir').years)
    expect(applyCommand(g, { type: 'closeEnding' })).toEqual({ ok: true })
    expect(applyCommand(g, { type: 'closeEnding' }).ok).toBe(false)
    g.events = []
    for (let i = 0; i < 24; i++) month(g)
    expect(g.events.filter((e) => e.type === 'victory')).toEqual([])
  })

  it('une condition perdue avant un an remet le décompte à zéro, sans rien dire', () => {
    const g = sages()
    for (let i = 0; i < 11; i++) month(g)
    delete g.camps[1]!.works
    g.events = []
    month(g)
    expect(g.paths.savoir).toBeUndefined()
    expect(g.events.filter((e) => e.type === 'pathBroken')).toEqual([])
  })

  it('après un an, la voie est en péril : on a deux ans pour la rétablir', () => {
    const g = sages()
    for (let i = 0; i < 12; i++) month(g)
    delete g.camps[1]!.works
    g.events = []
    month(g)
    expect(g.paths.savoir).toBe(12)
    expect(g.events).toContainEqual({
      type: 'pathPeril',
      path: 'savoir',
      months: CONTEST_RULES.repairMonths,
    })
    expect(victoryProgress(g)[0]!.repairLeft).toBe(CONTEST_RULES.repairMonths - 1)
    expect(loadGame(saveGame(g)).perils).toEqual({ savoir: 1 })
    // Rétablie à temps : le décompte reprend où il en était.
    g.camps[1]!.works = ['temple']
    month(g)
    expect(g.paths.savoir).toBe(13)
    expect(g.perils).toEqual({})
    // Laissée à terre : tout est perdu au bout du délai.
    delete g.camps[1]!.works
    g.events = []
    for (let i = 0; i < CONTEST_RULES.repairMonths; i++) month(g)
    expect(g.paths.savoir).toBe(13)
    month(g)
    expect(g.paths.savoir).toBeUndefined()
    expect(g.perils).toEqual({})
    expect(g.events).toContainEqual({ type: 'pathBroken', path: 'savoir' })
  })

  it('une partie jouée par les IA ne s’arrête pas sur la victoire', () => {
    const g = sages({ autopilot: true })
    g.paths.savoir = sageMonths - 1
    g.clock.paused = false
    month(g)
    expect(g.outcome).toMatchObject({ type: 'victory', closed: true })
    expect(g.clock.paused).toBe(false)
  })

  it('demandent les voisins à portée, et une merveille seulement s’il y en a', () => {
    const g = createGame({ seed: 'voisins', randomStart: false, width: 256, height: 128 })
    const need = (id: string, fact: string) =>
      victoryProgress(g)
        .find((v) => v.rules.id === id)!
        .steps.find((s) => s.fact === fact)?.need
    // Le premier voisin naît sur la terre du joueur : il compte avant même la rencontre.
    const reachable = reachablePeoples(g)
    expect(reachable.length).toBeGreaterThan(0)
    expect(need('concorde', 'allies')).toBe(reachable.length)
    g.wonders = []
    expect(need('batisseurs', 'wonders')).toBeUndefined()
  })

  it('un peuple d’outre-mer ne compte qu’une fois rencontré', () => {
    const g = createGame({ seed: 'voisins', randomStart: false, width: 256, height: 128 })
    const water = g.world.biome.findIndex((b) => BIOMES[b as BiomeId].water)
    const far = g.peoples[0]!
    // Ses campements sont en mer : aucun chemin n'y mène.
    for (const camp of g.camps)
      if (camp.owner === far.owner) {
        camp.x = (water % g.world.width) + 0.5
        camp.y = Math.floor(water / g.world.width) + 0.5
      }
    far.met = false
    expect(reachablePeoples(g)).not.toContain(far)
    far.met = true
    expect(reachablePeoples(g)).toContain(far)
    far.tribe.population = 0
    expect(reachablePeoples(g)).not.toContain(far)
  })

  it('la concorde se gagne sans les inconnus d’outre-mer', () => {
    const g = sages({ peoples: 3, width: 256, height: 128, seed: 'voisins' })
    const concorde = () => victoryProgress(g).find((v) => v.rules.id === 'concorde')!
    for (const p of reachablePeoples(g)) Object.assign(p, { met: true, ally: true })
    expect(concorde().steps.find((s) => s.fact === 'allies')).toMatchObject({
      have: reachablePeoples(g).length,
      need: reachablePeoples(g).length,
    })
  })

  it('le décompte ne dépasse jamais la durée, et ne croît que si tout est réuni', () => {
    fc.assert(
      fc.property(fc.array(fc.boolean(), { minLength: 1, maxLength: 60 }), (held) => {
        const g = sages()
        let streak = 0
        let lost = 0
        for (const ok of held) {
          for (const camp of g.camps) if (camp.city) camp.works = ok ? ['temple'] : []
          month(g)
          if (ok) {
            streak++
            lost = 0
          } else if (streak >= CONTEST_RULES.afterMonths && lost < CONTEST_RULES.repairMonths)
            lost++
          else streak = lost = 0
          expect(g.paths.savoir ?? 0).toBe(streak)
          expect(g.perils.savoir ?? 0).toBe(lost)
        }
        expect(g.camps.some((c) => c.owner === PLAYER)).toBe(true)
        for (const v of VICTORIES) expect(g.paths[v.id] ?? 0).toBeLessThanOrEqual(v.years * 12)
      }),
      { numRuns: 15 },
    )
  })
})
