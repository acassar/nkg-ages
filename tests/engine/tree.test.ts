import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { ERA_GATE, ERAS, eraIndex } from '@/engine/content/eras'
import {
  BRANCHES,
  INVENTION_KINDS,
  INVENTION_RULES,
  INVENTION_WORK,
  type InventionKind,
} from '@/engine/content/inventions'
import { createRng } from '@/engine/core/random'
import { applyCommand, createGame, step } from '@/engine/game'
import {
  cannotQueue,
  cannotStart,
  createInventions,
  eraGate,
  eraReached,
  keyOf,
  knowledgeEra,
  queueInvention,
  startInvention,
  startQueued,
  tickInventions,
  unqueueInvention,
  type InventionsState,
  allDiscovered,
} from '@/engine/inventions/inventions'
import { loadGame, saveGame } from '@/engine/save/save'
import { buildGameView } from '@/views/selectors'

/** Inventions de départ, arbre entièrement découvert (les secrets ont leurs propres tests). */
const known = () => ({ ...createInventions(), discovered: allDiscovered() })

const PALEO = INVENTION_KINDS.filter((k) => INVENTION_RULES[k].era === 'paleolithique')

/** Inventions déjà faites, au rang E. */
function knowing(...kinds: InventionKind[]): InventionsState {
  const inv = known()
  for (const k of kinds) inv.ranks[k] = 'E'
  return inv
}

describe('arbre des savoirs : données', () => {
  it('chaque savoir a une ère et une branche connues', () => {
    const branches = BRANCHES.map((b) => b.id)
    for (const kind of INVENTION_KINDS) {
      expect(eraIndex(INVENTION_RULES[kind].era)).toBeGreaterThanOrEqual(0)
      expect(branches).toContain(INVENTION_RULES[kind].branch)
    }
  })

  it('un savoir clé par ère, sauf la première, et jamais de prérequis d’une ère plus tardive', () => {
    for (const era of ERAS) {
      const keys = INVENTION_KINDS.filter(
        (k) => INVENTION_RULES[k].key && INVENTION_RULES[k].era === era.id,
      )
      expect(keys).toHaveLength(era === ERAS[0] ? 0 : 1)
    }
    for (const kind of INVENTION_KINDS)
      for (const r of INVENTION_RULES[kind].requires ?? [])
        expect(eraIndex(INVENTION_RULES[r].era)).toBeLessThanOrEqual(
          eraIndex(INVENTION_RULES[kind].era),
        )
  })

  it('le fumage demande le feu ; agriculture, métallurgie et écriture sont les clés', () => {
    expect(INVENTION_RULES.fumage.requires).toContain('feu')
    expect(keyOf('neolithique')).toBe('agriculture')
    expect(keyOf('metaux')).toBe('metallurgie')
    expect(keyOf('antiquite')).toBe('ecriture')
    expect(keyOf('paleolithique')).toBeUndefined()
  })

  it('chaque ère peut être atteinte : la tribu qui fait tout ce qui est possible finit l’arbre', () => {
    const inv = known()
    for (let round = 0; round < INVENTION_KINDS.length; round++)
      for (const k of INVENTION_KINDS)
        if (!inv.ranks[k] && cannotStart(inv, k, { silex: 99, cuivre: 99, etain: 99 }) === null)
          inv.ranks[k] = 'E'
    expect(INVENTION_KINDS.filter((k) => !inv.ranks[k])).toEqual([])
    expect(knowledgeEra(inv)).toBe('antiquite')
  })
})

