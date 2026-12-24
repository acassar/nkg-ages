/**
 * Propriétés des objets rares : données pures. Un savoir obtenu au rang A ou S porte en plus
 * une propriété, tirée de sa liste. Elle s'ajoute à sa statistique.
 */
import type { InventionKind } from './inventions'
import type { Rank } from './rarity'

/** Ce qu'une propriété améliore ; les valeurs sont des parts (0,15 = +15 %), sauf `storage`. */
export type PropertyEffect =
  | 'hunt'
  | 'safety'
  | 'gather'
  | 'storage'
  | 'growth'
  | 'shield'
  | 'speed'
  | 'silex'
  | 'fishing'
  | 'research'
  | 'crops'

export interface Property {
  name: string
  effect: PropertyEffect
  value: number
}

/** Rang à partir duquel un savoir porte une propriété. */
export const PROPERTY_RANK: Rank = 'A'

const p = (name: string, effect: PropertyEffect, value: number): Property => ({
  name,
  effect,
  value,
})

export const PROPERTIES: Readonly<Record<InventionKind, readonly Property[]>> = {
  lance: [p('Lance perçante', 'hunt', 0.25), p('Lance longue', 'safety', 0.3)],
  panier: [p('Panier étanche', 'storage', 2), p('Panier à dos', 'gather', 0.1)],
  fumage: [p('Fumoir clos', 'storage', 2), p('Viande salée', 'shield', 0.2)],
  feu: [p('Braises portées', 'shield', 0.2), p('Veillées', 'research', 0.15)],
  peaux: [p('Coutures serrées', 'growth', 0.1), p('Mocassins', 'speed', 0.1)],
  pistage: [p('Lecture des vents', 'hunt', 0.15), p('Sentes connues', 'speed', 0.1)],
  propulseur: [p('Propulseur lesté', 'hunt', 0.2), p('Jet tendu', 'safety', 0.3)],
  arc: [p('Arc composé', 'hunt', 0.2), p('Flèches empennées', 'safety', 0.3)],
  chien: [p('Chiens de chasse', 'hunt', 0.15), p('Chiens de garde', 'safety', 0.2)],
  taille: [p('Lames fines', 'silex', 0.3), p('Burins', 'research', 0.1)],
  harpon: [p('Harpon à barbelures', 'fishing', 0.3), p('Ligne et hameçon', 'fishing', 0.2)],
  portage: [p('Travois', 'gather', 0.1), p('Sangles souples', 'speed', 0.15)],
  agriculture: [p('Graines choisies', 'crops', 0.2), p('Jachère', 'crops', 0.15)],
  poterie: [p('Jarres scellées', 'storage', 2), p('Bouillies', 'growth', 0.1)],
  pirogue: [p('Pirogue à balancier', 'fishing', 0.3), p('Grande pirogue', 'gather', 0.1)],
  irrigation: [p('Vannes', 'crops', 0.2), p('Viviers', 'fishing', 0.2)],
  calendrier: [p('Lunes comptées', 'crops', 0.15), p('Pierres levées', 'research', 0.15)],
  elevage: [p('Chiens de troupeau', 'safety', 0.2), p('Traite', 'growth', 0.1)],
  metallurgie: [p('Cuivre martelé', 'hunt', 0.2), p('Soufflets', 'research', 0.1)],
  bronze: [p('Faucilles de bronze', 'crops', 0.2), p('Pointes de bronze', 'hunt', 0.25)],
  roue: [p('Roues à rayons', 'speed', 0.2), p('Charrettes pleines', 'gather', 0.1)],
  araire: [p('Soc ferré', 'crops', 0.2), p('Attelage double', 'gather', 0.1)],
  ecriture: [p('Archives', 'research', 0.2), p('Comptes des greniers', 'storage', 2)],
  monnaie: [p('Poids justes', 'research', 0.15), p('Foires', 'growth', 0.1)],
  voile: [p('Voile carrée', 'fishing', 0.3), p('Gouvernail', 'research', 0.1)],
  brique: [p('Silos de brique', 'storage', 2), p('Maisons saines', 'growth', 0.1)],
  fer: [p('Acier trempé', 'hunt', 0.2), p('Cognées larges', 'crops', 0.2)],
  alphabet: [p('Bibliothèques', 'research', 0.2), p('Maîtres d’école', 'research', 0.15)],
  lois: [p('Greniers publics', 'storage', 2), p('Secours aux pauvres', 'shield', 0.2)],
  mathematiques: [p('Arpentage', 'crops', 0.2), p('Comptes justes', 'storage', 2)],
  astronomie: [p('Éclipses prédites', 'research', 0.2), p('Almanach', 'crops', 0.15)],
  aqueduc: [p('Thermes', 'growth', 0.1), p('Fontaines', 'shield', 0.2)],
  routes: [p('Relais', 'speed', 0.25), p('Chaussées', 'gather', 0.1)],
}
