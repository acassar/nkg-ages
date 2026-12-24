import { describe, expect, it } from 'vitest'
import { intentOf, isBrowserShortcut, tabCyclesCamps } from '@/ui/keyboard'

describe('touche N', () => {
  it('avance jusqu’au prochain événement', () => {
    expect(intentOf('KeyN')).toEqual({ kind: 'skip' })
  })
})

describe('raccourcis clavier', () => {
  it('F ne fait plus rien : les bandes naissent d’une scission', () =>
    expect(intentOf('KeyF')).toBeNull())
  it('E ne fait plus rien : il n’y a plus d’éclaireur à envoyer', () =>
    expect(intentOf('KeyE')).toBeNull())
  it('R ne fait plus rien : il n’y a plus de filtre à choisir', () =>
    expect(intentOf('KeyR')).toBeNull())
  it('J ouvre le journal, Tab passe au camp suivant, I au camp qui attend', () => {
    expect(intentOf('KeyJ')).toEqual({ kind: 'journal' })
    expect(intentOf('Tab')).toEqual({ kind: 'camp', idle: false })
    expect(intentOf('KeyI')).toEqual({ kind: 'camp', idle: true })
  })
  it('laisse Tab aux boutons et aux champs : il ne change de camp que depuis la carte', () => {
    const body = new EventTarget()
    expect(tabCyclesCamps(body, body)).toBe(true)
    expect(tabCyclesCamps(null, body)).toBe(true)
    expect(tabCyclesCamps(new EventTarget(), body)).toBe(false)
  })
  it('laisse ses raccourcis au navigateur (Ctrl+R, Cmd+J, Alt+Tab)', () => {
    const plain = { ctrlKey: false, metaKey: false, altKey: false }
    expect(isBrowserShortcut(plain)).toBe(false)
    for (const key of ['ctrlKey', 'metaKey', 'altKey'] as const)
      expect(isBrowserShortcut({ ...plain, [key]: true })).toBe(true)
  })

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
