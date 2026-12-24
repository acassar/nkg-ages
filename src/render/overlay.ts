import { worldToScreen, type Camera } from './camera'
import { clusterCamps } from './clusters'
import type { OverlayState } from './MapRenderer'
import { iconOf } from './icons'
import { placeLabels, type Box, type LabelRequest } from './labels'
import {
  cssColor,
  FALLBACK_RESOURCE_COLOR,
  inkOn,
  INK,
  PAPER,
  playerInk,
  RANK_COLORS,
  RARITY_STARS,
  RESOURCE_COLORS,
  RIVAL_INK,
  SICK_INK,
} from './palette'
import type { RankLetter } from '@/views/types'

/** En deçà de ce zoom (pixels par cellule), les gisements encombreraient la carte. */
const DEPOSIT_MIN_ZOOM = 2.5

/** En deçà de ce zoom, seul le campement choisi porte son nom : les noms se chevaucheraient. */
const NAME_MIN_ZOOM = 3

const NAME_FONT = 'italic 12px Georgia, serif'

/** Priorités des écritures quand la place manque : la plus haute s'écrit. */
const PRIORITY = { city: 6, village: 5, wonder: 4, count: 3, band: 2, herd: 1, sign: 0 }

interface Label extends LabelRequest {
  text: string
  font: string
  color: string
}

