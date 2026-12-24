/** L'état d'une partie et les types qui le composent : rien que des données. */
import type { Identity } from '../tribe/identity'
import type { Larder, TribeState } from '../tribe/tribe'
import type { RequestKind } from '../content/requests'
import type { Mover } from '../units/units'
import type { WorkKind } from '../content/works'
import type { BuildingKind } from '../content/buildings'
import type { Direction, Point } from '../signs/signs'
import type { AnimalKind } from '../content/fauna'
import type { InventionKind } from '../content/inventions'
import type { Rank } from '../content/rarity'
import type { DiscoveryWay, InventionsState } from '../inventions/inventions'
import type { EraId } from '../content/eras'
import type { EventKind } from '../content/events'
import type { ChoiceId } from '../content/choices'
import type { ResourceKind } from '../content/resources'
import type { MissionKind } from '../content/missions'
import type { TributeKind } from '../content/raids'
import type { EpidemicsState } from '../epidemics/epidemics'
import type { ClimatePhase } from '../content/climateActs'
import type { VictoryId } from '../content/victories'
import type { OrientationId } from '../content/orientations'
import type { PostureId } from '../content/postures'
import type { World } from '../world/world'
import type { StartSite } from '../world/starts'
import type { ClockState } from '../core/clock'
import type { Rng } from '../core/random'
import type { FogState } from '../fog/fog'
import type { TerritoryState } from '../territory/territory'
import type { UsageState } from '../usages/usages'
import type { Deposit } from '../resources/deposits'
import type { Wonder } from '../wonders/wonders'
import type { Herd } from '../fauna/fauna'
import type { YearGrid } from '../climate/years'
import type { Rect } from '../core/geometry'
import type { JournalEntry } from '../journal/journal'
import type { Command } from '../commands'

export interface NewGameOptions {
  seed: string
  /** Vrai : départ tiré au hasard parmi les sites viables. Faux : `startIndex` parmi les meilleurs. */
  randomStart: boolean
  startIndex?: number
  width?: number
  height?: number
  /** Faux : pas d'événements rares (scénarios d'essai, partie sans surprise). */
  rareEvents?: boolean
  /**
   * Faux : tout l'arbre des savoirs est visible dès le départ. Vrai (par défaut) : un savoir
   * reste secret tant que la tribu n'a pas pratiqué ce qui le fait naître.
   */
  secrets?: boolean
  /**
   * Mode spectateur : une partie jouée seulement par des IA (la tribu aussi, voir `autopilot`),
   * dont la vue montre toute la carte, peuples voisins compris. Le brouillard du moteur ne
   * change pas : la tribu n'en sait pas plus.
   */
  spectator?: boolean
  /**
   * Pilote automatique : l'hôte fait jouer la tribu par le joueur automatique (src/bot), par
   * des commandes, avant chaque mois. Le mode spectateur l'active ; le bench aussi.
   */
  autopilot?: boolean
  /** Nom, couleur et emblème du peuple du joueur (voir content/identity). */
  identity?: Partial<Identity>
  /**
   * Taille minimale (en cellules) de la masse de terre d'un départ (MIN_LANDMASS par défaut).
   * 0 : les îlots sont admis, comme dans les parties commencées avant cette règle.
   */
  landmass?: number
  /** Nombre de peuples voisins au plus (par défaut PEOPLE_RULES.count ; 0 : la tribu est seule). */
  peoples?: number
  /** Mode paisible : les voisins ne lancent jamais de raid. */
  peaceful?: boolean
  /** Faux : pas d'actes du climat (grand froid puis réchauffement) ; vrai par défaut. */
  climateActs?: boolean
}

