import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { CHOICE_RULES, DILEMMAS, type ChoiceId } from '@/engine/content/choices'
import { EVENT_KINDS, type EventKind } from '@/engine/content/events'
import { eventPossible, monthlyChance, pickEvent } from '@/engine/events/events'
import { createRng } from '@/engine/core/random'
import {
  applyCommand,
  cannotChoose,
  choiceEffects,
  createGame,
  step,
  storedFood,
  type GameState,
} from '@/engine/game'
import { EVENT_RULES } from '@/engine/content/events'
import { loadGame, saveGame } from '@/engine/save/save'
import { MATERIAL_CAP } from '@/engine/content/resources'
import { home } from '../home'

const options = { seed: 'choix', randomStart: false, width: 192, height: 96, secrets: false }
const kinds = Object.keys(DILEMMAS) as EventKind[]
const all = kinds.flatMap((event) => DILEMMAS[event]!.choices.map((c) => ({ event, id: c.id })))

/** Force l'événement du mois en remplaçant le premier tirage de son aléa. */
function force(g: GameState, kind: EventKind, then?: number) {
  let before = 0
  for (const k of EVENT_KINDS) {
    if (k === kind) break
    before += monthlyChance(k)
  }
  const real = g.eventRng
  const rolls = [before + 1e-9, ...(then === undefined ? [] : [then])]
  g.eventRng = { ...real, next: () => rolls.shift() ?? real.next() }
}

/** Pose la question de cet événement dans la partie `g` (neuve par défaut). */
function asked(
  event: EventKind,
  population = 40,
  food = 200,
  g: GameState = createGame(options),
): GameState {
  g.clock.tick = 5 * 12
  g.tribe.population = population
  home(g).food = food
  g.dilemma = { event, since: g.clock.tick }
  return g
}

const choose = (g: GameState, choice: ChoiceId) => applyCommand(g, { type: 'choose', choice })

describe('événements à choix : la question', () => {
  it('pose la question sans rien changer d’autre, et ne la double pas', () => {
    const g = createGame(options)
    g.clock.tick = 5 * 12
    const population = g.tribe.population
    force(g, 'maladie')
    step(g)
    expect(g.dilemma).toEqual({ event: 'maladie', since: g.clock.tick })
    expect(g.events).toContainEqual({ type: 'dilemma', event: 'maladie' })
    expect(g.tribe.population).toBeGreaterThanOrEqual(population)
    force(g, 'maladie')
    step(g)
    expect(g.events.filter((e) => e.type === 'dilemma')).toHaveLength(1)
  })

  it('une migration sur des réserves pleines ne demande rien : le troupeau s’installe', () => {
    const g = createGame(options)
    g.clock.tick = 5 * 12 + 2
    home(g).food = 10_000
    const herds = g.herds.length
    force(g, 'migration')
    step(g)
    expect(g.dilemma).toBeNull()
    expect(g.herds).toHaveLength(herds + 1)
    expect(g.events).toContainEqual(expect.objectContaining({ type: 'rare', event: 'migration' }))
  })

  it('un choix en attente écarte les autres questions, pas les autres événements', () => {
    const context = { month: 3, years: 10, researching: true, pending: true }
    for (const k of EVENT_KINDS) if (DILEMMAS[k]) expect(eventPossible(k, context)).toBe(false)
    expect(eventPossible('filon', context)).toBe(true)
    // Toujours un seul tirage d'aléa.
    const a = createRng('un')
    const b = createRng('un')
    pickEvent(context, a)
    b.next()
    expect(a.state).toBe(b.state)
  })

  it('sans réponse, la tribu fait ce qu’elle aurait fait seule', () => {
    for (const event of kinds) {
      const g = asked(event)
      for (let m = 0; m < CHOICE_RULES.months; m++) {
        expect(g.dilemma?.event).toBe(event)
        step(g)
        g.events = m === CHOICE_RULES.months - 1 ? g.events : []
      }
      expect(g.events).toContainEqual(
        expect.objectContaining({
          type: 'chosen',
          event,
          choice: DILEMMAS[event]!.fallback,
          expired: true,
        }),
      )
    }
  })

  it('le repli de chaque question est toujours possible', () => {
    for (const event of kinds) {
      const g = asked(event, 40, 0)
      expect(cannotChoose(g, DILEMMAS[event]!.fallback)).toBeNull()
    }
  })
})

