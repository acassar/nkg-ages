import type {
  CampView,
  MapFilter,
  DepositView,
  GameView,
  HerdView,
  IdentityView,
  SignView,
  MissionView,
  RaidView,
  WonderView,
  WorldSnapshot,
} from '@/views/types'
import type { Camera } from './camera'

/** Ce que la carte affiche par-dessus le terrain. */
export interface OverlayState {
  /** Encre et emblème du peuple du joueur (absent : le rouge d'origine). */
  identity?: IdentityView
  deposits: readonly DepositView[]
  wonders: readonly WonderView[]
  herds: readonly HerdView[]
  signs: readonly SignView[]
  camps: readonly CampView[]
  /** Troupes de pillards en marche. */
  raids?: readonly RaidView[]
  /** Campement choisi d'un clic, entouré sur la carte (null : aucun). */
  selectedCamp?: number | null
  /** Village qui attend son nouveau site : sa portée et les sites trop proches sont tracés. */
  relocating?: number | null
  /** Groupes en mission. */
  missions?: readonly MissionView[]
}

/**
 * Contrat du rendu de la carte. L'interface ne connaît que lui :
 * l'implémentation WebGL peut être remplacée sans toucher au reste.
 */
export interface MapRenderer {
  setWorld(world: WorldSnapshot): void
  /** Applique les zones modifiées (brouillard, territoire) d'une vue. */
  applyView(view: GameView): void
  /** Lavis de la carte : le terrain seul, ou les moissons. */
  setFilter(filter: MapFilter): void
  resize(cssWidth: number, cssHeight: number, pixelRatio: number): void
  render(camera: Camera, overlay: OverlayState): void
  dispose(): void
}