/** Un peuple voisin : il vit sous le brouillard, sur ses terres (propriétaire `owner`). */
export interface People {
  owner: number
  name: string
  tribe: TribeState
  /** Le joueur l'a déjà aperçu. */
  met: boolean
  /** Relation avec le joueur, de -100 (hostile) à 100 (allié). */
  relation: number
  /** Tick du dernier présent ou échange : un par mois, pas de relation achetée en rafale. */
  lastDeal?: number
  /**
   * Tick où le peuple se sédentarise : jusque-là, il vit en bandes nomades qui cueillent,
   * épuisent leurs terres et migrent, comme celles du joueur. Absent : déjà sédentaire
   * (partie d'avant les peuples nomades).
   */
  settlesAt?: number
  /** Cellules que tiennent les zones de ses bandes (elles les rendent en partant). */
  zone?: number[]
  /** Ses fumées ont été signalées. */
  smoke?: true
  /** Camps abandonnés (rangs dans `traces`) déjà reconnus ; tenu par le premier voisin. */
  traces?: number[]
  /** Tick de son dernier départ en raid : il ne repart pas de sitôt. */
  lastRaid?: number
  /** Tick de sa dernière demande : il ne revient pas de sitôt. */
  lastRequest?: number
  /** Alliance nouée (voir ALLY_RULES). */
  ally?: true
  /** Il se dresse contre la voie de victoire en cours : pas d'alliance, sauf après un tribut. */
  rival?: true
  /** Tribut accordé pendant qu'ils disputaient une voie : ils ne pillent pas avant ce mois. */
  truceUntil?: number
  /** Tick de leur dernière exigence de tribut. */
  lastDemand?: number
  /** Mois du dernier présent porté en mission : on n'en enchaîne pas. */
  lastPresent?: number
}

/** Une demande d'un peuple voisin, en attente de réponse. */
export interface PeopleRequest {
  owner: number
  kind: RequestKind
  since: number
}

/** Un groupe détaché d'un campement, en route pour une mission (voir content/missions). */
export interface MissionParty extends Mover {
  id: number
  /** Campement d'où il vient : ses gens en font toujours partie. */
  campId: number
  kind: MissionKind
  size: number
  /** Le point visé. */
  goal: Point
  /** Il a fait ce qu'on lui demandait (ou on l'a rappelé) : il rentre. */
  returning: boolean
  since: number
  /** Peuple à qui porter le présent. */
  people?: number
  /** Gisement à exploiter. */
  deposit?: number
  /** Ce qu'il rapporte (ou porte encore). */
  food: number
  goods?: Partial<Record<ResourceKind, number>>
  /** Gisements et troupeaux vus autour du but. */
  seen?: { deposits: number; herds: number }
  /** Gens perdus en route. */
  killed: number
  recalled?: true
}

/** Une troupe de pillards en marche contre un campement du joueur. */
export interface RaidParty extends Mover {
  id: number
  /** Peuple d'où elle vient. */
  owner: number
  /** Campement qu'elle vise : elle le suit s'il se déplace. */
  campId: number
  /** Nombre de pillards. */
  size: number
  /** Tick du départ. */
  since: number
  /** La voie de victoire qu'ils viennent briser : ils frappent ce qui la porte. */
  aim?: VictoryId
}

/**
 * Un campement. Celui du joueur est une bande nomade tant qu'il n'est pas devenu village :
 * il marche, cueille et chasse autour de lui. C'est par lui seul que la tribu voit le pays.
 */
export interface Camp extends Partial<Mover> {
  id: number
  /** Nom d'un campement du joueur : « du Renard » (bande) ou « Pierrefeu » (village). */
  name?: string
  owner: number
  x: number
  y: number
  /** Devenu village : il porte plus loin, stocke plus et cultive ses champs. */
  village?: boolean
  /** Devenu cité (c'était un village) : portée, réserves et savoir en plus. */
  city?: boolean
  /**
   * Village (ou cité) qui déménage : il marche comme une bande vers son nouveau site, où il se
   * réinstalle sans rien payer de plus (le coût est réglé au départ).
   */
  convoy?: 'village' | 'city'
  /** Gens du joueur qui y vivent : la population de la tribu se partage entre ses campements. */
  members?: number
  /**
   * Part exacte (non arrondie) de la population qui y vit : les naissances s'y accumulent
   * mois après mois, même quand `members` n'en montre pas encore une personne entière.
   */
  share?: number
  /** Bande qui migre seule vers des terres plus riches quand les siennes s'épuisent. */
  roaming?: boolean
  /**
   * Réserve de vivres du campement du joueur : ses gens en vivent, cueillette et chasse la
   * remplissent. Deux campements proches la mettent en commun (BAND_RULES.shareDistance).
   */
  larder?: Larder
  /** Ouvrages bâtis (remparts, aqueduc, temple). */
  works?: WorkKind[]
  /** Bâtiments d'un village (grenier, atelier…), dans la limite de ses places. */
  buildings?: BuildingKind[]
  /** Chasseurs qu'il a envoyés le dernier mois (la bande les répartit seule). */
  hunters?: number
  /** Tick de sa dernière grande chasse : il lui faut se refaire avant de repartir. */
  mammothAt?: number
  /** Gens partis en mission : comptés ici, mais ni à la cueillette, ni à la chasse, ni au camp. */
  away?: number
}

