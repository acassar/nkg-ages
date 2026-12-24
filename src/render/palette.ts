import { BIOME_IDS, type RankLetter } from '@/views/types'

/** Palette « carte d'explorateur » : encres et lavis d'aquarelle. Couleurs RVB 0..1. */
export type Rgb = readonly [number, number, number]

export const hex = (value: string): Rgb => {
  const n = parseInt(value.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

export const BIOME_COLORS: Readonly<Record<number, Rgb>> = {
  [BIOME_IDS.DeepOcean]: hex('#7d9ea0'),
  [BIOME_IDS.Ocean]: hex('#a9c3bb'),
  [BIOME_IDS.Plain]: hex('#cfc98f'),
  [BIOME_IDS.Forest]: hex('#93a86c'),
  [BIOME_IDS.Jungle]: hex('#6f9460'),
  [BIOME_IDS.Hills]: hex('#bfa874'),
  [BIOME_IDS.Mountain]: hex('#a39482'),
  [BIOME_IDS.Desert]: hex('#e2cd94'),
  [BIOME_IDS.Tundra]: hex('#c4c2a8'),
  [BIOME_IDS.Ice]: hex('#efede4'),
}

export const PAPER = hex('#eee2c4')
export const INK = hex('#3a2c1e')
export const PLAYER_INK = hex('#8c2f1c')
/** Encre des peuples voisins : un bleu d'ardoise, bien distinct du rouge du joueur. */
export const RIVAL_INK = hex('#2f4a6b')
/** L'encre des malades : un violet sombre, qui ressort sur les terres vertes. */
export const SICK_INK = hex('#5a2d66')

/**
 * Couleurs des rangs de rareté, sur l'échelle que les joueurs connaissent déjà :
 * gris, vert, bleu, violet, orange, or. Assez saturées pour se distinguer d'un coup d'œil.
 */
export const RANK_COLORS: Readonly<Record<RankLetter, Rgb>> = {
  E: hex('#8c8a82'),
  D: hex('#4e8a3a'),
  C: hex('#2f6fae'),
  B: hex('#7a45b0'),
  A: hex('#d06a1c'),
  S: hex('#e3b31b'),
}

/** Une couleur par ressource : avec le pictogramme, elle dit ce que c'est. */
export const RESOURCE_COLORS: Readonly<Record<string, Rgb>> = {
  baies: hex('#9c2f52'),
  poisson: hex('#2b6b93'),
  silex: hex('#55524d'),
  cuivre: hex('#b4571f'),
  etain: hex('#b9c6cc'),
}

/** Couleur d'une ressource inconnue : on ne la perd jamais de vue. */
export const FALLBACK_RESOURCE_COLOR = hex('#6b5a43')

const BRONZE = hex('#b4713c')
const SILVER = hex('#dfe3e6')
const GOLD = hex('#f2c230')
const VIOLET = hex('#a45ee5')

/**
 * La rareté en étoiles au-dessus d'un gisement : leur métal puis leur nombre montent avec le
 * rang, de l'étoile de bronze (E) aux trois étoiles violettes qui brillent (S).
 */
export const RARITY_STARS: Readonly<
  Record<RankLetter, { count: number; color: Rgb; glow?: boolean }>
> = {
  E: { count: 1, color: BRONZE },
  D: { count: 2, color: BRONZE },
  C: { count: 2, color: SILVER },
  B: { count: 3, color: SILVER },
  A: { count: 3, color: GOLD },
  S: { count: 3, color: VIOLET, glow: true },
}

/** Luminance relative (WCAG) d'une couleur. */
export function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** Encre lisible sur un fond : le papier sur un fond sombre, l'encre sur un fond clair. */
export function inkOn(background: Rgb): Rgb {
  const contrast = (a: Rgb) => {
    const [hi, lo] = [luminance(a), luminance(background)].sort((x, y) => y - x)
    return (hi! + 0.05) / (lo! + 0.05)
  }
  return contrast(PAPER) >= contrast(INK) ? PAPER : INK
}

export function cssColor(rgb: Rgb, alpha = 1): string {
  const [r, g, b] = rgb.map((c) => Math.round(c * 255))
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/** Palette à plat pour le shader (10 biomes × 3 composantes). */
export function paletteArray(): Float32Array {
  const out = new Float32Array(10 * 3)
  for (let i = 0; i < 10; i++) out.set(BIOME_COLORS[i] ?? PAPER, i * 3)
  return out
}

/** L'encre du peuple du joueur, choisie à l'écran de départ (« #rrggbb »). */
export function playerInk(color: string | undefined): Rgb {
  return color ? hex(color) : PLAYER_INK
}
