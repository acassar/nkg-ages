import type { InventionView, TreeView } from '@/views/types'

/**
 * Mise en page de la planche des savoirs, sans effet de bord : les ères en colonnes, les
 * branches en bandes. Dans une ère, un savoir se place une colonne après ses prérequis de la
 * même ère ; dans une case (ère, colonne, branche), les savoirs s'empilent dans l'ordre du
 * contenu. Aucune position n'est écrite dans les données : un savoir ajouté trouve sa place.
 */
export const TREE_LAYOUT = {
  /** Largeur des noms de branches, à gauche. */
  labelWidth: 150,
  /** Hauteur des noms d'ères, en haut. */
  headerHeight: 64,
  columnWidth: 150,
  slotHeight: 54,
  nodeWidth: 128,
  nodeHeight: 40,
  /** Marge en haut et en bas de chaque bande. */
  bandPadding: 10,
} as const

export interface TreeNode {
  kind: string
  /** Centre du savoir. */
  x: number
  y: number
}

export interface TreeLink {
  from: string
  to: string
  /** Tracé SVG, du bord droit du prérequis au bord gauche du savoir. */
  d: string
}

export interface TreeBand {
  id: string
  name: string
  y: number
  height: number
}

export interface TreeColumn {
  id: string
  x: number
  width: number
}

export interface TreeLayout {
  width: number
  height: number
  nodes: TreeNode[]
  links: TreeLink[]
  bands: TreeBand[]
  eras: TreeColumn[]
}

/** Colonne d'un savoir dans son ère : 0 sans prérequis de la même ère, sinon une de plus. */
function depthsOf(inventions: readonly InventionView[]): Map<string, number> {
  const byKind = new Map(inventions.map((i) => [i.kind, i]))
  const depth = new Map<string, number>()
  const visit = (kind: string, seen: Set<string>): number => {
    const known = depth.get(kind)
    if (known !== undefined) return known
    const inv = byKind.get(kind)
    // Un cycle (contenu erroné) ne doit pas bloquer la planche : on le coupe.
    if (!inv || seen.has(kind)) return 0
    seen.add(kind)
    let d = 0
    for (const r of inv.requires) {
      const req = byKind.get(r)
      if (req && req.era === inv.era) d = Math.max(d, visit(r, seen) + 1)
    }
    depth.set(kind, d)
    return d
  }
  for (const inv of inventions) visit(inv.kind, new Set())
  return depth
}

export function layoutTree(inventions: readonly InventionView[], tree: TreeView): TreeLayout {
  const L = TREE_LAYOUT
  const depth = depthsOf(inventions)
  // Colonnes de chaque ère (au moins une, même vide).
  const columnsOf = new Map<string, number>()
  for (const era of tree.eras) columnsOf.set(era.id, 1)
  for (const inv of inventions)
    columnsOf.set(inv.era, Math.max(columnsOf.get(inv.era) ?? 1, depth.get(inv.kind)! + 1))
  const eras: TreeColumn[] = []
  let x = L.labelWidth
  for (const era of tree.eras) {
    const width = columnsOf.get(era.id)! * L.columnWidth
    eras.push({ id: era.id, x, width })
    x += width
  }
  const eraX = new Map(eras.map((e) => [e.id, e.x]))

  // Place de chaque savoir dans sa case, et hauteur de chaque bande (sa case la plus pleine).
  const slot = new Map<string, number>()
  const filled = new Map<string, number>()
  const slotsOfBand = new Map<string, number>()
  for (const inv of inventions) {
    const cell = `${inv.era}|${depth.get(inv.kind)}|${inv.branch}`
    const n = filled.get(cell) ?? 0
    slot.set(inv.kind, n)
    filled.set(cell, n + 1)
    slotsOfBand.set(inv.branch, Math.max(slotsOfBand.get(inv.branch) ?? 1, n + 1))
  }
  const bands: TreeBand[] = []
  let y = L.headerHeight
  for (const b of tree.branches) {
    const height = (slotsOfBand.get(b.id) ?? 1) * L.slotHeight + 2 * L.bandPadding
    bands.push({ id: b.id, name: b.name, y, height })
    y += height
  }
  const bandY = new Map(bands.map((b) => [b.id, b.y]))

  const nodes: TreeNode[] = inventions
    .filter((inv) => eraX.has(inv.era) && bandY.has(inv.branch))
    .map((inv) => ({
      kind: inv.kind,
      x: eraX.get(inv.era)! + (depth.get(inv.kind)! + 0.5) * L.columnWidth,
      y: bandY.get(inv.branch)! + L.bandPadding + (slot.get(inv.kind)! + 0.5) * L.slotHeight,
    }))
  const at = new Map(nodes.map((n) => [n.kind, n]))
  const links: TreeLink[] = []
  for (const inv of inventions) {
    const to = at.get(inv.kind)
    if (!to) continue
    for (const r of inv.requires) {
      const from = at.get(r)
      if (from) links.push({ from: r, to: inv.kind, d: linkPath(from, to) })
    }
  }
  return { width: x, height: y, nodes, links, bands, eras }
}

/** Courbe d'encre du bord droit du prérequis au bord gauche du savoir. */
function linkPath(from: TreeNode, to: TreeNode): string {
  const half = TREE_LAYOUT.nodeWidth / 2
  const x1 = from.x + half
  const x2 = to.x - half
  const bend = Math.max(24, (x2 - x1) / 2)
  return `M${x1},${from.y} C${x1 + bend},${from.y} ${x2 - bend},${to.y} ${x2},${to.y}`
}