describe('événements à choix : les réponses', () => {
  it('refuse sans question, hors sujet, ou sans de quoi payer', () => {
    const g = createGame(options)
    expect(choose(g, 'veiller').ok).toBe(false)
    expect(choose(asked('tempete'), 'veiller').ok).toBe(false)
    const poor = asked('maladie', 40, 10)
    expect(choose(poor, 'veiller')).toEqual({ ok: false, reason: 'Il faut 60 rations en réserve' })
    expect(poor.dilemma).not.toBeNull()
  })

  it('maladie : veiller coûte des vivres, écarter coûte des vies', () => {
    const care = asked('maladie')
    expect(choose(care, 'veiller').ok).toBe(true)
    expect(care.tribe.population).toBe(39)
    expect(storedFood(care)).toBeCloseTo(140)
    const apart = asked('maladie')
    choose(apart, 'ecarter')
    expect(apart.tribe.population).toBe(37)
    expect(storedFood(apart)).toBe(200)
  })

  it('nouveaux venus : des bras contre des vivres, ou du silex et du savoir', () => {
    const welcome = asked('nouveauxVenus')
    choose(welcome, 'accueillir')
    expect(welcome.tribe.population).toBe(43)
    expect(storedFood(welcome)).toBeCloseTo(191)
    const trade = asked('nouveauxVenus')
    applyCommand(trade, { type: 'invent', invention: 'panier' })
    const work = trade.inventions.current!
    const before = work.progress
    choose(trade, 'troquer')
    expect(trade.tribe.population).toBe(40)
    expect(trade.tribe.materials.silex).toBe(4)
    expect(trade.inventions.current!.progress).toBeCloseTo(before + 0.2 * work.work)
  })

  it('tempête : la réserve, ou les gens', () => {
    const shelter = asked('tempete')
    choose(shelter, 'abriter')
    expect(shelter.tribe.population).toBe(40)
    expect(storedFood(shelter)).toBeCloseTo(130)
    const save = asked('tempete')
    choose(save, 'sauver')
    expect(save.tribe.population).toBe(38)
    expect(storedFood(save)).toBeCloseTo(190)
  })

  it('migration : la battue remplit la réserve au risque d’un chasseur', () => {
    const lucky = asked('migration', 40, 0)
    force(lucky, 'abondance')
    lucky.eventRng = { ...lucky.eventRng, next: () => 0.99 }
    const herds = lucky.herds.length
    choose(lucky, 'battue')
    expect(storedFood(lucky)).toBeGreaterThan(0)
    expect(lucky.tribe.population).toBe(40)
    expect(lucky.herds).toHaveLength(herds)
    const unlucky = asked('migration', 40, 0)
    unlucky.eventRng = { ...unlucky.eventRng, next: () => 0 }
    choose(unlucky, 'battue')
    expect(unlucky.tribe.population).toBe(39)
  })

  it('migration : les laisser s’installer ajoute un troupeau près du camp', () => {
    const g = asked('migration')
    const herds = g.herds.length
    choose(g, 'suivre')
    expect(g.herds).toHaveLength(herds + 1)
    expect(new Set(g.herds.map((h) => h.id)).size).toBe(g.herds.length)
  })

  it('invariants : ce qui est annoncé arrive, la tribu survit, les réserves restent positives', () => {
    // Un seul monde pour tous les tirages (le générer coûte cher) : on remet à neuf ce qu'un
    // choix peut changer.
    const world = createGame(options)
    const { camps, herds, tribe } = structuredClone({
      camps: world.camps,
      herds: world.herds,
      tribe: world.tribe,
    })
    const fresh = () => Object.assign(world, structuredClone({ camps, herds, tribe }))
    fc.assert(
      fc.property(
        fc.constantFrom(...all),
        fc.integer({ min: 1, max: 300 }),
        fc.double({ min: 0, max: 2000, noNaN: true }),
        ({ event, id }, population, food) => {
          const g = asked(event, population, food, fresh())
          const rules = DILEMMAS[event]!.choices.find((c) => c.id === id)!
          const effects = choiceEffects(g, rules)
          const before = storedFood(g)
          if (!choose(g, id).ok) {
            expect(cannotChoose(g, id)).not.toBeNull()
            return
          }
          expect(g.dilemma).toBeNull()
          expect(g.tribe.population).toBeGreaterThanOrEqual(1)
          if (rules.hunterRisk === undefined)
            expect(g.tribe.population).toBe(population + effects.people)
          expect(storedFood(g)).toBeGreaterThanOrEqual(0)
          expect(Math.abs(storedFood(g) - before - effects.food)).toBeLessThanOrEqual(0.5001)
          const members = g.camps
            .filter((c) => c.owner === 1)
            .reduce((n, c) => n + (c.members ?? 0), 0)
          expect(members).toBe(g.tribe.population)
        },
      ),
      { numRuns: 60 },
    )
  })

  it('la sauvegarde garde la question en attente', () => {
    const g = asked('tempete')
    const copy = loadGame(saveGame(g))
    expect(copy.dilemma).toEqual(g.dilemma)
    choose(g, 'abriter')
    choose(copy, 'abriter')
    expect(saveGame(copy)).toEqual(saveGame(g))
  })
})

