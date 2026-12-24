import type { TributeKind } from './content/raids'
import type { EpidemicResponse } from './content/epidemics'
import type { ChoiceId } from './content/choices'
import type { InventionKind } from './content/inventions'
import type { Speed } from './core/clock'
import type { BuyableKind } from './content/relations'
import type { MissionKind } from './content/missions'
import type { WorkKind } from './content/works'
import type { BuildingKind } from './content/buildings'
import type { MaterialUse } from './content/usages'
import type { OrientationId } from './content/orientations'
import type { PostureId } from './content/postures'

/**
 * Commandes : la seule façon d'agir sur une partie.
 * Objets sérialisables, donc transmissibles au Worker, rejouables et utilisables par les robots.
 */
export type Command =
  | { type: 'setSpeed'; speed: Speed }
  | { type: 'setPaused'; paused: boolean }
  | { type: 'togglePause' }
  /**
   * Fait filer le temps jusqu'à la prochaine nouvelle (ou l'arrivée d'une bande envoyée).
   * Toute commande de temps (pause, vitesse) y met fin.
   */
  | { type: 'skipAhead' }
  /**
   * Lance une invention (ou la réinvente pour tenter un meilleur rang). Si une recherche est
   * déjà en cours, elle se met en file derrière (3 au plus).
   */
  | { type: 'invent'; invention: InventionKind }
  /**
   * Cherche une invention avec ce qui lui manque : ses prérequis (et le savoir clé ou le palier
   * de son ère) passent d'abord. La première étape est lancée s'il n'y a pas de recherche en
   * cours ; les suivantes vont en file tant qu'il y a de la place.
   */
  | {
      type: 'inventPath'
      invention: InventionKind
      /**
       * Nouvelle recherche : la file actuelle est vidée d'abord. La recherche en cours continue
       * (son travail n'est pas perdu) ; le chemin passe juste après elle.
       */
      replace?: boolean
    }
  /** Ferme le bilan d'ère : il ne reviendra pas. */
  | { type: 'closeReport' }
  | { type: 'closeEnding' }
  /** Répond à l'événement à choix en attente. */
  | { type: 'choose'; choice: ChoiceId }
  /** Retire une invention de la file (et celles qui en dépendaient). */
  | { type: 'unqueue'; invention: InventionKind }
  /** Une bande du joueur part vers ce point, avec ses gens. */
  | { type: 'moveCamp'; campId: number; x: number; y: number }
  /** Détache un groupe de ce campement pour une mission vers ce point. */
  | { type: 'sendMission'; campId: number; mission: MissionKind; x: number; y: number }
  /** Rappelle un groupe : il rentre sans finir sa mission. */
  | { type: 'recallMission'; id: number }
  /** La grande chasse : ce campement attaque les mammouths qu'il voit. */
  | { type: 'huntMammoth'; campId: number }
  /** Une bande trop grande se scinde : la moitié des gens part fonder une autre bande. */
  | { type: 'splitBand'; campId: number }
  /** Une bande migre seule quand ses terres s'épuisent (ou reste où on la met). */
  | { type: 'setRoaming'; campId: number; roaming: boolean }
  /** Offre des vivres à un peuple voisin rencontré (désigné par son numéro de propriétaire). */
  | { type: 'gift'; people: number }
  /** Échange du silex contre des vivres avec un peuple voisin. */
  | { type: 'trade'; people: number }
  /** Achète du cuivre ou de l'étain à un peuple voisin contre des vivres (monnaie). */
  | { type: 'buy'; people: number; kind: BuyableKind }
  /** Répond à l'épidémie en cours : soigner les malades ou fermer les chemins. */
  | { type: 'fightEpidemic'; response: EpidemicResponse }
  /** Paie un tribut aux pillards en marche : ils rentrent chez eux. */
  | { type: 'payRaid'; raidId: number; with?: TributeKind }
  /** Fait d'une bande (de colons) un village : la plus ancienne qui le peut, sans `campId`. */
  | { type: 'buildVillage'; campId?: number }
  /** Un village (ou une cité) lève des colons, qui partent fonder un village plus loin. */
  | { type: 'raiseColonists'; campId: number }
  /**
   * Un village (ou une cité) mal placé déménage vers ce point : il paie au départ, abandonne
   * ses terres, marche comme une bande et se réinstalle seul à l'arrivée.
   */
  | { type: 'relocateVillage'; campId: number; x: number; y: number }
  /** Bâtit un ouvrage dans ce village (remparts) ou cette cité (aqueduc, temple). */
  | { type: 'buildWork'; campId: number; work: WorkKind }
  /** Bâtit un bâtiment à une place libre de ce village. */
  | { type: 'construct'; campId: number; building: BuildingKind }
  /** Choisit la voie du peuple pour l'ère où il est (une fois). */
  | { type: 'orient'; orientation: OrientationId }
  /** Donne sa posture à tout le peuple (prospérer, apprendre, se défendre). */
  | { type: 'setPosture'; posture: PostureId }
  /** Dit à quoi passent les matériaux : gardés, ou usés en outils ou en armes. */
  | { type: 'setMaterialUse'; use: MaterialUse }
  /** Une grande fête : des matériaux et des vivres contre des nouveaux venus et l'amitié. */
  | { type: 'feast' }
  /** Fait d'un village une cité (le plus ancien, si aucun n'est donné). */
  | { type: 'buildCity'; campId?: number }

export type CommandResult = { ok: true } | { ok: false; reason: string }
