import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { INVENTION_KINDS, INVENTION_WORK, type InventionKind } from '@/engine/content/inventions'
import { applyCommand, createGame } from '@/engine/game'
import {
  cannotQueue,
  cannotStart,
  SECRET_BLOCK,
  SECRET_PATH_BLOCK,
  allDiscovered,
  createInventions,
  followPath,
  isSecret,
  pathTo,
  planPath,
  queueInvention,
  startInvention,
  type InventionsState,
} from '@/engine/inventions/inventions'
import { buildGameView } from '@/views/selectors'

const PLENTY = { silex: 999, cuivre: 999, etain: 999 }

/** Aucun savoir secret : tout est découvert. */
const known = (): InventionsState => ({ ...createInventions(), discovered: allDiscovered() })

/** Inventions déjà faites, au rang E (tout découvert). */
function knowing(...kinds: InventionKind[]): InventionsState {
  const inv = known()
  for (const k of kinds) inv.ranks[k] = 'E'
  return inv
}

describe('chemin vers un savoir', () => {
  it('un savoir possible tout de suite est son propre chemin', () => {
    expect(pathTo(known(), 'panier')).toEqual(['panier'])
  })

  it('les prérequis manquants passent d’abord, dans l’ordre', () => {
    expect(pathTo(known(), 'propulseur')).toEqual(['lance', 'propulseur'])
    expect(pathTo(knowing('lance'), 'propulseur')).toEqual(['propulseur'])
  })

  it('un savoir clé emmène son palier : les savoirs de l’ère d’avant les plus rapides', () => {
    const path = pathTo(known(), 'agriculture')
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
    const inv = known()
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
    const inv = known()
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
    const plan = planPath(known(), 'harpon', {})
    expect(plan.blocked).toMatch(/^Il faut \d+ silex$/)
  })

  it('invariants : chemin possible pas à pas, sans doublon, fini par le savoir (fast-check)', () => {
    fc.assert(
      fc.property(
        fc.subarray([...INVENTION_KINDS]),
        fc.array(fc.constantFrom(...INVENTION_KINDS), { maxLength: 4 }),
        fc.constantFrom(...INVENTION_KINDS),
        (learned, plans, target) => {
          // Un état atteignable : on ne garde des savoirs connus que ceux qu'on pouvait faire.
          const inv = known()
          for (let round = 0; round < learned.length; round++)
            for (const k of learned)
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
  const options = { seed: 'chemin', randomStart: false, width: 128, height: 64, secrets: false }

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

describe('chemin et savoirs secrets', () => {
  it('un savoir secret ne se cherche pas, même avec ses prérequis', () => {
    const inv = createInventions()
    expect(planPath(inv, 'lance', PLENTY).blocked).toBe(SECRET_BLOCK)
  })

  it('un chemin qui passe par un savoir secret s’arrête, sans rien lancer', () => {
    const inv = { ...createInventions(), discovered: { propulseur: true as const } }
    const plan = planPath(inv, 'propulseur', PLENTY)
    expect(plan.blocked).toBe(SECRET_PATH_BLOCK)
    expect(plan.fits).toBe(0)
  })

  it('le palier ne prend jamais un savoir secret', () => {
    const inv = createInventions()
    inv.ranks.panier = 'E'
    inv.ranks.taille = 'E'
    const path = pathTo(inv, 'agriculture')
    for (const k of path) expect(isSecret(inv, k)).toBe(false)
    // Trop peu de savoirs connus pour le palier : le chemin le dit, sans rien lancer.
    expect(planPath(inv, 'agriculture', PLENTY).fits).toBe(0)
  })

  it('la vue ne nomme pas un savoir secret dans le chemin d’un autre', () => {
    const g = createGame({ seed: 'chemin', randomStart: false, width: 128, height: 64 })
    g.inventions.discovered = { propulseur: true }
    const view = buildGameView(g)
    const propulseur = view.inventions.find((i) => i.kind === 'propulseur')!
    expect(propulseur.path.blocked).toBe(SECRET_PATH_BLOCK)
    const lance = view.inventions.find((i) => i.kind === 'lance')!
    expect(lance.secret).toBe(true)
    expect(lance.name).not.toBe('Lance')
  })
})

describe('nouvelle recherche (double-clic) : la file est remplacée', () => {
  it('vide la file, garde la recherche en cours et son travail', () => {
    const inv = known()
    startInvention(inv, 'panier', PLENTY)
    inv.current!.progress = 7
    queueInvention(inv, 'portage')
    queueInvention(inv, 'feu')
    queueInvention(inv, 'lance')
    // File pleine : sans remplacer, rien n'entre ; en remplaçant, le chemin prend sa place.
    expect(planPath(inv, 'propulseur', PLENTY).blocked).toBe('La file est pleine (3 recherches)')
    expect(planPath(inv, 'propulseur', PLENTY, true)).toEqual({
      steps: ['lance', 'propulseur'],
      fits: 2,
      blocked: null,
    })
    expect(followPath(inv, 'propulseur', PLENTY, true)).toEqual(['lance', 'propulseur'])
    expect(inv.current).toMatchObject({ kind: 'panier', progress: 7 })
    expect(inv.queue).toEqual(['lance', 'propulseur'])
  })

  it('un refus ne touche pas à la file', () => {
    const g = createGame({ seed: 'chemin', randomStart: false, width: 128, height: 64 })
    g.tribe.materials.silex = 200
    g.inventions.discovered = { portage: true, panier: true }
    applyCommand(g, { type: 'invent', invention: 'panier' })
    applyCommand(g, { type: 'invent', invention: 'portage' })
    const result = applyCommand(g, { type: 'inventPath', invention: 'lance', replace: true })
    expect(result).toEqual({ ok: false, reason: SECRET_BLOCK })
    expect(g.inventions.queue).toEqual(['portage'])
  })

  it('la commande remplace la file et rien d’autre', () => {
    const g = createGame({
      ...{ seed: 'chemin', randomStart: false, width: 128, height: 64 },
      secrets: false,
    })
    g.tribe.materials.silex = 200
    applyCommand(g, { type: 'invent', invention: 'panier' })
    applyCommand(g, { type: 'invent', invention: 'portage' })
    expect(applyCommand(g, { type: 'inventPath', invention: 'propulseur', replace: true })).toEqual(
      { ok: true },
    )
    expect(g.inventions.current?.kind).toBe('panier')
    expect(g.inventions.queue).toEqual(['lance', 'propulseur'])
  })
})
