import type { TributeKind } from '@/engine'
/**
 * Modèles de vue : ce que l'interface et le rendu reçoivent.
 * Données simples et sérialisables, sans référence au moteur.
 */
export type Speed = 1 | 2 | 3 | 4 | 5

/** Morceau rectangulaire d'une grille de cellules (une valeur par cellule). */
export interface GridPatch {
  x: number
  y: number
  w: number
  h: number
  data: Uint8Array
}

/** Données fixes du monde, envoyées une fois au début de la partie. */
export interface WorldSnapshot {
  seed: string
  width: number
  height: number
  /** Altitude codée sur 0..255 : eau de 0 à 127, terre de 128 à 255. */
  elevation: Uint8Array
  biome: Uint8Array
  /** Fleuves : 0 sans fleuve, sinon 1..255 selon le débit. */
  river: Uint8Array
  /**
   * Rendements, pour le filtre de carte, sur 0..255 (voir `yieldScale`) : `food`, les vivres
   * qu'offre par mois une cellule intacte (biome, eau, lisière) ; `crops`, la moisson d'un
   * champ par mois de récolte, avant les inventions. 0 sur l'eau.
   */
  food: Uint8Array
  crops: Uint8Array
  /** Rations que vaut 255 sur chacune de ces grilles. */
  yieldScale: { food: number; crops: number }
}

/** Lavis de la carte : le terrain seul, ou les moissons (quand on cherche où s'installer). */
export type MapFilter = 'aucun' | 'champs'

export interface WorkView {
  /** À renvoyer dans la commande `buildWork`. */
  id: 'rempart' | 'aqueduc' | 'temple'
  name: string
  description: string
  cost: string
  built: boolean
  /** Pourquoi il ne peut pas être bâti, ou null. */
  blocked: string | null
}

export interface BuildingsView {
  /** Places à bâtir, et combien sont prises. */
  places: number
  used: number
  options: {
    /** À renvoyer dans la commande `construct`. */
    id: 'grenier' | 'atelier' | 'palissade' | 'sanctuaire'
    name: string
    description: string
    cost: string
    built: boolean
    /** Pourquoi il ne peut pas être bâti, ou null. */
    blocked: string | null
  }[]
}

export interface CampView {
  id: number
  /** Nom d'un campement du joueur (« Bande du Renard », « Pierrefeu ») ; null pour un voisin. */
  name: string | null
  x: number
  y: number
  mine: boolean
  /** Village (champs, greniers) plutôt que simple campement. */
  village: boolean
  /** Cité (un village grandi) : dessinée plus grande encore. */
  city: boolean
  /** Village atteint par une épidémie. */
  sick: boolean
  /** Nom du peuple voisin qui le tient, ou null pour le joueur. */
  people: string | null
  /** Ce qu'il peut devenir (village, puis cité), son coût et ce qui l'en empêche ; null sinon. */
  upgrade: { to: 'village' | 'city'; cost: string; blocked: string | null } | null
  /** Village ou cité du joueur : les ouvrages que ses savoirs permettent ; null sinon. */
  works: WorkView[] | null
  /** Bâtiments d'un village du joueur, ou null. */
  buildings: BuildingsView | null
  /** Gens qui y vivent (campements du joueur seulement, sinon null). */
  members: number | null
  /** Bande nomade du joueur (pas un village) : sa marche et l'état de ses terres ; null sinon. */
  band: BandView | null
  /**
   * Village ou cité du joueur : les colons qu'il peut lever (combien, leur coût, ce qui l'en
   * empêche) ; null pour une bande ou un voisin.
   */
  colonists: { count: number; cost: string; blocked: string | null } | null
  /** Village ou cité du joueur : son déménagement possible ; null pour une bande ou un voisin. */
  relocation: RelocationView | null
  /** Mammouths en vue d'un campement du joueur : la grande chasse qu'il peut tenter. */
  mammoth: MammothView | null
  /** Missions d'un campement du joueur ; null pour un voisin, ou sans le savoir qui les ouvre. */
  missions: CampMissionsView | null
  /** Réserve du campement du joueur (chacun vit de la sienne) ; null pour un voisin. */
  larder: LarderView | null
  /** Campement du joueur qui attend un ordre, et pourquoi ; null s'il a de quoi faire. */
  idle: string | null
  /** La fiche « Pourquoi ? » d'un campement du joueur ; null pour un voisin. */
  why: WhyView | null
}

