import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { VILLAGE_RULES } from '@/engine/content/villages'
import {
  applyCommand,
  cannotBuildVillage,
  cannotRaiseColonists,
  colonistDemand,
  colonistFoodNeed,
  createGame,
  cropsOf,
  foodCapacity,
  step,
  type GameState,
} from '@/engine/game'
import { PLAYER } from '@/engine/territory/territory'
import { home } from '../home'
import { createLarder } from '@/engine/tribe/tribe'
import type { Camp } from '@/engine/game'

/** Ajoute une bande de 12 colons du joueur, arrêtée là, avec 200 rations. */
function pushBand(g: GameState, x: number, y: number): Camp {
  const band: Camp = {
    id: g.nextId++,
    owner: PLAYER,
    x,
    y,
    members: 12,
    larder: createLarder(200),
    target: null,
    path: [],
    plannedFog: 0,
    patience: 0,
  }
  g.camps.push(band)
  g.tribe.population += 12
  return band
}

const options = { seed: 'village', randomStart: false, width: 192, height: 96, rareEvents: false }

/** Partie où la tribu sait cultiver, assez nombreuse et nourrie pour un village. */
function farmers(): GameState {
  const g = createGame(options)
  g.inventions.ranks.agriculture = 'E'
  g.tribe.population = 40
  home(g).food = 200
  return g
}

