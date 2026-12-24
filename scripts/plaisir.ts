/**
 * Mesures de la sonde du plaisir : ce que vit un joueur, plutôt que ce qu'il construit.
 * Le robot joue ; on relève quand il décide, les choix que le jeu ouvre, les rencontres,
 * les raids et les morts. Les durées sont celles de la vitesse 1.
 */
import {
  cannotBuildCity,
  cannotBuildVillage,
  cannotBuy,
  cannotGift,
  cannotHuntMammoth,
  cannotRaiseColonists,
  cannotSplit,
  cannotStart,
  cannotTrade,
  applyCommand,
  eraIndex,
  ERAS,
  knowledgeEra,
  yearOfHistory,
  type EraId,
  bandsOf,
  BUYABLE_KINDS,
  createGame,
  INVENTION_KINDS,
  MONTHS_PER_SECOND,
  PLAYER,
  RELATION_RULES,
  step,
  type Command,
  type GameState,
} from '../src/engine'
import { createBot, TEMPERS, type TemperName } from '../src/bot/bot'

export const SECONDS_PER_MONTH = 1 / MONTHS_PER_SECOND[1]

/** Au-delà de ce vide, le joueur n'a fait que regarder (but : une décision toutes les 30 à 60 s). */
export const IDLE_SECONDS = 60

/** Commandes du robot qui sont des décisions (le reste n'est que réglage). */
export const DECISIONS: readonly Command['type'][] = [
  'invent',
  'moveCamp',
  'splitBand',
  'huntMammoth',
  'gift',
  'trade',
  'buy',
  'buildVillage',
  'raiseColonists',
  'relocateVillage',
  'buildCity',
  'buildWork',
  'construct',
  'payRaid',
  'fightEpidemic',
  'choose',
]

/** Périodes mesurées, en années de jeu : le début compte plus que la suite. */
export const PERIODS: readonly (readonly [number, number])[] = [
  [0, 10],
  [10, 30],
  [30, 60],
]

/** Les choix que le jeu propose à cet instant, un nom par choix (« village:12 »). */
export function openChoices(state: GameState): Set<string> {
  const open = new Set<string>()
  const { inventions, tribe } = state
  if (
    !inventions.current &&
    INVENTION_KINDS.some((k) => cannotStart(inventions, k, tribe.materials) === null)
  )
    open.add('recherche')
  for (const band of bandsOf(state)) {
    if (cannotSplit(state, band) === null) open.add(`scission:${band.id}`)
    if (cannotBuildVillage(state, band.id) === null) open.add(`village:${band.id}`)
  }
  for (const camp of state.camps)
    if (camp.owner === PLAYER && cannotHuntMammoth(state, camp) === null)
      open.add(`mammouth:${camp.id}`)
  for (const camp of state.camps)
    if (camp.owner === PLAYER && cannotRaiseColonists(state, camp) === null)
      open.add(`colons:${camp.id}`)
  if (state.dilemma) open.add(`choix:${state.dilemma.since}`)
  if (state.request) open.add(`demande:${state.request.since}`)
  if (cannotBuildCity(state) === null) open.add('cité')
  for (const people of state.peoples) {
    if (!people.met) continue
    // Un présent ne devient un choix que quand le voisin se fâche.
    if (people.relation < TEMPERS.applique.giftBelow && cannotGift(state, people) === null)
      open.add(`présent:${people.owner}`)
    if (cannotTrade(state, people) === null) open.add(`échange:${people.owner}`)
    if (BUYABLE_KINDS.some((k) => cannotBuy(state, people, k) === null))
      open.add(`achat:${people.owner}`)
  }
  for (const party of state.raids) open.add(`raid:${party.id}`)
  return open
}

/** La famille d'un choix : « village:12 » → « village ». */
export const familyOf = (choice: string) => choice.split(':')[0]!

/**
 * Manières de jouer : le robot décide chaque mois ; le lent, une fois tous les trois ans ; le
 * passif, jamais. Les deux derniers montrent ce que voit un joueur qui traîne (date, savoirs).
 */
export const STYLES = { applique: 1, lent: 36, passif: 0 } as const
export type Style = keyof typeof STYLES

