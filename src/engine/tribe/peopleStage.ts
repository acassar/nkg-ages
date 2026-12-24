import { PEOPLE_PROGRESS, type PeopleStage } from '../content/peoples'

/** L’étape de progrès d’un peuple voisin au mois `tick`. */
export function peopleStage(tick: number): PeopleStage {
  let stage = PEOPLE_PROGRESS[0]!
  for (const s of PEOPLE_PROGRESS) if (tick >= s.fromYear * 12) stage = s
  return stage
}
