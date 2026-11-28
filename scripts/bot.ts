/**
 * Joueur automatique pour la sonde d'équilibrage. Il joue comme un débutant appliqué :
 * il ne lit que l'état et n'agit que par des commandes, comme l'interface.
 */
import {
  applyCommand,
  cannotBuildCity,
  cannotBuildVillage,
  BAND_RULES,
  bandsOf,
  cannotGift,
  cannotStart,
  INVENTION_KINDS,
  INVENTION_RULES,
  practicedShare,
  RELATION_RULES,
  type GameState,
} from '../src/engine'

/** Réglages du joueur automatique. */
export const BOT_RULES = {
  /** Offre un présent à un voisin dont la relation tombe sous ce seuil, si les vivres le permettent. */
  giftBelow: RELATION_RULES.raidBelow + 20,
} as const

export interface Bot {
  /** Décide et agit pour ce mois. À appeler avant chaque pas du moteur. */
  play(state: GameState): void
}

export function createBot(_seed: string): Bot {
  return {
    play(state) {
      invent(state)
      grow(state)
      bands(state)
      diplomacy(state)
    },
  }
}

/**
 * Toujours une invention en cours : d'abord les savoirs jamais faits, du plus vite fini au plus
 * long (la pratique en a peut-être déjà fait une part ; à égalité, l'ordre du contenu), puis
 * on perfectionne.
 */
function invent(state: GameState): void {
  if (state.inventions.current) return
  const inv = state.inventions
  const fresh = INVENTION_KINDS.map((k, i) => ({
    k,
    i,
    left: INVENTION_RULES[k].work * (1 - practicedShare(inv, k)),
  }))
    .filter((e) => !inv.ranks[e.k])
    .sort((a, b) => a.left - b.left || a.i - b.i)
    .map((e) => e.k)
  const again = INVENTION_KINDS.filter((k) => inv.ranks[k])
  for (const invention of [...fresh, ...again]) {
    if (cannotStart(state.inventions, invention, state.tribe.materials) !== null) continue
    applyCommand(state, { type: 'invent', invention })
    return
  }
}

/** Villages et cités dès qu'on le peut. */
function grow(state: GameState): void {
  if (cannotBuildCity(state) === null) applyCommand(state, { type: 'buildCity' })
  if (cannotBuildVillage(state) === null) applyCommand(state, { type: 'buildVillage' })
}

/** Les bandes migrent seules ; une bande qui dépasse sa taille idéale se scinde. */
function bands(state: GameState): void {
  for (const band of bandsOf(state)) {
    if (!band.roaming) applyCommand(state, { type: 'setRoaming', campId: band.id, roaming: true })
    if ((band.members ?? 0) > BAND_RULES.comfortSize)
      applyCommand(state, { type: 'splitBand', campId: band.id })
  }
}

/** Un présent aux voisins qui deviennent hostiles. */
function diplomacy(state: GameState): void {
  for (const people of state.peoples) {
    if (!people.met || people.relation >= BOT_RULES.giftBelow) continue
    if (cannotGift(state, people) === null)
      applyCommand(state, { type: 'gift', people: people.owner })
  }
}