describe('palier d’ère', () => {
  it('l’agriculture demande 4 savoirs du Paléolithique en plus de ses prérequis', () => {
    expect(ERA_GATE.previous).toBe(4)
    const inv = knowing('panier', 'taille')
    expect(cannotStart(inv, 'agriculture', { silex: 99 })).toBe(
      'Il faut 4 savoirs du Paléolithique (2 faits)',
    )
    expect(eraGate(inv, 'neolithique')).toEqual({ have: 2, need: 4 })
    inv.ranks.feu = 'E'
    inv.ranks.lance = 'E'
    expect(cannotStart(inv, 'agriculture', { silex: 99 })).toBeNull()
  })

  it('les savoirs d’une ère attendent son savoir clé', () => {
    const inv = knowing('panier', 'portage', 'taille', 'feu', 'agriculture')
    expect(eraReached(inv, 'neolithique')).toBe(true)
    expect(eraReached(inv, 'metaux')).toBe(false)
    expect(knowledgeEra(inv)).toBe('neolithique')
    expect(cannotStart(inv, 'roue', { silex: 99 })).toBe(
      "Il faut d'abord entrer dans l’Âge des métaux (Métallurgie du cuivre)",
    )
    inv.ranks.metallurgie = 'E'
    expect(cannotStart(inv, 'roue', { silex: 99 })).toBeNull()
  })

  it('une ère plus courte que le palier demande tous ses savoirs', () => {
    const metaux = INVENTION_KINDS.filter((k) => INVENTION_RULES[k].era === 'metaux')
    expect(eraGate(known(), 'antiquite')!.need).toBe(Math.min(ERA_GATE.previous, metaux.length))
    expect(eraGate(known(), 'paleolithique')).toBeNull()
  })

  it('on ne peut jamais tout faire d’une ère avant de passer à la suivante (fast-check)', () => {
    // Le palier n'oblige pas à finir : 4 savoirs sur les 10 du Paléolithique suffisent.
    fc.assert(
      fc.property(fc.shuffledSubarray(PALEO, { minLength: 4, maxLength: 4 }), (four) => {
        const inv = knowing(...four)
        const gate = eraGate(inv, 'neolithique')!
        expect(gate.have).toBe(4)
        expect(PALEO.length).toBeGreaterThan(gate.need)
      }),
    )
  })
})

describe('file de recherches', () => {
  it('se remplit derrière la recherche en cours, prérequis en cours compris', () => {
    const inv = known()
    startInvention(inv, 'lance', { silex: 15 })
    expect(cannotQueue(inv, 'propulseur')).toBeNull()
    queueInvention(inv, 'propulseur')
    expect(cannotQueue(inv, 'propulseur')).toBe('Déjà prévue')
    expect(cannotQueue(inv, 'lance')).toBe('Déjà prévue')
    expect(cannotQueue(inv, 'fumage')).toBe("Il faut d'abord : Feu maîtrisé")
    queueInvention(inv, 'feu')
    queueInvention(inv, 'fumage')
    expect(inv.queue).toHaveLength(INVENTION_WORK.queue)
    expect(cannotQueue(inv, 'panier')).toBe('La file est pleine (3 recherches)')
  })

  it('le palier compte aussi les savoirs prévus', () => {
    const inv = knowing('panier', 'taille')
    startInvention(inv, 'feu', {})
    expect(cannotQueue(inv, 'agriculture')).toBe('Il faut 4 savoirs du Paléolithique (3 faits)')
    queueInvention(inv, 'pistage')
    expect(cannotQueue(inv, 'agriculture')).toBeNull()
  })

  it('retirer un savoir retire ceux qui en dépendaient', () => {
    const inv = knowing('taille', 'lance')
    startInvention(inv, 'pistage', {})
    queueInvention(inv, 'panier')
    queueInvention(inv, 'portage')
    queueInvention(inv, 'agriculture')
    // Sans le panier, ni portage ni agriculture (prérequis, et palier à 3 sur 4).
    expect(unqueueInvention(inv, 'panier')).toEqual(['panier', 'portage', 'agriculture'])
    expect(inv.queue).toEqual([])
    expect(unqueueInvention(inv, 'panier')).toEqual([])
  })

  it('la suivante se lance à la fin de la recherche, ou attend ses matériaux', () => {
    const inv = known()
    const stock = { silex: 0 }
    startInvention(inv, 'panier', stock)
    queueInvention(inv, 'lance')
    queueInvention(inv, 'feu')
    inv.current!.progress = inv.current!.work
    expect(tickInventions(inv, 10, createRng('file'))?.kind).toBe('panier')
    expect(startQueued(inv, stock)).toBeNull()
    expect(inv.queue).toEqual(['lance', 'feu'])
    stock.silex = 20
    expect(startQueued(inv, stock)).toBe('lance')
    expect(stock.silex).toBe(5)
    expect(inv.queue).toEqual(['feu'])
  })

  it('invariants : file bornée, sans doublon, et un savoir n’est fait qu’après ses prérequis (fast-check)', () => {
    const action = fc.oneof(
      fc.record({
        type: fc.constant('invent' as const),
        kind: fc.constantFrom(...INVENTION_KINDS),
      }),
      fc.record({
        type: fc.constant('unqueue' as const),
        kind: fc.constantFrom(...INVENTION_KINDS),
      }),
      fc.record({ type: fc.constant('month' as const), n: fc.integer({ min: 1, max: 40 }) }),
    )
    fc.assert(
      fc.property(fc.array(action, { maxLength: 60 }), fc.string(), (actions, seed) => {
        const inv = known()
        const stock = { silex: 500, cuivre: 500, etain: 500 }
        const rng = createRng(seed)
        const check = () => {
          expect(inv.queue.length).toBeLessThanOrEqual(INVENTION_WORK.queue)
          expect(new Set(inv.queue).size).toBe(inv.queue.length)
          if (inv.current) expect(inv.queue).not.toContain(inv.current.kind)
        }
        for (const a of actions) {
          if (a.type === 'invent') {
            if (inv.current) {
              if (cannotQueue(inv, a.kind) === null) queueInvention(inv, a.kind)
            } else if (cannotStart(inv, a.kind, stock) === null) startInvention(inv, a.kind, stock)
          } else if (a.type === 'unqueue') unqueueInvention(inv, a.kind)
          else
            for (let m = 0; m < a.n; m++) {
              const done = tickInventions(inv, 200, rng)
              if (done && inv.attempts[done.kind] === 1) {
                const rules = INVENTION_RULES[done.kind]
                for (const r of rules.requires ?? []) expect(inv.ranks[r]).toBeDefined()
                const key = keyOf(rules.era)
                if (key && key !== done.kind) expect(inv.ranks[key]).toBeDefined()
                if (rules.key) {
                  const gate = eraGate(inv, rules.era)!
                  expect(gate.have).toBeGreaterThanOrEqual(gate.need)
                }
              }
              startQueued(inv, stock)
            }
          check()
        }
      }),
    )
  })
})