/** La tribu du joueur : ses gens (répartis entre ses campements) et ses matériaux. */
export type PlayerTribe = Pick<TribeState, 'population' | 'materials'>

/** Le nom qu'avait un campement quand l'événement est arrivé (le journal le garde tel quel). */
export interface CampRef {
  name: string
  village: boolean
}

/** Ce qui est arrivé pendant les ticks, pour prévenir le joueur ; vidé à chaque envoi. */
export type GameEvent =
  /** La réserve d'un campement est vide : il commence à perdre des siens. */
  | { type: 'famine'; campId: number; several?: boolean; camp?: CampRef }
  /** La grande chasse : réussie ou non, ce qu'elle a coûté et rapporté. */
  | {
      type: 'mammothHunt'
      success: boolean
      hunters: number
      killed: number
      /** Rations rentrées, et rations perdues faute de place. */
      meat: number
      lost: number
    }
  /** Des fumées au loin trahissent un camp qu'on n'a pas encore vu. */
  | { type: 'smoke'; direction: Direction }
  /** Un camp abandonné : ses anciens occupants sont partis dans cette direction. */
  | { type: 'abandonedCamp'; direction: Direction }
  /** Un chasseur d'un campement est mort à la chasse. */
  | { type: 'hunterKilled'; animal: AnimalKind }
  /** Un village a apprivoisé un troupeau (élevage). */
  | { type: 'herdTamed'; campId: number; animal: AnimalKind; camp?: CampRef }
  /** Une invention est achevée, avec le rang tiré (le meilleur rang est gardé). */
  /** `kept` : un rang meilleur, obtenu avant, reste en service. */
  | { type: 'invented'; invention: InventionKind; rank: Rank; kept?: Rank }
  /** Un savoir secret se révèle, par la pratique de la tribu ou par la rumeur. */
  | { type: 'discovered'; invention: InventionKind; way: DiscoveryWay }
  /** La tribu entre dans une ère en faisant son savoir clé. */
  | { type: 'eraReached'; era: EraId }
  /** Une voie de réussite a été tenue assez longtemps : la partie est gagnée. */
  | { type: 'victory'; path: VictoryId }
  /** Les conditions d'une voie sont réunies : il reste à les tenir. */
  | { type: 'pathStarted'; path: VictoryId }
  /** Une voie tenue depuis un an au moins est perdue. */
  | { type: 'pathBroken'; path: VictoryId }
  /** Les voisins réagissent à une voie tenue depuis un an. */
  | { type: 'pathContested'; path: VictoryId; rival?: string }
  /** Une condition d'une voie disputée est tombée : `months` pour la rétablir. */
  | { type: 'pathPeril'; path: VictoryId; months: number }
  /** La tribu a disparu : la partie est finie. */
  | { type: 'defeat' }
  /**
   * Un événement rare est survenu. `amount` : rations ou personnes gagnées (négatif : perdues),
   * bêtes du troupeau, ou part du travail d'invention accomplie ; `rank` : rang d'un filon.
   */
  | { type: 'rare'; event: EventKind; amount: number; rank?: Rank }
  /** Un événement attend une réponse de la tribu (voir content/choices). */
  | { type: 'dilemma'; event: EventKind }
  | { type: 'request'; name: string; kind: RequestKind }
  | { type: 'alliance'; name: string; broken?: true }
  | { type: 'requestAnswered'; name: string; kind: RequestKind; granted: boolean; expired: boolean }
  /**
   * La tribu a répondu (`expired` : faute de réponse). `food`, `people`, `silex` : gagnés
   * (négatifs : perdus) ; `research` : part de la recherche accomplie ; `herd` : bêtes.
   */
  | ({ type: 'chosen'; event: EventKind; choice: ChoiceId; expired: boolean } & ChoiceEffects)
  /** L'hiver commence : la cueillette baisse jusqu'au printemps. */
  | { type: 'winter'; yieldFactor: number }
  /** Une année commence, bonne ou maigre autour des campements du joueur. */
  | { type: 'year'; yieldFactor: number }
  /** Le joueur aperçoit pour la première fois un peuple voisin. */
  | { type: 'peopleMet'; name: string }
  /** Des pillards d'un peuple sont en marche vers un campement. */
  | { type: 'raidComing'; name: string; size: number; months: number; aim?: VictoryId }
  /** Les pillards ont frappé (`stolen` rations ; `killed` : personnes perdues). */
  | {
      type: 'raid'
      /** Matériaux emportés par un peuple hostile. */
      goods?: Partial<Record<ResourceKind, number>>
      name: string
      stolen: number
      saved: number
      killed: number
      /** La défense les a mis en fuite. */
      repelled?: boolean
      /** Ouvrage incendié par les pillards. */
      burned?: WorkKind | BuildingKind
      /** La cité, mise à sac, redevient un village. */
      sacked?: true
    }
  /** Un tribut a renvoyé les pillards chez eux. */
  | { type: 'raidPaid'; name: string; amount: number; with: TributeKind }
  /** Les pillards abandonnent la poursuite. */
  | { type: 'raidEscaped'; name: string }
  | { type: 'epidemicStarted'; place: string }
  | { type: 'epidemicEnded'; killed: number; places: number }
  /** Un peuple déjà rencontré a disparu. */
  | { type: 'peopleGone'; name: string }
  /** La réserve était pleine : une part de la viande rapportée est perdue. */
  | { type: 'meatLost'; amount: number }
  /** Un succès est gagné (voir content/achievements). */
  | { type: 'achievement'; id: string; name: string }
  /** Le climat bascule. */
  | { type: 'climate'; phase: ClimatePhase }
  /** La tribu atteint l'objectif d'une ère. */
  | { type: 'eraGoal'; era: EraId }
  /** Un défi est relevé ; sa récompense est versée. */
  | { type: 'challenge'; id: string; name: string }
  /** Une bande ne trouve plus de chemin connu vers sa destination : elle s'arrête. */
  | { type: 'bandGaveUp'; campId: number }
  /** Un groupe rentre de mission, avec ce qu'il rapporte. */
  | {
      type: 'missionReturned'
      mission: MissionKind
      campId: number
      camp?: CampRef
      food: number
      goods?: Partial<Record<ResourceKind, number>>
      seen?: { deposits: number; herds: number }
      /** Peuple qui a reçu le présent. */
      name?: string
      killed: number
      recalled?: true
    }
  /** Aucun du groupe n'est revenu. */
  | { type: 'missionLost'; mission: MissionKind; campId: number; camp?: CampRef; killed: number }
  /** Un village (ou une cité) déménagé s'est réinstallé sur son nouveau site. */
  | { type: 'relocated'; campId: number; city: boolean; camp?: CampRef }
  /** La tribu choisit la voie de son ère. */
  | { type: 'oriented'; orientation: OrientationId }
  /** Une bande passe un fleuve pour la première fois. */
  | { type: 'riverCrossed'; campId: number; camp?: CampRef }
  /** Le peuple prend une posture. */
  | { type: 'postured'; posture: PostureId }
  /** La grande fête a attiré des gens. */
  | { type: 'feast'; newcomers: number }

