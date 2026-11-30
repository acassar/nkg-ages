import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { Biome, type BiomeId } from '@/engine/content/biomes'
import { INVENTION_EFFECTS, INVENTION_KINDS, INVENTION_RULES } from '@/engine/content/inventions'
import { RELATION_RULES } from '@/engine/content/relations'
import { VILLAGE_RULES } from '@/engine/content/villages'
import {
  applyCommand,
  buyPrice,
  cannotBuy,
  createGame,
  cropsOf,
  refreshFertility,
  tradeFood,
  type GameState,
} from '@/engine/game'
import { allDiscovered, createInventions, eraGate } from '@/engine/inventions/inventions'
import { loadGame, saveGame } from '@/engine/save/save'
import { PLAYER } from '@/engine/territory/territory'
import { fertilityOf } from '@/engine/world/richness'
import type { World } from '@/engine/world/world'
import { buildGameView } from '@/views/selectors'
import { home } from '../home'

const known = () => ({ ...createInventions(), discovered: allDiscovered() })

/** Un monde de biomes tirés, sans fleuve : la fertilité n'y vient que du biome. */
function worldOf(biomes: BiomeId[]): World {
  const size = biomes.length
  const zeros = new Float32Array(size)
  return {
    seed: 'labour',
    width: size,
    height: 1,
    elevation: zeros,
    moisture: zeros,
    temperature: zeros,
    biome: Uint8Array.from(biomes),
    river: new Uint8Array(size),
  }
}

describe('araire et monnaie : données', () => {
  it('l’araire est de l’Âge des métaux et demande l’élevage ; la monnaie suit l’écriture', () => {
    expect(INVENTION_RULES.araire).toMatchObject({
      era: 'metaux',
      branch: 'terre',
      requires: ['elevage'],
      cost: {},
    })
    expect(INVENTION_RULES.monnaie).toMatchObject({
      era: 'antiquite',
      branch: 'savoir',
      requires: ['ecriture'],
      cost: { cuivre: 4 },
    })
  })

  it('avec l’araire, l’Âge des métaux compte 5 savoirs : l’Antiquité en demande 4', () => {
    const metaux = INVENTION_KINDS.filter((k) => INVENTION_RULES[k].era === 'metaux')
    expect(metaux).toHaveLength(5)
    expect(eraGate(known(), 'antiquite')!.need).toBe(4)
  })
})

describe('araire', () => {
  it('laboure les collines comme la plaine, sans toucher aux autres terres (fast-check)', () => {
    const land = [
      Biome.Plain,
      Biome.Forest,
      Biome.Jungle,
      Biome.Hills,
      Biome.Mountain,
      Biome.Desert,
      Biome.Tundra,
    ] as BiomeId[]
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...land), { minLength: 1, maxLength: 40 }), (biomes) => {
        const world = worldOf(biomes)
        const before = fertilityOf(world)
        const after = fertilityOf(world, undefined, 0, true)
        biomes.forEach((b, i) => {
          if (b === Biome.Hills) {
            expect(after[i]).toBe(INVENTION_EFFECTS.araire.hillFertility)
            expect(after[i]).toBeGreaterThan(before[i]!)
          } else expect(after[i]).toBe(before[i])
        })
      }),
    )
  })

  it('les champs d’un village rendent davantage, selon le rang', () => {
    const g = createGame({ seed: 'labour', randomStart: false, width: 192, height: 96, peoples: 0 })
    g.inventions.ranks.agriculture = 'E'
    g.camps[0]!.village = true
    const month = VILLAGE_RULES.harvestMonths[0]!
    const plain = cropsOf(g, month)
    expect(plain).toBeGreaterThan(0)
    g.inventions.ranks.araire = 'E'
    // Les collines comptent dans la fertilité une fois l'araire connu.
    refreshFertility(g)
    const ploughed = cropsOf(g, month)
    expect(ploughed).toBeGreaterThanOrEqual(plain * 1.15 - 1e-6)
    g.inventions.ranks.araire = 'S'
    expect(cropsOf(g, month)).toBeCloseTo((ploughed / 1.15) * 1.6, 6)
  })

  it('une sauvegarde reprend la fertilité des collines labourées', () => {
    const g = createGame({ seed: 'labour', randomStart: false, width: 192, height: 96 })
    g.inventions.ranks.araire = 'E'
    const copy = loadGame(JSON.parse(JSON.stringify(saveGame(g))))
    const hills = [...g.world.biome.keys()].filter((i) => g.world.biome[i] === Biome.Hills)
    for (const i of hills) expect(copy.fertility[i]).toBeGreaterThanOrEqual(1)
  })
})

