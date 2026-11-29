import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { createSoundDirector, SOUND_RULES } from '@/audio'
import { SOUND_CUES, type AlertView, type GameView, type SoundCue } from '@/views/types'

/** Une vue réduite à ce que le chef d'orchestre lit : les sons et les alertes. */
const view = (cues: SoundCue[] = [], alerts: AlertView[] = []) =>
  ({ cues, alerts }) as unknown as GameView
const alert = (id: string, level: AlertView['level']): AlertView => ({
  id,
  level,
  text: id,
  target: null,
})
const rank = (cue: SoundCue) => SOUND_CUES.indexOf(cue)

describe('chef d’orchestre des sons', () => {
  it('joue le son d’un événement', () => {
    const d = createSoundDirector()
    expect(d.pick(view(['invention']), 0)).toBe('invention')
  })

  it('les alertes déjà là au début de la partie ne sonnent pas', () => {
    const d = createSoundDirector()
    const alerts = [alert('bande-grande-1', 'warning'), alert('famine-1', 'danger')]
    expect(d.pick(view([], alerts), 0)).toBeNull()
    expect(d.pick(view([], alerts), 5000)).toBeNull()
  })

  it('une alerte qui apparaît sonne selon sa gravité ; les infos restent muettes', () => {
    const d = createSoundDirector()
    d.pick(view(), 0)
    expect(d.pick(view([], [alert('bande-epuisee-1', 'warning')]), 1000)).toBe('avertissement')
    expect(d.pick(view([], [alert('vivres-1', 'danger')]), 3000)).toBe('danger')
    expect(d.pick(view([], [alert('reserves-pleines', 'info')]), 6000)).toBeNull()
  })

  it('une alerte qui clignote ne sonne qu’une fois par minute', () => {
    const d = createSoundDirector()
    const big = [alert('bande-grande-1', 'warning')]
    d.pick(view(), 0)
    expect(d.pick(view([], big), 1000)).toBe('avertissement')
    d.pick(view(), 2000)
    expect(d.pick(view([], big), 4000)).toBeNull()
    d.pick(view(), 5000)
    expect(d.pick(view([], big), 1000 + SOUND_RULES.alertAgainMs)).toBe('avertissement')
  })

  it('une alerte qui dure ne sonne qu’à son apparition', () => {
    const d = createSoundDirector()
    const big = [alert('bande-grande-1', 'warning')]
    d.pick(view(), 0)
    expect(d.pick(view([], big), 1000)).toBe('avertissement')
    for (let t = 2000; t < 20_000; t += 1000) expect(d.pick(view([], big), t)).toBeNull()
  })

  it('plusieurs sons ensemble : le plus important seul', () => {
    const d = createSoundDirector()
    d.pick(view(), 0)
    const cue = d.pick(view(['rencontre', 'invention'], [alert('bande-grande-1', 'warning')]), 1000)
    expect(cue).toBe('invention')
  })

  it('pas de rafale : un son de même importance attend', () => {
    const d = createSoundDirector()
    expect(d.pick(view(['invention']), 0)).toBe('invention')
    expect(d.pick(view(['rencontre']), 100)).toBeNull()
    expect(d.pick(view(['rencontre']), SOUND_RULES.minGapMs)).toBe('rencontre')
  })

  it('la victoire juste après une invention ne se perd pas', () => {
    const d = createSoundDirector()
    d.pick(view(['invention']), 0)
    expect(d.pick(view(['victoire']), 50)).toBe('victoire')
  })

  it('deux inventions de suite : un seul son', () => {
    const d = createSoundDirector()
    expect(d.pick(view(['invention']), 0)).toBe('invention')
    expect(d.pick(view(['invention']), 1000)).toBeNull()
    expect(d.pick(view(['invention']), SOUND_RULES.sameCueMs)).toBe('invention')
  })

  it('une nouvelle partie repart de zéro', () => {
    const d = createSoundDirector()
    const big = [alert('bande-grande-1', 'warning')]
    d.pick(view(), 0)
    d.pick(view([], big), 1000)
    d.reset()
    expect(d.pick(view([], big), 1100)).toBeNull()
    expect(d.pick(view(['invention']), 1200)).toBe('invention')
  })

  it('jamais de rafale ni de son répété trop tôt, quelle que soit la suite des vues', () => {
    const cue = fc.constantFrom(...SOUND_CUES)
    const step = fc.record({
      dt: fc.integer({ min: 0, max: 3000 }),
      cues: fc.uniqueArray(cue, { maxLength: 4 }),
      alerts: fc.uniqueArray(
        fc.record({
          id: fc.constantFrom('a', 'b', 'c', 'd'),
          level: fc.constantFrom<AlertView['level']>('danger', 'warning', 'info'),
        }),
        { maxLength: 4, selector: (a) => a.id },
      ),
    })
    fc.assert(
      fc.property(fc.array(step, { maxLength: 60 }), (steps) => {
        const d = createSoundDirector()
        let now = 0
        const played: { cue: SoundCue; at: number }[] = []
        for (const s of steps) {
          now += s.dt
          const offered = new Set<SoundCue>(s.cues)
          for (const a of s.alerts)
            if (a.level === 'danger') offered.add('danger')
            else if (a.level === 'warning') offered.add('avertissement')
          const got = d.pick(
            view(
              s.cues,
              s.alerts.map((a) => alert(a.id, a.level)),
            ),
            now,
          )
          if (!got) continue
          // Le son joué vient bien de la vue (événement ou alerte).
          expect(offered.has(got)).toBe(true)
          const prev = played.at(-1)
          if (prev && now - prev.at < SOUND_RULES.minGapMs)
            expect(rank(got)).toBeLessThan(rank(prev.cue))
          const same = [...played].reverse().find((p) => p.cue === got)
          if (same) expect(now - same.at).toBeGreaterThanOrEqual(SOUND_RULES.sameCueMs)
          played.push({ cue: got, at: now })
        }
      }),
    )
  })
})
