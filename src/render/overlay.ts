import { worldToScreen, type Camera } from './camera'
import type { OverlayState } from './MapRenderer'
import { iconOf } from './icons'
import { cssColor, inkOn, INK, PAPER, playerInk, RANK_COLORS, RIVAL_INK } from './palette'

/** En deçà de ce zoom (pixels par cellule), les gisements encombreraient la carte. */
const DEPOSIT_MIN_ZOOM = 2.5

/** En deçà de ce zoom, seul le campement choisi porte son nom : les noms se chevaucheraient. */
const NAME_MIN_ZOOM = 3

/** Pions et campements, dessinés à l'encre sur un calque 2D au-dessus du terrain. */
export class OverlayPainter {
  private readonly ctx: CanvasRenderingContext2D
  private pixelRatio = 1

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
    // L'encre du joueur (historiquement rouge).
    const red = cssColor(playerInk(state.identity?.color))
    const paper = cssColor(PAPER)
    const rival = cssColor(RIVAL_INK)

    if (camera.zoom >= DEPOSIT_MIN_ZOOM) this.paintDeposits(camera, state, red)

    this.paintHerds(camera, state)
    this.paintWonders(camera, state, red)
    this.paintRelocation(camera, state, red)

    for (const camp of state.camps) {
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
      ctx.fillStyle = paper
      ctx.fill()
      ctx.lineWidth = 1.6
      ctx.strokeStyle = camp.mine ? red : rival
      ctx.stroke()
      if (camp.members !== null) {
        // Les gens de la bande ou du village, sous la tente.
        ctx.font = 'bold 10px Georgia, serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        ctx.lineWidth = 3
        ctx.strokeStyle = paper
        const y = p.y + (camp.village ? (camp.city ? 13 : 10) : 8)
        ctx.strokeText(String(camp.members), p.x, y)
        ctx.fillStyle = red
        ctx.fillText(String(camp.members), p.x, y)
      }
      if (camp.mine) {
        const top = p.y - (camp.city ? 16 : camp.village ? 11 : 9)
        if (state.identity) this.paintEmblem(state.identity.emblem, p.x, top - 8, red, paper)
        if (camp.name && (camera.zoom >= NAME_MIN_ZOOM || camp.id === state.selectedCamp)) {
          ctx.font = 'italic 12px Georgia, serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'top'
          ctx.lineWidth = 3
          ctx.strokeStyle = paper
          const y = p.y + (camp.city ? 25 : camp.village ? 22 : 20)
          ctx.strokeText(camp.name, p.x, y)
          ctx.fillStyle = cssColor(INK)
          ctx.fillText(camp.name, p.x, y)
        }
      }
      if (camp.band?.target && camp.id === state.selectedCamp)
        this.paintRoute(camera, p, camp.band.target, camp.band.path)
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

  /** Troupeaux : quelques traces de bêtes à l'encre brune, et leur nombre. */
  private paintHerds(camera: Camera, state: OverlayState): void {
    const { ctx } = this
    ctx.font = 'bold 11px Georgia, serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    const brown = cssColor(INK, 0.85)
    for (const herd of state.herds) {
      const p = worldToScreen(camera, herd.x, herd.y)
      if (p.x < -20 || p.y < -20 || p.x > camera.viewWidth + 20 || p.y > camera.viewHeight + 20)
        continue
      const shown = Math.min(herd.size, 4)
      for (let i = 0; i < shown; i++) {
        const ox = ((i % 2) - 0.5) * 7
        const oy = (Math.floor(i / 2) - 0.5) * 6
        ctx.beginPath()
        ctx.ellipse(p.x + ox, p.y + oy, 3.2, 2, 0, 0, Math.PI * 2)
        ctx.fillStyle = brown
        ctx.fill()
      }
      ctx.fillStyle = brown
      ctx.fillText(String(herd.size), p.x + 9, p.y)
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
   * Gisements : pastille ronde pour la nourriture, losange pour un matériau, teinte de la
   * rareté, pictogramme de la ressource à l'encre lisible sur cette teinte ; cerclée de rouge quand la tribu l'exploite.
   */
  private paintDeposits(camera: Camera, state: OverlayState, red: string): void {
    const { ctx } = this
    const r = Math.min(9, Math.max(6, camera.zoom * 1.1))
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
      ctx.fillStyle = cssColor(RANK_COLORS[d.rank])
      ctx.fill()
      ctx.lineWidth = d.held ? 2.5 : 1
      ctx.strokeStyle = d.held ? red : cssColor(INK, 0.8)
      ctx.stroke()
      ctx.fillStyle = cssColor(inkOn(RANK_COLORS[d.rank]))
      iconOf(d.kind)(ctx, p.x, p.y, r * 0.78)
    }
  }

  /** Merveilles : une étoile à cinq branches, cerclée de rouge quand on la tient, et son nom. */
  private paintWonders(camera: Camera, state: OverlayState, red: string): void {
    const { ctx } = this
    const r = 8
    ctx.font = 'italic 12px Georgia, serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    for (const w of state.wonders) {
      const p = worldToScreen(camera, w.x, w.y)
      if (p.x < -120 || p.y < -r || p.x > camera.viewWidth + r || p.y > camera.viewHeight + r)
        continue
      ctx.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        const d = i % 2 ? r * 0.45 : r
        const x = p.x + Math.cos(a) * d
        const y = p.y + Math.sin(a) * d
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
      ctx.fillStyle = cssColor(RANK_COLORS.S, 0.95)
      ctx.fill()
      ctx.lineWidth = w.held ? 2 : 1
      ctx.strokeStyle = w.held ? red : cssColor(INK, 0.85)
      ctx.stroke()
      if (camera.zoom >= DEPOSIT_MIN_ZOOM) {
        ctx.fillStyle = cssColor(INK, 0.85)
        ctx.fillText(w.name, p.x + r + 3, p.y)
      }
    }
  }
}
