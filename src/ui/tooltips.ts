import { worldToScreen, type Camera } from '@/render/camera'
import { clusterCamps, type CampCluster } from '@/render/clusters'
import {
  BIOME_IDS,
  type CampView,
  type GameView,
  type HerdView,
  type MissionView,
  type RaidView,
} from '@/views/types'
import type { WorldSnapshot } from '@/client'
import { depositAt, describeDeposit, describeWonder } from './deposits'
import { describeYield } from './yields'

const signed = new Intl.NumberFormat('fr-FR', {
  signDisplay: 'exceptZero',
  maximumFractionDigits: 1,
})

const BIOME_NAMES: Readonly<Record<number, string>> = {
  [BIOME_IDS.DeepOcean]: 'Haute mer',
  [BIOME_IDS.Ocean]: 'Mer',
  [BIOME_IDS.Plain]: 'Plaine',
  [BIOME_IDS.Forest]: 'Forêt',
  [BIOME_IDS.Jungle]: 'Jungle',
  [BIOME_IDS.Hills]: 'Collines',
  [BIOME_IDS.Mountain]: 'Montagne',
  [BIOME_IDS.Desert]: 'Désert',
  [BIOME_IDS.Tundra]: 'Toundra',
  [BIOME_IDS.Ice]: 'Glace',
}

/** « Bande du Renard · 14 personnes » puis sa réserve, ou le peuple qui tient ce camp. */
export function describeCamp(camp: CampView, view: GameView): string {
  const kind = camp.city ? 'Cité' : camp.village ? 'Village' : 'Camp'
  if (!camp.mine) {
    const people = view.peoples.find((p) => p.name === camp.people)
    const mood = people ? `\n${people.mood} (${signed.format(people.relation)})` : ''
    const members = camp.members === null ? '' : ` · ${camp.members} personnes`
    return `${kind} du peuple ${camp.people ?? 'inconnu'}${members}${mood}`
  }
  const lines = [`${camp.name ?? kind} · ${camp.members ?? 0} personnes`]
  if (camp.larder) {
    const { food, capacity, balance, starving } = camp.larder
    lines.push(
      `${food} / ${capacity} vivres · ${signed.format(balance)}/mois${starving ? ' · famine' : ''}`,
    )
  }
  if (camp.idle) lines.push(camp.idle)
  return lines.join('\n')
}

/** « Cerfs · 8 bêtes » puis ce que la chasse rapporte et risque. */
export function describeHerd(herd: HerdView): string {
  const head = `${herd.name} · ${herd.size} bête${herd.size > 1 ? 's' : ''}`
  if (herd.tame) return `${head}\ngardé par un de vos villages`
  const risk = `${herd.meat} rations par bête · risque ${herd.danger}`
  return `${head}\n${risk}\n${herd.hunted ? 'chassé par les campements qui le voient' : 'trop dangereux pour la chasse ordinaire'}`
}

export function describeRaid(raid: RaidView): string {
  return `Pillards du ${raid.people} · ${raid.size} guerriers\nassaut dans ${raid.months} mois`
}

export function describeMission(party: MissionView): string {
  return `Groupe de ${party.size}\n${party.label}`
}

/** Ce que le joueur connaît d'une grille de la carte, tenu à jour depuis les vues. */
export interface Grids {
  fog: Uint8Array | null
  abundance: Uint8Array | null
  territory: Uint8Array | null
}

/** La cellule sous un point de l'écran, ou null hors du monde. */
export function cellAt(world: WorldSnapshot, camera: Camera, sx: number, sy: number) {
  const x = Math.floor(camera.cx + (sx - camera.viewWidth / 2) / camera.zoom)
  const y = Math.floor(camera.cy + (sy - camera.viewHeight / 2) / camera.zoom)
  if (x < 0 || y < 0 || x >= world.width || y >= world.height) return null
  return y * world.width + x
}

/**
 * Le terrain d'une cellule connue : son biome, à qui elle est, et ce qu'elle offre.
 * `reveal` : la carte entière est montrée (mesures).
 */
export function describeLand(
  view: GameView,
  world: WorldSnapshot,
  grids: Grids,
  i: number,
  reveal = false,
): string | null {
  if (!reveal && !grids.fog?.[i]) return null
  const biome = world.biome[i]!
  const head = [BIOME_NAMES[biome] ?? 'Terre']
  if (world.river[i]) head.push('fleuve')
  const owner = grids.territory?.[i] ?? 0
  if (owner === 1) head.push('vos terres')
  else if (owner > 1) {
    const people = view.peoples.find((p) => p.id === owner)
    head.push(people ? `terres du ${people.name}` : 'terres d’un autre peuple')
  }
  const offer = describeYield(world, i, grids.abundance?.[i] ?? 255)
  return [head.join(' · '), ...(offer ? offer.split(' · ') : [])].join('\n')
}

/** Plusieurs villages sous un même pion : leur nombre, leurs gens, et comment les voir. */
function describeCluster({ camp, count, members, sick }: CampCluster): string {
  const who = camp.mine ? 'villages et cités' : `villages · ${camp.people}`
  return [
    `${count} ${who}`,
    ...(members === null ? [] : [`${members} habitants`]),
    ...(sick ? ['épidémie dans l’un d’eux'] : []),
    'clic pour approcher',
  ].join('\n')
}

/** Distance en pixels sous laquelle le pointeur désigne un camp ou des pillards. */
const CAMP_RADIUS = 12
const CITY_RADIUS = 16

function near(camera: Camera, p: { x: number; y: number }, x: number, y: number, radius: number) {
  const s = worldToScreen(camera, p.x, p.y)
  return Math.hypot(s.x - x, s.y - y) < radius
}

/**
 * Ce que désigne le pointeur, du plus précis au plus large : des pillards, un camp, une
 * merveille, un gisement, un troupeau, une fumée ou un camp abandonné. Null : rien que du terrain.
 */
export function describeThingAt(
  view: GameView,
  camera: Camera,
  x: number,
  y: number,
): string | null {
  const raid = view.raids.find((r) => near(camera, r, x, y, CAMP_RADIUS))
  if (raid) return describeRaid(raid)
  const party = view.missions.find((m) => near(camera, m, x, y, CAMP_RADIUS))
  if (party) return describeMission(party)
  const cluster = clusterCamps(view.camps, camera).find(({ camp }) =>
    near(camera, camp, x, y, camp.city ? CITY_RADIUS : CAMP_RADIUS),
  )
  if (cluster)
    return cluster.count > 1 ? describeCluster(cluster) : describeCamp(cluster.camp, view)
  const wonder = depositAt(view.wonders, camera, x, y)
  if (wonder) return describeWonder(wonder)
  const deposit = depositAt(view.deposits, camera, x, y)
  if (deposit) return describeDeposit(deposit)
  const herd = depositAt(view.herds, camera, x, y)
  if (herd) return describeHerd(herd)
  const sign = view.signs.find((v) => near(camera, v, x, y, CAMP_RADIUS))
  if (!sign) return null
  return sign.kind === 'fumee'
    ? 'Une fumée monte au loin\nquelqu’un vit par là'
    : 'Camp abandonné\ndes gens sont passés ici'
}
