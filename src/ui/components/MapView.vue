<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  centerOn,
  clusterCamps,
  minZoom,
  pan,
  screenToWorld,
  worldToScreen,
  zoomAt,
  WebGlMapRenderer,
  type Camera,
  type MapRenderer,
} from '@/render'
import { intentOf, isBrowserShortcut, tabCyclesCamps } from '../keyboard'
import { cellAt, describeLand, describeThingAt, type Grids } from '../tooltips'
import { useGameStore } from '../stores/game'
import { BIOME_IDS, type GameView, type GridPatch } from '@/views/types'

const props = defineProps<{ benchmark?: boolean }>()
const game = useGameStore()
const host = ref<HTMLDivElement>()
const terrain = ref<HTMLCanvasElement>()
const overlay = ref<HTMLCanvasElement>()
const failure = ref<string | null>(null)
const benchLabel = ref('')

let renderer: MapRenderer | null = null
let camera: Camera = { cx: 0, cy: 0, zoom: 4, viewWidth: 1, viewHeight: 1 }
let dirty = true
let frame = 0
let lastFrame = 0
const held = new Set<string>()
const cleanups: (() => void)[] = []
const PAN_SPEED = 600 // pixels par seconde
/** Grossissement d'un clic sur un groupe de villages. */
const CLUSTER_ZOOM = 1.8

const worldSize = () => game.world ?? { width: 1, height: 1 }

function resize() {
  const el = host.value
  if (!el || !renderer) return
  const rect = el.getBoundingClientRect()
  camera = { ...camera, viewWidth: rect.width, viewHeight: rect.height }
  renderer.resize(rect.width, rect.height, window.devicePixelRatio || 1)
  dirty = true
}

function loop(now: number) {
  frame = requestAnimationFrame(loop)
  const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0
  lastFrame = now
  let dx = 0
  let dy = 0
  for (const code of held) {
    const intent = intentOf(code)
    if (intent?.kind === 'pan') {
      dx += intent.dx
      dy += intent.dy
    }
  }
  if (dx || dy) {
    hideHover()
    camera = pan(camera, worldSize(), -dx * PAN_SPEED * dt, -dy * PAN_SPEED * dt)
    dirty = true
  }
  if ((dirty || props.benchmark) && renderer && game.view) {
    const t0 = performance.now()
    renderer.render(camera, {
      identity: game.view.identity,
      deposits: game.view.deposits,
      wonders: game.view.wonders,
      herds: game.view.herds,
      signs: game.view.signs,
      camps: game.view.camps,
      raids: game.view.raids,
      selectedCamp: game.selectedCamp,
      relocating: game.relocating,
      missions: game.view.missions,
    })
    benchSample(performance.now() - t0, now)
    dirty = false
  }
}

// Mesure de performance (mode ?bench) : intervalles entre images et coût du rendu.
const bench = { intervals: [] as number[], renderMs: [] as number[], last: 0 }
function benchSample(renderMs: number, now: number) {
  if (!props.benchmark) return
  if (bench.last) bench.intervals.push(now - bench.last)
  bench.last = now
  bench.renderMs.push(renderMs)
  ;(window as unknown as { __nkgBench: typeof bench }).__nkgBench = bench
  const recent = bench.intervals.slice(-60)
  if (recent.length > 0 && bench.intervals.length % 15 === 0) {
    const mean = recent.reduce((a, b) => a + b, 0) / recent.length
    benchLabel.value = `${Math.round(1000 / mean)} images/s · rendu ${renderMs.toFixed(2)} ms`
  }
}

/** Largeur, au plus, de la carte finale. */
const FINAL_MAP_WIDTH = 900

/** La carte entière, telle que la tribu la connaît, en image : pour l'écran de fin. */
function snapshot(): string | null {
  const world = game.world
  const view = game.view
  if (!renderer || !world || !view) return null
  const fit = Math.min(camera.viewWidth / world.width, camera.viewHeight / world.height)
  renderer.render(
    { ...camera, zoom: fit, cx: world.width / 2, cy: world.height / 2 },
    {
      identity: view.identity,
      deposits: [],
      wonders: view.wonders,
      herds: [],
      signs: [],
      camps: view.camps,
    },
  )
  dirty = true
  const [w, h] = [world.width * fit, world.height * fit]
  const out = document.createElement('canvas')
  out.width = Math.round(Math.min(FINAL_MAP_WIDTH, w * (window.devicePixelRatio || 1)))
  out.height = Math.round((out.width * h) / w)
  const ctx = out.getContext('2d')
  if (!ctx) return null
  for (const canvas of [terrain.value!, overlay.value!]) {
    const scale = canvas.width / camera.viewWidth
    ctx.drawImage(
      canvas,
      ((camera.viewWidth - w) / 2) * scale,
      ((camera.viewHeight - h) / 2) * scale,
      w * scale,
      h * scale,
      0,
      0,
      out.width,
      out.height,
    )
  }
  return out.toDataURL('image/jpeg', 0.85)
}

