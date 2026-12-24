/**
 * Sonde du plaisir : le robot joue des parties, et l'on mesure le temps sans décision, les
 * choix ouverts, les rencontres, les raids et les morts (scripts/plaisir.ts).
 * Des robots lent et passif jouent quelques parties de plus, pour la date et les savoirs ;
 * des robots prudent, explorateur et guerrier, pour les voisins et les raids.
 * Usage : pnpm plaisir [parties] [années]. Écrit ci-out/plaisir.json et des tableaux.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { TEMPERS, type TemperName } from '../src/bot/bot'
import { play, summarize, summarizeSlow, summarizeTemper } from './plaisir'

const GAMES = Number(process.argv[2] ?? 40)
const YEARS = Number(process.argv[3] ?? 60)

const games = Array.from({ length: GAMES }, (_, i) => play(`sonde-${i}`, YEARS))
const report = summarize(games)
const slow = Object.fromEntries(
  (['applique', 'lent', 'passif'] as const).map((style) => {
    const seeds = games.slice(0, Math.ceil(GAMES / 4)).map((g) => g.seed)
    const played =
      style === 'applique' ? games.slice(0, seeds.length) : seeds.map((s) => play(s, YEARS, style))
    return [style, summarizeSlow(played)]
  }),
)
const tempers = Object.fromEntries(
  (Object.keys(TEMPERS) as TemperName[]).map((temper) => {
    const seeds = games.slice(0, Math.ceil(GAMES / 4)).map((g) => g.seed)
    const played =
      temper === 'applique'
        ? games.slice(0, seeds.length)
        : seeds.map((s) => play(s, YEARS, 'applique', temper))
    return [temper, summarizeTemper(played)]
  }),
)
mkdirSync('ci-out', { recursive: true })
writeFileSync(
  'ci-out/plaisir.json',
  JSON.stringify({ ...report, rythmes: slow, tempéraments: tempers, games }, null, 2),
)

const { périodes, 'choix ouverts par partie': choix, ...rest } = report
console.log(`${GAMES} parties de ${YEARS} ans, durées à la vitesse 1`)
console.table(périodes)
console.log('Choix ouverts par partie :')
console.table(choix)
console.log(JSON.stringify(rest, null, 2))
console.log('Date et savoirs selon la manière de jouer :')
console.table(slow)
console.log('Ce que change le tempérament :')
console.table(tempers)
