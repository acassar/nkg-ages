import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { INVENTION_KINDS, INVENTION_WORK, type InventionKind } from '@/engine/content/inventions'
import { applyCommand, createGame } from '@/engine/game'
import {
  cannotQueue,
  cannotStart,
  createInventions,
  followPath,
  pathTo,
  planPath,
  queueInvention,
  startInvention,
  type InventionsState,
} from '@/engine/inventions/inventions'
import { buildGameView } from '@/views/selectors'

const PLENTY = { silex: 999, cuivre: 999, etain: 999 }

/** Inventions déjà faites, au rang E. */
function knowing(...kinds: InventionKind[]): InventionsState {
  const inv = createInventions()
  for (const k of kinds) inv.ranks[k] = 'E'
  return inv
}

describe('chemin vers un savoir', () => {
  it('un savoir possible tout de suite est son propre chemin', () => {
    expect(pathTo(createInventions(), 'panier')).toEqual(['panier'])
  })

  it('les prérequis manquants passent d’abord, dans l’ordre', () => {
    expect(pathTo(createInventions(), 'propulseur')).toEqual(['lance', 'propulseur'])
    expect(pathTo(knowing('lance'), 'propulseur')).toEqual(['propulseur'])
  })

  it('un savoir clé emmène son palier : les savoirs de l’ère d’avant les plus rapides', () => {
    const path = pathTo(createInventions(), 'agriculture')
    expect(path.at(-1)).toBe('agriculture')
    expect(path).toContain('panier')
    expect(path).toContain('taille')
    // Prérequis + 4 savoirs du Paléolithique en tout, rien de plus.
    expect(path).toHaveLength(5)
  })

  it('un savoir d’une ère pas encore atteinte emmène son savoir clé', () => {
    const inv = knowing('panier', 'taille', 'feu', 'lance')
    expect(pathTo(inv, 'poterie')).toEqual(['agriculture', 'poterie'])
  })

  it('ce qui est en cours ou en file compte comme acquis', () => {
    const inv = createInventions()
    startInvention(inv, 'lance', PLENTY)
    expect(pathTo(inv, 'propulseur')).toEqual(['propulseur'])
    expect(pathTo(inv, 'lance')).toEqual([])
  })

  it('perfectionner un savoir fait : le chemin est le savoir seul ; au rang S, rien', () => {
    const inv = knowing('panier')
    expect(pathTo(inv, 'panier')).toEqual(['panier'])
    inv.ranks.panier = 'S'
    expect(pathTo(inv, 'panier')).toEqual([])
    expect(planPath(inv, 'panier', PLENTY).blocked).toBe('Déjà au meilleur rang')
  })

  it('la file pleine bloque ; un chemin trop long n’entre qu’en partie', () => {
    const inv = createInventions()
    const plan = planPath(inv, 'agriculture', PLENTY)
    expect(plan.blocked).toBeNull()
    // Une lancée et 3 en file, sur 5 étapes.
    expect(plan.fits).toBe(INVENTION_WORK.queue + 1)
    expect(followPath(inv, 'agriculture', PLENTY)).toEqual(plan.steps.slice(0, plan.fits))
    expect(inv.current?.kind).toBe(plan.steps[0])
    expect(inv.queue).toEqual(plan.steps.slice(1, plan.fits))
    expect(planPath(inv, 'harpon', PLENTY).blocked).toBe('La file est pleine (3 recherches)')
  })

  it('sans recherche en cours, il faut les matériaux de la première étape', () => {
    const plan = planPath(createInventions(), 'harpon', {})
    expect(plan.blocked).toMatch(/^Il faut \d+ silex$/)
  })

  it('invariants : chemin possible pas à pas, sans doublon, fini par le savoir (fast-check)', () => {
    fc.assert(
      fc.property(
        fc.subarray([...INVENTION_KINDS]),
        fc.array(fc.constantFrom(...INVENTION_KINDS), { maxLength: 4 }),
        fc.constantFrom(...INVENTION_KINDS),
        (known, plans, target) => {
          // Un état atteignable : on ne garde des savoirs connus que ceux qu'on pouvait faire.
          const inv = createInventions()
          for (let round = 0; round < known.length; round++)
            for (const k of known)
              if (!inv.ranks[k] && cannotStart(inv, k, PLENTY) === null) inv.ranks[k] = 'E'
          for (const k of plans) {
            if (!inv.current) {
              if (cannotStart(inv, k, PLENTY) === null) startInvention(inv, k, PLENTY)
            } else if (cannotQueue(inv, k) === null) queueInvention(inv, k)
          }
          const path = pathTo(inv, target)
          if (path.length === 0) return
          expect(path.at(-1)).toBe(target)
          expect(new Set(path).size).toBe(path.length)
          for (const k of path.slice(0, -1)) expect(inv.ranks[k]).toBeUndefined()
          // Chaque étape est possible une fois les précédentes prévues.
          const sim = structuredClone(inv)
          sim.queue = []
          for (const k of [...(inv.current ? [inv.current.kind] : []), ...inv.queue, ...path]) {
            if (sim.ranks[k] !== 'S' && k !== target)
              expect(cannotStart({ ...sim, current: null }, k, PLENTY)).toBeNull()
            sim.ranks[k] ??= 'E'
          }
          // Suivre le chemin garde la file bornée et sans doublon.
          const plan = planPath(inv, target, PLENTY)
          if (plan.blocked) return
          const taken = followPath(inv, target, PLENTY)
          expect(taken).toEqual(path.slice(0, plan.fits))
          expect(inv.queue.length).toBeLessThanOrEqual(INVENTION_WORK.queue)
          expect(new Set(inv.queue).size).toBe(inv.queue.length)
          if (inv.current) expect(inv.queue).not.toContain(inv.current.kind)
        },
      ),
    )
  })
})

describe('commande inventPath', () => {
  const options = { seed: 'chemin', randomStart: false, width: 128, height: 64 }

  it('lance le premier prérequis et met la suite en file', () => {
    const g = createGame(options)
    g.tribe.materials.silex = 200
    expect(applyCommand(g, { type: 'inventPath', invention: 'propulseur' })).toEqual({ ok: true })
    expect(g.inventions.current?.kind).toBe('lance')
    expect(g.inventions.queue).toEqual(['propulseur'])
  })

  it('refuse avec la raison du blocage, et un savoir inconnu', () => {
    const g = createGame(options)
    g.tribe.materials.silex = 200
    applyCommand(g, { type: 'inventPath', invention: 'lance' })
    expect(applyCommand(g, { type: 'inventPath', invention: 'lance' })).toEqual({
      ok: false,
      reason: 'Déjà prévue',
    })
    expect(
      applyCommand(g, { type: 'inventPath', invention: 'nope' as InventionKind }),
    ).toMatchObject({ ok: false, reason: 'Invention inconnue' })
  })

  it('la vue annonce le chemin de chaque savoir', () => {
    const g = createGame(options)
    g.tribe.materials.silex = 200
    const view = buildGameView(g)
    const propulseur = view.inventions.find((i) => i.kind === 'propulseur')!
    expect(propulseur.path).toEqual({ steps: ['lance', 'propulseur'], fits: 2, blocked: null })
  })
})
