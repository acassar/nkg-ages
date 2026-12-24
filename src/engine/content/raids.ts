/**
 * Raids : données pures. Un peuple qui n'est pas amical peut envoyer des pillards contre un
 * campement du joueur. On les voit venir sur la carte : on peut fuir, payer ou se défendre.
 * En mode paisible (option de départ), personne ne pille.
 */
export const RAID_RULES = {
  /** Aucun raid avant cette année de jeu : le temps de prendre ses marques. */
  graceYears: 8,
  /** À partir de cette relation, le peuple ne pille pas : les présents protègent. */
  friendlyFrom: 10,
  /** Chance par mois qu'un peuple parte piller, selon son humeur. */
  chance: { neutral: 0.01, wary: 0.03, hostile: 0.08 },
  /** Mois avant qu'un même peuple ne reparte, après un raid (ou un tribut). */
  cooldownMonths: 36,
  /** Après un pillage réussi, ils ont pris goût au butin : ils reviennent bien plus tôt. */
  returnAfterLootMonths: 18,
  /** Un peuple trop petit n'attaque personne. */
  minPopulation: 8,
  /** Pillards envoyés : une part du peuple, dans ces bornes. */
  share: 0.5,
  minSize: 4,
  maxSize: 250,
  /**
   * La troupe reste à la mesure de qui elle attaque, et grossit avec la rancune : au plus
   * tant de pillards par combattant du campement visé et de ses voisins. Remparts, village
   * et arc ne comptent pas : ils gardent leur avantage. Sans cette borne, un grand peuple
   * envoie toute son armée contre quelques dizaines d'habitants.
   */
  perFighter: { neutral: 2, wary: 3, hostile: 4 },
  /**
   * Les petites tribus sont abritées : jusqu'à `below` habitants, personne ne leur envoie
   * plus d'un pillard par combattant, et un assaut tue peu. La protection s'efface ensuite,
   * jusqu'à disparaître à `exposedFrom`. Sous `sparedBelow`, personne ne vient : il n'y a
   * rien à prendre.
   */
  shelter: {
    sparedBelow: 15,
    below: 40,
    exposedFrom: 150,
    perFighter: 1,
    maxKillShare: 0.15,
    repelledKillShare: 0.1,
  },
  /** Au-delà de ce trajet, le peuple est trop loin pour venir. */
  maxRange: 200,
  /** La troupe apparaît à cette distance de sa cible : c'est le préavis du joueur. */
  approach: 32,
  /** Marche des pillards, en cellules par pas : moins vite qu'une bande, on peut les semer. */
  speed: 1,
  /** Ils renoncent si la cible prend autant d'avance, ou après tant de mois de poursuite. */
  escapeDistance: 45,
  chaseMonths: 16,
  /** Distance à laquelle ils fondent sur le campement. */
  strikeDistance: 1.5,
  /** Les campements du joueur aussi proches de la cible viennent la défendre. */
  helpDistance: 10,
  /** Part des gens d'un campement qui se battent, et ce qu'un village ou une cité y ajoutent. */
  fighterShare: 0.5,
  villageDefense: 1.6,
  cityDefense: 2.2,
  /** Rations qu'emporte un pillard, au plus une part de la réserve. */
  carry: 4,
  maxFoodShare: 0.6,
  /** Part du campement tuée quand la défense s'effondre. */
  maxKillShare: 0.6,
  /** Part des pillards que coûte un assaut repoussé. */
  repelledLosses: 0.25,
  /**
   * Même repoussés, ils tuent : cette part du campement, d'autant plus que la victoire
   * était incertaine.
   */
  repelledKillShare: 0.35,
  /**
   * Tribut par pillard, selon ce qu'on offre : des vivres, ou des matériaux qui s'entassent
   * (on les accepte contre moins d'unités). En vivres il coûte plus que le butin qu'un
   * pillard emporte (`carry`) : on paie pour épargner des vies. Et relation gagnée.
   */
  tributePerRaider: { vivres: 5, silex: 1.5, cuivre: 0.25, etain: 0.25 },
  tributeRelation: 10,
  /** Après un raid, la colère retombe un peu. */
  relief: 10,
} as const

/** Ce qu'on peut offrir aux pillards. */
export type TributeKind = keyof typeof RAID_RULES.tributePerRaider
export const TRIBUTE_KINDS = Object.keys(RAID_RULES.tributePerRaider) as TributeKind[]
