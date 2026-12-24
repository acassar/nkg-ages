import { createUsage } from '../usages/usages'
/**
 * Conversion des anciennes sauvegardes : une étape par version du format, appliquées à la suite.
 * Une étape ne touche que les données ; ce qui demande le monde se répare dans `loadGame`.
 *
 * Quand l'état du jeu change (un champ de plus, renommé, retiré) : augmenter SAVE_VERSION,
 * ajouter ici l'étape qui convertit la version d'avant, et déposer une sauvegarde d'exemple
 * dans tests/fixtures/saves (tests/engine/migrations.test.ts le réclame).
 */
import { ERAS } from '../content/eras'
import { INVENTION_KINDS, INVENTION_RULES } from '../content/inventions'
import { allDiscovered, type InventionsState } from '../inventions/inventions'
import { createLarder } from '../tribe/tribe'
import { createEpidemics } from '../epidemics/epidemics'
import type { SaveData } from './format'

/** Version du format écrit par ce jeu. */
export const SAVE_VERSION = 17

/** Convertit, sur place, une sauvegarde d'une version vers la suivante. */
type Migration = (save: SaveData) => void

/** `MIGRATIONS[0]` convertit la version 1 en version 2, et ainsi de suite. */
export const MIGRATIONS: readonly Migration[] = [
  fromVersion1,
  fromVersion2,
  fromVersion3,
  fromVersion4,
  fromVersion5,
  fromVersion6,
  fromVersion7,
  fromVersion8,
  fromVersion9,
  fromVersion10,
  fromVersion11,
  fromVersion12,
  fromVersion13,
  fromVersion14,
  fromVersion15,
  fromVersion16,
]

/**
 * Rend la sauvegarde au format actuel, sans toucher à l'originale. Refuse ce qui n'est pas
 * une sauvegarde, et celle d'un jeu plus récent (on ne sait pas la relire).
 */
export function upgradeSave(data: SaveData): SaveData {
  const version = data?.version
  if (!Number.isInteger(version) || version < 1) throw new Error('Sauvegarde illisible')
  if (version > SAVE_VERSION) throw new Error('Sauvegarde d’une version plus récente du jeu')
  const save = JSON.parse(JSON.stringify(data)) as SaveData
  for (const migrate of MIGRATIONS.slice(version - 1)) {
    migrate(save)
    save.version++
  }
  retellOldVictory(save)
  return save
}

/**
 * Avant les voies de réussite, le premier objectif atteint s'écrivait « victoire » au journal,
 * sans voie : le jeu ne sait plus raconter cette ligne. Elle redevient ce qu'elle annonçait.
 * Faite pour toutes les versions : une partie déjà convertie peut encore porter la ligne.
 */
function retellOldVictory(save: SaveData): void {
  for (const entry of save.journal)
    if (entry.event.type === 'victory' && !entry.event.path)
      entry.event = { type: 'eraGoal', era: ERAS[0]!.id }
}

/**
 * La version 1 a grossi sans changer de numéro : chacun de ses champs tardifs peut manquer.
 * Les merveilles, qu'elle ne gardait pas, se refont avec le monde (voir `loadGame`).
 */
function fromVersion1(save: SaveData): void {
  // Les éclaireurs et chasseurs d'avant les bandes seules comptaient déjà parmi les gens.
  delete (save as { units?: unknown }).units
  // Un peuple d'avant les relations part de la neutralité.
  save.peoples = (save.peoples ?? []).map((p) => ({ ...p, relation: p.relation ?? 0 }))
  save.achievements ??= {}
  // Avant le journal, rien n'était gardé : il repart vide.
  save.journal ??= []
  // Avant les peuples nomades, leurs camps étaient fixes : ils restent sédentaires.
  for (const people of save.peoples)
    if (people.settlesAt === undefined)
      for (const camp of save.camps) if (camp.owner === people.owner) camp.village = true
  for (const camp of save.camps) {
    // Avant la récolte automatique, la part de chasseurs se réglait.
    delete (camp as { hunting?: number }).hunting
    // Un champ de réserve ajouté depuis prend sa valeur de départ.
    if (camp.larder) camp.larder = { ...createLarder(0), ...camp.larder }
  }
  upgradeInventions(save)
}

