import { Biome, type BiomeId } from './biomes'

/**
 * Villages et champs : données pures. Une fois l'agriculture inventée, un campement
 * peut devenir village : il porte plus loin, stocke plus, et ses champs donnent
 * une récolte à la fin de l'été.
 */
export const VILLAGE_RULES = {
  /** Rations dépensées pour bâtir un village (greniers, maisons). */
  foodCost: 80,
  /**
   * Gens qu'il faut au moins dans une bande pour qu'elle se fixe en village. Avec
   * l'agriculture, chaque bande devient des colons : elle s'installe où le joueur la mène,
   * sans quota pour toute la tribu (c'est ce quota qui retenait les bandes nomades 20 ans).
   */
  minSettlers: 10,
  /**
   * Un village se fonde à au moins tant de cellules de tout autre village, cité ou camp voisin :
   * ses champs et son territoire ont besoin de place. Le village grandit ensuite seul autour de
   * lui ; pour aller plus loin, il lève des colons.
   */
  foundDistance: 16,
  /**
   * Colons levés dans un village (diffusion du Néolithique : un village qui grandit envoie une
   * partie des siens fonder plus loin). Ils emportent leurs vivres, de quoi bâtir et marcher.
   */
  colonists: 20,
  colonistFood: 100,
  /** Habitants qu'il faut au village pour lever des colons (il en garde au moins 40). */
  colonistMinVillage: 60,
  /**
   * Mois de repas que le village doit garder pour ceux qui restent : sans cela, le départ
   * des colons vidait sa réserve et le village avait faim jusqu'à la moisson (sonde).
   */
  colonistReserveMonths: 2,
  /**
   * Un peuple étendu essaime plus difficilement : au-delà de tant de foyers (villages, cités et
   * bandes), chaque foyer de plus demande un village de départ plus peuplé et des vivres en
   * plus pour équiper les colons. Sans ce frein, une partie de 60 ans finissait à 38 villages.
   * Les voisins ne sont pas concernés : leur stade borne déjà leurs villages.
   */
  freeSettlements: 4,
  colonistMinPerSettlement: 5,
  colonistOutfitPerSettlement: 40,
  /** Portée du territoire en plus autour d'un village, en cellules. */
  reachBonus: 8,
  /** Mois de réserve en plus par village (greniers). */
  storageMonths: 3,
  /** Les champs d'un village couvrent les terres tenues dans ce rayon. */
  fieldRadius: 6,
  /** Rations par cellule de fertilité 1, à chaque mois de récolte. */
  cropPerCell: 1.5,
  /**
   * Un village ne use pas ses terres : il en tire chaque mois, durablement, une part de ce
   * qu'offre une terre intacte. L'eau (pêche, berges) se renouvelle mieux que les plantes et
   * le gibier des terres ; une bande, elle, prend tout puis s'en va.
   */
  landYield: 0.45,
  waterYield: 0.8,
  /** Mois de récolte (0 = janvier) : août, septembre, octobre. */
  harvestMonths: [7, 8, 9] as readonly number[],
} as const

/**
 * Déménagement d'un village (ou d'une cité) mal placé : il lève le camp et devient un convoi
 * qui marche comme une bande, puis se réinstalle seul à l'arrivée. Le coût est payé au départ ;
 * en route, ni moisson ni croissance, et les anciennes terres sont abandonnées.
 */
export const RELOCATION_RULES = {
  /** Rations pour rebâtir greniers et maisons, plus tant par habitant. */
  foodBase: 60,
  foodPerPerson: 1,
  /** Cuivre en plus pour une cité (murs et archives à refaire). */
  cityCopper: 3,
  /** Cases au plus entre l'ancien site et le nouveau (environ 5 mois de marche). */
  reach: 30,
} as const

/** Fertilité des terres selon le biome : les plaines d'abord, rien en montagne. */
export const FERTILITY: Readonly<Record<BiomeId, number>> = {
  [Biome.DeepOcean]: 0,
  [Biome.Ocean]: 0,
  [Biome.Plain]: 1,
  [Biome.Forest]: 0.4,
  [Biome.Jungle]: 0.3,
  [Biome.Hills]: 0.6,
  [Biome.Mountain]: 0,
  [Biome.Desert]: 0,
  [Biome.Tundra]: 0.1,
  [Biome.Ice]: 0,
}
