import { describe, expect, it } from 'vitest'
import { applyCommand, createGame, PLAYER, type Command, type GameState } from '@/engine'
import { createBot, BOT_RULES, TEMPERS, type TemperName } from '@/bot/bot'
import { home } from '../home'

const options = { seed: 'styles', randomStart: false, width: 320, height: 160, rareEvents: false }

/** Ce que le robot demande ce mois-ci, sans rien appliquer au jeu. */
function asks(state: GameState, temper: TemperName = 'applique'): Command[] {
  const sent: Command[] = []
  createBot(
    'styles',
    (_, command) => {
      sent.push(command)
      return { ok: true }
    },
    temper,
  ).play(state)
  return sent
}

/** Une tribu bien nourrie dont le premier voisin est rencontré, avec cette relation. */
function withNeighbour(relation: number): GameState {
  const state = createGame(options)
  const people = state.peoples[0]!
  people.met = true
  people.relation = relation
  people.tribe.population = 30
  people.tribe.food = 500
  home(state).food = 80
  return state
}

/** Une troupe en marche, trop forte pour qu'on la repousse. */
function raided(): GameState {
  const state = withNeighbour(-100)
  const camp = state.camps.find((c) => c.owner === PLAYER)!
  state.raids.push({
    id: 1,
    owner: state.peoples[0]!.owner,
    campId: camp.id,
    size: 40,
    since: 0,
    x: camp.x + 10,
    y: camp.y!,
    target: null,
    path: [],
    plannedFog: 0,
    patience: 0,
  })
  state.tribe.materials.silex = 600
  return state
}

describe('tempéraments du joueur automatique', () => {
  it('échange le silex qui déborde avec un voisin de confiance', () => {
    const state = withNeighbour(50)
    state.tribe.materials.silex = 600
    home(state).food = 10
    expect(asks(state).map((c) => c.type)).toContain('trade')
  })

  it('le guerrier ne paie jamais, le prudent paie', () => {
    expect(asks(raided(), 'prudent').map((c) => c.type)).toContain('payRaid')
    expect(asks(raided(), 'guerrier').map((c) => c.type)).not.toContain('payRaid')
  })

  it('le prudent offre un présent à un voisin simplement méfiant', () => {
    const gifts = (temper: TemperName) =>
      asks(withNeighbour(-5), temper).some((c) => c.type === 'gift')
    expect(gifts('prudent')).toBe(true)
    expect(gifts('applique')).toBe(false)
  })

  it('envoie de temps en temps la bande vers l’inconnu, et la carte s’en trouve élargie', () => {
    const state = createGame(options)
    home(state).food = 80
    expect(asks(state).map((c) => c.type)).not.toContain('moveCamp')
    state.clock.tick = TEMPERS.applique.exploreEvery
    const move = asks(state).find((c) => c.type === 'moveCamp')
    expect(move).toBeDefined()
    expect(applyCommand(state, move!).ok).toBe(true)
  })

  it('n’envoie pas explorer une bande qui n’a pas de quoi manger', () => {
    const state = createGame(options)
    home(state).food = 0
    state.clock.tick = TEMPERS.applique.exploreEvery
    expect(asks(state).map((c) => c.type)).not.toContain('moveCamp')
  })

  it('mène ses colons plus loin quand tout est pris aux alentours', () => {
    const state = createGame(options)
    const band = state.camps.find((c) => c.owner === PLAYER)!
    state.inventions.ranks.agriculture = 'C'
    state.fog.cells.fill(1)
    home(state).food = 200
    // Des villages étrangers tiennent tout le pays à moins de cinquante cases.
    let id = 100
    for (let dx = -48; dx <= 48; dx += 16)
      for (let dy = -48; dy <= 48; dy += 16)
        if (Math.hypot(dx, dy) <= 50)
          state.camps.push({
            id: id++,
            owner: 2,
            x: band.x + dx,
            y: band.y + dy,
            village: true,
          })
    const move = asks(state).find((c) => c.type === 'moveCamp')
    expect(move).toBeDefined()
    if (move?.type !== 'moveCamp') return
    expect(Math.hypot(move.x - band.x, move.y - band.y)).toBeGreaterThan(40)
  })

  it('à l’Antiquité, courtise ses voisins jusqu’à l’alliance ; pas le guerrier', () => {
    const state = withNeighbour(10)
    const gifts = (temper: TemperName) => asks(state, temper).filter((c) => c.type === 'gift')
    expect(gifts('applique')).toHaveLength(0)
    state.inventions.entered.antiquite = 0
    expect(gifts('applique')).toHaveLength(1)
    expect(gifts('guerrier')).toHaveLength(0)
  })

  it('garde son silex tant qu’il lui manque des temples', () => {
    const state = createGame(options)
    state.tribe.materials.silex = 180
    state.usage.use = 'outils'
    const use = () => asks(state).find((c) => c.type === 'setMaterialUse')
    expect(use()).toBeUndefined()
    state.inventions.ranks.mathematiques = 'E'
    const band = state.camps.find((c) => c.owner === PLAYER)!
    state.camps.push({ ...band, id: 99, village: true, city: true })
    expect(use()).toEqual({ type: 'setMaterialUse', use: 'garder' })
  })

  it('ne scinde plus ses bandes au-delà d’un certain nombre', () => {
    const state = createGame(options)
    const band = state.camps.find((c) => c.owner === PLAYER)!
    band.members = 60
    const splits = () => asks(state).filter((c) => c.type === 'splitBand').length
    expect(splits()).toBe(1)
    for (let i = 0; i < BOT_RULES.maxBands; i++)
      state.camps.push({ ...band, id: 200 + i, members: 60 })
    expect(splits()).toBe(0)
  })
})
