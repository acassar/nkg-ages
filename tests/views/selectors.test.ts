import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import {
  applyCommand,
  birthOutlook,
  clearDirty,
  createGame,
  step,
  type GameState,
} from '@/engine/game'
import { loadGame, saveGame } from '@/engine/save/save'
import { BAND_RULES } from '@/engine/content/bands'
import { VILLAGE_RULES } from '@/engine/content/villages'
import { isWater } from '@/engine/content/biomes'
import {
  buildGameView,
  buildWorldSnapshot,
  formatYear,
  formatStat,
  patchOf,
} from '@/views/selectors'
import { home } from '../home'
import { PLAYER } from '@/engine/territory/territory'
import { Visibility } from '@/engine/fog/fog'

const game = () =>
  createGame({ seed: 'vues', randomStart: false, width: 128, height: 64, secrets: false })

describe('dates', () => {
  it('écrit les dates avant notre ère, arrondies à la dizaine', () => {
    expect(formatYear(-12000)).toBe('12\u202f000 av. J.-C.')
    expect(formatYear(-3404.2)).toBe('3\u202f400 av. J.-C.')
  })
  it('écrit les dates de notre ère', () => {
    expect(formatYear(1789)).toBe('1\u202f790 apr. J.-C.')
  })
  it('n’écrit jamais d’année 0', () => {
    expect(formatYear(-3)).toBe('10 av. J.-C.')
    expect(formatYear(2)).toBe('10 apr. J.-C.')
  })
  it('montre l’ère de la tribu et son écart à l’histoire', () => {
    const g = game()
    let view = buildGameView(g)
    expect(view).toMatchObject({ eraName: 'Paléolithique', historyGap: 0 })
    expect(view.dateLabel).toBe('12\u202f000 av. J.-C.')
    // Agriculture dès l'an 5 : le Néolithique arrive vers 11 200 av. J.-C., 2 200 ans tôt.
    g.clock.tick = 60
    g.inventions.entered.neolithique = 60
    view = buildGameView(g)
    expect(view).toMatchObject({ eraName: 'Néolithique', historyGap: 2200 })
    // Toujours au Paléolithique en l'an 25 : l'histoire est au Néolithique depuis 1 000 ans.
    const slow = game()
    slow.clock.tick = 300
    expect(buildGameView(slow)).toMatchObject({ eraName: 'Paléolithique', historyGap: -1000 })
  })
})

describe('morceaux de grille', () => {
  it('copie exactement le rectangle demandé', () => {
    const cells = Uint8Array.from({ length: 16 }, (_, i) => i)
    const p = patchOf(cells, 4, { x: 1, y: 1, w: 2, h: 2 })
    expect(p).toEqual({ x: 1, y: 1, w: 2, h: 2, data: Uint8Array.from([5, 6, 9, 10]) })
  })
  it('ne renvoie rien sans zone modifiée', () => {
    expect(patchOf(new Uint8Array(4), 2, null)).toBeNull()
  })
})

