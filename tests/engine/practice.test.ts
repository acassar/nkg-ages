import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { INVENTION_KINDS, INVENTION_RULES, type InventionKind } from '@/engine/content/inventions'
import {
  PRACTICE_KINDS,
  PRACTICE_PACE,
  PRACTICE_RULES,
  type PracticeKind,
} from '@/engine/content/practice'
import { RANK_RULES, RANKS, type Rank } from '@/engine/content/rarity'
import { createRng } from '@/engine/core/random'
import {
  advanceByPractice,
  createInventions,
  practiceFull,
  practicedShare,
  startInvention,
  tickInventions,
  tickPractice,
  type InventionsState,
} from '@/engine/inventions/inventions'
import { rankOdds, rollRank, rollRankWithDice } from '@/engine/rarity/rarity'
import { applyCommand, createGame, inventionDice, practiceMeasures, step } from '@/engine/game'
import { PLAYER } from '@/engine/territory/territory'
import { loadGame, saveGame } from '@/engine/save/save'

const at = (r: Rank) => RANKS.indexOf(r)
/** Chance d'obtenir ce rang ou mieux. */
const atLeast = (odds: Record<Rank, number>, r: Rank) =>
  RANKS.filter((x) => at(x) >= at(r)).reduce((sum, x) => sum + odds[x], 0)

describe('tirage du rang avec avantage', () => {
  it('avec un dé, c’est le tirage d’avant (mêmes poids, même suite de l’aléa)', () => {
    const total = RANKS.reduce((s, r) => s + RANK_RULES[r].weight, 0)
    const odds = rankOdds(1)
    for (const r of RANKS) expect(odds[r]).toBeCloseTo(RANK_RULES[r].weight / total, 12)
    fc.assert(
      fc.property(fc.string(), (seed) => {
        expect(rollRankWithDice(createRng(seed), 1)).toBe(rollRank(createRng(seed)))
      }),
    )
  })

  it('reste une loi de probabilité, quel que soit le nombre de dés (fast-check)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 12 }), (dice) => {
        const odds = rankOdds(dice)
        const sum = RANKS.reduce((s, r) => s + odds[r], 0)
        expect(sum).toBeCloseTo(1, 12)
        for (const r of RANKS) expect(odds[r]).toBeGreaterThanOrEqual(-1e-12)
      }),
    )
  })

  it('ne recule jamais quand on ajoute un dé (fast-check)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10 }), fc.constantFrom(...RANKS), (dice, rank) => {
        expect(atLeast(rankOdds(dice + 1), rank)).toBeGreaterThanOrEqual(
          atLeast(rankOdds(dice), rank) - 1e-12,
        )
      }),
    )
    // Pour une même suite de l'aléa, un dé de plus ne donne jamais un rang plus bas.
    fc.assert(
      fc.property(fc.string(), fc.integer({ min: 1, max: 6 }), (seed, dice) => {
        const fewer = rollRankWithDice(createRng(seed), dice)
        const more = rollRankWithDice(createRng(seed), dice + 1)
        expect(at(more)).toBeGreaterThanOrEqual(at(fewer))
      }),
    )
  })

  it('suit la loi exacte au tirage, et le S reste rare même avec trois dés', () => {
    const rng = createRng('avantage')
    const n = 40_000
    const counts = Object.fromEntries(RANKS.map((r) => [r, 0])) as Record<Rank, number>
    for (let i = 0; i < n; i++) counts[rollRankWithDice(rng, 3)]++
    const odds = rankOdds(3)
    for (const r of RANKS) expect(Math.abs(counts[r] / n - odds[r])).toBeLessThan(0.01)
    expect(odds.S).toBeLessThan(0.05)
    // Mais la moyenne monte : avec trois dés, le E devient rare.
    expect(odds.E).toBeLessThan(rankOdds(1).E / 4)
  })
})

