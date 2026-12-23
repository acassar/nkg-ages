import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import {
  BAND_NAMES,
  EMBLEMS,
  IDENTITY_RULES,
  PEOPLE_COLORS,
  PEOPLE_NAME_IDEAS,
  VILLAGE_NAMES,
} from '@/engine/content/identity'
import { PEOPLE_NAMES } from '@/engine/content/peoples'
import { applyCommand, createGame, larderOf, type GameState } from '@/engine/game'
import { loadGame, saveGame } from '@/engine/save/save'
import { PLAYER } from '@/engine/territory/territory'
import { identityOf, pickName } from '@/engine/tribe/identity'
import { buildGameView } from '@/views/selectors'
import { emit } from '@/engine/game'

const options = { seed: 'noms', randomStart: false, width: 192, height: 96 }

const mine = (g: GameState) => g.camps.filter((c) => c.owner === PLAYER)

/** Scinde la première bande, avec assez de monde pour cela. */
function split(g: GameState): void {
  const first = mine(g)[0]!
  first.members = 20
  g.tribe.population = 20
  expect(applyCommand(g, { type: 'splitBand', campId: first.id }).ok).toBe(true)
}

describe('identité du peuple', () => {
  it('garde un choix valide', () => {
    const chosen = { name: 'Peuple des Ocres', color: 'sapin', emblem: 'lune' } as const
    expect(identityOf(chosen)).toEqual(chosen)
  })

  it('est toujours valide, quel que soit le choix reçu', () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), fc.string(), (name, color, emblem) => {
        const id = identityOf({ name, color: color as never, emblem: emblem as never })
        expect(id.name.length).toBeGreaterThan(0)
        expect(Array.from(id.name).length).toBeLessThanOrEqual(IDENTITY_RULES.maxName)
        expect(id.name).toBe(id.name.trim())
        expect(Object.keys(PEOPLE_COLORS)).toContain(id.color)
        expect(Object.keys(EMBLEMS)).toContain(id.emblem)
      }),
    )
  })

  it('ne propose aucun nom déjà porté par un peuple voisin, ni trop long', () => {
    for (const name of PEOPLE_NAME_IDEAS) {
      expect(PEOPLE_NAMES).not.toContain(name)
      expect(name.length).toBeLessThanOrEqual(IDENTITY_RULES.maxName)
    }
    expect(new Set(BAND_NAMES).size).toBe(BAND_NAMES.length)
    expect(new Set(VILLAGE_NAMES).size).toBe(VILLAGE_NAMES.length)
  })

  it('arrive dans la vue avec son encre et son emblème', () => {
    const g = createGame({ ...options, identity: { name: 'Peuple du Vent', color: 'ocre' } })
    expect(buildGameView(g, true).identity).toEqual({
      name: 'Peuple du Vent',
      color: PEOPLE_COLORS.ocre.hex,
      emblem: EMBLEMS.soleil.path,
    })
  })
})

describe('noms des bandes et des villages', () => {
  it('ne donne jamais deux fois le même nom, même la liste épuisée', () => {
    fc.assert(
      fc.property(fc.string(), fc.integer({ min: 1, max: 60 }), (seed, count) => {
        const taken = new Set<string>()
        for (let i = 0; i < count; i++) taken.add(pickName(['a', 'b', 'c'], taken, `${seed}:${i}`))
        expect(taken.size).toBe(count)
      }),
    )
  })

  it('nomme la bande de départ et celle qui s’en détache, sans doublon', () => {
    const g = createGame(options)
    split(g)
    const names = mine(g).map((c) => c.name!)
    expect(new Set(names).size).toBe(2)
    for (const name of names) expect(BAND_NAMES).toContain(name)
    const views = buildGameView(g, true).camps.filter((c) => c.mine)
    expect(views.map((c) => c.name)).toEqual(names.map((n) => `Bande ${n}`))
  })

  it('donne les mêmes noms à la même graine, et aucun aux voisins', () => {
    const a = createGame(options)
    const b = createGame(options)
    expect(a.camps.map((c) => c.name)).toEqual(b.camps.map((c) => c.name))
    for (const camp of a.camps.filter((c) => c.owner !== PLAYER)) expect(camp.name).toBeUndefined()
  })

  it('une bande qui fonde un village prend un nom de village, et le garde en déménageant', () => {
    const g = createGame(options)
    g.inventions.ranks.agriculture = 'E'
    const camp = mine(g)[0]!
    larderOf(camp).food = 500
    camp.members = 40
    g.tribe.population = 40
    expect(applyCommand(g, { type: 'buildVillage', campId: camp.id })).toEqual({ ok: true })
    const name = camp.name!
    expect(VILLAGE_NAMES).toContain(name)
    expect(buildGameView(g, true).camps.find((c) => c.id === camp.id)!.name).toBe(name)
    // En route vers un autre site : toujours le même village.
    camp.convoy = 'village'
    camp.village = false
    larderOf(camp).food = 500
    applyCommand(g, { type: 'buildVillage', campId: camp.id })
    expect(camp.village).toBe(true)
    expect(camp.name).toBe(name)
  })

  it('le journal garde le nom qu’avait la bande quand la chose est arrivée', () => {
    const g = createGame(options)
    split(g)
    const second = mine(g)[1]
    const name = second!.name!
    emit(g, { type: 'famine', campId: second!.id, several: true }, second!)
    second!.name = 'Autre'
    const line = buildGameView(g, true).journal.find((e) => e.text.startsWith('Famine'))
    expect(line?.text).toContain(`la bande ${name} est vide`)
  })

  it('se retrouvent après sauvegarde ; une sauvegarde d’avant les noms en reçoit', () => {
    const g = createGame({ ...options, identity: { name: 'Peuple du Vent' } })
    split(g)
    const data = JSON.parse(JSON.stringify(saveGame(g)))
    const back = loadGame(data)
    expect(back.identity).toEqual(g.identity)
    expect(mine(back).map((c) => c.name)).toEqual(mine(g).map((c) => c.name))

    // Format 2 : ni règle des masses de terre, ni noms.
    data.version = 2
    delete data.options.identity
    delete data.options.landmass
    for (const camp of data.camps) delete camp.name
    const old = loadGame(data)
    expect(old.options.landmass).toBe(0)
    expect(old.identity.name).toBe(PEOPLE_NAME_IDEAS[0])
    const names = mine(old).map((c) => c.name!)
    expect(new Set(names).size).toBe(names.length)
    for (const name of names) expect(BAND_NAMES).toContain(name)
  })
})