describe('vues de partie', () => {
  it('envoie les grilles entières au départ', () => {
    const g = game()
    const view = buildGameView(g, true)
    expect(view.fog).toMatchObject({ x: 0, y: 0, w: 128, h: 64 })
    expect(view.territory?.data.length).toBe(128 * 64)
    expect('units' in view).toBe(false)
    expect(view.camps[0]?.mine).toBe(true)
  })

  it("n'envoie ensuite que les zones modifiées", () => {
    const g = game()
    g.fog.dirty = null
    g.territory.dirty = null
    expect(buildGameView(g).fog).toBeNull()
    // Rien ne bouge : rien à renvoyer.
    step(g)
    expect(buildGameView(g).fog).toBeNull()
    const band = g.camps[0]!
    band.target = { x: band.x + 3, y: band.y }
    step(g)
    const view = buildGameView(g)
    expect(view.fog).not.toBeNull()
    expect(view.fog!.w * view.fog!.h).toBeLessThan(128 * 64)
  })

  it('envoie l’abondance des terres : entière au départ, puis la zone usée chaque mois', () => {
    const g = game()
    const first = buildGameView(g, true).abundance!
    expect(first).toMatchObject({ x: 0, y: 0, w: 128, h: 64 })
    expect(first.data.every((v) => v === 255)).toBe(true)
    clearDirty(g)
    expect(buildGameView(g).abundance).toBeNull()
    step(g)
    const worn = buildGameView(g).abundance!
    expect(worn.w * worn.h).toBeLessThan(128 * 64)
    expect(worn.data.some((v) => v < 255)).toBe(true)
  })

  it('invariant : une texture tenue à jour par les seuls envois suit l’abondance (fast-check)', async () => {
    // Ce que fait le rendu : il part de la grille entière puis n'applique que les morceaux.
    const encode = (g: GameState) => Uint8Array.from(g.abundance, (a) => Math.round(a * 255))
    const apply = (mirror: Uint8Array, g: GameState) => {
      const p = buildGameView(g).abundance
      clearDirty(g)
      if (!p) return
      for (let y = 0; y < p.h; y++)
        mirror.set(p.data.subarray(y * p.w, (y + 1) * p.w), (p.y + y) * 128 + p.x)
    }
    // Asynchrone, rendant la main chaque mois : un long test synchrone bloque le worker de
    // vitest, qui ne répond plus au processus principal sous la couverture (erreur en CI).
    const yieldToLoop = () => new Promise((resolve) => setTimeout(resolve, 0))
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 12 }),
        fc.boolean(),
        fc.integer({ min: 0, max: 5 }),
        fc.constantFrom([12, 0], [-12, 0], [0, 10], [0, -10]),
        async (months, reload, moveAt, [dx, dy]) => {
          let g = game()
          const mirror = buildGameView(g, true).abundance!.data.slice()
          clearDirty(g)
          for (let m = 0; m < months; m++) {
            // La bande part plus loin : les terres quittées repoussent hors de sa zone.
            if (m === moveAt) {
              const c = g.camps[0]!
              applyCommand(g, { type: 'moveCamp', campId: c.id, x: c.x + dx!, y: c.y + dy! })
            }
            await yieldToLoop()
            step(g)
            // Une partie reprise renvoie tout.
            if (reload && m === Math.floor(months / 2)) g = loadGame(saveGame(g))
            apply(mirror, g)
            expect(mirror).toEqual(encode(g))
          }
        },
      ),
      { numRuns: 4 },
    )
  }, 30_000)

  it('montre la tribu, arrondie, et prévient de la famine', () => {
    const g = game()
    home(g).food = 12.7
    home(g).lastProduction = 10.04
    home(g).lastConsumption = 12
    g.events.push({ type: 'famine', campId: g.camps[0]!.id })
    const view = buildGameView(g)
    expect(view.tribe).toMatchObject({ population: 12, starving: false })
    // Pas de vivres pour toute la tribu : chaque bande montre les siens.
    expect(view.tribe).not.toHaveProperty('food')
    expect(view.camps[0]!.larder).toMatchObject({ food: 12, balance: -2 })
    expect(view.camps[0]!.larder!.capacity).toBeGreaterThan(0)
    expect(view.notices[0]).toMatch(/^Famine/)
  })

  it('ne montre que les gisements déjà vus, avec leur rang et leur exploitation', () => {
    const g = game()
    const c = g.camps[0]!
    const at = { x: Math.floor(c.x), y: Math.floor(c.y) }
    g.deposits = [
      { id: 1, kind: 'baies', ...at, rank: 'B' },
      { id: 2, kind: 'silex', x: 0, y: 0, rank: 'S' },
    ]
    g.tribe.materials.silex = 3.7
    const view = buildGameView(g)
    expect(view.deposits).toEqual([
      expect.objectContaining({ id: 1, name: 'Baies', rank: 'B', held: true, category: 'food' }),
    ])
    expect(view.tribe.materials).toEqual([{ kind: 'silex', name: 'Silex', amount: 3, cap: 600 }])
  })

  it('ne montre que les troupeaux en vue, et prévient d’un chasseur tué', () => {
    const g = game()
    const c = g.camps[0]!
    g.herds = [
      { id: 1, kind: 'cerf', x: c.x, y: c.y, size: 5, goal: { x: c.x, y: c.y } },
      { id: 2, kind: 'mammouth', x: 0.5, y: 0.5, size: 4, goal: { x: 0.5, y: 0.5 } },
    ]
    g.events.push({ type: 'hunterKilled', animal: 'mammouth' })
    const view = buildGameView(g)
    expect(view.herds).toEqual([
      expect.objectContaining({ id: 1, kind: 'cerf', name: 'Cerfs', size: 5, tame: false }),
    ])
    expect(view.notices).toEqual(['Chasse : un chasseur de la bande est mort face aux mammouths.'])
  })

  it('montre la bande : ses gens, son efficacité, ses terres et ce qui empêche de la scinder', () => {
    const g = game()
    const view = buildGameView(g)
    const camp = view.camps.find((c) => c.mine)!
    expect(camp.members).toBe(g.tribe.population)
    expect(camp.band).toMatchObject({ efficiency: 1, land: 'abondantes', target: null })
    expect(camp.band!.splitBlocked).toMatch(/personnes/)
    expect(view.tribe).toMatchObject({ camps: 1, bands: 1, efficiency: 1 })
    // Trop grande, elle cueille moins bien ; sur des terres épuisées, l'état le dit.
    g.camps[0]!.members = 40
    g.abundance.fill(0.2)
    const later = buildGameView(g).camps.find((c) => c.mine)!
    expect(later.band!.efficiency).toBeLessThan(1)
    expect(later.band!.land).toBe('épuisées')
    expect(later.band!.splitBlocked).toBeNull()
    // Un village n'est plus une bande.
    g.camps[0]!.village = true
    expect(buildGameView(g).camps.find((c) => c.mine)!.band).toBeNull()
  })

  it('rédige les événements rares avec leur rang', () => {
    const g = game()
    g.events.push(
      { type: 'rare', event: 'maladie', amount: -1 },
      { type: 'rare', event: 'nouveauxVenus', amount: 3 },
      { type: 'rare', event: 'filon', amount: 0, rank: 'A' },
      { type: 'rare', event: 'tempete', amount: -9 },
    )
    expect(buildGameView(g).notices).toEqual([
      'Maladie (C) : une maladie emporte 1 personne.',
      'Nouveaux venus (C) : 3 errants rejoignent la tribu.',
      'Filon (A) : un filon de silex de rang A affleure sur le territoire.',
      'Tempête (D) : une tempête gâte une part de la réserve, 9 rations perdues.',
    ])
  })

  it('montre la saison, annonce l’hiver et compte la nourriture gâtée dans le bilan', () => {
    const g = game()
    expect(buildGameView(g).season).toMatchObject({ kind: 'hiver', name: 'Hiver' })
    g.clock.tick = 6
    const summer = buildGameView(g).season
    expect(summer.kind).toBe('ete')
    expect(summer.gather).toBeGreaterThan(100)
    g.events.push({ type: 'winter', yieldFactor: 0.48 })
    home(g).lastProduction = 20
    home(g).lastConsumption = 12
    home(g).lastSpoiled = 1.5
    const view = buildGameView(g)
    expect(view.notices).toEqual([
      "L'hiver arrive : la cueillette tombe à 48 % jusqu'au printemps.",
    ])
    expect(view.camps[0]!.larder).toMatchObject({ balance: 6.5, spoiled: 1.5 })
  })

  it('montre les villages, ce qui empêche d’en bâtir et la moisson dans le bilan', () => {
    const g = game()
    let view = buildGameView(g)
    expect(view.tribe).toMatchObject({ villages: 0, farming: false, crops: 0 })
    expect(view.tribe.villageBlocked).toMatch(/Agriculture/)
    expect(view.camps[0]!.village).toBe(false)
    expect(view.camps[0]!.colonists).toBeNull()
    expect(view.camps[0]!.band!.settlers).toBe(false)
    g.inventions.ranks.agriculture = 'E'
    view = buildGameView(g)
    expect(view.tribe.farming).toBe(true)
    expect(view.camps[0]!.band!.settlers).toBe(true)
    g.camps[0]!.village = true
    home(g).lastProduction = 10
    home(g).lastCrops = 30
    home(g).lastConsumption = 12
    home(g).lastSpoiled = 0
    view = buildGameView(g)
    expect(view.camps[0]!.village).toBe(true)
    expect(view.tribe).toMatchObject({ villages: 1, crops: 30 })
    // Un village lève des colons ; trop petit, il dit pourquoi.
    expect(view.camps[0]!.colonists).toMatchObject({
      count: 20,
      blocked: expect.stringMatching(/habitants/),
    })
    expect(view.camps[0]!.larder!.balance).toBe(28)
    // Un village peut déménager : coût selon ses gens, portée et écart à garder.
    expect(view.camps[0]!.relocation).toMatchObject({
      cost: `${60 + g.camps[0]!.members!} rations`,
      blocked: expect.stringMatching(/rations/),
      reach: 30,
      spacing: 16,
    })
    // En route, ce n'est plus un village : il se réinstalle sans payer.
    g.camps[0]!.village = false
    g.camps[0]!.convoy = 'village'
    view = buildGameView(g)
    expect(view.camps[0]!.relocation).toBeNull()
    expect(view.camps[0]!.band!.convoy).toBe('village')
    expect(view.camps[0]!.upgrade).toMatchObject({ to: 'village', cost: 'déjà payé' })
  })

  it('ne liste que les peuples rencontrés, avec leur humeur et ce qu’on peut leur proposer', () => {
    const g = createGame({ seed: 'voisins', randomStart: false, width: 320, height: 160 })
    expect(buildGameView(g).peoples).toEqual([])
    const p = g.peoples[0]!
    p.met = true
    p.relation = 25
    p.tribe.population = 137
    const [view] = buildGameView(g).peoples
    expect(view).toMatchObject({ id: p.owner, name: p.name, population: 140, mood: 'Amical' })
    expect(view!.trade).toBe('10 silex → 25 rations')
    expect(view!.tradeBlocked).toMatch(/silex/)
  })

  it('montre qui chasse et qui cueille dans chaque bande, et prévient de la viande perdue', () => {
    const g = game()
    g.events.push({ type: 'meatLost', amount: 7 })
    g.camps[0]!.hunters = 4
    let view = buildGameView(g)
    expect(view.camps[0]!.larder).toMatchObject({ hunters: 4, gatherers: 8, resting: false })
    expect(view.notices).toEqual([
      'Chasse : la réserve est pleine, 7 rations de viande sont perdues.',
    ])
    home(g).food = view.camps[0]!.larder!.capacity + 1
    view = buildGameView(g)
    expect(view.camps[0]!.larder!.resting).toBe(true)
  })

  it('montre les inventions : coût, blocage, avancement et statistique au rang', () => {
    const g = game()
    let view = buildGameView(g)
    const lance = view.inventions.find((i) => i.kind === 'lance')!
    expect(lance).toMatchObject({ rank: null, stat: null, cost: ['15 silex'] })
    expect(lance.blocked).toBe('Il faut 15 silex')
    g.inventions.ranks.lance = 'S'
    g.inventions.current = { kind: 'panier', progress: 45, work: 90 }
    g.events.push({ type: 'invented', invention: 'lance', rank: 'B', kept: 'S' })
    view = buildGameView(g)
    const [l, p] = view.inventions
    expect(l).toMatchObject({ rank: 'S', stat: 'Dégâts 7 ± 3' })
    expect(p).toMatchObject({ progress: 0.5, blocked: null })
    expect(p!.monthsLeft).toBeGreaterThan(0)
    expect(view.notices[0]).toBe(
      'Invention : Lance de rang B, dégâts 5,8 ± 1,9 (le rang S obtenu avant est gardé).',
    )
  })

  it('montre le score, l’objectif et la fin de partie', () => {
    const g = game()
    let view = buildGameView(g)
    expect(view.score).toBeGreaterThan(0)
    expect(view.goal.map((s) => s.label)).toEqual(['Habitants', 'Campements', 'Inventions'])
    expect(view.goal[0]).toMatchObject({ have: 12, done: false })
    expect(view.outcome).toBeNull()
    g.outcome = { type: 'defeat', tick: 13, score: 42 }
    g.events.push({ type: 'defeat' }, { type: 'victory' })
    view = buildGameView(g)
    expect(view.outcome).toMatchObject({ type: 'defeat', score: 42 })
    expect(view.outcome!.dateLabel).toBe('11\u202f830 av. J.-C.')
    expect(view.notices).toEqual([
      'Défaite : la tribu a disparu.',
      "Victoire : la tribu a atteint l'objectif du Paléolithique.",
    ])
  })

  it('écrit les statistiques avec leur unité', () => {
    expect(formatStat({ mean: 22.5, spread: 3 }, '%')).toBe('+22,5 ± 3 %')
    expect(formatStat({ mean: 4, spread: 0 }, 'mois')).toBe('4 mois')
    expect(formatStat({ mean: -20, spread: 5 }, '%')).toBe('-20 ± 5 %')
    expect(formatStat({ mean: 3, spread: 0 }, 'cases')).toBe('+3 cases')
    expect(formatStat({ mean: 1, spread: 0 }, 'cases')).toBe('+1 case')
  })

  it('rédige les événements du moteur pour le joueur', () => {
    const g = game()
    expect(buildGameView(g).notices).toEqual([])
    g.events.push({ type: 'bandGaveUp', campId: g.camps[0]!.id })
    g.events.push({ type: 'hunterKilled', animal: 'sanglier' })
    expect(buildGameView(g).notices).toEqual([
      'La bande s’arrête : aucun chemin connu assez court ne mène à sa destination.',
      'Chasse : un chasseur de la bande est mort face aux sangliers.',
    ])
  })

  it("ne partage pas d'objets mutables avec le moteur", () => {
    const g = game()
    g.camps[0]!.target = { x: 3, y: 3 }
    const view = buildGameView(g)
    view.camps[0]!.band!.target!.x = 99
    expect(g.camps[0]!.target!.x).toBe(3)
  })

  it('code l’altitude sur un octet, eau sous 128 et terre au-dessus', () => {
    const g = game()
    const snap = buildWorldSnapshot(g)
    for (let i = 0; i < snap.elevation.length; i++) {
      expect(snap.elevation[i]! >= 128).toBe(g.world.elevation[i]! >= 0)
    }
    expect(snap.biome).not.toBe(g.world.biome)
    expect(snap.river).not.toBe(g.world.river)
    expect([...snap.river]).toEqual([...g.world.river])
  })

  it('code les rendements de chaque cellule : vivres et moisson, rien sur l’eau', () => {
    const g = game()
    const snap = buildWorldSnapshot(g)
    const { food, crops } = snap.yieldScale
    for (let i = 0; i < snap.food.length; i++) {
      const wanted = (g.territory.weights![i]! * BAND_RULES.yieldPerCell) / food
      expect(Math.abs(snap.food[i]! / 255 - Math.min(1, wanted))).toBeLessThan(1 / 255)
      expect(
        Math.abs(snap.crops[i]! / 255 - (g.fertility[i]! * VILLAGE_RULES.cropPerCell) / crops),
      ).toBeLessThan(1 / 255)
      if (isWater(g.world.biome[i]!)) expect(snap.food[i]).toBe(0)
    }
    // Toute l'échelle sert : les terres les plus riches approchent son haut.
    expect(Math.max(...snap.food)).toBeGreaterThan(150)
  })
})

