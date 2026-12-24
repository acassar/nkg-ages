import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { clusterCamps } from '@/render/clusters'
import type { Camera } from '@/render/camera'
import type { CampView } from '@/views/types'

const camera: Camera = { cx: 0, cy: 0, zoom: 1, viewWidth: 800, viewHeight: 600 }

const camp = (id: number, x: number, over: Partial<CampView> = {}): CampView =>
  ({
    id,
    x,
    y: 0,
    mine: true,
    village: true,
    city: false,
    people: null,
    members: 10,
    sick: false,
    idle: null,
    ...over,
  }) as CampView

describe('le regroupement des villages', () => {
  it('réunit les voisins autour de la cité, avec leurs gens et leurs alertes', () => {
    const [only, ...rest] = clusterCamps(
      [camp(1, 0, { sick: true }), camp(2, 10, { city: true }), camp(3, 20)],
      camera,
    )
    expect(rest).toHaveLength(0)
    expect(only).toMatchObject({ count: 3, members: 30, sick: true })
    expect(only!.camp.id).toBe(2)
  })

  it('laisse seuls les bandes, le campement choisi et les autres peuples', () => {
    const camps = [
      camp(1, 0),
      camp(2, 10, { village: false }),
      camp(3, 20),
      camp(4, 30, { mine: false, people: 'Les Autres', members: null }),
    ]
    const shown = clusterCamps(camps, camera, 3).map((c) => [c.camp.id, c.count])
    expect(shown).toEqual([
      [2, 1],
      [3, 2],
      [4, 1],
    ])
  })

  it('les sépare quand on approche', () => {
    const camps = [camp(1, 0), camp(2, 16)]
    expect(clusterCamps(camps, camera)).toHaveLength(1)
    expect(clusterCamps(camps, { ...camera, zoom: 4 })).toHaveLength(2)
  })

  it('ne perd ni village ni habitant', () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ x: fc.integer({ min: 0, max: 400 }), village: fc.boolean() })),
        (list) => {
          const camps = list.map((c, i) => camp(i, c.x, { village: c.village }))
          const shown = clusterCamps(camps, camera)
          expect(shown.reduce((n, c) => n + c.count, 0)).toBe(camps.length)
          expect(shown.reduce((n, c) => n + c.members!, 0)).toBe(camps.length * 10)
        },
      ),
    )
  })
})
