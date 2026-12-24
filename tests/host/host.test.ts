import { describe, expect, it } from 'vitest'
import { FRAME_MS, GameHost } from '@/host/host'
import { ManualScheduler } from '@/host/scheduler'
import type { GameView } from '@/views/types'

const options = { seed: 'hôte', randomStart: false, width: 128, height: 64 }

function setup() {
  const scheduler = new ManualScheduler()
  const host = new GameHost(scheduler)
  const views: GameView[] = []
  host.onView((v) => views.push(v))
  const started = host.newGame(options)
  return { scheduler, host, views, started }
}

describe('hôte de partie', () => {
  it('démarre avec le monde et une vue complète', () => {
    const { started } = setup()
    expect(started.world.width).toBe(128)
    expect(started.view.paused).toBe(true)
    expect(started.view.fog?.w).toBe(128)
  })

  it('ne fait rien avancer en pause', () => {
    const { scheduler, host } = setup()
    scheduler.advance(5000)
    expect(host.game?.clock.tick).toBe(0)
  })

  it.each([
    [1, 1],
    [3, 4],
    [5, 36],
  ] as const)('joue environ le bon nombre de mois en 4 s à la vitesse %i', (speed, expected) => {
    const { scheduler, host } = setup()
    host.send({ type: 'setSpeed', speed })
    host.send({ type: 'setPaused', paused: false })
    scheduler.advance(4000)
    const months = host.game!.clock.tick
    expect(months).toBeGreaterThanOrEqual(expected - 1)
    expect(months).toBeLessThanOrEqual(expected)
  })

  it('file vers la prochaine nouvelle bien plus vite, puis s’arrête', () => {
    const { scheduler, host, views } = setup()
    host.send({ type: 'skipAhead' })
    expect(views.at(-1)?.skipping).toBe(true)
    // Trois cents millisecondes : pas même un mois à la vitesse 1.
    scheduler.advance(300)
    expect(host.game!.clock.tick).toBeGreaterThanOrEqual(1)
    scheduler.advance(5000)
    expect(host.game?.skip).toBeNull()
    expect(host.game?.clock.paused).toBe(true)
    expect(views.at(-1)?.skipping).toBe(false)
  })

  it('fait bouger les bandes entre deux mois', () => {
    const { scheduler, host, views } = setup()
    const band = host.game!.camps[0]!
    const from = { x: band.x, y: band.y }
    host.send({ type: 'moveCamp', campId: band.id, x: from.x + 6, y: from.y })
    host.send({ type: 'setPaused', paused: false })
    const count = views.length
    // Un peu plus d'une seconde à la vitesse 1 : pas encore un mois, mais la bande avance.
    scheduler.advance(1100)
    expect(host.game!.clock.tick).toBe(0)
    expect(views.length).toBeGreaterThan(count)
    const moved = host.game!.camps.find((c) => c.id === band.id)!
    expect(Math.hypot(moved.x - from.x, moved.y - from.y)).toBeGreaterThan(0)
  })

  it('publie une vue après chaque commande acceptée et chaque avance', () => {
    const { scheduler, host, views } = setup()
    host.send({ type: 'setSpeed', speed: 2 })
    expect(views.at(-1)?.speed).toBe(2)
    host.send({ type: 'togglePause' })
    const count = views.length
    scheduler.advance(4000)
    expect(views.length).toBeGreaterThan(count)
    expect(views.at(-1)?.tick).toBeGreaterThan(0)
  })

  it('renvoie le refus d’une commande invalide sans publier', () => {
    const { host, views } = setup()
    const count = views.length
    expect(host.send({ type: 'moveCamp', campId: 999, x: 1, y: 1 }).ok).toBe(false)
    expect(views.length).toBe(count)
  })

  it('refuse les commandes sans partie et s’arrête proprement', () => {
    const { scheduler, host } = setup()
    host.dispose()
    expect(host.send({ type: 'togglePause' }).ok).toBe(false)
    scheduler.advance(1000)
    expect(host.game).toBeNull()
  })

  it('une nouvelle partie remplace la précédente', () => {
    const { scheduler, host } = setup()
    host.send({ type: 'setPaused', paused: false })
    scheduler.advance(2000)
    host.newGame({ ...options, seed: 'autre' })
    expect(host.game?.clock.tick).toBe(0)
  })
})

describe('sauvegarde par l’hôte', () => {
  it('reprend une partie au même point, en pause, avec une vue complète', () => {
    const { scheduler, host } = setup()
    host.send({ type: 'setPaused', paused: false })
    scheduler.advance(2000)
    const save = host.save()!
    const other = new GameHost(new ManualScheduler())
    const { world, view } = other.load(save)
    expect(world.width).toBe(128)
    expect(view.tick).toBe(save.clock.tick)
    expect(view.paused).toBe(true)
    expect(view.fog?.w).toBe(128)
    expect(view.territory?.w).toBe(128)
  })

  it('sans partie, rien à sauvegarder', () => {
    expect(new GameHost(new ManualScheduler()).save()).toBeNull()
  })

  describe('pilote automatique', () => {
    function months(opts: Record<string, unknown>, count: number) {
      const scheduler = new ManualScheduler()
      const host = new GameHost(scheduler)
      host.newGame({ ...options, ...opts })
      host.send({ type: 'setSpeed', speed: 5 })
      host.send({ type: 'setPaused', paused: false })
      while (host.game!.clock.tick < count) scheduler.advance(FRAME_MS)
      return host.game!
    }

    it('en mode spectateur, la tribu est jouée par le joueur automatique', () => {
      const game = months({ spectator: true }, 6)
      // Le joueur automatique lance une recherche dès le premier mois ; personne d'autre ne le fait.
      expect(
        game.inventions.current !== null || Object.keys(game.inventions.ranks).length > 0,
      ).toBe(true)
    })

    it('l’option autopilot seule le fait jouer aussi, sans révéler la carte', () => {
      const game = months({ autopilot: true }, 6)
      expect(
        game.inventions.current !== null || Object.keys(game.inventions.ranks).length > 0,
      ).toBe(true)
    })

    it('sans lui, la tribu attend les ordres du joueur', () => {
      const game = months({}, 6)
      expect(game.inventions.current).toBeNull()
    })
  })
})