/** D'où viennent les vivres d'un campement et ce qui décide de ses naissances. */
export interface WhyView {
  /** Le dernier mois, poste par poste : apports positifs, repas et pertes négatifs. */
  flows: {
    id: 'cueillette' | 'viande' | 'moisson' | 'repas' | 'pertes'
    label: string
    amount: number
  }[]
  /** Somme des postes. */
  balance: number
  /** Mois de repas en réserve. */
  reserveMonths: number
  /** Mois avant la réserve vide si le bilan restait négatif, sinon null. */
  emptyIn: number | null
  /** Ce qui pèse sur la cueillette ce mois-ci, en % d'écart à la normale. */
  factors: {
    id: 'saison' | 'annee' | 'climat' | 'terres' | 'nombre' | 'outils'
    label: string
    percent: number
  }[]
  /** Ce qu'il en est des naissances, en une phrase. */
  births: string
}

export interface MammothView {
  /** Chasseurs qui partiraient. */
  hunters: number
  /** Chance de réussite, en %, et ses bornes selon le coup de lance. */
  chance: number
  low: number
  high: number
  /** Rations gagnées en cas de réussite, et place restante dans la réserve. */
  meat: number
  room: number
  /** Morts à craindre en moyenne : réussite, puis échec. */
  deathsSuccess: number
  deathsFailure: number
  /** Ce qui empêche de partir, ou null. */
  blocked: string | null
}

export interface LarderView {
  /** Rations en réserve, et ce qu'elle peut tenir. */
  food: number
  capacity: number
  /** Bilan du dernier mois : cueillette, viande et moisson, moins repas et pertes. */
  balance: number
  /** Rations cueillies et viande rapportée au dernier mois. */
  gathered: number
  meat: number
  starving: boolean
  /** Rations gâtées au dernier mois. */
  spoiled: number
  /** Gens partis chasser au dernier mois (la bande les répartit seule), et ceux restés cueillir. */
  hunters: number
  gatherers: number
  /** Réserve pleine : ses chasseurs se reposent, la cueillette ne remplace que les repas. */
  resting: boolean
}

/** Déménagement d'un village : son coût, sa portée et les sites trop proches d'un autre. */
export interface RelocationView {
  cost: string
  /** Ce qui empêche de partir maintenant (vivres, cuivre), ou null. */
  blocked: string | null
  /** Cases au plus entre l'ancien site et le nouveau. */
  reach: number
  /** Distance à garder de tout autre village ou camp voisin connu, et leurs positions. */
  spacing: number
  blockers: { x: number; y: number }[]
}

export interface BandView {
  /** Efficacité de cueillette, de 0 à 1 (1 : au mieux ; moins si la bande est trop grande). */
  efficiency: number
  /** Taille au-delà de laquelle la bande perd en efficacité. */
  comfortSize: number
  /** Abondance moyenne des terres autour, de 0 à 1, et son état en mots. */
  abundance: number
  land: 'abondantes' | 'en baisse' | 'épuisées'
  /** En marche vers ce point (chemin restant), ou null à l'arrêt. */
  target: { x: number; y: number } | null
  path: { x: number; y: number }[]
  /** Migre seule quand ses terres s'épuisent. */
  roaming: boolean
  /** Ce qui empêche de la scinder maintenant, ou null. */
  splitBlocked: string | null
  /** Des colons (l'agriculture est connue) : leur but est de fonder un village. */
  settlers: boolean
  /** Village (ou cité) qui déménage : il se réinstalle seul à l'arrivée ; null sinon. */
  convoy: 'village' | 'city' | null
  /** Rayon de la zone qu'elle exploite, en cellules. */
  radius: number
}

/** Le peuple du joueur : son nom, son encre et le tracé de son emblème (carré de 24). */
export interface IdentityView {
  name: string
  /** Couleur « #rrggbb ». */
  color: string
  emblem: string
}

