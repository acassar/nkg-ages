import { defineStore } from 'pinia'
import { markRaw, ref, shallowRef } from 'vue'
import {
  createSaveSlot,
  createWorkerClient,
  type Command,
  type GameClient,
  type GameView,
  type InventionKind,
  type MapFilter,
  type NewGameOptions,
  type SaveData,
  type SaveSlot,
  type SaveSummary,
  type Speed,
  type WorldSnapshot,
} from '@/client'

let clientFactory: () => GameClient = createWorkerClient
let slotFactory: () => SaveSlot = () => createSaveSlot()

/** Pour les tests : remplace le client du navigateur (Worker) par un autre. */
export function useClientFactory(factory: () => GameClient): void {
  clientFactory = factory
}

/** Pour les tests : remplace l'emplacement de sauvegarde (localStorage) par un autre. */
export function useSaveSlotFactory(factory: () => SaveSlot): void {
  slotFactory = factory
}

/** Intervalle de la sauvegarde automatique, en temps réel (ms). */
export const AUTOSAVE_MS = 20_000

type ViewListener = (view: GameView) => void

/**
 * Pont entre l'interface et le jeu. Il ne contient aucune règle :
 * il transmet des intentions au client et garde la dernière vue reçue.
 */
export const useGameStore = defineStore('game', () => {
  const world = shallowRef<WorldSnapshot | null>(null)
  const view = shallowRef<GameView | null>(null)
  const error = ref<string | null>(null)
  const loading = ref(false)
  /** Lieu que la carte doit montrer (clic sur une alerte) ; `n` change à chaque demande. */
  const focus = shallowRef<{ x: number; y: number; n: number } | null>(null)
  /** Campement choisi d’un clic (pour le déplacer, le scinder, le faire grandir), ou null. */
  const selectedCamp = ref<number | null>(null)
  /** Village qui attend son nouveau site (clic droit sur la carte), ou null. */
  const relocating = ref<number | null>(null)
  /** Planche des savoirs ouverte (affichage seulement). */
  const treeOpen = ref(false)
  /** Filtre de carte choisi (affichage seulement). */
  const mapFilter = ref<MapFilter>('aucun')
  const viewListeners = new Set<ViewListener>()
  const slot = slotFactory()
  /** Partie à reprendre, montrée sur l'écran d'accueil. */
  const savedGame = shallowRef<SaveSummary | null>(slot.summary())
  let client: GameClient | null = null
  let autosaveTimer: ReturnType<typeof setInterval> | null = null
  let saving = false
  let unsubscribe: (() => void) | null = null
  let errorTimer: ReturnType<typeof setTimeout> | null = null

  /** Affiche un message ; `transient` : il s'efface seul (refus d'une commande en jeu). */
  function report(message: string | null, transient = false) {
    if (errorTimer) clearTimeout(errorTimer)
    errorTimer = null
    error.value = message
    if (message && transient) errorTimer = setTimeout(() => (error.value = null), 4000)
  }

  /** Lâche la partie ; `keep` : elle est d'abord rangée, puis fermée une fois la sauvegarde reçue. */
  function disconnect(keep = false) {
    if (autosaveTimer) clearInterval(autosaveTimer)
    autosaveTimer = null
    unsubscribe?.()
    unsubscribe = null
    const old = client
    client = null
    if (!old) return
    if (keep) void storeFrom(old).finally(() => old.dispose())
    else old.dispose()
  }

  function receive(next: GameView) {
    view.value = markRaw(next)
    // Une tribu disparue ne se reprend pas : on oublie sa sauvegarde.
    if (next.outcome?.type === 'defeat') forgetSave()
    const notice = next.notices.at(-1)
    if (notice) report(notice, true)
    for (const listener of viewListeners) listener(next)
  }

  function forgetSave() {
    slot.clear()
    savedGame.value = null
  }

  /** Range la partie en cours. Sans effet hors partie, après une défaite ou si le stockage refuse. */
  async function saveNow() {
    if (client) await storeFrom(client)
  }

  async function storeFrom(current: GameClient) {
    // La date est lue tout de suite : la vue peut être effacée avant la réponse.
    const label = view.value?.dateLabel
    if (!saving || !label || view.value?.outcome?.type === 'defeat') return
    try {
      const save = await current.save()
      if (save && slot.write(save, label)) savedGame.value = slot.summary()
    } catch {
      // Partie fermée entre-temps : rien à ranger.
    }
  }

  /** `autosave` faux : partie jetable (mesures), qui ne remplace pas la sauvegarde du joueur. */
  const newGame = (options: NewGameOptions, autosave = true) =>
    open((c) => c.newGame(options), autosave)

  /** Reprend la partie sauvegardée ; une sauvegarde qui ne se relit pas n'est pas effacée. */
  async function resume() {
    const save = slot.read()
    if (!save) {
      slot.setAside()
      forgetSave()
      return report('Aucune partie à reprendre')
    }
    await open((c) => c.load(save as SaveData))
    if (!client) slot.setAside()
  }

  async function open(
    start: (c: GameClient) => Promise<{ world: WorldSnapshot; view: GameView }>,
    autosave = true,
  ) {
    loading.value = true
    report(null)
    try {
      disconnect()
      const current = clientFactory()
      client = current
      const stopViews = current.subscribe(receive)
      const stopFailures = current.onFailure((message) => report(message))
      unsubscribe = () => {
        stopViews()
        stopFailures()
      }
      const started = await start(current)
      world.value = markRaw(started.world)
      // La bande de départ est choisie d'emblée : un clic droit suffit pour la faire marcher.
      selectedCamp.value = started.view.camps.find((c) => c.mine && c.band)?.id ?? null
      receive(started.view)
      saving = autosave
      if (autosave) autosaveTimer = setInterval(() => void saveNow(), AUTOSAVE_MS)
    } catch (e) {
      disconnect()
      world.value = null
      view.value = null
      report(e instanceof Error ? e.message : String(e))
    } finally {
      loading.value = false
    }
  }

  /** Envoie une commande ; rend vrai si le jeu l'a acceptée. */
  async function send(command: Command): Promise<boolean> {
    const current = client
    if (!current) return false
    try {
      const result = await current.send(command)
      // Réponse d'une partie quittée ou remplacée entre-temps : on l'ignore.
      if (client !== current) return false
      if (!result.ok) report(result.reason, true)
      return result.ok
    } catch (e) {
      if (client !== current) return false
      report(e instanceof Error ? e.message : String(e))
      return false
    }
  }

  /** Les composants de rendu s'abonnent ici pour appliquer les zones modifiées. */
  function onView(listener: ViewListener): () => void {
    viewListeners.add(listener)
    return () => viewListeners.delete(listener)
  }

  const setSpeed = (speed: Speed) => send({ type: 'setSpeed', speed })
  const togglePause = () => send({ type: 'togglePause' })
  const setPaused = (paused: boolean) => send({ type: 'setPaused', paused })
  const invent = (invention: string) =>
    send({ type: 'invent', invention: invention as InventionKind })
  /** Cherche un savoir avec ses prérequis ; `replace` : nouvelle recherche, la file est vidée. */
  const inventPath = (invention: string, replace = false) =>
    send({ type: 'inventPath', invention: invention as InventionKind, replace })
  const unqueue = (invention: string) =>
    send({ type: 'unqueue', invention: invention as InventionKind })
  const toggleTree = (open = !treeOpen.value) => {
    treeOpen.value = open
  }
  const buildVillage = (campId?: number) => send({ type: 'buildVillage', campId })
  const buildCity = (campId?: number) => send({ type: 'buildCity', campId })
  const gift = (people: number) => send({ type: 'gift', people })
  const trade = (people: number) => send({ type: 'trade', people })
  const buy = (people: number, kind: 'cuivre' | 'etain') => send({ type: 'buy', people, kind })

  const splitBand = (campId: number) => send({ type: 'splitBand', campId })
  const raiseColonists = (campId: number) => send({ type: 'raiseColonists', campId })
  const setRoaming = (campId: number, roaming: boolean) =>
    send({ type: 'setRoaming', campId, roaming })

  /** La bande choisie, s'il y en a une (un village ne marche pas). */
  function selectedBand() {
    return view.value?.camps.find((c) => c.mine && c.id === selectedCamp.value && c.band) ?? null
  }

  /** Choisit un campement (null : plus aucun). */
  function selectCamp(id: number | null) {
    selectedCamp.value = id
    if (id !== relocating.value) relocating.value = null
  }

  /** Le village choisi attend son nouveau site (ou n'attend plus, avec false). */
  function startRelocation(campId: number | null) {
    relocating.value = campId
  }

  /**
   * Envoie la bande choisie vers ce point ; si le village choisi attend son nouveau site,
   * c'est ce point qu'on lui donne (le moteur dit s'il convient).
   */
  async function moveSelectedTo(x: number, y: number) {
    const id = relocating.value
    if (id !== null && id === selectedCamp.value) {
      relocating.value = null
      return send({ type: 'relocateVillage', campId: id, x, y })
    }
    const band = selectedBand()
    if (band) return send({ type: 'moveCamp', campId: band.id, x, y })
  }

  /** Demande à la carte de se centrer sur ce lieu (affichage seulement). */
  function focusOn(x: number, y: number) {
    focus.value = { x, y, n: (focus.value?.n ?? 0) + 1 }
  }

  /** Quitte vers l'accueil ; la partie est rangée d'abord pour pouvoir la reprendre. */
  function quit() {
    disconnect(true)
    world.value = null
    view.value = null
    selectedCamp.value = null
    relocating.value = null
    treeOpen.value = false
    report(null)
  }

  const dismissError = () => report(null)

  /** Change le filtre de la carte (affichage seulement, la partie n'en sait rien). */
  function setMapFilter(filter: MapFilter) {
    mapFilter.value = filter
  }

  return {
    world,
    view,
    error,
    loading,
    focus,
    selectedCamp,
    relocating,
    startRelocation,
    treeOpen,
    mapFilter,
    setMapFilter,
    savedGame,
    newGame,
    resume,
    saveNow,
    send,
    onView,
    setSpeed,
    togglePause,
    setPaused,
    selectCamp,
    invent,
    inventPath,
    unqueue,
    toggleTree,
    buildVillage,
    buildCity,
    gift,
    trade,
    buy,
    splitBand,
    raiseColonists,
    setRoaming,
    moveSelectedTo,
    focusOn,
    quit,
    dismissError,
  }
})