describe('campements choisis', () => {
  it('dit ce que devient chaque campement du joueur, et ce qui l’en empêche', () => {
    const g = game()
    const camp = buildGameView(g).camps.find((c) => c.mine)!
    expect(camp.upgrade).toMatchObject({
      to: 'village',
      blocked: expect.stringMatching(/Agriculture/),
    })
    g.camps[0]!.village = true
    expect(buildGameView(g).camps[0]!.upgrade).toMatchObject({
      to: 'city',
      cost: expect.stringMatching(/cuivre/),
    })
    g.camps[0]!.city = true
    expect(buildGameView(g).camps[0]!.upgrade).toBeNull()
  })
})

describe('mode spectateur', () => {
  const options = { seed: 'spectateur', randomStart: false, width: 320, height: 160 }

  it('montre toute la carte, les camps et les terres des voisins, avec leurs gens', () => {
    const g = createGame({ ...options, spectator: true })
    const view = buildGameView(g, true)
    expect(view.fog!.data.every((v) => v === Visibility.Visible)).toBe(true)
    const theirs = view.camps.filter((c) => !c.mine)
    expect(theirs.length).toBe(g.peoples.length)
    expect(theirs.every((c) => c.members !== null && c.members > 0)).toBe(true)
    const owners = new Set(view.territory!.data)
    for (const p of g.peoples) expect(owners.has(p.owner)).toBe(true)
  })

  it('ne change rien au moteur : même brouillard, même partie qu’un joueur normal', () => {
    const a = createGame({ ...options, spectator: true })
    const b = createGame(options)
    for (let i = 0; i < 24; i++) {
      buildGameView(a)
      step(a)
      step(b)
    }
    expect(a.fog.cells).toEqual(b.fog.cells)
    expect(a.territory.owner).toEqual(b.territory.owner)
    expect(a.tribe.population).toBe(b.tribe.population)
  })

  it('sans lui, les voisins restent cachés sous le brouillard', () => {
    const view = buildGameView(createGame(options), true)
    expect(view.camps.filter((c) => !c.mine)).toHaveLength(0)
  })
})