/** Années de jeu au bout desquelles on compte les savoirs secrets révélés. */
export const REVEAL_YEARS = 2

export interface Game {
  /** Savoirs secrets révélés dans les `REVEAL_YEARS` premières années. */
  earlyReveals: number
  /** Année historique et ère de la tribu à la fin de la partie. */
  lastYear: number
  lastEra: EraId
  seed: string
  /** Mois joués (moins que prévu après une défaite). */
  months: number
  defeat: boolean
  /** Mois de chaque décision du robot. */
  decisions: number[]
  /** Mois où un choix s'est ouvert (un échange ou un achat ne compte qu'à sa première fois). */
  offers: { month: number; kind: string }[]
  firstMeeting: number | null
  meetings: number
  /** Troupes de pillards vues, et ce qu'elles sont devenues. */
  raids: number
  /** Grandes chasses tentées et réussies. */
  mammoths: { tried: number; won: number }
  raidOutcomes: { pillaged: number; repelled: number; paid: number; escaped: number }
  famineMonths: number
  /** Villages et cités du joueur à la fin de la partie. */
  villages: number
  /** Mois passés avec des voisins connus, et ceux où ils étaient hostiles (un par voisin). */
  neighbours: { months: number; hostile: number }
  /** Gens perdus : en tout (baisses d'un mois sur l'autre), et par cause quand on la connaît. */
  deaths: { total: number; raids: number; hunt: number; sickness: number; epidemic: number }
  epidemics: number
}

export function play(
  seed: string,
  years: number,
  style: Style = 'applique',
  temper: TemperName = 'applique',
): Game {
  const state = createGame({ seed, randomStart: true })
  const game: Game = {
    earlyReveals: 0,
    lastYear: yearOfHistory(state),
    lastEra: knowledgeEra(state.inventions),
    seed,
    months: 0,
    defeat: false,
    decisions: [],
    offers: [],
    firstMeeting: null,
    meetings: 0,
    raids: 0,
    mammoths: { tried: 0, won: 0 },
    raidOutcomes: { pillaged: 0, repelled: 0, paid: 0, escaped: 0 },
    famineMonths: 0,
    villages: 0,
    neighbours: { months: 0, hostile: 0 },
    deaths: { total: 0, raids: 0, hunt: 0, sickness: 0, epidemic: 0 },
    epidemics: 0,
  }
  const bot = createBot(
    seed,
    (s, command) => {
      const result = applyCommand(s, command)
      if (result.ok && DECISIONS.includes(command.type)) game.decisions.push(game.months)
      return result
    },
    temper,
  )
  let before = new Set<string>()
  const once = new Set<string>()
  for (let month = 0; month < years * 12; month++) {
    game.months = month
    const open = openChoices(state)
    for (const choice of open) {
      const kind = familyOf(choice)
      // L'échange revient chaque mois : ce n'est une nouveauté que la première fois.
      const recurring = kind === 'échange' || kind === 'achat'
      if (recurring ? once.has(choice) : before.has(choice)) continue
      once.add(choice)
      game.offers.push({ month, kind })
    }
    // Avant le robot : un choix qui coûte des vies les compte parmi les morts du mois.
    const population = state.tribe.population
    if (STYLES[style] > 0 && month % STYLES[style] === 0) bot.play(state)
    // Ce que le robot vient de prendre pourra se rouvrir : une recherche finie, par exemple.
    before = openChoices(state)
    step(state)
    observe(game, state, population)
    game.lastYear = yearOfHistory(state)
    game.lastEra = knowledgeEra(state.inventions)
    game.months = month + 1
    state.events.length = 0
    if (state.outcome?.type === 'defeat') {
      game.defeat = true
      break
    }
  }
  return game
}

