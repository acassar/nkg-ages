import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { INVENTION_KINDS, INVENTION_RULES } from '@/engine/content/inventions'
import { DISCOVERY_RULES, PRACTICE_KINDS, type PracticeKind } from '@/engine/content/practice'
import { applyCommand, createGame, step } from '@/engine/game'
import {
  SECRET_BLOCK,
  allDiscovered,
  canBeSecret,
  cannotQueue,
  cannotStart,
  createInventions,
  isSecret,
  knowledgeEra,
  discoveryOf,
  tickDiscoveries,
  tickPractice,
  type InventionsState,
} from '@/engine/inventions/inventions'
import { loadGame, saveGame } from '@/engine/save/save'
import { buildGameView } from '@/views/selectors'

const STOCK = { silex: 99, cuivre: 99, etain: 99 }
const options = { seed: 'secrets', randomStart: false, width: 128, height: 64, peoples: 0 }

/** Fait au rang E tout ce qui peut être lancé, jusqu'à ce que plus rien ne bouge. */
function inventAll(inv: InventionsState): void {
  let moved = true
  while (moved) {
    moved = false
    for (const k of INVENTION_KINDS)
      if (!inv.ranks[k] && cannotStart(inv, k, STOCK) === null) {
        inv.ranks[k] = 'E'
        moved = true
      }
  }
}

describe('savoirs secrets : règles', () => {
  it('au départ, seuls le feu et les savoirs clés sont visibles', () => {
    const inv = createInventions()
    const visible = INVENTION_KINDS.filter((k) => !isSecret(inv, k))
    expect(visible).toEqual(
      INVENTION_KINDS.filter((k) => !INVENTION_RULES[k].practice || INVENTION_RULES[k].key),
    )
    expect(visible).toContain('feu')
    expect(visible).toContain('agriculture')
    expect(isSecret(inv, 'harpon')).toBe(true)
    expect(isSecret(inv, 'lance')).toBe(true)
  })

  it('un savoir secret ne se lance ni ne se met en file', () => {
    const inv = createInventions()
    expect(cannotStart(inv, 'lance', STOCK)).toBe(SECRET_BLOCK)
    inv.current = { kind: 'feu', progress: 0, work: 100 }
    expect(cannotQueue(inv, 'lance')).toBe(SECRET_BLOCK)
  })

  it('un prérequis secret ne livre pas son nom', () => {
    const inv = createInventions()
    inv.discovered.propulseur = true
    expect(cannotStart(inv, 'propulseur', STOCK)).toBe("Il faut d'abord : un savoir secret")
  })

  it('seule une longue pratique révèle le savoir, qui reste découvert ensuite', () => {
    const inv = createInventions()
    // Deux mois de chasse ne suffisent plus : on ne devine pas la lance aussi vite.
    for (let m = 0; m < DISCOVERY_RULES.practiceMonths.paleolithique; m++) {
      tickPractice(inv, { chasse: 1 })
      expect(tickDiscoveries(inv)).toEqual([])
    }
    const found: string[] = []
    let months = DISCOVERY_RULES.practiceMonths.paleolithique
    for (; months < 60 && !found.includes('lance'); months++) {
      tickPractice(inv, { chasse: 1 })
      for (const f of tickDiscoveries(inv)) {
        expect(f.way).toBe('pratique')
        found.push(f.kind)
      }
    }
    expect(found).toContain('lance')
    expect(found).not.toContain('harpon')
    // Un an et demi à deux ans de chasse soutenue.
    expect(months).toBeGreaterThanOrEqual(18)
    expect(months).toBeLessThanOrEqual(24)
    for (let m = 0; m < 120; m++) tickPractice(inv, {})
    expect(isSecret(inv, 'lance')).toBe(false)
    expect(cannotStart(inv, 'lance', STOCK)).toBeNull()
  })

  it('rien ne se révèle avant son ère ni ses prérequis, même très pratiqué (fast-check)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 600 }), (months) => {
        const inv = createInventions()
        for (const k of PRACTICE_KINDS) inv.practice[k] = 1
        for (let m = 0; m < months; m++)
          for (const f of tickDiscoveries(inv)) {
            expect(INVENTION_RULES[f.kind].era).toBe('paleolithique')
            expect(INVENTION_RULES[f.kind].requires ?? []).toEqual([])
          }
        expect(discoveryOf(inv, 'harpon')).toBeNull()
        expect(discoveryOf(inv, 'bronze')).toBeNull()
      }),
      { numRuns: 20 },
    )
  })

  it('sans pratique, la rumeur l’apporte une fois à portée, pas avant', () => {
    const inv = createInventions()
    // Le harpon attend la lance : pas de rumeur tant qu'elle n'est pas faite.
    expect(discoveryOf(inv, 'harpon')).toBeNull()
    for (let m = 0; m < DISCOVERY_RULES.rumorMonths - 1; m++) tickDiscoveries(inv)
    expect(isSecret(inv, 'lance')).toBe(true)
    expect(discoveryOf(inv, 'lance')?.monthsLeft).toBe(1)
    expect(isSecret(inv, 'harpon')).toBe(true)
    expect(tickDiscoveries(inv)).toContainEqual({ kind: 'lance', way: 'rumeur' })
    expect(discoveryOf(inv, 'lance')).toBeNull()
    expect(inv.rumor.lance).toBeUndefined()
  })

  it('un savoir déjà fait n’est jamais secret', () => {
    const inv = createInventions()
    inv.ranks.harpon = 'C'
    expect(isSecret(inv, 'harpon')).toBe(false)
  })
})

