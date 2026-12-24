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

/**
 * La fin se dispute : une voie tenue assez longtemps se sait. Le plus fort voisin devient un
 * rival, et lui comme les autres non alliés veulent la faire échouer (raids sur ce qui la
 * porte, exigences de tribut). Pour la concorde,
 * ce sont les alliés qui mettent la tribu à l'épreuve.
 */
export const CONTEST_RULES = {
  /** Mois tenus avant que les voisins réagissent. */
  afterMonths: 12,
  /**
   * Voie déjà disputée dont une condition tombe : mois pour la rétablir avant de tout perdre.
   * La voie reste disputée pendant ce temps : les raids qui la visent continuent.
   */
  repairMonths: 24,
  /** Raids des peuples non alliés : chance par mois (au moins), et mois entre deux. */
  raid: { chance: 0.08, cooldownMonths: 24 },
  /** Mois avant qu'un même peuple n'exige de nouveau un tribut. */
  demandSpacingMonths: 96,
  /** Paix qu'achète un tribut accordé, en mois. */
  truceMonths: 120,
  /** Concorde : les alliés demandent plus souvent, et un refus les blesse davantage. */
  allies: { chance: 1 / 24, spacingMonths: 48, refusedFactor: 2 },
} as const
