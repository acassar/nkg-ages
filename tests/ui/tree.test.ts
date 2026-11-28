import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { createGame } from '@/engine/game'
import { layoutTree, TREE_LAYOUT } from '@/ui/tree'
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
  }
  expect(layout.links).toHaveLength(inventions.reduce((n, i) => n + i.requires.length, 0))
}

describe('planche des savoirs', () => {
  it('place chaque savoir du contenu sans chevauchement, prérequis à gauche', () => {
    check(view.inventions, view.tree)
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
      { maxLength: 25 },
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
    )
  })
})
