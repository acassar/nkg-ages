/**
 * Voies de réussite : données pures. Elles s'ouvrent à l'Antiquité ; la partie est gagnée par la
 * première dont toutes les conditions tiennent `years` années de suite. Une condition perdue
 * remet le décompte à zéro.
 */
import type { EraId } from './eras'
import { INVENTION_KINDS } from './inventions'

export type VictoryFact =
  | 'inventions'
  | 'temples'
  /** Part des terres émergées que tient la tribu, en pour cent. */
  | 'land'
  | 'cities'
  /** Peuples voisins alliés ; il faut tous ceux qu'on peut atteindre. */
  | 'allies'
  | 'works'
  | 'wonders'

export interface VictoryNeed {
  fact: VictoryFact
  /** Au moins. Pour `allies`, tous les voisins à portée s'ils sont plus nombreux. */
  atLeast: number
}

export type VictoryId = 'savoir' | 'territoire' | 'concorde' | 'batisseurs'

export interface VictoryRules {
  id: VictoryId
  name: string
  /** Le titre de l'écran de fin. */
  title: string
  /** Ce qu'on retiendra du peuple, à la suite de son nom. */
  story: string
  /** Années de suite pendant lesquelles les conditions doivent tenir. */
  years: number
  needs: readonly VictoryNeed[]
}

/** L'ère à partir de laquelle les voies comptent. */
export const VICTORY_ERA: EraId = 'antiquite'

export const VICTORIES: readonly VictoryRules[] = [
  {
    id: 'savoir',
    name: 'Les sages',
    title: 'Le peuple des sages',
    story: 'a percé tout ce que son temps pouvait savoir, et ses temples le transmettent.',
    // Les savoirs et les temples viennent tôt : c'est la durée qui met cette voie au rang des autres.
    years: 30,
    needs: [
      { fact: 'inventions', atLeast: INVENTION_KINDS.length },
      { fact: 'temples', atLeast: 5 },
    ],
  },
  {
    id: 'territoire',
    name: 'L’empire',
    title: 'L’empire',
    story: 'tient un pays si vaste que ses voisins le prennent pour le monde entier.',
    years: 10,
    needs: [
      { fact: 'land', atLeast: 20 },
      { fact: 'cities', atLeast: 20 },
    ],
  },
  {
    id: 'concorde',
    name: 'La concorde',
    title: 'La grande concorde',
    story: 'a fait de chaque voisin un allié : on vient de loin parler à ses anciens.',
    years: 15,
    needs: [
      { fact: 'allies', atLeast: 1 },
      { fact: 'cities', atLeast: 20 },
    ],
  },
  {
    id: 'batisseurs',
    name: 'Les bâtisseurs',
    title: 'Le peuple bâtisseur',
    story: 'laisse des murs, des aqueducs et des temples que les siècles n’effaceront pas.',
    years: 10,
    needs: [
      { fact: 'works', atLeast: 40 },
      { fact: 'wonders', atLeast: 1 },
    ],
  },
]

export const victoryRules = (id: VictoryId): VictoryRules => VICTORIES.find((v) => v.id === id)!