describe('pratiques', () => {
  const measures = fc.record(
    Object.fromEntries(
      PRACTICE_KINDS.map((k) => [k, fc.double({ min: -5, max: 500, noNaN: true })]),
    ),
  ) as fc.Arbitrary<Record<PracticeKind, number>>

  it('restent entre 0 et 1, quoi que fasse la tribu (fast-check)', () => {
    fc.assert(
      fc.property(fc.array(measures, { maxLength: 30 }), (months) => {
        const inv = createInventions()
        for (const m of months) {
          tickPractice(inv, m)
          for (const k of PRACTICE_KINDS) {
            const level = inv.practice[k] ?? 0
            expect(level).toBeGreaterThanOrEqual(0)
            expect(level).toBeLessThanOrEqual(1)
          }
        }
      }),
    )
  })

  it('se remplissent en quelques années d’activité, et s’oublient si elle cesse', () => {
    const inv = createInventions()
    const full = { chasse: PRACTICE_RULES.chasse.full }
    for (let m = 0; m < 24; m++) tickPractice(inv, full)
    expect(inv.practice.chasse).toBeGreaterThan(PRACTICE_PACE.fullAt)
    expect(practiceFull(inv, 'lance')).toBe(true)
    for (let m = 0; m < 24; m++) tickPractice(inv, {})
    expect(inv.practice.chasse ?? 0).toBeLessThan(0.2)
    expect(practiceFull(inv, 'lance')).toBe(false)
    // Le feu n'a pas de pratique : il ne l'a jamais pleine.
    expect(practiceFull(inv, 'feu')).toBe(false)
  })

  it('font avancer seuls les savoirs liés, jusqu’à la moitié de leur travail', () => {
    const inv = createInventions()
    inv.practice.chasse = 1
    for (let m = 0; m < 200; m++) advanceByPractice(inv)
    expect(inv.practiced.lance).toBe(INVENTION_RULES.lance.work * PRACTICE_PACE.passiveCap)
    expect(practicedShare(inv, 'lance')).toBe(PRACTICE_PACE.passiveCap)
    // Le propulseur demande la lance, les peaux et le fumage le feu : ils attendent.
    expect(inv.practiced.propulseur).toBeUndefined()
    expect(inv.practiced.peaux).toBeUndefined()
    // Sans pratique, rien n'avance.
    expect(inv.practiced.panier).toBeUndefined()
  })

  it('n’avancent jamais au-delà du plafond, ni un savoir fait ou hors d’atteinte (fast-check)', () => {
    const levels = fc.record(
      Object.fromEntries(
        PRACTICE_KINDS.map((k) => [k, fc.double({ min: 0, max: 1, noNaN: true })]),
      ),
    ) as fc.Arbitrary<Record<PracticeKind, number>>
    const done = fc.subarray([...INVENTION_KINDS])
    fc.assert(
      fc.property(levels, done, fc.integer({ min: 1, max: 80 }), (practice, made, months) => {
        const inv = createInventions()
        inv.practice = practice
        for (const k of made) inv.ranks[k] = 'E'
        const before = structuredClone(inv) as InventionsState
        for (let m = 0; m < months; m++) advanceByPractice(inv)
        for (const k of INVENTION_KINDS) {
          const head = inv.practiced[k]
          if (head === undefined) continue
          expect(head).toBeLessThanOrEqual(INVENTION_RULES[k].work * PRACTICE_PACE.passiveCap)
          expect(inv.ranks[k]).toBeUndefined()
          expect(INVENTION_RULES[k].practice).toBeDefined()
          // Ses prérequis étaient faits.
          for (const r of INVENTION_RULES[k].requires ?? []) expect(before.ranks[r]).toBeDefined()
        }
      }),
    )
  })

  it('le travail déjà fait compte au lancement, et la recherche en cours en profite sous le plafond', () => {
    const inv = createInventions()
    inv.practice.chasse = 1
    for (let m = 0; m < 10; m++) advanceByPractice(inv)
    const head = inv.practiced.lance!
    expect(head).toBeGreaterThan(0)
    startInvention(inv, 'lance', { silex: 15 })
    expect(inv.current).toEqual({ kind: 'lance', progress: head, work: 120 })
    expect(inv.practiced.lance).toBeUndefined()
    for (let m = 0; m < 200; m++) advanceByPractice(inv)
    expect(inv.current!.progress).toBe(120 * PRACTICE_PACE.passiveCap)
    // Une fois faite, la lance ne gagne plus rien de la pratique (perfectionner a son dé).
    tickInventions(inv, 10_000, createRng('x'))
    advanceByPractice(inv)
    expect(inv.practiced.lance).toBeUndefined()
  })

  it('le tirage reçoit les dés du savoir achevé', () => {
    const inv = createInventions()
    startInvention(inv, 'panier', {})
    const asked: InventionKind[] = []
    // Mille dés : le rang est presque sûrement le meilleur.
    const done = tickInventions(inv, 100_000, createRng('dés'), 0, (k) => {
      asked.push(k)
      return 1000
    })
    expect(asked).toEqual(['panier'])
    expect(done?.rank).toBe('S')
  })
})

