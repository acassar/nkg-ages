import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { createGame } from '@/engine/game'
import { layoutTree, type Point, TREE_LAYOUT } from '@/ui/tree'
import { buildGameView } from '@/views/selectors'
import type { InventionView, TreeView } from '@/views/types'

const view = buildGameView(
  createGame({ seed: 'planche', randomStart: false, width: 96, height: 48 }),
)

/** Deux savoirs se chevauchent-ils sur la planche ? */
function overlap(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  return Math.abs(a.x - b.x) < TREE_LAYOUT.nodeWidth && Math.abs(a.y - b.y) < TREE_LAYOUT.nodeHeight
}

function check(inventions: InventionView[], tree: TreeView) {
  const layout = layoutTree(inventions, tree)
  expect(layout.nodes).toHaveLength(inventions.length)
  const at = new Map(layout.nodes.map((n) => [n.kind, n]))
  for (const [i, a] of layout.nodes.entries()) {
    // Dans la planche, dans la colonne de son ère et dans la bande de sa branche.
    const inv = inventions.find((v) => v.kind === a.kind)!
    const era = layout.eras.find((e) => e.id === inv.era)!
    const band = layout.bands.find((b) => b.id === inv.branch)!
    expect(a.x).toBeGreaterThan(era.x)
    expect(a.x).toBeLessThan(era.x + era.width)
    expect(a.y).toBeGreaterThan(band.y)
    expect(a.y).toBeLessThan(band.y + band.height)
    for (const b of layout.nodes.slice(i + 1)) expect(overlap(a, b)).toBe(false)
    // Un prérequis est toujours à gauche du savoir.
    for (const r of inv.requires) expect(at.get(r)!.x).toBeLessThan(a.x)
    // Le savoir le plus proche à gauche sur la même ligne en est un prérequis : deux savoirs
    // alignés se lisent comme une chaîne (l'agriculture ne suit pas le portage).
    const before = layout.nodes
      .filter((b) => b.row === a.row && b.column < a.column)
      .sort((p, q) => q.column - p.column)[0]
    if (before) expect(inv.requires).toContain(before.kind)
  }
  expect(layout.links).toHaveLength(inventions.reduce((n, i) => n + i.requires.length, 0))
  for (const link of layout.links) {
    const from = at.get(link.from)!
    const to = at.get(link.to)!
    const [first, ...rest] = link.points
    // Du bord droit du prérequis au bord gauche du savoir, à angles droits.
    expect(first).toEqual({ x: from.x + TREE_LAYOUT.nodeWidth / 2, y: from.y })
    const last = rest.at(-1)!
    expect(last.x).toBe(to.x - TREE_LAYOUT.nodeWidth / 2)
    expect(Math.abs(last.y - to.y)).toBeLessThan(TREE_LAYOUT.nodeHeight / 2 - 4)
    for (let i = 1; i < link.points.length; i++) {
      const p = link.points[i - 1]!
      const q = link.points[i]!
      expect(p.x === q.x || p.y === q.y).toBe(true)
      // Aucun tronçon ne traverse un savoir, pas même ceux qu'il relie.
      for (const n of layout.nodes)
        expect(crosses(p, q, n), `${link.from} → ${link.to} traverse ${n.kind}`).toBe(false)
    }
  }
  // Deux liens ne se superposent que s'ils partent du même savoir ou arrivent au même.
  const segments = layout.links.flatMap((link) =>
    link.points.slice(1).map((q, i) => ({ link, p: link.points[i]!, q })),
  )
  for (const [i, a] of segments.entries())
    for (const b of segments.slice(i + 1)) {
      if (a.link === b.link || a.link.from === b.link.from || a.link.to === b.link.to) continue
      expect(overlapping(a, b), `${a.link.from}→${a.link.to} sur ${b.link.from}→${b.link.to}`).toBe(
        false,
      )
    }
}

/** Deux tronçons colinéaires qui se recouvrent sur plus d'un point ? */
function overlapping(a: { p: Point; q: Point }, b: { p: Point; q: Point }): boolean {
  const vertical = (s: { p: Point; q: Point }) => s.p.x === s.q.x && s.p.y !== s.q.y
  const along = (s: { p: Point; q: Point }, v: boolean) =>
    v
      ? [Math.min(s.p.y, s.q.y), Math.max(s.p.y, s.q.y)]
      : [Math.min(s.p.x, s.q.x), Math.max(s.p.x, s.q.x)]
  const va = vertical(a)
  if (va !== vertical(b)) return false
  if (va ? a.p.x !== b.p.x : a.p.y !== b.p.y) return false
  const [a1, a2] = along(a, va)
  const [b1, b2] = along(b, va)
  return Math.min(a2!, b2!) - Math.max(a1!, b1!) > 1
}