describe('savoirs secrets : invariants (fast-check)', () => {
  const measures = fc.record(
    Object.fromEntries(PRACTICE_KINDS.map((k) => [k, fc.double({ min: 0, max: 5, noNaN: true })])),
    { requiredKeys: [] },
  ) as fc.Arbitrary<Partial<Record<PracticeKind, number>>>

  it('une découverte ne se perd jamais, et chaque savoir n’est annoncé qu’une fois', () => {
    fc.assert(
      fc.property(fc.array(measures, { maxLength: 40 }), (months) => {
        const inv = createInventions()
        const announced: string[] = []
        for (const m of months) {
          const before = INVENTION_KINDS.filter((k) => !isSecret(inv, k))
          tickPractice(inv, m)
          for (const f of tickDiscoveries(inv)) announced.push(f.kind)
          inventAll(inv)
          for (const k of before) expect(isSecret(inv, k)).toBe(false)
        }
        expect(new Set(announced).size).toBe(announced.length)
      }),
      { numRuns: 60 },
    )
  })

  it('aucune partie ne reste bloquée : même sans jamais pratiquer, l’arbre finit par être fait', () => {
    fc.assert(
      fc.property(fc.array(measures, { maxLength: 12 }), (early) => {
        const inv = createInventions()
        for (const m of early) {
          tickPractice(inv, m)
          tickDiscoveries(inv)
          inventAll(inv)
        }
        // Puis la tribu ne pratique plus rien : seule la rumeur fait avancer.
        const bound = INVENTION_KINDS.length * DISCOVERY_RULES.rumorMonths
        for (let month = 0; month < bound && INVENTION_KINDS.some((k) => !inv.ranks[k]); month++) {
          tickPractice(inv, {})
          tickDiscoveries(inv)
          inventAll(inv)
        }
        expect(INVENTION_KINDS.filter((k) => !inv.ranks[k])).toEqual([])
        expect(knowledgeEra(inv)).toBe('antiquite')
      }),
      { numRuns: 15 },
    )
  })
})

describe('savoirs secrets dans la partie', () => {
  it('cachés par défaut, visibles avec l’option secrets: false', () => {
    expect(isSecret(createGame(options).inventions, 'lance')).toBe(true)
    const open = createGame({ ...options, secrets: false })
    expect(INVENTION_KINDS.some((k) => isSecret(open.inventions, k))).toBe(false)
    expect(open.inventions.discovered).toEqual(allDiscovered())
  })

  it('la commande refuse un savoir secret', () => {
    const g = createGame(options)
    g.tribe.materials.silex = 99
    expect(applyCommand(g, { type: 'invent', invention: 'lance' })).toEqual({
      ok: false,
      reason: SECRET_BLOCK,
    })
  })

  it('la vue cache nom et effet, garde l’indice ; la découverte est annoncée', () => {
    const g = createGame(options)
    const before = buildGameView(g).inventions.find((i) => i.kind === 'harpon')!
    expect(before).toMatchObject({
      secret: true,
      name: 'Savoir secret',
      stat: null,
      practice: { name: 'Pêcher' },
      discovery: null,
    })
    expect(before.description).not.toContain('poisson')
    // La tribu se met à pêcher : le harpon se révèle et s'annonce.
    g.inventions.ranks.lance = 'E'
    let guard = 0
    while (isSecret(g.inventions, 'harpon') && guard++ < 60) {
      g.inventions.practice.peche = 1
      step(g)
    }
    const view = buildGameView(g)
    expect(view.notices.some((n) => n.startsWith('Savoir découvert : Harpon'))).toBe(true)
    expect(view.inventions.find((i) => i.kind === 'harpon')).toMatchObject({
      secret: false,
      name: 'Harpon',
    })
  })

  it('les découvertes survivent à la sauvegarde ; une partie d’avant les secrets voit tout', () => {
    const g = createGame(options)
    g.inventions.discovered.harpon = true
    g.inventions.rumor.lance = 7
    const data = JSON.parse(JSON.stringify(saveGame(g)))
    const back = loadGame(data).inventions
    expect(back.discovered).toEqual({ harpon: true })
    expect(back.rumor).toEqual({ lance: 7 })
    data.version = 1
    delete data.inventions.discovered
    delete data.inventions.rumor
    const old = loadGame(data).inventions
    expect(INVENTION_KINDS.filter((k) => canBeSecret(k) && isSecret(old, k))).toEqual([])
  })
})
