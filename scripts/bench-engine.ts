/**
 * Mesure du moteur sans affichage, sur une partie normale jouée uniquement par des IA : le
 * joueur automatique de la sonde (src/bot/bot.ts) mène la tribu, les peuples voisins vivent
 * leur vie. Chaque pas fait ce que fait l'hôte en jeu : le joueur décide en début de mois,
 * le moteur avance d'une semaine, puis la vue est construite et publiée.
 * Second scénario, pour le pire coût des chemins : une bande que l'on envoie sans cesse aux
 * quatre coins de la carte, à travers le brouillard (chaque arrêt relance un ordre).
 * Usage : pnpm bench [années]. Échoue si le budget est dépassé.
 * Ces mesures vivent ici, hors couverture : sous Vitest, la couverture v8 multiplie le coût
 * d'un pas par dix et le rendait instable d'une CI à l'autre.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import {
  advance,
  applyCommand,
  clearDirty,
  createGame,
  PLAYER,
  STEPS_PER_MONTH,
} from '../src/engine'
import { buildGameView } from '../src/views/selectors'
import { createBot } from '../src/bot/bot'

const SEED = 'banc-essai'
const YEARS = Number(process.argv[2] ?? 100)
/** Pas moyen du moteur, pire pas (préchauffage du JIT compris : marge pour la CI). */
const BUDGET_STEP_MS = 2
const BUDGET_WORST_STEP_MS = 30
/** Décisions du joueur automatique, une fois par mois (il lit l'état, envoie des commandes). */
const BUDGET_WORST_BOT_MS = 30
/** Mois moyen : les pas du mois et les décisions du joueur automatique. */
const BUDGET_MONTH_MS = 5
/** Ordre le plus coûteux (recherche de chemin à travers la carte). */
const BUDGET_WORST_ORDER_MS = 30
/** Pas du second scénario, la bande envoyée au loin. */
const FAR_STEPS = 2000 * STEPS_PER_MONTH
/** Vue publiée à chaque pas (sélecteurs) : moyenne. */
const BUDGET_VIEW_MS = 2
const BUDGET_WORLD_MS = 1500

const t0 = performance.now()
const game = createGame({ seed: SEED, randomStart: false })
const worldMs = performance.now() - t0
buildGameView(game, true)
clearDirty(game)

const bot = createBot(SEED)
const steps = YEARS * 12 * STEPS_PER_MONTH
let stepTotal = 0
let worstStepMs = 0
let botTotal = 0
let worstBotMs = 0
let viewTotal = 0
let worstViewMs = 0
for (let i = 0; i < steps; i++) {
  if (game.clock.step === 0) {
    const t = performance.now()
    bot.play(game)
    const d = performance.now() - t
    botTotal += d
    worstBotMs = Math.max(worstBotMs, d)
  }
  let t = performance.now()
  advance(game)
  let d = performance.now() - t
  stepTotal += d
  worstStepMs = Math.max(worstStepMs, d)
  t = performance.now()
  buildGameView(game)
  clearDirty(game)
  d = performance.now() - t
  viewTotal += d
  worstViewMs = Math.max(worstViewMs, d)
}
const months = YEARS * 12
const stepMs = stepTotal / steps
const viewMs = viewTotal / steps
const monthMs = (stepTotal + botTotal) / months

// Second scénario : la bande part vers des coins lointains, à travers le brouillard ; chaque
// arrêt (arrivée ou renoncement) relance un ordre, pour mesurer les recalculs de chemin.
const far = createGame({ seed: SEED, randomStart: false })
const band = far.camps[0]!
const { width, height } = far.world
const targets = [
  [width * 0.1, height * 0.1],
  [width * 0.9, height * 0.8],
  [width * 0.5, height * 0.5],
  [width * 0.05, height * 0.9],
] as const
let orders = 0
let worstOrderMs = 0
let worstFarStepMs = 0
const sendNext = () => {
  const [x, y] = targets[orders++ % targets.length]!
  const t = performance.now()
  applyCommand(far, { type: 'moveCamp', campId: band.id, x, y })
  worstOrderMs = Math.max(worstOrderMs, performance.now() - t)
}
for (let i = 0; i < FAR_STEPS; i++) {
  if (!band.target) sendNext()
  const t = performance.now()
  advance(far)
  clearDirty(far)
  worstFarStepMs = Math.max(worstFarStepMs, performance.now() - t)
}

const round = (x: number, digits = 2) => Number(x.toFixed(digits))
const report = {
  world: `${game.world.width} × ${game.world.height}`,
  worldMs: round(worldMs, 1),
  years: YEARS,
  steps,
  stepMs: round(stepMs, 4),
  worstStepMs: round(worstStepMs),
  monthMs: round(monthMs, 3),
  botMs: round(botTotal / months, 3),
  worstBotMs: round(worstBotMs),
  viewMs: round(viewMs, 3),
  worstViewMs: round(worstViewMs),
  // Où en est la partie : de quoi voir qu'elle a vraiment été jouée.
  population: Math.round(game.tribe.population),
  playerCamps: game.camps.filter((c) => c.owner === PLAYER).length,
  inventions: Object.keys(game.inventions.ranks).length,
  peoplesAlive: game.peoples.filter((p) => p.tribe.population > 0).length,
  peoplesCamps: game.camps.filter((c) => c.owner !== PLAYER).length,
  territoryCells: game.territory.ownedCount,
  outcome: game.outcome?.type ?? null,
  farSteps: FAR_STEPS,
  farOrders: orders,
  worstOrderMs: round(worstOrderMs),
  worstFarStepMs: round(worstFarStepMs),
}
mkdirSync('ci-out', { recursive: true })
writeFileSync('ci-out/bench-engine.json', JSON.stringify(report, null, 2))
console.log(report)
if (
  stepMs > BUDGET_STEP_MS ||
  worstStepMs > BUDGET_WORST_STEP_MS ||
  monthMs > BUDGET_MONTH_MS ||
  worstOrderMs > BUDGET_WORST_ORDER_MS ||
  worstFarStepMs > BUDGET_WORST_STEP_MS ||
  worstBotMs > BUDGET_WORST_BOT_MS ||
  viewMs > BUDGET_VIEW_MS ||
  worldMs > BUDGET_WORLD_MS
) {
  console.error(
    `Budget dépassé : pas ≤ ${BUDGET_STEP_MS} ms (pire ≤ ${BUDGET_WORST_STEP_MS} ms), ` +
      `mois ≤ ${BUDGET_MONTH_MS} ms, ordre ≤ ${BUDGET_WORST_ORDER_MS} ms, ` +
      `joueur automatique ≤ ${BUDGET_WORST_BOT_MS} ms par mois, vue ≤ ${BUDGET_VIEW_MS} ms, ` +
      `monde ≤ ${BUDGET_WORLD_MS} ms`,
  )
  process.exit(1)
}