/** Relève ce qui est arrivé pendant le mois qui vient de se jouer. */
export function observe(game: Game, state: GameState, populationBefore: number): void {
  const known = () =>
    game.deaths.raids + game.deaths.hunt + game.deaths.sickness + game.deaths.epidemic
  const knownBefore = known()
  for (const e of state.events) {
    if (e.type === 'discovered' && game.months < REVEAL_YEARS * 12) game.earlyReveals++
    if (e.type === 'peopleMet') {
      game.meetings++
      game.firstMeeting ??= game.months
    } else if (e.type === 'raidComing') game.raids++
    else if (e.type === 'raid') {
      game.raidOutcomes[e.repelled ? 'repelled' : 'pillaged']++
      game.deaths.raids += e.killed
    } else if (e.type === 'epidemicEnded') {
      game.epidemics++
      game.deaths.epidemic += e.killed
    } else if (e.type === 'raidPaid') game.raidOutcomes.paid++
    else if (e.type === 'raidEscaped') game.raidOutcomes.escaped++
    else if (e.type === 'hunterKilled') game.deaths.hunt++
    else if (e.type === 'mammothHunt') {
      game.mammoths.tried++
      game.mammoths.won += e.success ? 1 : 0
      game.deaths.hunt += e.killed
    } else if (e.type === 'chosen' && e.event === 'maladie') game.deaths.sickness -= e.people
  }
  if (state.camps.some((c) => c.owner === PLAYER && (c.larder?.starvingMonths ?? 0) > 0))
    game.famineMonths++
  game.villages = state.camps.filter((c) => c.owner === PLAYER && c.village).length
  for (const people of state.peoples) {
    if (!people.met || people.tribe.population <= 0) continue
    game.neighbours.months++
    if (people.relation <= RELATION_RULES.raidBelow) game.neighbours.hostile++
  }
  // La baisse nette cache les morts que les naissances du mois compensent : au moins les
  // morts dont on connaît la cause.
  const drop = populationBefore - state.tribe.population
  game.deaths.total += Math.max(0, drop, known() - knownBefore)
}

export interface Idle {
  /** Nombre de vides entre deux décisions, médiane et 90e centile, en secondes. */
  median: number
  p90: number
  longest: number
  /** Part du temps passée dans un vide de plus de IDLE_SECONDS. */
  idleShare: number
  /** Décisions par minute. */
  perMinute: number
}

/**
 * Temps sans décision entre les mois `from` et `to` : les vides entre deux mois où le joueur
 * décide, bords compris. Plusieurs décisions le même mois n'en font qu'une.
 */
export function idleTime(decisions: readonly number[], from: number, to: number): Idle {
  const inside = [...new Set(decisions.filter((m) => m >= from && m < to))].sort((a, b) => a - b)
  const marks = [from, ...inside, to]
  const gaps = marks
    .slice(1)
    .map((m, i) => (m - marks[i]!) * SECONDS_PER_MONTH)
    .filter((g) => g > 0)
    .sort((a, b) => a - b)
  const seconds = (to - from) * SECONDS_PER_MONTH
  const at = (q: number) => gaps[Math.min(gaps.length - 1, Math.floor(q * gaps.length))] ?? 0
  return {
    median: at(0.5),
    p90: at(0.9),
    longest: gaps.at(-1) ?? 0,
    idleShare: seconds > 0 ? gaps.filter((g) => g > IDLE_SECONDS).reduce(sum, 0) / seconds : 0,
    perMinute: seconds > 0 ? (inside.length * 60) / seconds : 0,
  }
}

const sum = (a: number, b: number) => a + b
const mean = (values: number[]) => (values.length > 0 ? values.reduce(sum, 0) / values.length : 0)
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? null
const round = (n: number) => Math.round(n * 10) / 10

/** Ce que voit un joueur qui traîne : la date et les savoirs révélés. */
export function summarizeSlow(games: readonly Game[]) {
  return {
    'savoirs révélés en 2 ans': round(mean(games.map((g) => g.earlyReveals))),
    'année finale (médiane)': Math.round(median(games.map((g) => g.lastYear)) ?? 0),
    'année finale la plus tardive': Math.round(Math.max(...games.map((g) => g.lastYear))),
    // La date a dépassé l'horizon de l'ère de la tribu : à ne jamais voir.
    'parties à date hors de leur ère': games.filter(
      (g) => g.lastYear >= ERAS[eraIndex(g.lastEra)]!.horizonYear,
    ).length,
    défaites: games.filter((g) => g.defeat).length,
  }
}