describe('fiche « Pourquoi ? »', () => {
  const why = (g: GameState) => buildGameView(g).camps.find((c) => c.mine)!.why!

  it('détaille le dernier mois, et le bilan est la somme de ses postes', () => {
    const g = game()
    const larder = home(g)
    Object.assign(larder, {
      food: 30,
      lastProduction: 8,
      lastMeat: 3,
      lastConsumption: 12,
      lastSpoiled: 0.5,
    })
    const sheet = why(g)
    expect(sheet.flows.map((f) => [f.id, f.amount])).toEqual([
      ['cueillette', 8],
      ['viande', 3],
      ['repas', -12],
      ['pertes', -0.5],
    ])
    expect(sheet.balance).toBe(-1.5)
    expect(sheet.emptyIn).toBe(20)
    expect(sheet.reserveMonths).toBe(2.5)
    expect(sheet.births).toBe('Aucune naissance : la réserve a fondu le mois dernier.')
  })

  it('dit ce qui empêche les naissances : la famine, puis une réserve trop maigre', () => {
    const g = game()
    const larder = home(g)
    larder.food = 1
    expect(why(g).births).toMatch(/au moins 2 mois de repas/)
    larder.starvingMonths = 2
    expect(why(g).births).toMatch(/famine/)
  })

  it('annonce la prochaine naissance au mois où elle arrive', () => {
    const g = game()
    g.herds = []
    const announced = birthOutlook(g, g.camps[0]!).nextIn
    expect(why(g).births).toContain(`environ ${announced} mois`)
    // Réserve tenue pleine, sans pertes : la naissance tombe bien dans le délai annoncé.
    const before = g.tribe.population
    for (let month = 0; month < announced!; month++) {
      home(g).food = 90
      step(g)
    }
    expect(g.tribe.population).toBeGreaterThan(before)
  })

  it('donne la saison, les terres usées et la bande trop nombreuse en écarts à la normale', () => {
    const g = game()
    g.abundance.fill(0.4)
    g.camps[0]!.members = 40
    const factors = Object.fromEntries(why(g).factors.map((f) => [f.id, f.percent]))
    expect(factors.terres).toBe(-60)
    expect(factors.nombre).toBeLessThan(0)
    expect(factors.saison).toBeLessThan(0)
    expect(factors.outils).toBeUndefined()
  })

  it('n’existe pas pour un camp voisin', () => {
    const g = game()
    const c = g.camps[0]!
    g.camps.push({ id: 999, owner: PLAYER + 1, x: c.x, y: c.y, members: 9 })
    const others = buildGameView(g).camps.filter((camp) => !camp.mine)
    expect(others).toHaveLength(1)
    expect(others[0]!.why).toBeNull()
  })
})

