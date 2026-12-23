import { describe, expect, it } from 'vitest'
import { cropsMax, describeYield } from '@/ui/yields'
import type { WorldSnapshot } from '@/views/types'

/** Trois cellules : de l'eau, une terre moyenne, une rive riche et fertile. */
const world: WorldSnapshot = {
  seed: 's',
  width: 3,
  height: 1,
  elevation: new Uint8Array([0, 200, 200]),
  biome: new Uint8Array([1, 2, 2]),
  river: new Uint8Array([0, 0, 80]),
  food: new Uint8Array([0, 102, 255]),
  crops: new Uint8Array([0, 0, 255]),
  yieldScale: { food: 0.5, crops: 2 },
}

describe('rendements du terrain', () => {
  it('la légende des moissons monte jusqu’au haut de l’échelle', () =>
    expect(cropsMax(world)).toBe(2))

  it('l’infobulle donne cueillette et moisson, usure comprise', () => {
    expect(describeYield(world, 0)).toBeNull()
    expect(describeYield(world, 9)).toBeNull()
    expect(describeYield(world, -1)).toBeNull()
    expect(describeYield(world, 1)).toBe('Cueillette : 0,2 ration par mois · rien à cultiver')
    expect(describeYield(world, 2, 128)).toBe(
      'Cueillette : 0,25 ration par mois (intacte : 0,5) · moisson : 2 par mois de récolte',
    )
  })
})
