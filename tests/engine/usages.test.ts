import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import {
  applyCommand,
  campDefense,
  cannotFeast,
  createGame,
  createUsage,
  feastCost,
  inventionBoost,
  larderOf,
  PLAYER,
  step,
  storedFood,
  USAGE_RULES,
  wearOut,
} from '@/engine'
import { loadGame, saveGame } from '@/engine/save/save'
import { MATERIAL_USES } from '@/engine/content/usages'

const game = () => createGame({ seed: 'usages', randomStart: false, width: 192, height: 96 })

describe('usure des outils et des armes', () => {
  const stock = fc.integer({ min: 0, max: 600 })

  it('ne descend jamais sous le fond de réserve et reste entre 0 et 1', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...MATERIAL_USES),
        stock,
        stock,
        stock,
        fc.integer({ min: 0, max: 5000 }),
        fc.boolean(),
        (use, silex, cuivre, etain, population, bronze) => {
          const materials = { silex, cuivre, etain }
          const usage = { ...createUsage(), use }
          wearOut(usage, materials, population, bronze)
          for (const kind of ['silex', 'cuivre', 'etain'] as const) {
            const before = { silex, cuivre, etain }[kind]
            expect(materials[kind]).toBeGreaterThanOrEqual(
              Math.min(before, USAGE_RULES.keep[kind]!) - 1e-9,
            )
            expect(materials[kind]).toBeLessThanOrEqual(before)
          }
          for (const share of [usage.power, usage.bronze]) {
            expect(share).toBeGreaterThanOrEqual(0)
            expect(share).toBeLessThanOrEqual(1)
          }
          if (use === 'garder') expect(materials).toEqual({ silex, cuivre, etain })
          if (!bronze) expect([materials.cuivre, materials.etain]).toEqual([cuivre, etain])
        },
      ),
    )
  })

  it('équipe en proportion de ce qui reste', () => {
    const materials = { silex: USAGE_RULES.keep.silex! + 1 }
    const usage = { ...createUsage(), use: 'outils' as const }
    wearOut(usage, materials, USAGE_RULES.peoplePerUnit.silex * 4, false)
    expect(usage.power).toBeCloseTo(0.25)
    expect(materials.silex).toBeCloseTo(USAGE_RULES.keep.silex!)
  })
})

describe('consigne des matériaux', () => {
  it('les outils font avancer les savoirs, les armes renforcent la défense, après un mois', () => {
    const state = game()
    state.tribe.materials.silex = 300
    const camp = state.camps.find((c) => c.owner === PLAYER)!
    const boost = inventionBoost(state)
    const defense = campDefense(state, camp)

    expect(applyCommand(state, { type: 'setMaterialUse', use: 'outils' }).ok).toBe(true)
    expect(inventionBoost(state)).toBe(boost)
    const kept = game()
    kept.tribe.materials.silex = 300
    step(state)
    step(kept)
    expect(inventionBoost(state)).toBeGreaterThan(boost)
    expect(state.tribe.materials.silex).toBeLessThan(kept.tribe.materials.silex!)

    applyCommand(state, { type: 'setMaterialUse', use: 'armes' })
    step(state)
    expect(campDefense(state, camp)).toBeGreaterThan(defense * 1.3)
  })

  it('refuse un usage inconnu', () => {
    expect(applyCommand(game(), { type: 'setMaterialUse', use: 'rien' as never }).ok).toBe(false)
  })

  it('se sauvegarde', () => {
    const state = game()
    state.tribe.materials.silex = 300
    applyCommand(state, { type: 'setMaterialUse', use: 'armes' })
    step(state)
    expect(loadGame(saveGame(state)).usage).toEqual(state.usage)
  })
})

describe('grande fête', () => {
  const rich = () => {
    const state = game()
    state.tribe.materials.silex = 300
    for (const camp of state.camps) if (camp.owner === PLAYER) larderOf(camp).food = 200
    return state
  }

  it('prend silex et vivres, amène des gens, puis attend des années', () => {
    const state = rich()
    const population = state.tribe.population
    const food = storedFood(state)
    const cost = feastCost(population)
    expect(applyCommand(state, { type: 'feast' }).ok).toBe(true)
    expect(state.tribe.materials.silex).toBe(300 - cost.silex)
    expect(storedFood(state)).toBeCloseTo(food - cost.food)
    expect(state.tribe.population).toBeGreaterThan(population)
    const members = state.camps
      .filter((c) => c.owner === PLAYER)
      .reduce((sum, c) => sum + (c.members ?? 0), 0)
    expect(members).toBe(state.tribe.population)
    expect(cannotFeast(state)).toMatch(/avant la prochaine/)
    expect(applyCommand(state, { type: 'feast' }).ok).toBe(false)
  })

  it('n’a pas lieu sans silex ou sans vivres', () => {
    const state = rich()
    state.tribe.materials.silex = 0
    expect(cannotFeast(state)).toMatch(/silex/)
    state.tribe.materials.silex = 300
    for (const camp of state.camps) if (camp.owner === PLAYER) larderOf(camp).food = 0
    expect(cannotFeast(state)).toMatch(/rations/)
  })
})