describe('vue de la grande chasse et des signes', () => {
  it('donne les chances et les risques quand un mammouth est en vue', () => {
    const g = createGame({ seed: 'vue-mammouth', randomStart: false, width: 192, height: 96 })
    const c = g.camps.find((c) => c.owner === PLAYER)!
    g.herds = [{ id: 1, kind: 'mammouth', x: c.x, y: c.y, size: 4, goal: { x: c.x, y: c.y } }]
    const view = () => buildGameView(g).camps.find((v) => v.id === c.id)!.mammoth
    const m = view()!
    expect(m.hunters).toBe(Math.floor(c.members! / 2))
    expect(m.low).toBeLessThanOrEqual(m.chance)
    expect(m.high).toBeGreaterThanOrEqual(m.chance)
    expect(m.deathsFailure).toBeGreaterThan(m.deathsSuccess)
    expect(applyCommand(g, { type: 'huntMammoth', campId: c.id }).ok).toBe(true)
    const [notice] = buildGameView(g).notices
    expect(notice).toMatch(/mammouth/i)
    g.herds = []
    expect(view()).toBeNull()
  })

  it('montre les fumées d’un peuple pas encore rencontré, puis les efface', () => {
    const g = createGame({ seed: 'voisin-0', randomStart: false })
    step(g)
    expect(buildGameView(g).signs.some((s) => s.kind === 'fumee')).toBe(true)
    for (const p of g.peoples) p.met = true
    expect(buildGameView(g).signs.some((s) => s.kind === 'fumee')).toBe(false)
  })
})
