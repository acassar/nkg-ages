import { describe, expect, it } from 'vitest'
import { createGame } from '@/engine/game'
import { PLAYER } from '@/engine/territory/territory'
import { buildGameView, buildWorldSnapshot } from '@/views/selectors'
import type { HerdView } from '@/views/types'
import { cellAt, describeHerd, describeLand, describeThingAt, type Grids } from '@/ui/tooltips'

function scene() {
  const g = createGame({ seed: 'bulles', randomStart: false, width: 128, height: 64 })
  g.herds = []
  g.deposits = []
  g.wonders = []
  const view = buildGameView(g, true)
  const world = buildWorldSnapshot(g)
  const camp = view.camps.find((c) => c.mine)!
  const camera = { cx: camp.x, cy: camp.y, zoom: 10, viewWidth: 200, viewHeight: 200 }
  const grids: Grids = {
    fog: view.fog!.data,
    abundance: view.abundance!.data,
    territory: view.territory!.data,
  }
  return { g, view, world, camp, camera, grids }
}

const herd = (patch: Partial<HerdView>): HerdView => ({
  id: 1,
  kind: 'cerf',
  name: 'Cerfs',
  x: 0,
  y: 0,
  size: 8,
  tame: false,
  meat: 12,
  danger: 'faible',
  hunted: true,
  ...patch,
})

describe('infobulles de la carte', () => {
  it('décrit le campement sous le pointeur : ses gens et ses vivres', () => {
    const { view, camera, camp } = scene()
    const text = describeThingAt(view, camera, 100, 100)!
    expect(text).toContain(`${camp.name} · ${camp.members} personnes`)
    expect(text).toContain(`${camp.larder!.food} / ${camp.larder!.capacity} vivres`)
    expect(describeThingAt(view, camera, 160, 160)).toBeNull()
  })

  it('décrit un camp voisin avec son humeur, quand on connaît son peuple', () => {
    const { view, camera, camp } = scene()
    const other = { ...camp, mine: false, name: null, people: 'peuple des Saules', members: null }
    const known = {
      ...view,
      camps: [other],
      peoples: [{ name: 'peuple des Saules', mood: 'Méfiant', relation: -20 }],
    } as unknown as typeof view
    expect(describeThingAt(known, camera, 100, 100)).toBe(
      'Camp du peuple peuple des Saules\nMéfiant (-20)',
    )
  })

  it('explique une fumée ou un camp abandonné', () => {
    const { view, camera, camp } = scene()
    const bare = { ...view, camps: [], raids: [] }
    const at = (kind: 'fumee' | 'camp') => ({ ...bare, signs: [{ kind, x: camp.x, y: camp.y }] })
    expect(describeThingAt(at('fumee'), camera, 100, 100)).toContain('fumée')
    expect(describeThingAt(at('camp'), camera, 100, 100)).toContain('abandonné')
  })

  it('dit d’un troupeau ce qu’il rapporte, ce qu’il risque et si on le chasse seul', () => {
    expect(describeHerd(herd({}))).toContain('12 rations par bête · risque faible')
    expect(describeHerd(herd({ danger: 'grand', hunted: false }))).toContain(
      'dangereux pour la chasse',
    )
    expect(describeHerd(herd({ tame: true, size: 1 }))).toBe(
      'Cerfs · 1 bête\ngardé par un de vos villages',
    )
  })

  it('décrit le terrain connu et à qui il est, jamais l’inconnu', () => {
    const { view, world, camera, grids, g } = scene()
    const i = cellAt(world, camera, 100, 100)!
    expect(g.territory.owner[i]).toBe(PLAYER)
    const text = describeLand(view, world, grids, i)!
    expect(text.split('\n')[0]).toContain('vos terres')
    expect(text).toContain('Cueillette')
    const blind = { ...grids, fog: new Uint8Array(world.biome.length) }
    expect(describeLand(view, world, blind, i)).toBeNull()
    expect(describeLand(view, world, blind, i, true)).not.toBeNull()
    expect(cellAt(world, { ...camera, cx: -50 }, 100, 100)).toBeNull()
  })
})