function upgradeInventions(save: SaveData): void {
  const old = save.inventions
  const dated = old.entered !== undefined
  const inventions: InventionsState = {
    ...old,
    queue: old.queue ?? [],
    practice: old.practice ?? {},
    practiced: old.practiced ?? {},
    walked: old.walked ?? 0,
    // Avant les savoirs secrets, tout l'arbre était visible : on ne cache rien à une partie
    // déjà commencée.
    discovered: old.discovered ?? allDiscovered(),
    rumor: old.rumor ?? {},
    entered: old.entered ?? {},
  }
  save.inventions = inventions
  // Des savoirs devenus prérequis d'autres, qu'on donne à qui a déjà la suite.
  const ranks = inventions.ranks
  if (ranks.bronze && !ranks.metallurgie) ranks.metallurgie = 'E'
  if (ranks.metallurgie && !ranks.poterie) ranks.poterie = 'E'
  if (ranks.ecriture && !ranks.calendrier) ranks.calendrier = 'E'
  if (ranks.routes && !ranks.roue) ranks.roue = 'E'
  if (!dated) datePastEras(inventions, save.clock.tick)
}

/**
 * Avant le calendrier historique, on ne datait pas l'entrée dans les ères : chaque ère dont le
 * savoir clé est fait est datée du chargement. La date reprend au début de l'ère atteinte.
 */
function datePastEras(inventions: InventionsState, tick: number): void {
  inventions.entered = { [ERAS[0]!.id]: 0 }
  for (const kind of INVENTION_KINDS) {
    const rules = INVENTION_RULES[kind]
    if (rules.key && inventions.ranks[kind]) inventions.entered[rules.era] = tick
  }
}

/**
 * La version 3 a la règle des masses de terre : une partie commencée avant garde ses départs,
 * îlots compris. Les noms de ses campements demandent la graine : voir `loadGame`.
 */
function fromVersion2(save: SaveData): void {
  save.options.landmass ??= 0
}

/** La version 4 a les événements à choix : aucun n'attend dans une partie d'avant eux. */
function fromVersion3(save: SaveData): void {
  save.dilemma = null
}

/** La version 5 a les raids visibles : aucune troupe n'était en marche avant. */
function fromVersion4(save: SaveData): void {
  save.raids = []
}

/**
 * La version 6 a les objectifs d'ère et les défis. Une partie déjà gagnée garde son premier
 * objectif, sans revoir de bilan.
 */
function fromVersion5(save: SaveData): void {
  const won = save.outcome?.type === 'victory' ? save.outcome.tick : undefined
  save.milestones ??= won === undefined ? {} : { [`ere:${ERAS[0]!.id}`]: won }
  save.report ??= null
  save.winter ??= { calm: 0, hungry: false }
}

/** La version 7 retient quand chaque question a été posée : aucune, avant elle. */
function fromVersion6(save: SaveData): void {
  save.asked = {}
}

/** La version 9 a les usages des matériaux : on les gardait tous, avant elle. */
function fromVersion8(save: SaveData): void {
  save.usage = createUsage()
}

/** La version 8 a les demandes des voisins : aucune n'attendait avant elles. */
function fromVersion7(save: SaveData): void {
  save.request = null
}

/** La version 10 a les voies d'ère : aucune n'est choisie, celle de l'ère en cours se propose. */
function fromVersion9(save: SaveData): void {
  save.orientations = {}
}

/** La version 11 a les épidémies : aucune ne courait avant elles. */
function fromVersion10(save: SaveData): void {
  save.epidemics = createEpidemics()
}

/** La version 12 a la posture du peuple : aucune n'était prise avant elle. */
function fromVersion11(save: SaveData): void {
  save.posture = { id: 'equilibre', since: null }
}

/**
 * La version 13 a les voies de réussite : la « victoire » du premier objectif n'en était pas une,
 * la partie reste à gagner (l'objectif, lui, reste acquis). Les annales commencent au chargement.
 */
function fromVersion12(save: SaveData): void {
  if (save.outcome?.type === 'victory') save.outcome = null
  save.paths = {}
  save.annals = []
}

/** La version 14 dispute les victoires : aucune voie n'était en péril avant. */
function fromVersion13(save: SaveData): void {
  save.perils = {}
}

/** La version 15 a les missions : aucun groupe n'était en route avant elles. */
function fromVersion14(save: SaveData): void {
  save.missions = []
}

/** La version 16 retient les présents portés en mission : aucun peuple n'en avait reçu de noté. */
function fromVersion15(): void {}

/** La version 17 a les bâtiments de village : aucun n'était bâti avant eux. */
function fromVersion16(): void {}