describe('pratique et avantage dans la partie', () => {
  const options = { seed: 'pratique', randomStart: false, width: 128, height: 64 }

  it('mesure ce que fait la tribu, en parts quand la taille compte', () => {
    const g = createGame(options)
    applyCommand(g, { type: 'setPaused', paused: false })
    step(g)
    const m = practiceMeasures(g)
    for (const k of PRACTICE_KINDS) {
      expect(Number.isFinite(m[k])).toBe(true)
      expect(m[k]).toBeGreaterThanOrEqual(0)
    }
    // Tout le monde cueille ; les parts restent des parts.
    expect(m.cueillette).toBeGreaterThan(0)
    for (const k of ['peche', 'relief', 'chasse'] as const) expect(m[k]).toBeLessThanOrEqual(1)
    expect(g.inventions.practice.cueillette).toBeGreaterThan(0)
    // Le panier avance seul dès le premier mois.
    expect(g.inventions.practiced.panier).toBeGreaterThan(0)
  })

  it('une bande qui marche pratique la marche', () => {
    const g = createGame(options)
    applyCommand(g, { type: 'setPaused', paused: false })
    applyCommand(g, { type: 'setRoaming', campId: g.camps[0]!.id, roaming: true })
    for (let m = 0; m < 36 && !(g.inventions.practice.marche ?? 0); m++) step(g)
    expect(g.inventions.practice.marche).toBeGreaterThan(0)
  })

  it('donne un dé par atout : gisement B ou mieux tenu, pratique pleine, perfectionner', () => {
    const g = createGame(options)
    const silex = g.deposits.filter((d) => d.kind === 'silex')
    for (const d of silex) d.rank = 'E'
    expect(inventionDice(g, 'lance')).toEqual({
      dice: 1,
      material: false,
      practice: false,
      perfect: false,
    })
    // Un silex B sur les terres de la tribu.
    const { width } = g.world
    const i = g.territory.owner.findIndex((o) => o === PLAYER)
    const held = silex[0]!
    Object.assign(held, { x: i % width, y: Math.floor(i / width), rank: 'B' })
    expect(inventionDice(g, 'lance').material).toBe(true)
    // Un silex B ne sert pas au panier, qui ne demande rien.
    expect(inventionDice(g, 'panier').material).toBe(false)
    g.inventions.practice.chasse = 1
    g.inventions.ranks.lance = 'D'
    expect(inventionDice(g, 'lance')).toEqual({
      dice: 4,
      material: true,
      practice: true,
      perfect: true,
    })
    // Un gisement hors des terres ne compte pas.
    Object.assign(held, { x: 0, y: 0 })
    g.territory.owner[0] = 0
    expect(inventionDice(g, 'lance').material).toBe(false)
  })

  it('l’ordre des savoirs suit le pays : une tribu de pêcheurs a le harpon en tête', () => {
    const g = createGame(options)
    g.inventions.ranks.lance = 'E'
    g.inventions.practice = { peche: 1 }
    advanceByPractice(g.inventions)
    expect(practicedShare(g.inventions, 'harpon')).toBeGreaterThan(0)
    expect(practicedShare(g.inventions, 'propulseur')).toBe(0)
  })

  it('la sauvegarde garde les pratiques ; une ancienne sauvegarde repart sans', () => {
    const g = createGame(options)
    applyCommand(g, { type: 'setPaused', paused: false })
    for (let m = 0; m < 6; m++) step(g)
    const copy = loadGame(JSON.parse(JSON.stringify(saveGame(g))))
    expect(copy.inventions.practice).toEqual(g.inventions.practice)
    expect(copy.inventions.practiced).toEqual(g.inventions.practiced)
    const old = JSON.parse(JSON.stringify(saveGame(g)))
    old.version = 1
    delete old.inventions.practice
    delete old.inventions.practiced
    delete old.inventions.walked
    const back = loadGame(old)
    expect(back.inventions.practice).toEqual({})
    expect(back.inventions.practiced).toEqual({})
    expect(back.inventions.walked).toBe(0)
  })
})