/** Une troupe de pillards en marche : toujours visible, on la voit venir. */
export interface EpidemicView {
  /** Villages atteints, et le premier d'entre eux (pour le montrer). */
  places: number
  target: { x: number; y: number }
  /** Morts jusqu'ici. */
  killed: number
  /** Les réponses : déjà prise, ce qu'elle coûte, ce qui l'en empêche. */
  responses: {
    id: 'soigner' | 'isoler'
    label: string
    effect: string
    done: boolean
    blocked: string | null
  }[]
}

/** Un groupe en mission, sur la carte : on le voit où qu'il soit. */
export interface MissionView {
  id: number
  campId: number
  kind: MissionKindView
  x: number
  y: number
  /** Où il va (son but, ou son campement au retour). */
  target: { x: number; y: number }
  size: number
  returning: boolean
  /** « Chasser au loin, retour dans 3 mois » */
  label: string
}

export type MissionKindView = 'reconnaitre' | 'chasser' | 'exploiter' | 'present'

/** Ce qu'un campement peut envoyer faire au loin, et le groupe qu'il a dehors. */
export interface CampMissionsView {
  options: { kind: MissionKindView; name: string; hint: string; blocked: string | null }[]
  /** Le groupe parti d'ici : `recallable` tant qu'il n'est pas sur le retour. */
  active: { id: number; label: string; recallable: boolean } | null
}

export interface RaidView {
  id: number
  x: number
  y: number
  /** Peuple d'où elle vient. */
  people: string
  /** Nom de la voie de victoire qu'ils viennent briser, ou null. */
  aim: string | null
  size: number
  /** Mois avant l'assaut, à terrain égal. */
  months: number
  /** Campement visé, et où il est. */
  targetId: number
  target: { x: number; y: number }
  /** Ce que vaut la défense : « faible », « incertaine » ou « solide ». */
  defense: 'faible' | 'incertaine' | 'solide'
  /** Chances de les repousser, en pour cent. */
  odds: number
  /** Ce que coûterait l'assaut s'il avait lieu maintenant. */
  ifRepelled: { killed: number }
  ifOverrun: { killed: number; stolen: number; burned: string | null; sacked: boolean }
  /** La cible est une bande : elle peut fuir. */
  canFlee: boolean
  /** Les façons de payer : des vivres, et les matériaux que la tribu détient. */
  tributes: { kind: TributeKind; cost: string; blocked: string | null }[]
}

