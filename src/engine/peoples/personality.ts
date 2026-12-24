import { PERSONALITY_KINDS, type PersonalityKind } from '../content/personalities'
import { createRng } from '../core/random'

/**
 * Caractère du peuple de ce numéro de propriétaire. Les caractères sont mélangés selon la
 * graine : les premiers voisins d'un monde sont donc tous différents.
 */
export function personalityKind(seed: string, owner: number): PersonalityKind {
  const rng = createRng(`caracteres:${seed}`)
  const deck = [...PERSONALITY_KINDS]
  for (let i = deck.length - 1; i > 0; i--) {
    const j = rng.int(0, i)
    ;[deck[i], deck[j]] = [deck[j]!, deck[i]!]
  }
  return deck[Math.abs(owner) % deck.length]!
}