/** La partie vient de finir (victoire pas encore fermée, ou défaite) : on fige la carte. */
function keepFinalMap(view: GameView) {
  if (view.outcome && !view.outcome.closed && !game.finalMap) game.finalMap = snapshot()
}

function onKey(event: KeyboardEvent, down: boolean) {
  if (event.target instanceof HTMLInputElement) return
  const intent = intentOf(event.code)
  if (!intent) return
  // Un relâchement compte toujours : sinon la carte continuerait de glisser.
  if (down && isBrowserShortcut(event)) return
  // Sur la planche des savoirs ou un bouton, Tab garde son rôle : passer à l'élément suivant.
  if (
    intent.kind === 'camp' &&
    !intent.idle &&
    (game.treeOpen || !tabCyclesCamps(event.target, document.body))
  )
    return
  event.preventDefault()
  if (intent.kind === 'pan') {
    if (down) held.add(event.code)
    else held.delete(event.code)
    return
  }
  if (!down || event.repeat) return
  if (intent.kind === 'togglePause') void game.togglePause()
  if (intent.kind === 'skip') void game.skipAhead()
  if (intent.kind === 'speed') void game.setSpeed(intent.speed)
  if (intent.kind === 'tree') game.toggleTree()
  if (intent.kind === 'journal') game.toggleJournal()
  if (intent.kind === 'camp') game.cycleCamp(event.shiftKey ? -1 : 1, intent.idle)
  if (intent.kind === 'cancel') {
    game.startRelocation(null)
    game.aimMission(null)
    game.toggleJournal(false)
    game.toggleWhy(false)
  }
}

// Souris : glisser pour déplacer la carte, molette pour zoomer,
// clic gauche pour choisir un campement, clic droit pour envoyer la bande choisie.
let drag: { x: number; y: number; moved: boolean } | null = null

function local(event: MouseEvent) {
  const rect = host.value!.getBoundingClientRect()
  return { x: event.clientX - rect.left, y: event.clientY - rect.top }
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0) return
  const p = local(event)
  drag = { x: p.x, y: p.y, moved: false }
  host.value?.setPointerCapture(event.pointerId)
}

/** Infobulle de ce que désigne le pointeur, ou du terrain après un instant d'immobilité. */
const hover = ref<{ x: number; y: number; text: string } | null>(null)
/**
 * Le terrain ne se décrit qu'après un instant d'immobilité : il ne suit pas le pointeur.
 * Plus vite quand une bande attend sa destination.
 */
const TERRAIN_DELAY_MS = 350
const IDLE_TERRAIN_DELAY_MS = 800
let terrainTimer: ReturnType<typeof setTimeout> | null = null
/** Où est le pointeur, pour tenir l'infobulle à jour quand la partie avance. */
let pointed: { x: number; y: number } | null = null

function hideHover() {
  if (terrainTimer) clearTimeout(terrainTimer)
  terrainTimer = null
  pointed = null
  hover.value = null
}

function thingAt(p: { x: number; y: number }): string | null {
  return game.view ? describeThingAt(game.view, camera, p.x, p.y) : null
}

function landAt(p: { x: number; y: number }): string | null {
  const world = game.world
  if (!world || !game.view) return null
  const i = cellAt(world, camera, p.x, p.y)
  return i === null ? null : describeLand(game.view, world, grids, i, props.benchmark)
}

function updateHover(p: { x: number; y: number }) {
  hideHover()
  pointed = p
  const text = thingAt(p)
  if (text) hover.value = { ...p, text }
  else
    terrainTimer = setTimeout(
      () => {
        terrainTimer = null
        const terrainText = landAt(p)
        hover.value = terrainText ? { ...p, text: terrainText } : null
      },
      selectedBandId() !== null ? TERRAIN_DELAY_MS : IDLE_TERRAIN_DELAY_MS,
    )
}

/** La partie a avancé sous le pointeur immobile : l'infobulle montrée suit. */
function refreshHover() {
  if (!pointed || !hover.value) return
  const text = thingAt(pointed) ?? landAt(pointed)
  hover.value = text ? { ...pointed, text } : null
}