describe('villages', () => {
  it('il faut l’agriculture, assez de colons et de vivres', () => {
    const g = createGame(options)
    expect(cannotBuildVillage(g)).toBe("Il faut d'abord : Agriculture")
    g.inventions.ranks.agriculture = 'E'
    g.camps[0]!.members = VILLAGE_RULES.minSettlers - 1
    expect(cannotBuildVillage(g)).toMatch(/personnes/)
    g.camps[0]!.members = VILLAGE_RULES.minSettlers
    home(g).food = VILLAGE_RULES.foodCost - 1
    expect(cannotBuildVillage(g)).toMatch(/rations/)
    home(g).food = VILLAGE_RULES.foodCost
    expect(cannotBuildVillage(g)).toBeNull()
  })

  it('bâtir un village coûte des vivres ; il n’y a plus de bande à fixer ensuite', () => {
    const g = farmers()
    expect(applyCommand(g, { type: 'buildVillage' })).toEqual({ ok: true })
    expect(g.camps[0]!.village).toBe(true)
    expect(home(g).food).toBe(200 - VILLAGE_RULES.foodCost)
    expect(applyCommand(g, { type: 'buildVillage' })).toMatchObject({ ok: false })
  })

  it('aucun quota pour la tribu : chaque bande de colons assez loin des villages se fixe', () => {
    // C'est le quota d'un village pour 40 habitants qui retenait les bandes nomades 20 ans.
    const g = farmers()
    applyCommand(g, { type: 'buildVillage' })
    const village = g.camps[0]!
    const near = pushBand(g, village.x + VILLAGE_RULES.foundDistance - 1, village.y)
    const far = pushBand(g, village.x, village.y + VILLAGE_RULES.foundDistance)
    expect(cannotBuildVillage(g, near.id)).toMatch(/Trop près/)
    expect(cannotBuildVillage(g, far.id)).toBeNull()
    // Sans bande désignée, c'est la plus ancienne qui le peut qui se fixe.
    expect(applyCommand(g, { type: 'buildVillage' })).toEqual({ ok: true })
    expect(far.village).toBe(true)
    expect(near.village).toBeFalsy()
  })

  it('passé quelques foyers, chaque nouveau départ coûte plus cher', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 60 }), (n) => {
        const now = colonistDemand(n)
        const next = colonistDemand(n + 1)
        if (n < VILLAGE_RULES.freeSettlements) {
          expect(next).toEqual({ minVillage: VILLAGE_RULES.colonistMinVillage, outfit: 0 })
        } else {
          expect(next.minVillage).toBeGreaterThan(now.minVillage)
          expect(next.outfit).toBeGreaterThan(now.outfit)
        }
      }),
    )
  })

  it('un peuple étendu doit un village plus peuplé, et paie l’équipement des colons', () => {
    const g = farmers()
    applyCommand(g, { type: 'buildVillage' })
    const village = g.camps[0]!
    for (let i = 1; i <= VILLAGE_RULES.freeSettlements; i++) pushBand(g, 10 + i, 10)
    const { minVillage, outfit } = colonistDemand(VILLAGE_RULES.freeSettlements + 1)
    village.members = minVillage - 1
    home(g).food = 10_000
    expect(cannotRaiseColonists(g, village)).toBe(`Il faut ${minVillage} habitants au village`)
    village.members = minVillage
    home(g).food = colonistFoodNeed(village, outfit) - 1
    expect(cannotRaiseColonists(g, village)).toMatch(/rations/)
    // La commande répartit d'abord la population entre les foyers : on en donne assez.
    g.tribe.population = 400
    home(g).food = 10_000
    expect(applyCommand(g, { type: 'raiseColonists', campId: village.id })).toEqual({ ok: true })
    // Les colons n'emportent que leurs vivres : l'équipement est dépensé au départ.
    expect(g.camps.at(-1)!.larder!.food).toBe(VILLAGE_RULES.colonistFood)
    expect(home(g).food).toBe(10_000 - VILLAGE_RULES.colonistFood - outfit)
  })

  it('un village agrandit la réserve', () => {
    const g = farmers()
    const before = foodCapacity(g)
    applyCommand(g, { type: 'buildVillage' })
    expect(foodCapacity(g)).toBeGreaterThan(before)
  })

  it('les champs ne donnent qu’aux mois de moisson, et seulement autour d’un village', () => {
    const g = farmers()
    for (let m = 0; m < 12; m++) expect(cropsOf(g, m)).toBe(0)
    applyCommand(g, { type: 'buildVillage' })
    for (let m = 0; m < 12; m++) {
      if (VILLAGE_RULES.harvestMonths.includes(m)) expect(cropsOf(g, m)).toBeGreaterThan(0)
      else expect(cropsOf(g, m)).toBe(0)
    }
  })

  it('les champs ne comptent que les terres tenues, chacune une fois', () => {
    const g = farmers()
    applyCommand(g, { type: 'buildVillage' })
    const month = VILLAGE_RULES.harvestMonths[0]!
    const one = cropsOf(g, month)
    // Un second village au même endroit ne double pas les champs.
    g.camps.push({ ...g.camps[0]!, id: 999 })
    expect(cropsOf(g, month)).toBeCloseTo(one)
    // Sans terres tenues, pas de récolte.
    g.territory.owner.fill(0)
    expect(cropsOf(g, month)).toBe(0)
  })

  it('un meilleur rang d’agriculture récolte plus', () => {
    const g = farmers()
    applyCommand(g, { type: 'buildVillage' })
    const month = VILLAGE_RULES.harvestMonths[0]!
    const e = cropsOf(g, month)
    g.inventions.ranks.agriculture = 'S'
    expect(cropsOf(g, month)).toBeGreaterThan(e * 1.4)
  })

  it('la moisson rentre en réserve, bornée par sa capacité', () => {
    // Une seule partie, remise au mois d'avant la moisson à chaque exécution : générer un
    // monde par exécution frôlait le délai de la CI (et charger une sauvegarde le régénère).
    const g = farmers()
    applyCommand(g, { type: 'buildVillage' })
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 400 }), (food) => {
        g.clock.tick = VILLAGE_RULES.harvestMonths[0]! - 1
        home(g).food = food
        step(g)
        expect(home(g).lastCrops).toBeGreaterThan(0)
        expect(home(g).food).toBeLessThanOrEqual(foodCapacity(g) + 1e-9)
        expect(home(g).food).toBeGreaterThanOrEqual(0)
      }),
      { numRuns: 8 },
    )
  }, 30_000)

  it('un village porte le territoire plus loin', () => {
    const run = (village: boolean) => {
      const g = farmers()
      if (village) applyCommand(g, { type: 'buildVillage' })
      for (let i = 0; i < 1500; i++) step(g)
      const c = g.camps[0]!
      let far = 0
      for (let i = 0; i < g.territory.owner.length; i++) {
        if (g.territory.owner[i] !== PLAYER) continue
        const x = (i % g.world.width) + 0.5
        const y = Math.floor(i / g.world.width) + 0.5
        far = Math.max(far, Math.hypot(x - c.x, y - c.y))
      }
      return far
    }
    expect(run(true)).toBeGreaterThan(run(false))
  }, 30_000)
})

