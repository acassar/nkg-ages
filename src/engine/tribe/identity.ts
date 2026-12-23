import {
  EMBLEMS,
  IDENTITY_RULES,
  PEOPLE_COLORS,
  PEOPLE_NAME_IDEAS,
  type Emblem,
  type PeopleColor,
} from '../content/identity'
import { createRng } from '../core/random'

/** Le peuple du joueur tel qu'il s'est nommé. */
export interface Identity {
  name: string
  color: PeopleColor
  emblem: Emblem
}

/**
 * Identité valide à partir d'un choix peut-être incomplet ou abîmé (vieille sauvegarde,
 * nom vide ou trop long, couleur inconnue).
 */
export function identityOf(chosen: Partial<Identity> | undefined): Identity {
  const name = Array.from(
    String(chosen?.name ?? '')
      .replace(/\s+/g, ' ')
      .trim(),
  )
    .slice(0, IDENTITY_RULES.maxName)
    .join('')
    .trim()
  const color = chosen?.color
  const emblem = chosen?.emblem
  return {
    name: name || PEOPLE_NAME_IDEAS[0]!,
    color: color && Object.hasOwn(PEOPLE_COLORS, color) ? color : 'vermillon',
    emblem: emblem && Object.hasOwn(EMBLEMS, emblem) ? emblem : 'soleil',
  }
}

/**
 * Un nom de la liste que personne ne porte, choisi par la graine et la clé (le campement).
 * Toute la liste prise : un nom revient, suivi d'un numéro. Un tirage à part, qui ne dérange
 * aucun autre aléa de la partie.
 */
export function pickName(
  names: readonly string[],
  taken: ReadonlySet<string>,
  seed: string,
): string {
  const rng = createRng(`nom:${seed}`)
  for (let turn = 1; ; turn++) {
    const free = names.map((n) => (turn === 1 ? n : `${n} ${turn}`)).filter((n) => !taken.has(n))
    if (free.length > 0) return rng.pick(free)
  }
}
