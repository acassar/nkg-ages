import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('boutons', () => {
  it('un bouton inactif se distingue partout, pas seulement dans certains panneaux', () => {
    const theme = readFileSync('src/ui/styles/theme.css', 'utf8')
    expect(theme).toMatch(/\.ink-button:disabled\s*\{[^}]*opacity/)
  })
})