/** Ce que change le tempérament : les voisins rencontrés, les raids et les morts. */
export function summarizeTemper(games: readonly Game[]) {
  return {
    'voisins rencontrés': round(mean(games.map((g) => g.meetings))),
    raids: round(mean(games.map((g) => g.raids))),
    'raids pillés': round(mean(games.map((g) => g.raidOutcomes.pillaged))),
    'raids payés': round(mean(games.map((g) => g.raidOutcomes.paid))),
    'morts aux raids': round(mean(games.map((g) => g.deaths.raids))),
    'mois de famine': round(mean(games.map((g) => g.famineMonths))),
    défaites: games.filter((g) => g.defeat).length,
  }
}

/** Le tableau de la sonde : des moyennes par partie, période par période. */
export function summarize(games: readonly Game[]) {
  const periods: Record<string, Record<string, number>> = {}
  for (const [start, end] of PERIODS) {
    const from = start * 12
    // Les parties finies avant la période ne la tirent pas vers le bas.
    const alive = games.filter((g) => g.months > from)
    if (alive.length === 0) continue
    const spans = alive.map((g) => {
      const to = Math.min(end * 12, g.months)
      const offers = g.offers.filter((o) => o.month >= from && o.month < to)
      return {
        idle: idleTime(g.decisions, from, to),
        offers: (offers.length * 60) / ((to - from) * SECONDS_PER_MONTH),
      }
    })
    periods[`ans ${start} à ${end}`] = {
      'vide médian (s)': round(mean(spans.map((s) => s.idle.median))),
      'vide p90 (s)': round(mean(spans.map((s) => s.idle.p90))),
      'plus long vide (s)': round(mean(spans.map((s) => s.idle.longest))),
      'temps en vide > 60 s (%)': Math.round(mean(spans.map((s) => s.idle.idleShare)) * 100),
      'décisions / min': round(mean(spans.map((s) => s.idle.perMinute))),
      'choix ouverts / min': round(mean(spans.map((s) => s.offers))),
    }
  }
  const offers: Record<string, number> = {}
  for (const g of games)
    for (const o of g.offers) offers[o.kind] = (offers[o.kind] ?? 0) + 1 / games.length
  for (const kind of Object.keys(offers)) offers[kind] = round(offers[kind]!)
  const met = games.filter((g) => g.firstMeeting !== null)
  return {
    parties: games.length,
    défaites: games.filter((g) => g.defeat).length,
    périodes: periods,
    'choix ouverts par partie': offers,
    rencontres: {
      'parties avec un voisin rencontré (%)': Math.round((met.length / games.length) * 100),
      'première rencontre (an, médiane)': median(met.map((g) => round(g.firstMeeting! / 12))),
      'voisins rencontrés par partie': round(mean(games.map((g) => g.meetings))),
    },
    'chasses au mammouth par partie': {
      tentées: round(mean(games.map((g) => g.mammoths.tried))),
      réussies: round(mean(games.map((g) => g.mammoths.won))),
    },
    'raids par partie': round(mean(games.map((g) => g.raids))),
    'issue des raids par partie': {
      pillés: round(mean(games.map((g) => g.raidOutcomes.pillaged))),
      repoussés: round(mean(games.map((g) => g.raidOutcomes.repelled))),
      payés: round(mean(games.map((g) => g.raidOutcomes.paid))),
      semés: round(mean(games.map((g) => g.raidOutcomes.escaped))),
    },
    'mois de famine par partie': round(mean(games.map((g) => g.famineMonths))),
    'villages à la fin (médiane)': median(games.map((g) => g.villages)),
    'temps avec un voisin hostile (%)': Math.round(
      (games.reduce((n, g) => n + g.neighbours.hostile, 0) /
        Math.max(
          1,
          games.reduce((n, g) => n + g.neighbours.months, 0),
        )) *
        100,
    ),
    'morts par partie': {
      total: round(mean(games.map((g) => g.deaths.total))),
      'aux raids': round(mean(games.map((g) => g.deaths.raids))),
      'à la chasse': round(mean(games.map((g) => g.deaths.hunt))),
      'de maladie': round(mean(games.map((g) => g.deaths.sickness))),
      'd’épidémie': round(mean(games.map((g) => g.deaths.epidemic))),
    },
  }
}
