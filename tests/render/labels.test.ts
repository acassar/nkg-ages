import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { overlaps, placeLabels, type Box, type LabelRequest } from '@/render/labels'

const box = (x: number, y: number, w = 60, h = 14): Box => ({ x, y, w, h })

describe('placeLabels', () => {
  it('garde le nom le plus important quand deux se chevauchent', () => {
    const placed = placeLabels([
      { priority: 1, candidates: [box(0, 0)] },
      { priority: 2, candidates: [box(10, 5)] },
    ])
    expect(placed).toEqual([null, box(10, 5)])
  })

  it('se rabat sur l’emplacement suivant, hors des pions', () => {
    const placed = placeLabels(
      [{ priority: 1, candidates: [box(0, 0), box(0, -30)] }],
      [box(20, 2, 10, 10)],
    )
    expect(placed).toEqual([box(0, -30)])
  })

  it('écrit toujours le nom du campement choisi, les autres s’écartent', () => {
    const placed = placeLabels(
      [
        { priority: 9, candidates: [box(0, 0)] },
        { priority: 0, force: true, candidates: [box(0, 0)] },
      ],
      [box(0, 0)],
    )
    expect(placed).toEqual([null, box(0, 0)])
  })

  it('jamais deux écritures l’une sur l’autre, ni sur un pion', () => {
    const anyBox = fc.record({
      x: fc.integer({ min: 0, max: 300 }),
      y: fc.integer({ min: 0, max: 200 }),
      w: fc.integer({ min: 1, max: 90 }),
      h: fc.integer({ min: 1, max: 20 }),
    })
    const request: fc.Arbitrary<LabelRequest> = fc.record({
      priority: fc.integer({ min: 0, max: 4 }),
      candidates: fc.array(anyBox, { minLength: 1, maxLength: 3 }),
    })
    fc.assert(
      fc.property(fc.array(request, { maxLength: 40 }), fc.array(anyBox), (requests, obstacles) => {
        const placed = placeLabels(requests, obstacles)
        const boxes = placed.filter((b): b is Box => b !== null)
        boxes.forEach((a, i) => {
          expect(obstacles.some((o) => overlaps(a, o))).toBe(false)
          expect(boxes.slice(i + 1).some((b) => overlaps(a, b))).toBe(false)
        })
        // Une écriture n'est tue que si tous ses emplacements sont pris.
        placed.forEach((chosen, i) => {
          if (chosen) return
          for (const c of requests[i]!.candidates)
            expect([...obstacles, ...boxes].some((t) => overlaps(c, t))).toBe(true)
        })
      }),
    )
  })
})
