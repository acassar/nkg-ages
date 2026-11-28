import { describe, expect, it } from 'vitest'
import { describeYield, filterMax, MAP_FILTERS, nextFilter } from '@/ui/mapFilter'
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

describe('filtres de carte', () => {
  it('R les fait défiler, puis revient à la carte seule', () => {
    let f = MAP_FILTERS[0]!.id
    const seen = [f]
    for (let k = 0; k < MAP_FILTERS.length; k++) seen.push((f = nextFilter(f)))
    expect(seen).toEqual(['aucun', 'vivres', 'champs', 'aucun'])
  })

  it('la légende monte jusqu’au haut de l’échelle du filtre', () => {
    expect(filterMax(world, 'vivres')).toBe(0.5)
    expect(filterMax(world, 'champs')).toBe(2)
  })

  it('l’infobulle donne le rendement de la cellule, usure comprise', () => {
    expect(describeYield(world, 'aucun', 1)).toBeNull()
    expect(describeYield(world, 'vivres', 0)).toBeNull()
    expect(describeYield(world, 'vivres', 1)).toBe('Vivres : 0,2 ration par mois')
    expect(describeYield(world, 'vivres', 2, 128)).toBe(
      'Vivres : 0,25 ration par mois (intactes : 0,5)',
    )
    expect(describeYield(world, 'champs', 2)).toBe('Champs : 2 rations par mois de moisson')
    expect(describeYield(world, 'champs', 1)).toBe('Champs : rien ne pousse ici')
    expect(describeYield(world, 'vivres', 9)).toBeNull()
  })
})