/** Ce qu'un choix change. */
export interface ChoiceEffects {
  food: number
  people: number
  silex: number
  research: number
  herd: number
}

/** Un événement qui attend la réponse de la tribu. */
export interface Dilemma {
  event: EventKind
  /** Mois où il a été posé. */
  since: number
}

export interface Outcome {
  type: 'victory' | 'defeat'
  tick: number
  /** Score au moment de la fin. */
  score: number
  /** La voie qui a donné la victoire. */
  path?: VictoryId
  /** Écran de victoire fermé : la partie continue. */
  closed?: boolean
}

/** Une année de l'histoire du peuple, pour les courbes. */
export interface Annal {
  tick: number
  population: number
  territory: number
  inventions: number
}

/** Bilan d'une ère, figé au moment où son objectif est atteint. */
export interface EraReport {
  era: EraId
  tick: number
  population: number
  inventions: number
  score: number
}

/** Pourquoi un saut dans le temps s'est arrêté. */
export type SkipStop = 'nouvelle' | 'arrivee' | 'limite'

export interface GameState {
  options: NewGameOptions
  /** Le peuple du joueur : déduit des options, rien à sauvegarder. */
  identity: Identity
  world: World
  starts: StartSite[]
  /** Camps abandonnés menant au premier voisin : déduits du monde, rien à sauvegarder. */
  traces: Point[]
  clock: ClockState
  rng: Rng
  /** Aléa propre à l'errance de la faune, pour qu'elle ne dérange pas les autres tirages. */
  faunaRng: Rng
  /** Aléa des événements rares, à part lui aussi. */
  eventRng: Rng
  /** L'événement à choix en attente, ou null. */
  dilemma: Dilemma | null
  /** Demande d'un voisin en attente ; jamais en même temps qu'une question. */
  request: PeopleRequest | null
  /** Mois où chaque question a été posée pour la dernière fois (voir `spacingMonths`). */
  asked: Partial<Record<EventKind, number>>
  /** Peuples voisins, et l'aléa de leurs décisions. */
  peoples: People[]
  peopleRng: Rng
  camps: Camp[]
  /** Pillards en marche contre le joueur. */
  raids: RaidParty[]
  /** Groupes du joueur en mission. */
  missions: MissionParty[]
  epidemics: EpidemicsState
  fog: FogState
  territory: TerritoryState
  tribe: PlayerTribe
  /** Outils, armes et grandes fêtes : à quoi passent les matériaux. */
  usage: UsageState
  /** La voie choisie à l'entrée de chaque ère. */
  orientations: Partial<Record<EraId, OrientationId>>
  /** Posture du peuple, et le mois où il l'a prise (null : jamais choisie). */
  posture: { id: PostureId; since: number | null }
  /** Gisements de ressources, tous connus du moteur ; la vue ne montre que les découverts. */
  deposits: Deposit[]
  /** Merveilles du monde (souvent aucune ou une ou deux) : fixées à la création. */
  wonders: Wonder[]
  /** Succès gagnés : identifiant → tick où il l'a été. */
  achievements: Record<string, number>
  /** Objectifs d'ère atteints (« ere:… ») et défis relevés (« defi:… ») : tick. */
  milestones: Record<string, number>
  /** Bilan d'ère que le joueur n'a pas encore fermé, ou null. */
  report: EraReport | null
  /** Mois de suite où chaque voie de réussite a tenu. */
  paths: Partial<Record<VictoryId, number>>
  /** Mois depuis qu'une voie disputée a perdu une condition (absente : tout tient). */
  perils: Partial<Record<VictoryId, number>>
  /** Un relevé par an, depuis le début. */
  annals: Annal[]
  /** Hivers passés de suite sans famine, et si l'hiver en cours l'a connue. */
  winter: { calm: number; hungry: boolean }
  /** Troupeaux de la faune, qui errent et que l'on chasse. */
  herds: Herd[]
  /** Abondance de chaque cellule (1 : intacte) : les bandes épuisent ce qu'elles cueillent. */
  abundance: Float32Array
  /** Fertilité de chaque cellule pour les champs, limons compris : déduite du monde. */
  fertility: Float32Array
  /** Part de la nourriture de chaque cellule qui vient de l'eau : déduite du monde. */
  waterFood: Float32Array
  /** Exposition de chaque cellule aux bonnes et mauvaises années : déduite du monde. */
  exposure: Float32Array
  /** Terres qui touchent la mer (1), où la pirogue fait pêcher : déduit du monde. */
  shore: Uint8Array
  /** L'année en cours, tirée de la graine et du numéro de l'année (rien à sauvegarder). */
  year: YearGrid
  /** Cellules dont l'abondance n'est pas pleine (elles repoussent) : déduit de `abundance`. */
  depleted: number[]
  /** Zone où l'abondance a changé depuis le dernier envoi (le rendu montre la terre usée). */
  abundanceDirty: Rect | null
  /** Cellules que tiennent les zones des bandes (rendues quand la bande s'en va). */
  bandCells: number[]
  inventions: InventionsState
  /** Fin de partie : victoire (on peut continuer) ou défaite (tout s'arrête). */
  outcome: Outcome | null
  nextId: number
  events: GameEvent[]
  /** Saut en cours : le mois où il rendra la main faute de nouvelle. Jamais sauvegardé. */
  skip: number | null
  /** Ce qui vient d'arrêter un saut, à dire une fois au joueur. */
  skipStop: SkipStop | null
  /** Ce qui est arrivé depuis le début (sauvegardé), et les entrées nées depuis le dernier envoi. */
  journal: JournalEntry<GameEvent>[]
  fresh: JournalEntry<GameEvent>[]
}

/** La commande d'un genre donné. */
export type CommandOf<T extends Command['type']> = Extract<Command, { type: T }>
