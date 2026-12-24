import { defineStore } from 'pinia'
import { computed, markRaw, ref, shallowRef } from 'vue'
import {
  createSaveSlot,
  createWorkerClient,
  type ChoiceId,
  type Command,
  type GameClient,
  type GameView,
  type MissionKindView,
  type JournalEntryView,
  type InventionKind,
  type NewGameOptions,
  type PassageView,
  type SaveData,
  type SaveSlot,
  type SaveSummary,
  type Speed,
  type WorldSnapshot,
} from '@/client'
import type { BuildingsView } from '@/views/types'
import {
  autoPauseReason,
  loadAutoPause,
  researching,
  storeAutoPause,
  type AutoPausePrefs,
} from '../autoPause'
import { nextCamp } from '../camps'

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

/** Un bâtiment de village, tel que la vue le propose. */
type BuildingId = BuildingsView['options'][number]['id']

/** Intervalle de la sauvegarde automatique, en temps réel (ms). */
export const AUTOSAVE_MS = 20_000

/** Message d'un événement, montré un moment en haut de l'écran. */
export interface Toast {
  id: number
  text: string
}
/** Messages montrés à la fois au plus, et leur durée (ms). */
export const TOAST_MAX = 3
export const TOAST_MS = 6_000
/** Lignes du journal gardées à l'écran. */
const JOURNAL_SHOWN = 300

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
  /** Mission choisie, qui attend son point sur la carte (clic droit), ou null. */
  const aiming = ref<{ campId: number; kind: MissionKindView } | null>(null)
  /** Fiche « Pourquoi ? » du campement choisi ouverte (affichage seulement). */
  const whyOpen = ref(false)
  const toggleWhy = (open = !whyOpen.value) => (whyOpen.value = open)
  /** Planche des savoirs ouverte (affichage seulement). */
  const treeOpen = ref(false)
  /** Journal de la partie, du plus ancien au plus récent. */
  const journal = shallowRef<JournalEntryView[]>([])
  const journalOpen = ref(false)
  /** Onglet du panneau : les nouvelles (journal) ou le récit (chronique). */
  const journalTab = ref<'journal' | 'chronique'>('journal')
  /** Les moments qui font date, sans limite : la chronique les garde tous. */
  const chronicle = shallowRef<JournalEntryView[]>([])
  /** La planche du passage d'ère à l'écran (figée à son ouverture), ou null. */
  const passage = shallowRef<PassageView | null>(null)
  /** Le temps tournait quand elle s'est ouverte : la refermer le relance. */
  let passageResume = false
  /** Dernière ligne lue : au-delà, le bouton du journal compte les dangers. */
  const journalRead = ref(0)
  const toasts = shallowRef<Toast[]>([])
  const toastTimers = new Set<ReturnType<typeof setTimeout>>()
  let toastId = 0
  /** Quand mettre en pause seul (préférence de ce navigateur). */
  const autoPause = ref<AutoPausePrefs>(loadAutoPause())
  /** Faux pour une partie regardée (spectateur, mesures) : rien ne l'arrête. */
  let pausable = true
  let wasResearching = false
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

  function toast(text: string) {
    const id = ++toastId
    toasts.value = [...toasts.value, { id, text }].slice(-TOAST_MAX)
    const timer = setTimeout(() => {
      toastTimers.delete(timer)
      dismissToast(id)
    }, TOAST_MS)
    toastTimers.add(timer)
  }

  function dismissToast(id: number) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  function clearToasts() {
    for (const timer of toastTimers) clearTimeout(timer)
    toastTimers.clear()
    toasts.value = []
  }

  /** Ajoute au journal les lignes pas encore vues ; une partie ouverte le remplace. */
  function follow(next: GameView) {
    if (next.journalFull) {
      journal.value = next.journal
      chronicle.value = next.journal.filter((e) => e.story)
      // Une partie reprise avec une voie à choisir rouvre la planche.
      passage.value =
        pausable && next.outcome?.type !== 'defeat' && next.passage?.chosen === null
          ? next.passage
          : null
      passageResume = false
      journalRead.value = next.journal.at(-1)?.id ?? 0
      wasResearching = researching(next)
      return
    }
    const last = journal.value.at(-1)?.id ?? 0
    const fresh = next.journal.filter((e) => e.id > last)
    if (fresh.length) journal.value = [...journal.value, ...fresh].slice(-JOURNAL_SHOWN)
    const told = fresh.filter((e) => e.story)
    if (told.length) chronicle.value = [...chronicle.value, ...told]
    if (journalOpen.value) journalRead.value = journal.value.at(-1)?.id ?? 0
    const now = researching(next)
    const reason = pausable ? autoPauseReason(autoPause.value, fresh, wasResearching && !now) : null
    wasResearching = now
    // La victoire n'arrête pas la partie : seule une défaite empêche la planche.
    const entering =
      pausable &&
      next.outcome?.type !== 'defeat' &&
      fresh.some((e) => e.kind === 'eraReached') &&
      next.passage !== null
    if (entering) {
      passage.value = next.passage
      // Une pause demandée par ailleurs (réglages, bilan) reste après la planche.
      passageResume = !reason && !next.paused
    }
    if (reason && !next.paused && next.outcome?.type !== 'defeat') {
      toast(`Pause : ${reason}.`)
      void setPaused(true)
    } else if (entering && !next.paused) void setPaused(true)
  }

  function receive(next: GameView) {
    view.value = markRaw(next)
    // Une tribu disparue ne se reprend pas : on oublie sa sauvegarde.
    if (next.outcome?.type === 'defeat') forgetSave()
    for (const notice of next.notices.slice(-TOAST_MAX)) toast(notice)
    if (next.skipNote) toast(next.skipNote)
    follow(next)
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
  const newGame = (options: NewGameOptions, autosave = true) => {
    pausable = !options.spectator && !options.autopilot
    return open((c) => c.newGame(options), autosave)
  }

  /** Reprend la partie sauvegardée ; une sauvegarde qui ne se relit pas n'est pas effacée. */
  async function resume() {
    const save = slot.read()
    if (!save) {
      slot.setAside()
      forgetSave()
      return report('Aucune partie à reprendre')
    }
    const options = (save as SaveData).options
    pausable = !options?.spectator && !options?.autopilot
    await open((c) => c.load(save as SaveData))
    if (!client) slot.setAside()
  }

  async function open(
    start: (c: GameClient) => Promise<{ world: WorldSnapshot; view: GameView }>,
    autosave = true,
  ) {
    loading.value = true
    report(null)
    clearToasts()
    journal.value = []
    chronicle.value = []
    finalMap.value = null
    passage.value = null
    journalOpen.value = false
    try {
      disconnect()
      whyOpen.value = false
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
  /** File jusqu'à la prochaine nouvelle ; redemandé pendant le saut, le temps s'arrête. */
  const skipAhead = () => {
    // Sous la planche d’ère, le temps attend qu’on l’ait lue.
    if (passage.value) return
    return view.value?.skipping ? setPaused(true) : send({ type: 'skipAhead' })
  }
  const invent = (invention: string) =>
    send({ type: 'invent', invention: invention as InventionKind })
  /** Cherche un savoir avec ses prérequis ; `replace` : nouvelle recherche, la file est vidée. */
  const inventPath = (invention: string, replace = false) =>
    send({ type: 'inventPath', invention: invention as InventionKind, replace })
  const unqueue = (invention: string) =>
    send({ type: 'unqueue', invention: invention as InventionKind })
  const toggleTree = (open = !treeOpen.value) => {
    treeOpen.value = open
    if (open) journalOpen.value = false
  }
  /** Referme la planche d'ère ; `read` ouvre la chronique à la place. */
  const closePassage = async (read = false) => {
    const resume = passageResume && !view.value?.dilemma && !view.value?.report
    passage.value = null
    passageResume = false
    if (read) {
      journalTab.value = 'chronique'
      toggleJournal(true)
    } else if (resume) await send({ type: 'setPaused', paused: false })
  }
  const toggleJournal = (open = !journalOpen.value) => {
    journalOpen.value = open
    if (!open) return
    treeOpen.value = false
    journalRead.value = journal.value.at(-1)?.id ?? 0
  }
  function setAutoPause(prefs: AutoPausePrefs) {
    autoPause.value = prefs
    storeAutoPause(prefs)
  }

  /** Choisit et montre le campement suivant ; `idle` : parmi ceux qui attendent un ordre. */
  function cycleCamp(step: 1 | -1, idle = false) {
    const camp = nextCamp(view.value?.camps ?? [], selectedCamp.value, step, idle)
    if (!camp) return
    selectCamp(camp.id)
    focusOn(camp.x, camp.y)
  }

  /** La carte montre les moissons quand on cherche où s'installer (colons, déménagement). */
  const mapWash = computed<'aucun' | 'champs'>(() => {
    if (relocating.value !== null) return 'champs'
    const camp = view.value?.camps.find((c) => c.id === selectedCamp.value)
    return camp?.band?.settlers ? 'champs' : 'aucun'
  })
  const buildVillage = (campId?: number) => send({ type: 'buildVillage', campId })
  const buildCity = (campId?: number) => send({ type: 'buildCity', campId })
  const buildWork = (campId: number, work: 'rempart' | 'aqueduc' | 'temple') =>
    send({ type: 'buildWork', campId, work })
  const construct = (campId: number, building: BuildingId) =>
    send({ type: 'construct', campId, building })
  const choose = (choice: string) => send({ type: 'choose', choice: choice as ChoiceId })
  /** Ferme le bilan d'ère et relance le temps. */
  /** La carte telle qu'elle était à la fin de la partie (image), prise par MapView. */
  const finalMap = ref<string | null>(null)
  const closeEnding = async () => {
    finalMap.value = null
    await send({ type: 'closeEnding' })
  }
  const closeReport = async () => {
    await send({ type: 'closeReport' })
    // La planche d'ère attend son tour : c'est elle qui relancera le temps.
    if (passage.value) passageResume = true
    else await send({ type: 'setPaused', paused: false })
  }
  const gift = (people: number) => send({ type: 'gift', people })
  const orient = (orientation: NonNullable<GameView['passage']>['choices'][number]['id']) =>
    send({ type: 'orient', orientation })
  const setMaterialUse = (use: 'garder' | 'outils' | 'armes') =>
    send({ type: 'setMaterialUse', use })
  const feast = () => send({ type: 'feast' })
  const setPosture = (
    posture: NonNullable<GameView['tribe']['posture']>['options'][number]['id'],
  ) => send({ type: 'setPosture', posture })
  const trade = (people: number) => send({ type: 'trade', people })
  const buy = (people: number, kind: 'cuivre' | 'etain') => send({ type: 'buy', people, kind })

  const splitBand = (campId: number) => send({ type: 'splitBand', campId })
  const huntMammoth = (campId: number) => send({ type: 'huntMammoth', campId })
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
    if (id !== aiming.value?.campId) aiming.value = null
  }

  /** La mission choisie attend son point (ou n'attend plus, avec null). */
  function aimMission(kind: MissionKindView | null) {
    const campId = selectedCamp.value
    aiming.value = kind && campId !== null ? { campId, kind } : null
    if (kind) relocating.value = null
  }

  const recallMission = (id: number) => send({ type: 'recallMission', id })

  /** Le village choisi attend son nouveau site (ou n'attend plus, avec false). */
  function startRelocation(campId: number | null) {
    relocating.value = campId
    if (campId !== null) aiming.value = null
  }

  /**
   * Envoie la bande choisie vers ce point ; si le village choisi attend son nouveau site,
   * c'est ce point qu'on lui donne (le moteur dit s'il convient).
   */
  async function moveSelectedTo(x: number, y: number) {
    const mission = aiming.value
    if (mission && mission.campId === selectedCamp.value) {
      const result = await send({
        type: 'sendMission',
        campId: mission.campId,
        mission: mission.kind,
        x,
        y,
      })
      // Un point refusé (trop loin, pas de gisement) : on peut viser ailleurs.
      if (result) aiming.value = null
      return result
    }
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
    aiming.value = null
    whyOpen.value = false
    treeOpen.value = false
    journalOpen.value = false
    journal.value = []
    chronicle.value = []
    finalMap.value = null
    passage.value = null
    clearToasts()
    report(null)
  }

  const dismissError = () => report(null)

  return {
    world,
    view,
    error,
    loading,
    focus,
    selectedCamp,
    relocating,
    startRelocation,
    aiming,
    aimMission,
    recallMission,
    whyOpen,
    toggleWhy,
    treeOpen,
    mapWash,
    journal,
    journalOpen,
    journalTab,
    chronicle,
    passage,
    closePassage,
    journalRead,
    toggleJournal,
    toasts,
    dismissToast,
    autoPause,
    setAutoPause,
    cycleCamp,
    savedGame,
    newGame,
    resume,
    saveNow,
    send,
    onView,
    setSpeed,
    togglePause,
    setPaused,
    skipAhead,
    selectCamp,
    invent,
    inventPath,
    unqueue,
    toggleTree,
    buildVillage,
    buildCity,
    buildWork,
    construct,
    setMaterialUse,
    orient,
    feast,
    setPosture,
    choose,
    closeReport,
    closeEnding,
    finalMap,
    gift,
    trade,
    buy,
    splitBand,
    huntMammoth,
    raiseColonists,
    setRoaming,
    moveSelectedTo,
    focusOn,
    quit,
    dismissError,
  }
})