function onPointerMove(event: PointerEvent) {
  const p = local(event)
  updateCursor(p)
  if (!drag) return updateHover(p)
  hideHover()
  const dx = p.x - drag.x
  const dy = p.y - drag.y
  if (!drag.moved && Math.hypot(dx, dy) < 4) return
  drag.moved = true
  cursor.value = 'grabbing'
  camera = pan(camera, worldSize(), dx, dy)
  drag.x = p.x
  drag.y = p.y
  dirty = true
}

function onPointerUp(event: PointerEvent) {
  if (!drag) return
  const wasDrag = drag.moved
  drag = null
  if (wasDrag || !game.view) return
  const p = local(event)
  // Un clic sur des villages réunis approche la carte jusqu'à les séparer.
  const hit = campAt(p)
  if (hit && hit.count > 1) {
    camera = zoomAt(camera, worldSize(), p.x, p.y, CLUSTER_ZOOM)
    hideHover()
  } else
    // Un clic dans le vide relâche le campement choisi.
    game.selectCamp(hit?.camp.id ?? null)
  updateCursor(p)
  dirty = true
}

/** Campement du joueur sous le pointeur, s'il y en a un. */
function campAt(p: { x: number; y: number }) {
  if (!game.view) return undefined
  // Les mêmes regroupements que le dessin : on ne choisit que ce qu'on voit.
  const shown = game.relocating ? { ...camera, zoom: Infinity } : camera
  return clusterCamps(game.view.camps, shown, game.selectedCamp).find(({ camp }) => {
    if (!camp.mine) return false
    const s = worldToScreen(camera, camp.x, camp.y)
    return Math.hypot(s.x - p.x, s.y - p.y) < (camp.city ? 16 : 12)
  })
}

/**
 * Curseur selon ce qu'un clic ferait : flèche au repos, main sur ce qu'on peut choisir,
 * viseur quand une bande attend une destination, interdit sur l'eau connue.
 */
const cursor = ref<'default' | 'pointer' | 'crosshair' | 'not-allowed' | 'grabbing'>('default')

function updateCursor(p: { x: number; y: number }) {
  if (drag?.moved) cursor.value = 'grabbing'
  else if (campAt(p)) cursor.value = 'pointer'
  else if (game.aiming) cursor.value = 'crosshair'
  else if (selectedBandId() !== null) cursor.value = onWater(p) ? 'not-allowed' : 'crosshair'
  else cursor.value = 'default'
}

/** La bande choisie (elle attend une destination), ou null. */
function selectedBandId(): number | null {
  const camp = game.view?.camps.find((c) => c.id === game.selectedCamp)
  return camp?.band || (camp && camp.id === game.relocating) ? camp.id : null
}

/** Le pointeur est-il sur de l'eau déjà découverte (où l'on ne peut envoyer personne) ? */
function onWater(p: { x: number; y: number }): boolean {
  const world = game.world
  if (!world) return false
  const w = screenToWorld(camera, p.x, p.y)
  const x = Math.floor(w.x)
  const y = Math.floor(w.y)
  if (x < 0 || y < 0 || x >= world.width || y >= world.height) return true
  const i = y * world.width + x
  const water = world.biome[i] === BIOME_IDS.Ocean || world.biome[i] === BIOME_IDS.DeepOcean
  return water && grids.fog !== null && grids.fog[i] !== 0
}

/** Brouillard (0 : inconnu), abondance (255 : intacte) et propriétaires, pour les infobulles. */
const grids: Grids = { fog: null, abundance: null, territory: null }

/** Recopie un morceau de grille dans une grille entière (créée pleine de `fill`). */
function applyPatch(cells: Uint8Array | null, patch: GridPatch, fill: number): Uint8Array {
  const world = game.world!
  if (!cells || cells.length !== world.width * world.height)
    cells = new Uint8Array(world.width * world.height).fill(fill)
  for (let row = 0; row < patch.h; row++)
    cells.set(
      patch.data.subarray(row * patch.w, (row + 1) * patch.w),
      (patch.y + row) * world.width + patch.x,
    )
  return cells
}

function applyGrids(view: GameView) {
  if (!game.world) return
  if (view.fog) grids.fog = applyPatch(grids.fog, view.fog, 0)
  if (view.abundance) grids.abundance = applyPatch(grids.abundance, view.abundance, 255)
  if (view.territory) grids.territory = applyPatch(grids.territory, view.territory, 0)
}