describe('arbre des savoirs dans la partie', () => {
  const options = { seed: 'arbre', randomStart: false, width: 128, height: 64, secrets: false }

  it('la commande invent met en file pendant une recherche, unqueue la retire', () => {
    const g = createGame(options)
    expect(applyCommand(g, { type: 'invent', invention: 'panier' })).toEqual({ ok: true })
    expect(applyCommand(g, { type: 'invent', invention: 'portage' })).toEqual({ ok: true })
    expect(g.inventions.queue).toEqual(['portage'])
    expect(applyCommand(g, { type: 'unqueue', invention: 'portage' })).toEqual({ ok: true })
    expect(applyCommand(g, { type: 'unqueue', invention: 'portage' })).toEqual({
      ok: false,
      reason: 'Cette invention n’est pas en file',
    })
  })

  it('la recherche suivante démarre le mois même où la précédente finit', () => {
    const g = createGame(options)
    applyCommand(g, { type: 'setPaused', paused: false })
    applyCommand(g, { type: 'invent', invention: 'panier' })
    applyCommand(g, { type: 'invent', invention: 'feu' })
    g.inventions.current!.progress = g.inventions.current!.work
    let guard = 0
    while (!g.inventions.ranks.panier && guard++ < 100) step(g)
    expect(g.inventions.current?.kind).toBe('feu')
    expect(g.inventions.queue).toEqual([])
  })

  it('entrer dans une ère prévient le joueur, et la planche le montre', () => {
    const g = createGame(options)
    for (const k of ['panier', 'taille', 'feu', 'lance'] as const) g.inventions.ranks[k] = 'E'
    g.tribe.materials.silex = 50
    applyCommand(g, { type: 'setPaused', paused: false })
    expect(applyCommand(g, { type: 'invent', invention: 'agriculture' })).toEqual({ ok: true })
    g.inventions.current!.progress = g.inventions.current!.work
    let guard = 0
    while (!g.inventions.ranks.agriculture && guard++ < 100) step(g)
    expect(g.events).toContainEqual({ type: 'eraReached', era: 'neolithique' })
    const view = buildGameView(g)
    expect(view.notices).toContain(
      'Nouvelle ère : la tribu entre dans le Néolithique, de nouveaux savoirs s’ouvrent.',
    )
    const neo = view.tree.eras.find((e) => e.id === 'neolithique')!
    expect(neo).toMatchObject({ reached: true, current: true })
    expect(neo.gate).toMatchObject({ key: 'agriculture', have: 4, need: 4 })
    expect(view.tree.eras.find((e) => e.id === 'metaux')!.reached).toBe(false)
    // La barre du haut montre l'ère où est la tribu (calendrier historique).
    expect(view.eraName).toBe('Néolithique')
  })

  it('la file survit à la sauvegarde ; une sauvegarde d’avant la file la reprend vide', () => {
    const g = createGame(options)
    applyCommand(g, { type: 'invent', invention: 'panier' })
    applyCommand(g, { type: 'invent', invention: 'feu' })
    const data = JSON.parse(JSON.stringify(saveGame(g)))
    expect(loadGame(data).inventions.queue).toEqual(['feu'])
    delete data.inventions.queue
    data.version = 1
    expect(loadGame(data).inventions.queue).toEqual([])
  })
})