describe('événements à choix : le rythme', () => {
  it('pose la première question en moins d’une minute de jeu (mois 3), puis la ruche', () => {
    const g = createGame(options)
    for (let month = 0; month < 3; month++) step(g)
    expect(g.dilemma).toEqual({ event: 'pierres', since: 3 })
    expect(choose(g, 'ramasser').ok).toBe(true)
    expect(g.tribe.materials.silex).toBeGreaterThanOrEqual(6)
  })

  it('les sept premières années, une question tombe environ toutes les minutes', () => {
    const g = createGame(options)
    const questions: [string, number][] = []
    for (let month = 0; month < 90; month++) {
      step(g)
      if (!g.dilemma || questions.some(([, since]) => since === g.dilemma!.since)) continue
      questions.push([g.dilemma.event, g.dilemma.since])
      // Répondre tout de suite, sinon la question suivante attend.
      expect(choose(g, DILEMMAS[g.dilemma.event]!.fallback).ok).toBe(true)
    }
    // La ruche ne se pose que s'il reste de la place en réserve : on ne l'attend pas.
    const scripted = EVENT_KINDS.filter(
      (k) => EVENT_RULES[k].atMonth !== undefined && k !== 'ruche',
    )
    expect(questions.map(([k]) => k)).toEqual(expect.arrayContaining(scripted))
  })

  it('ne repose pas la même question avant dix ans', () => {
    const g = createGame(options)
    g.clock.tick = 5 * 12
    force(g, 'maladie')
    step(g)
    choose(g, 'ecarter')
    g.clock.tick += CHOICE_RULES.spacingMonths - 12
    const population = g.tribe.population
    force(g, 'maladie')
    step(g)
    expect(g.dilemma).toBeNull()
    expect(g.tribe.population).toBeGreaterThanOrEqual(population)
    g.clock.tick += 12
    force(g, 'maladie')
    step(g)
    expect(g.dilemma?.event).toBe('maladie')
  })

  it('se souvient des questions posées après une sauvegarde', () => {
    const g = createGame(options)
    for (let month = 0; month < 3; month++) step(g)
    expect(loadGame(saveGame(g)).asked).toEqual({ pierres: 3 })
  })

  it('les soucis des villages attendent l’agriculture', () => {
    const context = { month: 3, years: 10, researching: true }
    for (const k of ['rongeurs', 'querelle', 'colporteur'] as const) {
      expect(eventPossible(k, context)).toBe(false)
      expect(eventPossible(k, { ...context, era: 'neolithique' })).toBe(true)
    }
  })

  it('une maladie n’emporte jamais plus d’une poignée de gens, même d’un grand peuple', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5000 }), (population) => {
        const g = asked('maladie', population)
        for (const c of DILEMMAS.maladie!.choices)
          expect(-choiceEffects(g, c).people).toBeLessThanOrEqual(c.maxPeople!)
      }),
      { numRuns: 20 },
    )
  })
})

describe('réserve pleine', () => {
  it('un choix n’annonce pas plus de matériaux qu’il n’en entre', () => {
    const g = asked('pierres', 30)
    const rules = DILEMMAS.pierres!.choices.find((c) => c.id === 'ramasser')!
    for (const [have, gain] of [
      [0, 6],
      [MATERIAL_CAP.silex! - 2, 2],
      [MATERIAL_CAP.silex! + 50, 0],
    ] as const) {
      g.tribe.materials.silex = have
      expect(choiceEffects(g, rules).silex).toBe(gain)
    }
  })
})