function onContextMenu(event: MouseEvent) {
  event.preventDefault()
  const p = local(event)
  const w = screenToWorld(camera, p.x, p.y)
  void game.moveSelectedTo(w.x, w.y)
}

function onWheel(event: WheelEvent) {
  event.preventDefault()
  const p = local(event)
  camera = zoomAt(camera, worldSize(), p.x, p.y, Math.exp(-event.deltaY * 0.0015))
  dirty = true
}

// Le choix d'un nouveau site se dessine sur la carte (portée, villages trop proches).
watch(
  () => game.relocating,
  () => (dirty = true),
)

watch(
  () => game.mapWash,
  (wash) => {
    renderer?.setFilter(wash)
    dirty = true
  },
)

// Une alerte cliquée centre la carte sur son lieu, sans changer le zoom.
watch(
  () => game.focus,
  (target) => {
    if (!target) return
    hideHover()
    camera = centerOn(camera, worldSize(), target.x, target.y)
    dirty = true
  },
)

onMounted(() => {
  try {
    renderer = new WebGlMapRenderer(terrain.value!, overlay.value!, { revealAll: props.benchmark })
  } catch (e) {
    failure.value = e instanceof Error ? e.message : String(e)
    return
  }
  if (game.world) renderer.setWorld(game.world)
  if (game.view) renderer.applyView(game.view)
  if (game.view) applyGrids(game.view)
  renderer.setFilter(game.mapWash)
  resize()
  const camp = game.view?.camps.find((c) => c.mine)
  camera = props.benchmark
    ? {
        ...camera,
        zoom: minZoom(camera, worldSize()),
        cx: worldSize().width / 2,
        cy: worldSize().height / 2,
      }
    : centerOn({ ...camera, zoom: 6 }, worldSize(), camp?.x ?? 0, camp?.y ?? 0)
  cleanups.push(
    game.onView((view) => {
      renderer?.applyView(view)
      applyGrids(view)
      refreshHover()
      dirty = true
      keepFinalMap(view)
    }),
  )
  const keydown = (e: KeyboardEvent) => onKey(e, true)
  const keyup = (e: KeyboardEvent) => onKey(e, false)
  const blur = () => held.clear()
  window.addEventListener('keydown', keydown)
  window.addEventListener('keyup', keyup)
  window.addEventListener('blur', blur)
  window.addEventListener('resize', resize)
  cleanups.push(() => {
    window.removeEventListener('keydown', keydown)
    window.removeEventListener('keyup', keyup)
    window.removeEventListener('blur', blur)
    window.removeEventListener('resize', resize)
  })
  if (game.view) keepFinalMap(game.view)
  frame = requestAnimationFrame(loop)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  hideHover()
  for (const cleanup of cleanups) cleanup()
  renderer?.dispose()
})
</script>

<template>
  <div
    ref="host"
    class="map"
    data-testid="map"
    :style="{ cursor }"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointerleave="hideHover"
    @contextmenu="onContextMenu"
    @wheel="onWheel"
  >
    <canvas ref="terrain" class="layer" />
    <canvas ref="overlay" class="layer" />
    <p
      v-if="hover"
      class="tooltip parchment"
      data-testid="tooltip"
      :style="{ left: `${hover.x + 14}px`, top: `${hover.y + 14}px` }"
    >
      {{ hover.text }}
    </p>
    <p v-if="benchmark && benchLabel" class="bench parchment" data-testid="bench">
      {{ benchLabel }}
    </p>
    <p v-if="failure" class="failure parchment" role="alert">
      La carte ne peut pas s'afficher : {{ failure }}. Vérifiez que l'accélération matérielle est
      activée dans le navigateur.
    </p>
  </div>
</template>

<style scoped>
.map {
  position: absolute;
  inset: 0;
  overflow: hidden;
  touch-action: none;
}
.layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.bench {
  position: absolute;
  right: 12px;
  bottom: 12px;
  margin: 0;
  padding: 6px 10px;
  font-variant-numeric: tabular-nums;
}
.tooltip {
  position: absolute;
  /* Au-dessus des panneaux posés sur la carte. */
  z-index: 5;
  margin: 0;
  padding: 4px 8px;
  font-size: 13px;
  pointer-events: none;
  white-space: pre-line;
  width: max-content;
  max-width: 320px;
  line-height: 1.35;
}
.failure {
  position: absolute;
  inset: auto 16px 16px;
  padding: 12px 16px;
}
</style>