export interface GameView {
  identity: IdentityView
  raids: RaidView[]
  missions: MissionView[]
  epidemic: EpidemicView | null
  tick: number
  speed: Speed
  paused: boolean
  /** Le temps file jusqu'à la prochaine nouvelle. */
  skipping: boolean
  /** Arrêt d'un saut sans ligne au journal, à dire au joueur (cette vue seulement). */
  skipNote: string | null
  /** Date historique arrondie : « 3 400 av. J.-C. ». */
  dateLabel: string
  /** Ère où est la tribu. */
  eraName: string
  /**
   * Écart à l'histoire, en années arrondies à 50 : positif si la tribu est entrée dans son
   * ère avant l'histoire, négatif si l'histoire l'a déjà dépassée, 0 sinon.
   */
  historyGap: number
  season: SeasonView
  camps: CampView[]
  /** Brouillard : 0 inconnu, 1 déjà vu, 2 visible. Seulement la zone modifiée. */
  fog: GridPatch | null
  /**
   * Propriétaire par cellule (0 personne, 1 le joueur, 2 et plus un peuple voisin, montré
   * seulement hors du brouillard inconnu). Seulement la zone modifiée.
   */
  territory: GridPatch | null
  /**
   * Abondance des terres par cellule, de 0 (épuisée) à 255 (intacte) : les bandes usent ce
   * qu'elles cueillent, puis la terre repousse. Seulement la zone modifiée.
   */
  abundance: GridPatch | null
  /** Messages pour le joueur, nés depuis la vue précédente (déjà rédigés). */
  notices: string[]
  /**
   * Lignes du journal nées depuis la vue précédente ; toutes dans la première vue d'une partie
   * (ou d'une reprise). `journalFull` distingue les deux.
   */
  journal: JournalEntryView[]
  journalFull: boolean
  /** Première phrase de la chronique : le commencement. */
  origin: { year: string; chapter: string; text: string }
  /** La dernière entrée dans une ère, ou null dans la première. */
  passage: PassageView | null
  /** Sons des événements nés depuis la vue précédente (sans doublon). */
  cues: SoundCue[]
  tribe: TribeView
  /** Gisements découverts par le joueur (hors brouillard inconnu). */
  deposits: DepositView[]
  wonders: WonderView[]
  inventions: InventionView[]
  /** Arbre des savoirs : ses ères (colonnes) et ses branches (bandes). */
  tree: TreeView
  /** Signes d'une présence : fumées de peuples pas encore rencontrés, camps abandonnés vus. */
  signs: SignView[]
  /** Troupeaux en vue en ce moment (ils bougent : le déjà-vu ne suffit pas). */
  herds: HerdView[]
  score: number
  /** Objectif de l'ère, élément par élément. */
  goal: GoalView[]
  /** Ère dont on vise l'objectif (« du Néolithique »), ou null : tous sont atteints. */
  goalEra: string | null
  /** L'objectif en vue est celui d'une ère déjà dépassée. */
  goalLate: boolean
  /** Les voies suivies, de la plus ancienne à la plus récente. */
  orientations: OrientationView[]
  /** Défis ouverts, les trois premiers. */
  challenges: ChallengeView[]
  /** Voies de réussite ; vide tant qu'elles ne sont pas ouvertes (avant l'Antiquité). */
  victories: VictoryView[]
  /** Bilan d'ère à présenter, ou null. */
  report: ReportView | null
  /** Succès de la partie, gagnés ou non. */
  achievements: AchievementView[]
  /** Conseil du moment pour débuter, ou null. */
  hint: string | null
  /** Ce qui demande l'attention du joueur maintenant, du plus grave au plus anodin. */
  alerts: AlertView[]
  /** Peuples voisins rencontrés et encore en vie. */
  peoples: PeopleView[]
  /** Événement qui attend une réponse, ou null. */
  dilemma: DilemmaView | null
  /** Fin de partie, ou null tant qu'elle dure. */
  outcome: OutcomeView | null
}

export interface DilemmaView {
  /** Change à chaque nouvelle question. */
  id: string
  title: string
  /** Rang de rareté de l'événement ; null pour la demande d'un voisin. */
  rank: string | null
  story: string
  choices: ChoiceView[]
  /** Ce que la tribu fera seule, et dans combien de mois. */
  fallback: string
  monthsLeft: number
}

export interface ChoiceView {
  id: string
  label: string
  /** Ce que le choix change, déjà rédigé. */
  effects: string[]
  /** Pourquoi il est impossible pour l'instant, ou null. */
  blocked: string | null
}

/** Famille d'une ligne du journal, pour la filtrer. */
export type JournalCategory = 'danger' | 'savoir' | 'tribu' | 'monde'

/** Natures d'événements qu'une ligne du journal peut raconter. */
export type JournalKind =
  | 'famine'
  | 'hunterKilled'
  | 'herdTamed'
  | 'invented'
  | 'discovered'
  | 'eraReached'
  | 'oriented'
  | 'postured'
  | 'riverCrossed'
  | 'victory'
  | 'pathStarted'
  | 'pathBroken'
  | 'pathContested'
  | 'pathPeril'
  | 'defeat'
  | 'rare'
  | 'winter'
  | 'year'
  | 'peopleMet'
  | 'raid'
  | 'raidComing'
  | 'raidPaid'
  | 'raidEscaped'
  | 'epidemicStarted'
  | 'epidemicEnded'
  | 'peopleGone'
  | 'meatLost'
  | 'achievement'
  | 'climate'
  | 'eraGoal'
  | 'challenge'
  | 'bandGaveUp'
  | 'missionReturned'
  | 'missionLost'
  | 'relocated'
  | 'feast'
  | 'dilemma'
  | 'chosen'
  | 'alliance'
  | 'request'
  | 'requestAnswered'
  | 'mammothHunt'
  | 'smoke'
  | 'abandonedCamp'

