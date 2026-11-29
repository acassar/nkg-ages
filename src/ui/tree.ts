import type { InventionView, TreeView } from '@/views/types'

/**
 * Mise en page de la planche des savoirs, sans effet de bord. Les ères sont en colonnes, les
 * branches en bandes. Le placement suit le graphe des prérequis :
 *
 * - **Couches** : dans une ère, un savoir se place une colonne après ses prérequis de la même
 *   ère (plus long chemin).
 * - **Lignes** : chaque bande a autant de lignes qu'il le faut. Colonne par colonne, un savoir
 *   prend la ligne de sa bande la plus proche de ses prérequis, mais jamais une ligne où il
 *   suivrait (à sa gauche, sur la même ligne) un savoir dont il ne dépend pas : deux savoirs
 *   alignés se lisent comme une chaîne, il faut donc que la chaîne soit vraie.
 * - **Liens** : tracés à angles droits (coins arrondis) dans des couloirs vides, les couloirs
 *   verticaux entre les colonnes et les couloirs horizontaux entre les lignes. Un lien ne
 *   traverse donc jamais un savoir. Dans un couloir, les liens qui ne partent pas du même
 *   savoir (ou n'arrivent pas au même) prennent des voies distinctes.
 *
 * Aucune position n'est écrite dans les données : un savoir ajouté trouve sa place.
 */
export const TREE_LAYOUT = {
  /** Largeur des noms de branches, à gauche. */
  labelWidth: 140,
  /** Hauteur des noms d'ères, en haut. */
  headerHeight: 64,
  nodeWidth: 128,
  nodeHeight: 40,
  /** Couloir vertical à droite de chaque colonne de savoirs. */
  channelWidth: 40,
  /** Couloir horizontal sous chaque ligne de savoirs. */
  rowGap: 18,
  /** Bas de la planche, sous les bandes, où s'écrivent les conditions des ères. */
  footerHeight: 22,
  /** Marge en haut et en bas de chaque bande. */
  bandPadding: 6,
  /** Écart entre deux voies d'un même couloir. */
  track: 6,
  /** Rayon des coins des liens. */
  corner: 6,
} as const

/**
 * Encre de chaque branche (bande, liens qui en partent, liseré des savoirs). Des encres
 * d'atlas, sourdes, lisibles sur le papier. Une branche inconnue prend l'encre par défaut.
 */
export const BRANCH_INKS: Readonly<Record<string, string>> = {
  feu: '#b5651d',
  chasse: '#a3352b',
  eau: '#2e6a99',
  terre: '#557a2a',
  savoir: '#6c4a8e',
}
export const DEFAULT_INK = '#6b5843'

export function branchInk(branch: string): string {
  return BRANCH_INKS[branch] ?? DEFAULT_INK
}

/**
 * État d'un savoir sur la planche, du plus avancé au plus lointain. `open` : on peut le lancer
 * ou le mettre en file tout de suite ; `locked` : il manque quelque chose (prérequis, ère,
 * matériaux) ; `secret` : la tribu ne l'a pas encore entrevu (son nom est caché, seul le geste
 * qui le révélera est donné). Chaque état a sa classe CSS.
 */
export type NodeState = 'current' | 'queued' | 'done' | 'open' | 'locked' | 'secret'

export function nodeState(inv: InventionView): NodeState {
  if (inv.progress !== null) return 'current'
  if (inv.queued !== null) return 'queued'
  if (inv.rank) return 'done'
  if (inv.secret) return 'secret'
  return inv.blocked === null ? 'open' : 'locked'
}

export interface Point {
  x: number
  y: number
}

export interface TreeNode extends Point {
  kind: string
  /** Colonne globale (de gauche à droite) et ligne globale (de haut en bas) du savoir. */
  column: number
  row: number
}