describe('vivres d’un village', () => {
  it('un village n’use pas ses terres : celles qu’une bande avait usées repoussent', () => {
    const g = farmers()
    applyCommand(g, { type: 'buildVillage' })
    applyCommand(g, { type: 'setPaused', paused: false })
    const village = g.camps[0]!
    const near = (i: number) => {
      const x = (i % g.world.width) + 0.5
      const y = Math.floor(i / g.world.width) + 0.5
      return Math.hypot(x - village.x, y - village.y) < 6
    }
    // Ses terres proches avaient été usées par la bande qu'il était.
    const cells = [...g.abundance.keys()].filter((i) => g.territory.owner[i] === PLAYER && near(i))
    for (const i of cells) g.abundance[i] = 0.3
    g.depleted.push(...cells)
    for (let m = 0; m < 36; m++) step(g)
    const mean = cells.reduce((sum, i) => sum + g.abundance[i]!, 0) / cells.length
    expect(mean).toBeGreaterThan(0.9)
  })

  it('l’eau rapporte durablement plus que les plantes et le gibier des terres', () => {
    expect(VILLAGE_RULES.waterYield).toBeGreaterThan(VILLAGE_RULES.landYield)
    expect(VILLAGE_RULES.landYield).toBeGreaterThan(0)
    expect(VILLAGE_RULES.waterYield).toBeLessThanOrEqual(1)
  })
})

describe('colons', () => {
  /** Un village de 80 habitants avec de quoi nourrir des colons. */
  function bigVillage(): { g: GameState; village: Camp } {
    const g = farmers()
    applyCommand(g, { type: 'buildVillage' })
    const village = g.camps[0]!
    g.tribe.population = 80
    village.members = 80
    village.share = 80
    home(g).food = 300
    return { g, village }
  }

  it('il faut un village assez peuplé et assez de vivres', () => {
    const { g, village } = bigVillage()
    expect(cannotRaiseColonists(g, undefined)).toMatch(/village/)
    village.members = VILLAGE_RULES.colonistMinVillage - 1
    expect(cannotRaiseColonists(g, village)).toMatch(/habitants/)
    village.members = 80
    // Les vivres des colons, plus deux mois de repas pour les 60 qui restent.
    home(g).food = VILLAGE_RULES.colonistFood + 60 * 2 - 1
    expect(cannotRaiseColonists(g, village)).toMatch(/rations/)
    home(g).food = 300
    expect(cannotRaiseColonists(g, village)).toBeNull()
    // Une bande ne lève pas de colons : elle en est déjà.
    const band = pushBand(g, village.x, village.y + 30)
    expect(cannotRaiseColonists(g, band)).toMatch(/village/)
  })

  it('les colons quittent le village avec leurs vivres, sans changer la population', () => {
    const { g, village } = bigVillage()
    expect(applyCommand(g, { type: 'raiseColonists', campId: village.id })).toEqual({ ok: true })
    const colonists = g.camps.at(-1)!
    expect(colonists.village).toBeFalsy()
    expect(colonists.roaming).toBe(false)
    expect(colonists.members).toBe(VILLAGE_RULES.colonists)
    expect(village.members).toBe(80 - VILLAGE_RULES.colonists)
    expect(g.tribe.population).toBe(80)
    expect(colonists.larder!.food).toBe(VILLAGE_RULES.colonistFood)
    expect(home(g).food).toBe(300 - VILLAGE_RULES.colonistFood)
    // Trop près de leur village pour fonder sur place : il faut les mener plus loin.
    expect(cannotBuildVillage(g, colonists.id)).toMatch(/Trop près/)
    colonists.x = village.x
    colonists.y = village.y + VILLAGE_RULES.foundDistance
    expect(applyCommand(g, { type: 'buildVillage', campId: colonists.id })).toEqual({ ok: true })
    expect(g.camps.filter((c) => c.owner === PLAYER && c.village)).toHaveLength(2)
  })

  it('les gens de la tribu ne changent pas, quels que soient les départs de colons', () => {
    // Un seul monde, remis au village seul à chaque exécution : en générer un est trop lent.
    const { g, village } = bigVillage()
    const camps = [...g.camps]
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 200 }),
        fc.integer({ min: 0, max: 800 }),
        (extra, food) => {
          g.camps = [...camps]
          g.tribe.population = 80 + extra
          village.members = 80 + extra
          village.share = village.members
          home(g).food = food
          const before = g.tribe.population
          const ok = applyCommand(g, { type: 'raiseColonists', campId: village.id }).ok
          const people = g.camps
            .filter((c) => c.owner === PLAYER)
            .reduce((a, c) => a + c.members!, 0)
          expect(people).toBe(before)
          expect(ok).toBe(food >= VILLAGE_RULES.colonistFood + (60 + extra) * 2)
          for (const c of g.camps) if (c.larder) expect(c.larder.food).toBeGreaterThanOrEqual(0)
        },
      ),
      { numRuns: 40 },
    )
  }, 30_000)
})