/** Le tronçon [p, q] (horizontal ou vertical) entre-t-il dans le rectangle du savoir ? */
function crosses(p: Point, q: Point, n: Point): boolean {
  const hw = TREE_LAYOUT.nodeWidth / 2 - 0.5
  const hh = TREE_LAYOUT.nodeHeight / 2 - 0.5
  const [x1, x2] = [Math.min(p.x, q.x), Math.max(p.x, q.x)]
  const [y1, y2] = [Math.min(p.y, q.y), Math.max(p.y, q.y)]
  return x1 < n.x + hw && x2 > n.x - hw && y1 < n.y + hh && y2 > n.y - hh
}

describe('planche des savoirs', () => {
  it('place chaque savoir du contenu sans chevauchement, prérequis à gauche', () => {
    check(view.inventions, view.tree)
  })

  it('écarte l’agriculture du portage, dont elle ne dépend pas', () => {
    const layout = layoutTree(view.inventions, view.tree)
    const at = new Map(layout.nodes.map((n) => [n.kind, n]))
    expect(at.get('agriculture')!.row).not.toBe(at.get('portage')!.row)
    // Le feu mène au fumage et à la poterie : le lien vers la poterie contourne le fumage.
    const toPottery = layout.links.find((l) => l.from === 'feu' && l.to === 'poterie')!
    expect(toPottery.points.length).toBeGreaterThan(2)
  })

  it('les ères se suivent de gauche à droite, chaque branche a sa bande', () => {
    const layout = layoutTree(view.inventions, view.tree)
    expect(layout.eras.map((e) => e.id)).toEqual([
      'paleolithique',
      'neolithique',
      'metaux',
      'antiquite',
    ])
    for (let i = 1; i < layout.eras.length; i++)
      expect(layout.eras[i]!.x).toBe(layout.eras[i - 1]!.x + layout.eras[i - 1]!.width)
    expect(layout.eras.at(-1)!.x + layout.eras.at(-1)!.width).toBe(layout.width)
    expect(layout.bands).toHaveLength(view.tree.branches.length)
  })

  it('tient aussi pour un contenu quelconque (fast-check)', () => {
    // Des savoirs ajoutés au hasard, dont les prérequis viennent de savoirs déjà listés.
    const eras = view.tree.eras.map((e) => e.id)
    const branches = view.tree.branches.map((b) => b.id)
    const extra = fc.array(
      fc.record({
        era: fc.integer({ min: 0, max: eras.length - 1 }),
        branch: fc.constantFrom(...branches),
        requires: fc.array(fc.nat(), { maxLength: 3 }),
      }),
      { maxLength: 30 },
    )
    fc.assert(
      fc.property(extra, (items) => {
        const inventions: InventionView[] = []
        items.forEach((item, i) => {
          // Prérequis pris parmi les savoirs d'avant, d'une ère au plus égale.
          const earlier = inventions.filter((v) => eras.indexOf(v.era) <= item.era)
          const requires = [
            ...new Set(
              earlier.length ? item.requires.map((n) => earlier[n % earlier.length]!.kind) : [],
            ),
          ]
          inventions.push({
            ...view.inventions[0]!,
            kind: `k${i}`,
            era: eras[item.era]!,
            branch: item.branch,
            requires,
          })
        })
        check(inventions, view.tree)
      }),
      { numRuns: 300 },
    )
  })
})

describe('états et encres des savoirs', () => {
  it('chaque branche du contenu a son encre, distincte des autres', async () => {
    const { BRANCHES } = await import('@/engine/content/inventions')
    const { BRANCH_INKS, branchInk, DEFAULT_INK } = await import('@/ui/tree')
    const inks = BRANCHES.map((b) => branchInk(b.id))
    for (const b of BRANCHES) expect(BRANCH_INKS[b.id]).toBeDefined()
    expect(new Set(inks).size).toBe(inks.length)
    expect(branchInk('inconnue')).toBe(DEFAULT_INK)
  })

  it('l’état suit la vue : en cours, en file, fait, secret, possible ou non', async () => {
    const { nodeState } = await import('@/ui/tree')
    const base = { ...view.inventions.find((i) => i.kind === 'panier')!, secret: false }
    expect(nodeState({ ...base, blocked: null })).toBe('open')
    expect(nodeState({ ...base, blocked: 'Il faut 5 silex' })).toBe('locked')
    expect(nodeState({ ...base, rank: 'C' })).toBe('done')
    expect(nodeState({ ...base, secret: true, blocked: 'Savoir encore secret' })).toBe('secret')
    expect(nodeState({ ...base, queued: 2 })).toBe('queued')
    expect(nodeState({ ...base, progress: 0.4, queued: null })).toBe('current')
  })
})