export interface JournalEntryView {
  id: number
  /** « automne, 11 950 av. J.-C. » */
  date: string
  category: JournalCategory
  /** Nature de l'événement, pour la pause automatique. */
  kind: JournalKind
  text: string
  /** Lieu à revoir d'un clic, ou null. */
  target: { x: number; y: number } | null
  /** L'année seule, et l'ère où était la tribu (les chapitres de la chronique). */
  year: string
  chapter: string
  /** La phrase de la chronique, si l'événement fait date ; sinon null. */
  story: StoryView | null
}

export interface StoryView {
  text: string
  /** Un grand moment, repris dans les résumés (passage d'ère, défaite). */
  major: boolean
}

/** L'entrée dans l'ère actuelle, pour la mettre en scène. */
export interface PassageView {
  era: 'neolithique' | 'metaux' | 'antiquite'
  name: string
  sub: string
  dateLabel: string
  /** Ère qu'on quitte : son nom (le chapitre qui se ferme). */
  previous: string
  population: number
  inventions: number
  /** Écart à l'histoire au moment d'entrer (voir `historyGap`). */
  historyGap: number
  /** Savoirs de la nouvelle ère que la tribu connaît de nom. */
  opens: string[]
  /** Les voies de cette ère ; `chosen` : celle qu'on a prise, ou null (à choisir). */
  choices: OrientationView[]
  chosen: string | null
}

export interface OrientationView {
  /** À renvoyer dans la commande `orient`. */
  id:
    | 'semeurs'
    | 'familles'
    | 'guetteurs'
    | 'forgerons'
    | 'guerriers'
    | 'marchands'
    | 'batisseurs'
    | 'lettres'
    | 'legions'
  name: string
  gain: string
}

export interface SeasonView {
  /** Acte du climat en cours, ou null (climat doux, ou partie sans actes). */
  climate: { name: string; note: string } | null
  kind: 'hiver' | 'printemps' | 'ete' | 'automne'
  name: string
  /** Cueillette du mois, en % de la normale (climat des campements et année compris). */
  gather: number
  /** L'année autour des campements, en % d'une année normale (bonne au-dessus de 100). */
  year: number
  /** « bonne année » ou « année maigre » quand l'écart se sent, sinon null. */
  yearLabel: string | null
}

export interface PeopleView {
  /** Numéro du peuple, à renvoyer dans les commandes. */
  id: number
  name: string
  /** Population arrondie (on ne la connaît qu'à peu près). */
  population: number
  /** Son caractère, et ce qu'on en remarque. */
  temper: { name: string; hint: string }
  /** Relation de -100 à 100, et l'humeur qui va avec (« Amical »). */
  relation: number
  mood: string
  /** Ce que vaut l'alliance, si elle est nouée. */
  ally: string | null
  giftCost: string
  giftBlocked: string | null
  /** Ce qu'on donne et ce qu'on reçoit (« 10 silex → 25 rations »). */
  trade: string
  tradeBlocked: string | null
  /** Achats de métaux (avec la monnaie, sinon vide) : `kind` à renvoyer dans la commande. */
  buys: { kind: 'cuivre' | 'etain'; name: string; price: string; blocked: string | null }[]
  /** Ce qui aigrit la relation en ce moment, ou null (« Campements trop proches des leurs »). */
  tension: string | null
}

/**
 * Sons du jeu : ce qui mérite d'être entendu. Le moteur ne joue rien, il dit seulement
 * ce qui vient d'arriver ; le lecteur de sons choisit quoi faire entendre.
 */
export const SOUND_CUES = [
  'victoire',
  'defaite',
  'ere',
  'invention',
  'danger',
  'coupDuSort',
  'rencontre',
  'succes',
  'aubaine',
  'avertissement',
] as const
export type SoundCue = (typeof SOUND_CUES)[number]

export interface AlertView {
  /** Identifiant stable d'une vue à l'autre (« famine », « raids-2 »). */
  id: string
  level: 'danger' | 'warning' | 'info'
  text: string
  /** Lieu à montrer quand on clique sur l'alerte, ou null. */
  target: { x: number; y: number } | null
}

export interface AchievementView {
  id: string
  name: string
  description: string
  done: boolean
}

export interface GoalView {
  label: string
  have: number
  need: number
  done: boolean
}

export interface ChallengeView {
  id: string
  name: string
  description: string
  have: number
  need: number
  reward: string
}

export interface ReportView {
  /** « du Paléolithique ». */
  era: string
  dateLabel: string
  population: number
  inventions: number
  score: number
}

