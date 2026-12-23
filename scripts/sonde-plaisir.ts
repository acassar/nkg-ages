/**
 * Sonde du plaisir : le robot joue des parties, et l'on mesure le temps sans décision, les
 * choix ouverts, les rencontres, les raids et les morts (scripts/plaisir.ts).
 * Usage : pnpm plaisir [parties] [années]. Écrit ci-out/plaisir.json et des tableaux.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { play, summarize } from './plaisir'

const GAMES = Number(process.argv[2] ?? 40)
const YEARS = Number(process.argv[3] ?? 60)

const games = Array.from({ length: GAMES }, (_, i) => play(`sonde-${i}`, YEARS))
const report = summarize(games)
mkdirSync('ci-out', { recursive: true })
writeFileSync('ci-out/plaisir.json', JSON.stringify({ ...report, games }, null, 2))

const { périodes, 'choix ouverts par partie': choix, ...rest } = report
console.log(`${GAMES} parties de ${YEARS} ans, durées à la vitesse 1`)
console.table(périodes)
console.log('Choix ouverts par partie :')
console.table(choix)
console.log(JSON.stringify(rest, null, 2))