/** Pions et campements, dessinés à l'encre sur un calque 2D au-dessus du terrain. */
export class OverlayPainter {
  private readonly ctx: CanvasRenderingContext2D
  private pixelRatio = 1
  /** Écritures et pions de l'image en cours : placés ensemble, à la fin. */
  private labels: Label[] = []
  private obstacles: Box[] = []

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D indisponible')
    this.ctx = ctx
  }

  resize(cssWidth: number, cssHeight: number, pixelRatio: number): void {
    this.pixelRatio = pixelRatio
    this.canvas.width = Math.max(1, Math.round(cssWidth * pixelRatio))
    this.canvas.height = Math.max(1, Math.round(cssHeight * pixelRatio))
  }

  paint(camera: Camera, state: OverlayState): void {
    const { ctx } = this
    ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0)
    ctx.clearRect(0, 0, camera.viewWidth, camera.viewHeight)
    this.labels = []
    this.obstacles = []
    // L'encre du joueur (historiquement rouge).
    const red = cssColor(playerInk(state.identity?.color))
    const paper = cssColor(PAPER)
    const rival = cssColor(RIVAL_INK)

    if (camera.zoom >= DEPOSIT_MIN_ZOOM) this.paintDeposits(camera, state, red)

    this.paintHerds(camera, state)
    this.paintSigns(camera, state)
    this.paintWonders(camera, state, red)
    this.paintRelocation(camera, state, red)

    // Pendant qu'on choisit un nouveau site, chaque village se montre.
    const clusters = state.relocating
      ? clusterCamps(state.camps, { ...camera, zoom: Infinity }, state.selectedCamp)
      : clusterCamps(state.camps, camera, state.selectedCamp)
    for (const cluster of clusters) {
      const camp = cluster.camp
      const p = worldToScreen(camera, camp.x, camp.y)
      if (camp.id === state.selectedCamp) {
        // Campement choisi : un cercle pointillé à l'encre rouge autour de lui.
        ctx.beginPath()
        ctx.arc(p.x, p.y, camp.city ? 20 : camp.village ? 16 : 14, 0, Math.PI * 2)
        ctx.setLineDash([4, 3])
        ctx.lineWidth = 2
        ctx.strokeStyle = red
        ctx.stroke()
        ctx.setLineDash([])
      }
      ctx.beginPath()
      if (camp.village) {
        // Village : une maison (toit sur un carré), plus grande qu'une tente ; cité : plus encore.
        const s = camp.city ? 14 : 10
        ctx.moveTo(p.x, p.y - s * 1.1)
        ctx.lineTo(p.x + s, p.y - s * 0.2)
        ctx.lineTo(p.x + s * 0.75, p.y - s * 0.2)
        ctx.lineTo(p.x + s * 0.75, p.y + s * 0.8)
        ctx.lineTo(p.x - s * 0.75, p.y + s * 0.8)
        ctx.lineTo(p.x - s * 0.75, p.y - s * 0.2)
        ctx.lineTo(p.x - s, p.y - s * 0.2)
      } else {
        const s = 9
        ctx.moveTo(p.x, p.y - s)
        ctx.lineTo(p.x + s, p.y + s * 0.7)
        ctx.lineTo(p.x - s, p.y + s * 0.7)
      }
      ctx.closePath()
      this.obstacles.push(
        camp.city
          ? { x: p.x - 14, y: p.y - 15, w: 28, h: 26 }
          : camp.village
            ? { x: p.x - 10, y: p.y - 11, w: 20, h: 19 }
            : { x: p.x - 9, y: p.y - 9, w: 18, h: 15 },
      )
      ctx.fillStyle = paper
      ctx.fill()
      ctx.lineWidth = 1.6
      ctx.strokeStyle = camp.mine ? red : rival
      ctx.stroke()
      const chosen = camp.id === state.selectedCamp
      if (cluster.members !== null) {
        // Les gens de la bande ou du village, sous la tente.
        const y = p.y + (camp.village ? (camp.city ? 13 : 10) : 8)
        this.label(String(cluster.members), 'bold 10px Georgia, serif', red, {
          priority: PRIORITY.count,
          force: chosen,
          at: [{ x: p.x, y }],
          height: 10,
        })
      }
      if (camp.mine) {
        const top = p.y - (camp.city ? 16 : camp.village ? 11 : 9)
        if (state.identity) {
          this.paintEmblem(state.identity.emblem, p.x, top - 8, red, paper)
          this.obstacles.push({ x: p.x - 7, y: top - 15, w: 14, h: 14 })
        }
        if (camp.name && (camera.zoom >= NAME_MIN_ZOOM || chosen)) {
          const below = p.y + (camp.city ? 25 : camp.village ? 22 : 20)
          const half = this.textWidth(camp.name, NAME_FONT) / 2
          const side = (camp.city ? 14 : 10) + 4 + half
          this.label(camp.name, NAME_FONT, cssColor(INK), {
            priority: camp.city ? PRIORITY.city : camp.village ? PRIORITY.village : PRIORITY.band,
            force: chosen,
            // Sous le pion, sinon au-dessus de l'emblème, à droite ou à gauche.
            at: [
              { x: p.x, y: below },
              { x: p.x, y: top - 30 },
              { x: p.x + side, y: p.y - 6 },
              { x: p.x - side, y: p.y - 6 },
            ],
            height: 13,
          })
        }
      }
      if (cluster.count > 1) this.paintCount(p.x + 13, p.y + 2, cluster.count, red, paper)
      // Un village atteint par une épidémie : un halo violet en pointillé et une croix.
      if (cluster.sick) {
        ctx.beginPath()
        ctx.arc(p.x, p.y, camp.city ? 19 : 15, 0, Math.PI * 2)
        ctx.setLineDash([2, 3])
        ctx.lineWidth = 3.4
        ctx.strokeStyle = cssColor(SICK_INK)
        ctx.stroke()
        ctx.setLineDash([])
        const x = p.x - 12
        const y = p.y - 12
        ctx.beginPath()
        ctx.arc(x, y, 6.5, 0, Math.PI * 2)
        ctx.fillStyle = cssColor(SICK_INK)
        ctx.fill()
        ctx.beginPath()
        ctx.moveTo(x - 3.5, y)
        ctx.lineTo(x + 3.5, y)
        ctx.moveTo(x, y - 3.5)
        ctx.lineTo(x, y + 3.5)
        ctx.lineWidth = 2
        ctx.strokeStyle = paper
        ctx.stroke()
      }
      // Un campement qui attend un ordre porte un point d'exclamation.
      if (cluster.idle) {
        const x = p.x + 11
        const y = p.y - 12
        ctx.beginPath()
        ctx.arc(x, y, 6.5, 0, Math.PI * 2)
        ctx.fillStyle = red
        ctx.fill()
        ctx.font = 'bold 10px Georgia, serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = paper
        ctx.fillText('!', x, y + 0.5)
      }
      if (camp.band?.target && camp.id === state.selectedCamp)
        this.paintRoute(camera, p, camp.band.target, camp.band.path)
    }

    this.paintLabels(paper)
    this.paintMissions(camera, state)
    this.paintRaids(camera, state, red)
  }

  /** « ×5 » dans une pastille : les villages réunis sous ce pion. */
  private paintCount(x: number, y: number, count: number, ink: string, paper: string): void {
    const { ctx } = this
    const text = `×${count}`
    ctx.font = 'bold 10px Georgia, serif'
    const w = this.textWidth(text, ctx.font) + 8
    ctx.beginPath()
    ctx.rect(x - 2, y - 7, w, 14)
    ctx.fillStyle = ink
    ctx.fill()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = paper
    ctx.fillText(text, x - 2 + w / 2, y + 0.5)
    this.obstacles.push({ x: x - 2, y: y - 7, w, h: 14 })
  }

  private textWidth(text: string, font: string): number {
    this.ctx.font = font
    // Hors navigateur (tests), pas de mesure : une estimation suffit.
    return this.ctx.measureText?.(text)?.width ?? text.length * 6
  }

  /** Demande une écriture ; `at` donne le milieu haut de chaque emplacement possible. */
  private label(
    text: string,
    font: string,
    color: string,
    spot: {
      priority: number
      force?: boolean
      at: readonly { x: number; y: number }[]
      height: number
    },
  ): void {
    const w = this.textWidth(text, font)
    this.labels.push({
      text,
      font,
      color,
      priority: spot.priority,
      force: spot.force,
      candidates: spot.at.map((a) => ({ x: a.x - w / 2, y: a.y, w, h: spot.height })),
    })
  }

  private paintLabels(paper: string): void {
    const { ctx } = this
    const placed = placeLabels(this.labels, this.obstacles)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.lineWidth = 3
    ctx.strokeStyle = paper
    this.labels.forEach((label, i) => {
      const box = placed[i]
      if (!box) return
      ctx.font = label.font
      ctx.fillStyle = label.color
      ctx.strokeText(label.text, box.x + box.w / 2, box.y)
      ctx.fillText(label.text, box.x + box.w / 2, box.y)
    })
  }

  /**
   * Pillards : un fanion rouge sombre hérissé de lances, leur nombre, et un trait en tirets
   * jusqu'au campement qu'ils visent. Dessinés par-dessus tout, même dans le brouillard.
   */
  private paintRaids(camera: Camera, state: OverlayState, red: string): void {
    const { ctx } = this
    const ink = cssColor(INK)
    const paper = cssColor(PAPER)
    for (const raid of state.raids ?? []) {
      const p = worldToScreen(camera, raid.x, raid.y)
      const t = worldToScreen(camera, raid.target.x, raid.target.y)
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(t.x, t.y)
      ctx.setLineDash([9, 6])
      ctx.lineWidth = 2.4
      ctx.strokeStyle = red
      ctx.stroke()
      ctx.setLineDash([])
      // Trois lances croisées derrière le disque.
      ctx.lineWidth = 2
      ctx.strokeStyle = ink
      for (const lean of [-0.6, 0, 0.6]) {
        const dx = Math.sin(lean) * 21
        const dy = Math.cos(lean) * 21
        ctx.beginPath()
        ctx.moveTo(p.x - dx * 0.5, p.y + dy * 0.5)
        ctx.lineTo(p.x + dx, p.y - dy)
        ctx.stroke()
      }
      ctx.beginPath()
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2)
      ctx.fillStyle = red
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = paper
      ctx.stroke()
      ctx.font = 'bold 12px Georgia, serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = paper
      ctx.fillText(String(raid.size), p.x, p.y + 0.5)
    }
  }

  /**
   * Groupes en mission : une pastille de papier cerclée d'encre, leur nombre, et un trait en
   * pointillés vers leur but (ou vers leur campement au retour).
   */
  private paintMissions(camera: Camera, state: OverlayState): void {
    const { ctx } = this
    const ink = cssColor(INK)
    const paper = cssColor(PAPER)
    for (const party of state.missions ?? []) {
      const p = worldToScreen(camera, party.x, party.y)
      const t = worldToScreen(camera, party.target.x, party.target.y)
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(t.x, t.y)
      ctx.setLineDash([2, 5])
      ctx.lineWidth = 1.8
      ctx.strokeStyle = ink
      ctx.stroke()
      ctx.setLineDash([])
      // Le but, tant qu'ils n'y sont pas : une petite croix.
      if (!party.returning) {
        ctx.beginPath()
        ctx.moveTo(t.x - 4, t.y - 4)
        ctx.lineTo(t.x + 4, t.y + 4)
        ctx.moveTo(t.x + 4, t.y - 4)
        ctx.lineTo(t.x - 4, t.y + 4)
        ctx.stroke()
      }
      ctx.beginPath()
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2)
      ctx.fillStyle = paper
      ctx.fill()
      ctx.lineWidth = 1.8
      ctx.strokeStyle = ink
      ctx.stroke()
      ctx.font = 'bold 10px Georgia, serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = ink
      ctx.fillText(String(party.size), p.x, p.y + 0.5)
    }
  }

  /** L'emblème du peuple dans une pastille de papier, au-dessus de ses campements. */
  private paintEmblem(path: string, x: number, y: number, ink: string, paper: string): void {
    const { ctx } = this
    ctx.beginPath()
    ctx.arc(x, y, 7.5, 0, Math.PI * 2)
    ctx.fillStyle = paper
    ctx.fill()
    ctx.lineWidth = 1.2
    ctx.strokeStyle = ink
    ctx.stroke()
    // Hors navigateur (tests), pas de tracé SVG : la pastille suffit.
    if (typeof Path2D === 'undefined') return
    ctx.save()
    ctx.translate(x - 5.5, y - 5.5)
    ctx.scale(11 / 24, 11 / 24)
    ctx.fillStyle = ink
    ctx.fill(new Path2D(path))
    ctx.restore()
  }

  /**
   * Village qui attend son nouveau site : un grand cercle pointillé rouge pour sa portée, et
   * une tache brune autour de chaque village trop proche pour s'y installer.
   */
  private paintRelocation(camera: Camera, state: OverlayState, red: string): void {
    const camp = state.camps.find((c) => c.id === state.relocating)
    const relocation = camp?.relocation
    if (!camp || !relocation) return
    const { ctx } = this
    const scale = (cells: number) => cells * camera.zoom
    ctx.fillStyle = cssColor(INK, 0.16)
    ctx.strokeStyle = cssColor(INK, 0.6)
    ctx.lineWidth = 1.2
    ctx.setLineDash([2, 3])
    for (const b of relocation.blockers) {
      const p = worldToScreen(camera, b.x, b.y)
      ctx.beginPath()
      ctx.arc(p.x, p.y, scale(relocation.spacing), 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
    const p = worldToScreen(camera, camp.x, camp.y)
    ctx.beginPath()
    ctx.arc(p.x, p.y, scale(relocation.reach), 0, Math.PI * 2)
    ctx.setLineDash([6, 5])
    ctx.lineWidth = 1.6
    ctx.strokeStyle = red
    ctx.stroke()
    ctx.setLineDash([])
  }

  /** Trajet restant de la bande choisie : pointillés jusqu'à un petit rond. */
  private paintRoute(
    camera: Camera,
    from: { x: number; y: number },
    target: { x: number; y: number },
    path: readonly { x: number; y: number }[],
  ): void {
    const { ctx } = this
    const t = worldToScreen(camera, target.x, target.y)
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = cssColor(INK, 0.7)
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    for (const point of path) {
      const q = worldToScreen(camera, point.x, point.y)
      ctx.lineTo(q.x, q.y)
    }
    ctx.lineTo(t.x, t.y)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.arc(t.x, t.y, 3, 0, Math.PI * 2)
    ctx.stroke()
  }

  /** Fumées (des volutes, visibles même sur le blanc de la carte) et camps abandonnés. */
  private paintSigns(camera: Camera, state: OverlayState): void {
    const { ctx } = this
    for (const sign of state.signs) {
      const p = worldToScreen(camera, sign.x, sign.y)
      if (p.x < -90 || p.y < -30 || p.x > camera.viewWidth + 30 || p.y > camera.viewHeight + 30)
        continue
      ctx.strokeStyle = cssColor(INK, 0.8)
      ctx.lineWidth = 1.6
      if (sign.kind === 'fumee') {
        for (const dx of [-4, 4]) {
          ctx.beginPath()
          ctx.moveTo(p.x + dx, p.y + 6)
          ctx.bezierCurveTo(p.x + dx - 6, p.y - 2, p.x + dx + 7, p.y - 7, p.x + dx, p.y - 16)
          ctx.stroke()
        }
      } else {
        // Un foyer froid : un cercle de pierres en pointillé, barré.
        ctx.beginPath()
        ctx.setLineDash([2, 3])
        ctx.arc(p.x, p.y, 7, 0, Math.PI * 2)
        ctx.stroke()
        ctx.setLineDash([])
        ctx.beginPath()
        ctx.moveTo(p.x - 3, p.y - 3)
        ctx.lineTo(p.x + 3, p.y + 3)
        ctx.moveTo(p.x + 3, p.y - 3)
        ctx.lineTo(p.x - 3, p.y + 3)
        ctx.stroke()
      }
      if (camera.zoom >= DEPOSIT_MIN_ZOOM) {
        const text = sign.kind === 'fumee' ? 'fumées' : 'camp abandonné'
        const x = p.x + 12 + this.textWidth(text, NAME_FONT) / 2
        this.label(text, NAME_FONT, cssColor(INK, 0.85), {
          priority: PRIORITY.sign,
          at: [{ x, y: p.y - 6 }],
          height: 13,
        })
      }
    }
  }

  /** Troupeaux : quelques traces de bêtes à l'encre brune, et leur nombre. */
  private paintHerds(camera: Camera, state: OverlayState): void {
    const { ctx } = this
    const brown = cssColor(INK, 0.85)
    for (const herd of state.herds) {
      const p = worldToScreen(camera, herd.x, herd.y)
      if (p.x < -20 || p.y < -20 || p.x > camera.viewWidth + 20 || p.y > camera.viewHeight + 20)
        continue
      const shown = Math.min(herd.size, 4)
      // Les mammouths se repèrent de loin : des bêtes bien plus grosses, et leur nom.
      const big = herd.kind === 'mammouth' ? 1.6 : 1
      for (let i = 0; i < shown; i++) {
        const ox = ((i % 2) - 0.5) * 7 * big
        const oy = (Math.floor(i / 2) - 0.5) * 6 * big
        ctx.beginPath()
        ctx.ellipse(p.x + ox, p.y + oy, 3.2 * big, 2 * big, 0, 0, Math.PI * 2)
        ctx.fillStyle = brown
        ctx.fill()
      }
      if (big > 1) {
        const text = `${herd.size} mammouths`
        const font = 'bold 11px Georgia, serif'
        const x = p.x + 9 * big + this.textWidth(text, font) / 2
        this.label(text, font, brown, {
          priority: PRIORITY.herd,
          at: [{ x, y: p.y - 5 }],
          height: 11,
        })
      } else {
        ctx.font = 'bold 11px Georgia, serif'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = brown
        ctx.fillText(String(herd.size), p.x + 9, p.y)
      }
      // Troupeau gardé par un village : un enclos de pieux en pointillé autour des bêtes.
      if (herd.tame) {
        ctx.beginPath()
        ctx.setLineDash([2, 3])
        ctx.lineWidth = 1.4
        ctx.strokeStyle = brown
        ctx.arc(p.x, p.y, 11, 0, Math.PI * 2)
        ctx.stroke()
        ctx.setLineDash([])
      }
    }
  }

  /**
   * Gisements : pastille ronde pour la nourriture, losange pour un matériau, à la couleur de
   * la ressource, avec son pictogramme ; la rareté en étoiles au-dessus ; cerclée de rouge
   * quand la tribu l'exploite.
   */
  private paintDeposits(camera: Camera, state: OverlayState, red: string): void {
    const { ctx } = this
    const r = Math.min(12, Math.max(8, camera.zoom * 1.5))
    for (const d of state.deposits) {
      const p = worldToScreen(camera, d.x, d.y)
      if (p.x < -r || p.y < -r || p.x > camera.viewWidth + r || p.y > camera.viewHeight + r)
        continue
      ctx.beginPath()
      if (d.category === 'food') ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
      else {
        ctx.moveTo(p.x, p.y - r * 1.25)
        ctx.lineTo(p.x + r * 1.25, p.y)
        ctx.lineTo(p.x, p.y + r * 1.25)
        ctx.lineTo(p.x - r * 1.25, p.y)
        ctx.closePath()
      }
      const color = RESOURCE_COLORS[d.kind] ?? FALLBACK_RESOURCE_COLOR
      ctx.fillStyle = cssColor(color)
      ctx.fill()
      ctx.lineWidth = d.held ? 2.5 : 1
      ctx.strokeStyle = d.held ? red : cssColor(INK, 0.8)
      ctx.stroke()
      ctx.fillStyle = cssColor(inkOn(color))
      iconOf(d.kind)(ctx, p.x, p.y, r * 0.8)
      const top = d.category === 'food' ? r : r * 1.25
      this.paintStars(p.x, p.y - top - r * 0.3, r * 0.48, d.rank)
    }
  }

  /** La rareté : une à trois petites étoiles côte à côte, cernées d'encre. */
  private paintStars(x: number, y: number, r: number, rank: RankLetter): void {
    const { ctx } = this
    const { count, color, glow } = RARITY_STARS[rank]
    ctx.fillStyle = cssColor(color)
    ctx.strokeStyle = cssColor(INK, 0.9)
    ctx.lineWidth = 0.9
    if (glow) {
      ctx.shadowColor = cssColor(color)
      ctx.shadowBlur = 8
    }
    for (let k = 0; k < count; k++) {
      this.starPath(x + (k - (count - 1) / 2) * r * 1.9, y, r)
      ctx.fill()
      ctx.stroke()
    }
    ctx.shadowBlur = 0
  }

  private starPath(x: number, y: number, r: number): void {
    const { ctx } = this
    ctx.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const d = i % 2 ? r * 0.45 : r
      const px = x + Math.cos(a) * d
      const py = y + Math.sin(a) * d
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
  }

  /** Merveilles : une étoile à cinq branches, cerclée de rouge quand on la tient, et son nom. */
  private paintWonders(camera: Camera, state: OverlayState, red: string): void {
    const { ctx } = this
    const r = 8
    for (const w of state.wonders) {
      const p = worldToScreen(camera, w.x, w.y)
      if (p.x < -120 || p.y < -r || p.x > camera.viewWidth + r || p.y > camera.viewHeight + r)
        continue
      this.obstacles.push({ x: p.x - r, y: p.y - r, w: 2 * r, h: 2 * r })
      this.starPath(p.x, p.y, r)
      ctx.fillStyle = cssColor(RANK_COLORS.S, 0.95)
      ctx.fill()
      ctx.lineWidth = w.held ? 2 : 1
      ctx.strokeStyle = w.held ? red : cssColor(INK, 0.85)
      ctx.stroke()
      if (camera.zoom >= DEPOSIT_MIN_ZOOM) {
        const side = r + 3 + this.textWidth(w.name, NAME_FONT) / 2
        this.label(w.name, NAME_FONT, cssColor(INK, 0.85), {
          priority: PRIORITY.wonder,
          at: [
            { x: p.x + side, y: p.y - 6 },
            { x: p.x - side, y: p.y - 6 },
            { x: p.x, y: p.y + r + 2 },
          ],
          height: 13,
        })
      }
    }
  }
}