export interface TreeLink {
  from: string
  to: string
  /** Trajet à angles droits, du bord droit du prérequis au bord gauche du savoir. */
  points: Point[]
  /** Tracé SVG du trajet, aux coins arrondis. */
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

/** Coût d'une ligne qui ferait suivre un savoir dont on ne dépend pas : rédhibitoire. */
const MISLEADING = 1000
/** Coût d'une ligne de plus dans une bande (la planche grandit). */
const NEW_ROW = 6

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

/**
 * Ligne de chaque savoir dans sa bande (0 en haut), colonne par colonne. Renvoie aussi le
 * nombre de lignes de chaque bande.
 */
function rowsOf(
  inventions: readonly InventionView[],
  columnOf: ReadonlyMap<string, number>,
  bandOrder: readonly string[],
): { local: Map<string, number>; rowsOfBand: Map<string, number> } {
  const local = new Map<string, number>()
  const rowsOfBand = new Map<string, number>(bandOrder.map((b) => [b, 1]))
  /** Savoir occupant chaque case `bande|ligne|colonne`. */
  const cell = new Map<string, string>()
  const bandIndex = new Map(bandOrder.map((b, i) => [b, i]))
  const byKind = new Map(inventions.map((i) => [i.kind, i]))
  const columns = [...new Set(columnOf.values())].sort((a, b) => a - b)

  for (const column of columns) {
    // Les savoirs à prérequis d'abord : ce sont eux qui ont une place à respecter.
    const here = inventions
      .filter((i) => columnOf.get(i.kind) === column)
      .sort((a, b) => b.requires.length - a.requires.length)
    for (const inv of here) {
      const band = inv.branch
      const requires = new Set(inv.requires)
      // Lignes des prérequis déjà placés, ramenées à la bande (hors bande : son bord).
      const targets = inv.requires
        .filter((r) => local.has(r))
        .map((r) => {
          const req = byKind.get(r)!
          const delta = bandIndex.get(req.branch)! - bandIndex.get(band)!
          if (delta === 0) return local.get(r)!
          return delta < 0 ? -0.5 : rowsOfBand.get(band)! - 0.5
        })
      const rows = rowsOfBand.get(band)!
      let best = rows
      let bestCost = Infinity
      for (let row = 0; row <= rows; row++) {
        if (cell.has(`${band}|${row}|${column}`)) continue
        let cost = row === rows ? NEW_ROW : 0
        for (const t of targets) cost += Math.abs(row - t)
        // Le savoir le plus proche à gauche sur la même ligne doit en être un prérequis.
        for (let c = column - 1; c >= 0; c--) {
          const left = cell.get(`${band}|${row}|${c}`)
          if (left === undefined) continue
          if (!requires.has(left)) cost += MISLEADING
          break
        }
        // À coût égal, la ligne la plus haute.
        if (cost < bestCost) {
          bestCost = cost
          best = row
        }
      }
      local.set(inv.kind, best)
      cell.set(`${band}|${best}|${column}`, inv.kind)
      rowsOfBand.set(band, Math.max(rows, best + 1))
    }
  }
  return { local, rowsOfBand }
}

export function layoutTree(inventions: readonly InventionView[], tree: TreeView): TreeLayout {
  const L = TREE_LAYOUT
  const pitch = L.nodeWidth + L.channelWidth
  const rowPitch = L.nodeHeight + L.rowGap
  const shown = inventions.filter(
    (i) => tree.eras.some((e) => e.id === i.era) && tree.branches.some((b) => b.id === i.branch),
  )
  const depth = depthsOf(shown)

  // Colonnes : chaque ère en a au moins une, même vide.
  const columnsOf = new Map<string, number>()
  for (const era of tree.eras) columnsOf.set(era.id, 1)
  for (const inv of shown)
    columnsOf.set(inv.era, Math.max(columnsOf.get(inv.era)!, depth.get(inv.kind)! + 1))
  const firstColumn = new Map<string, number>()
  let total = 0
  for (const era of tree.eras) {
    firstColumn.set(era.id, total)
    total += columnsOf.get(era.id)!
  }
  const columnOf = new Map(shown.map((i) => [i.kind, firstColumn.get(i.era)! + depth.get(i.kind)!]))
  /** Bord gauche des savoirs de la colonne globale `c`. */
  const left = (c: number) => L.labelWidth + L.channelWidth / 2 + c * pitch
  const width = left(total) - L.channelWidth / 2
  // Une ère commence juste après les savoirs de l'ère d'avant (sa frontière longe le couloir).
  const eras: TreeColumn[] = tree.eras.map((era) => {
    const first = firstColumn.get(era.id)!
    const x = first === 0 ? L.labelWidth : left(first) - L.channelWidth + 3
    const last = first + columnsOf.get(era.id)! === total
    const end = last ? width : left(first + columnsOf.get(era.id)!) - L.channelWidth + 3
    return { id: era.id, x, width: end - x }
  })

  // Lignes, puis bandes.
  const { local, rowsOfBand } = rowsOf(
    shown,
    columnOf,
    tree.branches.map((b) => b.id),
  )
  const bands: TreeBand[] = []
  /** Centre de chaque ligne globale, et bornes des couloirs horizontaux (sous chaque ligne). */
  const rowY: number[] = []
  const firstRow = new Map<string, number>()
  let y = L.headerHeight
  for (const b of tree.branches) {
    const rows = rowsOfBand.get(b.id)!
    firstRow.set(b.id, rowY.length)
    for (let r = 0; r < rows; r++) rowY.push(y + L.bandPadding + r * rowPitch + L.nodeHeight / 2)
    const height = rows * rowPitch - L.rowGap + 2 * L.bandPadding
    bands.push({ id: b.id, name: b.name, y, height })
    y += height
  }
  const height = y + L.footerHeight

  const nodes: TreeNode[] = shown.map((inv) => {
    const column = columnOf.get(inv.kind)!
    const row = firstRow.get(inv.branch)! + local.get(inv.kind)!
    return { kind: inv.kind, column, row, x: left(column) + L.nodeWidth / 2, y: rowY[row]! }
  })
  const links = routeLinks(shown, nodes, { left, rowY, height: y })
  return { width, height, nodes, links, bands, eras }
}

interface Geometry {
  left: (column: number) => number
  rowY: readonly number[]
  /** Bas de la dernière bande. */
  height: number
}

/** Trajet abstrait d'un lien : les couloirs empruntés, avant le choix des voies. */
interface Route {
  from: TreeNode
  to: TreeNode
  /** Hauteur où le lien entre dans le savoir (voir `entryPorts`). */
  inY: number
  /** Couloir vertical de sortie (après la colonne du prérequis) et ligne visée à sa sortie. */
  out: { channel: number; key: string; toY: number }
  /** Détour par un couloir horizontal, puis couloir vertical d'entrée. */
  detour?: { gap: number; channel: number }
}

function routeLinks(
  inventions: readonly InventionView[],
  nodes: readonly TreeNode[],
  g: Geometry,
): TreeLink[] {
  const L = TREE_LAYOUT
  const at = new Map(nodes.map((n) => [n.kind, n]))
  const occupied = new Set(nodes.map((n) => `${n.row}|${n.column}`))
  const free = (row: number, from: number, to: number) => {
    for (let c = from; c <= to; c++) if (occupied.has(`${row}|${c}`)) return false
    return true
  }

  // Liens à tracer, et ceux qui filent tout droit sur la ligne du savoir.
  const pairs: { from: TreeNode; to: TreeNode; straight: boolean }[] = []
  for (const inv of inventions) {
    const to = at.get(inv.kind)
    if (!to) continue
    for (const r of inv.requires) {
      const from = at.get(r)
      if (!from || from.column >= to.column) continue
      const straight = from.row === to.row && free(to.row, from.column + 1, to.column - 1)
      pairs.push({ from, to, straight })
    }
  }
  const inY = entryPorts(pairs)

  const routes: Route[] = []
  for (const [i, { from, to }] of pairs.entries()) {
    const y = inY[i]!
    const out = { channel: from.column, key: `de:${from.kind}`, toY: y }
    const between = [from.column + 1, to.column - 1] as const
    if (to.column === from.column + 1 || free(to.row, ...between)) {
      // Droit vers la ligne du savoir, puis tout droit jusqu'à lui.
      routes.push({ from, to, inY: y, out })
    } else if (free(from.row, ...between)) {
      // Tout droit sur la ligne du prérequis, et l'on descend juste avant le savoir.
      routes.push({
        from,
        to,
        inY: y,
        out: { channel: to.column - 1, key: `vers:${to.kind}`, toY: y },
      })
    } else {
      // Détour par le couloir horizontal le plus proche du savoir, du côté du prérequis.
      const gap = from.row <= to.row ? to.row - 1 : to.row
      routes.push({
        from,
        to,
        inY: y,
        out: { ...out, toY: gapCenter(gap, g) },
        detour: { gap, channel: to.column - 1 },
      })
    }
  }

  // Voies des couloirs verticaux : un même départ (ou une même arrivée) partage sa voie.
  const vertical = new Map<number, { key: string; lo: number; hi: number }[]>()
  const addV = (channel: number, key: string, a: number, b: number) => {
    const list = vertical.get(channel) ?? []
    list.push({ key, lo: Math.min(a, b), hi: Math.max(a, b) })
    vertical.set(channel, list)
  }
  const horizontal = new Map<number, { key: string; lo: number; hi: number }[]>()
  for (const r of routes) {
    // Un lien qui longe sa ligne sans descendre n'a pas de tronçon vertical.
    if (r.from.y !== r.out.toY || r.detour) addV(r.out.channel, r.out.key, r.from.y, r.out.toY)
    if (r.detour) {
      const gapY = r.out.toY
      addV(r.detour.channel, `vers:${r.to.kind}`, gapY, r.inY)
      const list = horizontal.get(r.detour.gap) ?? []
      list.push({
        key: `${r.from.kind}>${r.to.kind}`,
        // Tout le couloir de sortie et tout celui d'entrée : les voies y sont encore inconnues.
        lo: g.left(r.out.channel) + L.nodeWidth,
        hi: g.left(r.detour.channel + 1),
      })
      horizontal.set(r.detour.gap, list)
    }
  }
  const vTrack = new Map<string, number>()
  for (const [channel, list] of vertical) {
    const lanes = assignLanes(list)
    const start = g.left(channel) + L.nodeWidth
    const n = Math.max(...lanes.values()) + 1
    // Les voies restent à l'écart du bord gauche, où passe la frontière d'ère.
    const step = n > 1 ? Math.min(L.track, (L.channelWidth - 16) / (n - 1)) : 0
    const mid = start + L.channelWidth / 2 + 3
    for (const [key, lane] of lanes)
      vTrack.set(`${channel}|${key}`, mid + (lane - (n - 1) / 2) * step)
  }
  const hTrack = new Map<string, number>()
  for (const [gap, list] of horizontal) {
    const lanes = assignLanes(list)
    const n = Math.max(...lanes.values()) + 1
    const step = n > 1 ? Math.min(L.track - 2, (L.rowGap - 8) / (n - 1)) : 0
    const mid = gapCenter(gap, g)
    for (const [key, lane] of lanes) hTrack.set(`${gap}|${key}`, mid + (lane - (n - 1) / 2) * step)
  }

  return routes.map((r) => {
    const x1 = r.from.x + L.nodeWidth / 2
    const x2 = r.to.x - L.nodeWidth / 2
    const points: Point[] = [{ x: x1, y: r.from.y }]
    const vx = vTrack.get(`${r.out.channel}|${r.out.key}`)
    if (r.detour) {
      const hy = hTrack.get(`${r.detour.gap}|${r.from.kind}>${r.to.kind}`)!
      const ix = vTrack.get(`${r.detour.channel}|vers:${r.to.kind}`)!
      points.push({ x: vx!, y: r.from.y }, { x: vx!, y: hy }, { x: ix, y: hy }, { x: ix, y: r.inY })
    } else if (vx !== undefined) {
      points.push({ x: vx, y: r.from.y }, { x: vx, y: r.inY })
    }
    points.push({ x: x2, y: r.inY })
    const clean = simplify(points)
    return { from: r.from.kind, to: r.to.kind, points: clean, d: roundedPath(clean, L.corner) }
  })
}

/**
 * Hauteur d'arrivée de chaque lien sur le bord gauche de son savoir. Un lien sort toujours du
 * milieu du bord droit ; il arrive au milieu du bord gauche seulement s'il file tout droit.
 * Les autres arrivent à côté du milieu, chacun à sa hauteur, rangés comme leurs prérequis :
 * ainsi un départ et une arrivée ne se superposent jamais dans un couloir.
 */
function entryPorts(
  pairs: readonly { from: TreeNode; to: TreeNode; straight: boolean }[],
): number[] {
  const half = TREE_LAYOUT.nodeHeight / 2 - 5
  const out = pairs.map((p) => p.to.y)
  const byTarget = new Map<string, number[]>()
  pairs.forEach((p, i) => byTarget.set(p.to.kind, [...(byTarget.get(p.to.kind) ?? []), i]))
  for (const list of byTarget.values()) {
    list.sort((a, b) => pairs[a]!.from.y - pairs[b]!.from.y || pairs[a]!.from.x - pairs[b]!.from.x)
    const center = list.findIndex((i) => pairs[i]!.straight)
    // Rangs autour du milieu : 0 pour le lien droit ; sinon des demi-rangs, jamais 0.
    const ranks =
      center >= 0
        ? list.map((_, k) => k - center)
        : list.map((_, k) => k - (list.length - 1) / 2 + (list.length % 2 ? 0.5 : 0))
    const extent = Math.max(...ranks.map(Math.abs))
    const step = extent > 0 ? Math.min(TREE_LAYOUT.track, half / extent) : 0
    list.forEach((i, k) => (out[i] = pairs[i]!.to.y + ranks[k]! * step))
  }
  return out
}

/** Milieu du couloir horizontal sous la ligne `gap` (−1 : au-dessus de la première). */
function gapCenter(gap: number, g: Geometry): number {
  const half = TREE_LAYOUT.nodeHeight / 2
  const above = gap >= 0 ? g.rowY[gap]! + half : TREE_LAYOUT.headerHeight
  const below = gap + 1 < g.rowY.length ? g.rowY[gap + 1]! - half : g.height
  return (above + below) / 2
}

/**
 * Voies d'un couloir : chaque clé couvre l'intervalle de tous ses tronçons ; deux clés dont les
 * intervalles se touchent prennent des voies différentes (coloriage glouton d'intervalles).
 */
function assignLanes(
  list: readonly { key: string; lo: number; hi: number }[],
): Map<string, number> {
  const span = new Map<string, { lo: number; hi: number }>()
  for (const s of list) {
    const k = span.get(s.key)
    span.set(
      s.key,
      k ? { lo: Math.min(k.lo, s.lo), hi: Math.max(k.hi, s.hi) } : { lo: s.lo, hi: s.hi },
    )
  }
  const sorted = [...span].sort((a, b) => a[1].lo - b[1].lo || a[0].localeCompare(b[0]))
  const ends: number[] = []
  const lanes = new Map<string, number>()
  for (const [key, { lo, hi }] of sorted) {
    let lane = ends.findIndex((end) => end < lo - 4)
    if (lane < 0) lane = ends.length
    ends[lane] = hi
    lanes.set(key, lane)
  }
  return lanes
}

/** Retire les points en double et ceux alignés avec leurs voisins. */
function simplify(points: readonly Point[]): Point[] {
  const out: Point[] = []
  for (const p of points) {
    const last = out[out.length - 1]
    if (last && last.x === p.x && last.y === p.y) continue
    const prev = out[out.length - 2]
    if (
      prev &&
      last &&
      ((prev.x === last.x && last.x === p.x) || (prev.y === last.y && last.y === p.y))
    )
      out.pop()
    out.push(p)
  }
  return out
}

/** Tracé SVG d'une ligne brisée à angles droits, aux coins arrondis. */
function roundedPath(points: readonly Point[], radius: number): string {
  const [first, ...rest] = points
  if (!first) return ''
  let d = `M${first.x},${first.y}`
  for (let i = 0; i < rest.length; i++) {
    const p = rest[i]!
    const next = rest[i + 1]
    if (!next) {
      d += ` L${p.x},${p.y}`
      break
    }
    const prev = i === 0 ? first : rest[i - 1]!
    const r = Math.min(radius, dist(prev, p) / 2, dist(p, next) / 2)
    const a = toward(p, prev, r)
    const b = toward(p, next, r)
    d += ` L${a.x},${a.y} Q${p.x},${p.y} ${b.x},${b.y}`
  }
  return d
}

function dist(a: Point, b: Point): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

/** Point à `r` de `p`, en direction de `q` (segments à angles droits). */
function toward(p: Point, q: Point, r: number): Point {
  return { x: p.x + Math.sign(q.x - p.x) * r, y: p.y + Math.sign(q.y - p.y) * r }
}
