import { describe, expect, it } from 'vitest'
import { intentOf } from '@/ui/keyboard'

describe('raccourcis clavier', () => {
  it('F ne fait plus rien : les bandes naissent d’une scission', () =>
    expect(intentOf('KeyF')).toBeNull())
  it('E ne fait plus rien : il n’y a plus d’éclaireur à envoyer', () =>
    expect(intentOf('KeyE')).toBeNull())
  it('R fait défiler les filtres de carte', () =>
    expect(intentOf('KeyR')).toEqual({ kind: 'filter' }))

  it('Échap annule le choix d’un nouveau site', () =>
    expect(intentOf('Escape')).toEqual({ kind: 'cancel' }))
  it('Espace met en pause', () => expect(intentOf('Space')).toEqual({ kind: 'togglePause' }))
  it.each([1, 2, 3, 4, 5])('la touche %i règle la vitesse', (n) => {
    expect(intentOf(`Digit${n}`)).toEqual({ kind: 'speed', speed: n })
    expect(intentOf(`Numpad${n}`)).toEqual({ kind: 'speed', speed: n })
  })
  it('ZQSD (touches physiques WASD) et flèches déplacent la carte', () => {
    expect(intentOf('KeyW')).toEqual({ kind: 'pan', dx: 0, dy: -1 })
    expect(intentOf('KeyA')).toEqual({ kind: 'pan', dx: -1, dy: 0 })
    expect(intentOf('ArrowRight')).toEqual({ kind: 'pan', dx: 1, dy: 0 })
  })
  it('T ouvre ou ferme la planche des savoirs', () =>
    expect(intentOf('KeyT')).toEqual({ kind: 'tree' }))
  it('ignore les autres touches', () => {
    expect(intentOf('Digit6')).toBeNull()
    expect(intentOf('KeyX')).toBeNull()
  })
})