export interface OutcomeView {
  type: 'victory' | 'defeat'
  score: number
  /** Date de la fin, déjà rédigée. */
  dateLabel: string
  /** « Le peuple des sages », « Défaite ». */
  title: string
  /** Ce qui est arrivé, en une phrase. */
  text: string
  /** Écran de victoire déjà fermé : la partie continue. */
  closed: boolean
  /** Un point par an, pour les courbes. */
  annals: AnnalView[]
}

export interface AnnalView {
  /** Années de jeu. */
  year: number
  population: number
  territory: number
  inventions: number
}

/** Une voie de réussite et où en est la tribu. */
export interface VictoryView {
  id: string
  name: string
  /** Années de suite à tenir, et années déjà tenues. */
  years: number
  held: number
  /** Toutes les conditions sont réunies en ce moment. */
  met: boolean
  /** Ce que les voisins font contre elle, ou null tant qu'elle n'est pas disputée. */
  contest: string | null
  /** Une condition est tombée : mois qu'il reste pour la rétablir. */
  repairLeft: number | null
  steps: VictoryStepView[]
}

export interface VictoryStepView extends GoalView {
  /** Comment avancer sur cette condition. */
  hint: string
}

export interface InventionView {
  kind: string
  name: string
  description: string
  /** Meilleur rang obtenu, ou null si pas encore inventée. */
  rank: RankLetter | null
  /** Propriété des rangs A et S (« Lance perçante : chasse +25 % »), ou null. */
  property: string | null
  /** Statistique au rang obtenu, déjà rédigée (« Dégâts 5,2 ± 1,1 »). */
  stat: string | null
  /** Avancement de la recherche en cours (0 à 1), ou null. */
  progress: number | null
  monthsLeft: number | null
  /** Matériaux du prochain essai (« 15 silex »). */
  cost: string[]
  /**
   * Ce qui empêche de lancer l'invention, ou de la mettre en file si une recherche est en
   * cours ; null si c'est possible (ou si c'est elle qui est en cours).
   */
  blocked: string | null
  era: string
  branch: string
  /** Savoir clé : il fait entrer dans son ère. */
  key: boolean
  /** Prérequis (leurs `kind`). */
  requires: string[]
  /** Place dans la file (1 = la prochaine), ou null. */
  queued: number | null
  /** Pratique qui fait naître le savoir : son nom, son niveau (0 à 1), pleine ou non. */
  practice: { name: string; short: string; level: number; full: boolean } | null
  /** Part du travail déjà faite par la pratique, avant le lancement (0 à 0,5). */
  practiced: number
  /**
   * Savoir encore secret : son nom et son effet sont cachés (`name` vaut « Savoir secret »),
   * seule sa pratique sert d'indice. Une fois découvert, il le reste.
   */
  secret: boolean
  /**
   * Avancée vers sa découverte (0 à 1) et mois restants au rythme actuel, ou null s'il n'est
   * pas secret ou pas encore à portée.
   */
  discovery: { progress: number; monthsLeft: number } | null
  /** Dés du prochain tirage du rang (on garde le meilleur), et ce qui les donne. */
  dice: number
  diceReasons: string[]
  /** Chance d'un rang B ou mieux au prochain tirage. */
  goodOdds: number
  /**
   * Recherche avec ses prérequis (commande `inventPath`) : les savoirs à faire d'abord, dans
   * l'ordre, puis celui-ci ; combien entrent maintenant (lancée + file) ; et ce qui empêche de
   * la faire, ou null.
   */
  path: { steps: string[]; fits: number; blocked: string | null }
}

export interface TreeView {
  eras: TreeEraView[]
  branches: { id: string; name: string }[]
  /** Taille de la file de recherches. */
  queueSize: number
}

export interface TreeEraView {
  id: string
  name: string
  sub: string
  /** La tribu y est entrée (son savoir clé est fait). */
  reached: boolean
  /** Ère où la tribu en est. */
  current: boolean
  /** Palier pour y entrer : savoir clé et savoirs de l'ère d'avant ; null pour la première. */
  gate: { key: string; keyName: string; have: number; need: number } | null
}

export interface SignView {
  kind: 'fumee' | 'camp'
  x: number
  y: number
}

