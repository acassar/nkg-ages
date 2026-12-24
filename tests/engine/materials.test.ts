import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { MATERIAL_CAP } from '@/engine/content/resources'
import { addMaterial } from '@/engine/tribe/tribe'
import type { TribeState } from '@/engine/tribe/tribe'

describe('réserve de matériaux', () => {
  it('ne dépasse pas le plafond, et garde ce qui le dépassait déjà', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 5000 }),
        fc.array(fc.integer({ min: 0, max: 500 })),
        (start, gains) => {
          const materials: TribeState['materials'] = { silex: start }
          for (const g of gains) addMaterial(materials, 'silex', g)
          const total = gains.reduce((s, g) => s + g, start)
          expect(materials.silex).toBe(Math.max(start, Math.min(MATERIAL_CAP.silex!, total)))
        },
      ),
    )
  })
})