/**
 * Terres du joueur hors des zones des bandes qu'aucun village ne relie à son siège par ses
 * propres terres. Un village grandit de proche en proche : il n'en laisse jamais.
 */
function strayLand(g: GameState): number[] {
  const { width, height } = g.world
  const zones = new Set(g.bandCells)
  const land = (i: number) => g.territory.owner[i] === PLAYER && !zones.has(i)
  const seen = new Set<number>()
  const queue: number[] = []
  for (const c of g.camps)
    if (c.owner === PLAYER && c.village) {
      const i = Math.floor(c.y) * width + Math.floor(c.x)
      if (land(i) && !seen.has(i)) {
        seen.add(i)
        queue.push(i)
      }
    }
  while (queue.length > 0) {
    const i = queue.pop()!
    const x = i % width
    const y = (i - x) / width
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
      const n = ny * width + nx
      if (!seen.has(n) && land(n)) {
        seen.add(n)
        queue.push(n)
      }
    }
  }
  const out: number[] = []
  for (let i = 0; i < g.territory.owner.length; i++) if (land(i) && !seen.has(i)) out.push(i)
  return out
}

describe('territoire et colons en route', () => {
  it('le village ne s’étend pas sur le chemin des colons', () => {
    const g = farmers()
    applyCommand(g, { type: 'buildVillage' })
    const village = g.camps[0]!
    g.tribe.population = 80
    village.members = 80
    village.share = 80
    home(g).food = 300
    expect(applyCommand(g, { type: 'raiseColonists', campId: village.id })).toEqual({ ok: true })
    const colonists = g.camps.at(-1)!
    // Les colons partent loin du village, et l'on laisse passer quelques années.
    const to = { x: village.x + VILLAGE_RULES.foundDistance * 2, y: village.y }
    expect(applyCommand(g, { type: 'moveCamp', campId: colonists.id, ...to })).toEqual({ ok: true })
    for (let m = 0; m < 36; m++) {
      // On les nourrit : ce scénario regarde le territoire, pas la faim.
      colonists.larder!.food = 300
      step(g)
      expect(strayLand(g)).toEqual([])
    }
    // Les colons sont bien partis loin, à travers les terres que le village pouvait prendre.
    expect(Math.hypot(colonists.x - village.x, colonists.y - village.y)).toBeGreaterThan(
      VILLAGE_RULES.foundDistance,
    )
    // Ils campent là un an (le village ne pousse pas depuis leur zone) puis fondent : leur
    // village pousse depuis la zone qu'ils tenaient, devenue sa terre.
    for (let m = 0; m < 12; m++) {
      colonists.larder!.food = 300
      step(g)
    }
    expect(cannotBuildVillage(g, colonists.id)).toBeNull()
    expect(applyCommand(g, { type: 'buildVillage', campId: colonists.id })).toEqual({ ok: true })
    const at = (c: Camp) => Math.floor(c.y) * g.world.width + Math.floor(c.x)
    // Terres du joueur plus près du nouveau village que de l'ancien.
    const theirs = () =>
      g.territory.owner.filter((o, i) => {
        if (o !== PLAYER) return false
        const x = (i % g.world.width) + 0.5
        const y = Math.floor(i / g.world.width) + 0.5
        return (
          Math.hypot(x - colonists.x, y - colonists.y) < Math.hypot(x - village.x, y - village.y)
        )
      }).length
    const before = theirs()
    for (let m = 0; m < 6; m++) step(g)
    expect(theirs()).toBeGreaterThan(before + 6)
    expect(g.territory.owner[at(colonists)]).toBe(PLAYER)
    expect(strayLand(g)).toEqual([])
  }, 30_000)
})