export interface HerdView {
  id: number
  kind: string
  name: string
  x: number
  y: number
  /** Bêtes restantes. */
  size: number
  /** Gardé par un village (élevage) : il paît autour de lui. */
  tame: boolean
  /** Rations que rapporte une bête abattue. */
  meat: number
  /** Ce que risque le chasseur. */
  danger: 'faible' | 'réel' | 'grand'
  /** Les campements le chassent seuls (ni trop dangereux, ni gardé). */
  hunted: boolean
}

export type RankLetter = 'E' | 'D' | 'C' | 'B' | 'A' | 'S'

/** Merveille déjà découverte par le joueur. */
export interface WonderView {
  kind: string
  name: string
  description: string
  /** Centre de la cellule de la merveille. */
  x: number
  y: number
  /** Sur les terres du joueur : son effet joue. */
  held: boolean
}

export interface DepositView {
  id: number
  kind: string
  name: string
  category: 'food' | 'material'
  /** Centre de la cellule du gisement. */
  x: number
  y: number
  rank: RankLetter
  /** Exploité par la tribu (dans son territoire). */
  held: boolean
  /** Production par mois. */
  yield: number
}

/** À quoi passent les matériaux, et la grande fête. */
export interface UsageView {
  options: {
    /** À renvoyer dans la commande `setMaterialUse`. */
    id: 'garder' | 'outils' | 'armes'
    name: string
    description: string
    current: boolean
  }[]
  /** Usure par mois à pleine dotation (« 3 silex »), et le métal une fois le bronze connu. */
  monthly: string
  /** Part de la tribu équipée au dernier mois, en % : silex, puis bronze (null sans bronze). */
  equipped: number
  bronze: number | null
  /** La grande fête : ce qu'elle coûte, ce qu'elle apporte et ce qui la bloque (ou null). */
  feast: { cost: string; gain: string; blocked: string | null }
}

/** La posture du peuple et le coût de son étalement. */
export interface PostureView {
  options: {
    /** À renvoyer dans la commande `setPosture`. */
    id: 'equilibre' | 'prosperer' | 'apprendre' | 'defendre'
    name: string
    gain: string
    current: boolean
  }[]
  /** Pourquoi on ne peut pas en changer maintenant, ou null. */
  blocked: string | null
  /** Villages et cités, et combien le peuple en administre sans peine. */
  settlements: number
  capacity: number
  /** Ce que coûte l'étalement, en % (0 : rien). */
  birthsLost: number
  researchLost: number
}

export interface TribeView {
  /** Null tant que la tribu a trop peu de villages pour une posture. */
  posture: PostureView | null
  /** Null tant que la tribu n'a aucun matériau. */
  usage: UsageView | null
  population: number
  /** Une des bandes a faim. */
  starving: boolean
  /** Matériaux en réserve, arrondis. */
  /** `cap` : réserve maximale, ou null sans plafond. */
  materials: { kind: string; name: string; amount: number; cap: number | null }[]
  /** Campements tenus (bandes et villages), dont les bandes nomades. */
  camps: number
  bands: number
  /** Efficacité moyenne de cueillette (1 : au mieux). */
  efficiency: number
  /**
   * Villages tenus, leur coût et ce qui bloque (ou null). `farming` : l'agriculture est connue,
   * les bandes sont devenues des colons qui peuvent fonder des villages.
   */
  villages: number
  farming: boolean
  villageCost: number
  villageBlocked: string | null
  /** Cités tenues, combien la population en permet, leur coût (« 150 rations et 6 cuivre »). */
  cities: number
  maxCities: number
  cityCost: string
  cityBlocked: string | null
  /** Moisson du dernier mois (0 hors saison ou sans village). */
  crops: number
}

/** Biomes, dans l'ordre de leurs identifiants (même table que le moteur). */
export const BIOME_IDS = {
  DeepOcean: 0,
  Ocean: 1,
  Plain: 2,
  Forest: 3,
  Jungle: 4,
  Hills: 5,
  Mountain: 6,
  Desert: 7,
  Tundra: 8,
  Ice: 9,
} as const

export const SPEED_VALUES: readonly Speed[] = [1, 2, 3, 4, 5]