/** Partie où le joueur a rencontré un peuple ami, avec de quoi acheter. */
function market(): GameState {
  const g = createGame({
    seed: 'voisins',
    randomStart: false,
    width: 320,
    height: 160,
    rareEvents: false,
  })
  for (const p of g.peoples) p.settlesAt = 0
  for (const c of g.camps) if (c.owner !== PLAYER) c.village = true
  const p = g.peoples[0]!
  p.met = true
  p.relation = 30
  p.tribe.food = 200
  home(g).food = 60
  g.tribe.materials.silex = 50
  return g
}

describe('monnaie', () => {
  it('rend l’échange de silex plus avantageux et les achats moins chers', () => {
    const g = market()
    expect(tradeFood(g)).toBe(RELATION_RULES.tradeFood)
    g.inventions.ranks.monnaie = 'E'
    expect(tradeFood(g)).toBe(Math.round(RELATION_RULES.tradeFood * 1.2))
    expect(buyPrice(g)).toBe(Math.round(RELATION_RULES.buyFood / 1.2))
    g.inventions.ranks.monnaie = 'S'
    expect(tradeFood(g)).toBe(Math.round(RELATION_RULES.tradeFood * 1.8))
    expect(buyPrice(g)).toBe(Math.round(RELATION_RULES.buyFood / 1.8))
  })

  it('sans monnaie, on n’achète rien, et la vue ne propose pas d’achat', () => {
    const g = market()
    const p = g.peoples[0]!
    expect(cannotBuy(g, p, 'cuivre')).toBe('Il faut la monnaie')
    expect(applyCommand(g, { type: 'buy', people: p.owner, kind: 'cuivre' })).toMatchObject({
      ok: false,
    })
    expect(buildGameView(g).peoples[0]!.buys).toEqual([])
  })

  it('un achat fait passer les vivres chez eux et le métal chez nous, une fois par mois', () => {
    const g = market()
    g.inventions.ranks.monnaie = 'E'
    const p = g.peoples[0]!
    const price = buyPrice(g)
    const theirs = p.tribe.food
    expect(applyCommand(g, { type: 'buy', people: p.owner, kind: 'etain' })).toEqual({ ok: true })
    expect(g.tribe.materials.etain).toBe(RELATION_RULES.buyAmount)
    expect(home(g).food).toBe(60 - price)
    expect(p.tribe.food).toBe(theirs + price)
    expect(p.relation).toBe(30 + RELATION_RULES.tradeRelation)
    expect(cannotBuy(g, p, 'cuivre')).toMatch(/par mois/)
    const view = buildGameView(g).peoples[0]!
    expect(view.buys.map((b) => b.kind)).toEqual(['cuivre', 'etain'])
    expect(view.buys[0]!.blocked).toMatch(/par mois/)
  })

  it('l’achat demande de la confiance et des vivres', () => {
    const g = market()
    g.inventions.ranks.monnaie = 'E'
    const p = g.peoples[0]!
    p.relation = RELATION_RULES.tradeMinRelation - 1
    expect(cannotBuy(g, p, 'cuivre')).toMatch(/confiance/)
    p.relation = 30
    home(g).food = buyPrice(g) - 1
    expect(cannotBuy(g, p, 'cuivre')).toMatch(/rations/)
  })
})
