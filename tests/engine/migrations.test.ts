import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createGame, step } from '@/engine/game'
import { MIGRATIONS, SAVE_VERSION, upgradeSave } from '@/engine/save/migrations'
import { loadGame, saveGame, worldPrint, type SaveData } from '@/engine/save/save'
import { generateWorld } from '@/engine/world/generate'
import { buildGameView } from '@/views/selectors'

/** Une sauvegarde d'exemple par version du format : on ne les réécrit jamais. */
const folder = 'tests/fixtures/saves'
const fixtures = readdirSync(folder).filter((f) => /^v\d+-.*\.json$/.test(f))
const read = (file: string) => JSON.parse(readFileSync(`${folder}/${file}`, 'utf8')) as SaveData
const options = { seed: 'sauvegarde', randomStart: false, width: 192, height: 96 }

/**
 * Noms des champs d'une sauvegarde neuve. Les listes sont décrites par leur premier élément
 * quand c'est un objet : de quoi voir qu'un champ a été ajouté, renommé ou retiré.
 */
function shape(value: unknown, path = ''): string[] {
  if (Array.isArray(value)) return value.length > 0 ? shape(value[0], `${path}[]`) : []
  if (value === null || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, child]) => [
    `${path}.${key}`,
    ...shape(child, `${path}.${key}`),
  ])
}

describe('conversion des sauvegardes', () => {
  it('a une étape par version passée, et un exemple par version', () => {
    expect(MIGRATIONS).toHaveLength(SAVE_VERSION - 1)
    for (let v = 1; v <= SAVE_VERSION; v++)
      expect(fixtures.some((f) => f.startsWith(`v${v}-`))).toBe(true)
  })

  it.each(fixtures)(
    'reprend %s et la partie continue',
    (file) => {
      const data = read(file)
      const state = loadGame(data)
      expect(state.clock.tick).toBe(data.clock.tick)
      expect(state.tribe.population).toBe(data.tribe.population)
      // La partie se charge aussi à l'écran : le journal entier se raconte.
      expect(() => buildGameView(state, true)).not.toThrow()
      for (let month = 0; month < 36; month++) step(state)
      const again = saveGame(state)
      expect(again.version).toBe(SAVE_VERSION)
      expect(saveGame(loadGame(again))).toEqual(again)
    },
    60_000,
  )

  it('raconte la « victoire » sans voie d’un vieux journal comme l’objectif atteint', () => {
    for (const version of [1, SAVE_VERSION]) {
      const data = read('v1-avancee.json')
      const save = version === 1 ? data : upgradeSave(data)
      // Telle que l'écrivaient les jeux d'avant les voies de réussite.
      const event = { type: 'victory' } as SaveData['journal'][number]['event']
      save.journal = [...(save.journal ?? []), { id: 9999, tick: save.clock.tick, at: null, event }]
      const state = loadGame(save)
      expect(state.journal.at(-1)!.event).toEqual({ type: 'eraGoal', era: 'paleolithique' })
      expect(() => buildGameView(state, true)).not.toThrow()
    }
  })

  it('ne modifie pas la sauvegarde qu’elle convertit', () => {
    const data = read('v1-jeune.json')
    const before = JSON.stringify(data)
    expect(upgradeSave(data).version).toBe(SAVE_VERSION)
    expect(JSON.stringify(data)).toBe(before)
  })

  it('le format n’a pas changé sans changer de version', () => {
    // Si ce test casse : augmenter SAVE_VERSION, écrire l'étape de conversion (migrations.ts),
    // ajouter un exemple v<n> à tests/fixtures/saves, puis `pnpm vitest -u` sur ce fichier.
    const fresh = saveGame(createGame(options))
    expect({ version: SAVE_VERSION, champs: shape(fresh).sort() }).toMatchSnapshot()
  })

  it('retrouve un monde né d’un autre essai de la génération', () => {
    const data = saveGame(createGame(options))
    const second = generateWorld({ seed: `${options.seed}#1`, width: 192, height: 96 })
    data.world = worldPrint({ world: second })
    expect(loadGame(data).world.seed).toBe(`${options.seed}#1`)
  })

  it('garde les merveilles de la partie, même si le départ se choisit autrement', () => {
    const data = saveGame(createGame(options))
    data.wonders = []
    expect(loadGame(data).wonders).toEqual([])
    const kept = [{ kind: 'arbre', x: 3.5, y: 4.5 }] as unknown as NonNullable<SaveData['wonders']>
    expect(loadGame({ ...data, wonders: kept }).wonders).toEqual(kept)
  })
})
