/** La vie des peuples voisins. */
import { findStarts, type StartSite } from '../world/starts'
import { landRegions } from '../units/path'
import { abandonedCamps, neighbourSite } from '../signs/signs'
import { createRng } from '../core/random'
import { PEOPLE_NAMES, PEOPLE_RULES } from '../content/peoples'
import { NO_OWNER, PLAYER, claim, claimAround, frontierOf } from '../territory/territory'
import { NO_BONUS, createTribe, tickTribe } from '../tribe/tribe'
import { RELATION_RULES } from '../content/relations'
import { climateAmplitude, seasonalYield } from '../climate/seasons'
import { peopleStage } from '../tribe/peopleStage'
import { bandEfficiency, cellsRect, exploit, forageOf } from '../bands/bands'
import { BAND_RULES } from '../content/bands'
import { unionRect } from '../core/geometry'
import { VILLAGE_RULES } from '../content/villages'
import { inBounds } from '../world/world'
import { isPassable, stopMover, type Mover } from '../units/units'
import { CAMP_RULES } from '../content/camps'
import { bandsOwnedBy, nearStrangers, peopleBand, refreshPeopleZone, seatOf } from './camps'
import { climateFactor, swung, yearAt } from './climate'
import { fieldsOf } from './fields'
import { migrationSite, orderBand, restless } from './movement'
import { emit } from './news'
import { planRaid } from './raids'
import { closeCamps, personalityOf, shiftRelation, updateAlliance } from './relations'
import { colonistFoodNeed } from './settlements'
import type { Camp, GameState, People } from './state'

/** Installe les peuples voisins sur des sites viables, loin du joueur et les uns des autres. */
export function placePeoples(state: GameState, player: StartSite, count: number): void {
  if (count <= 0) return
  const { world } = state
  const regions = landRegions(world)
  const home = regions[player.y * world.width + player.x]
  // Le premier voisin naît à portée d'exploration, sur la même terre ferme.
  const near = neighbourSite(
    world,
    createRng(`voisin:${world.seed}`),
    player,
    (x, y) => regions[y * world.width + x] === home,
  )
  if (near) state.traces = abandonedCamps(world, createRng(`traces:${world.seed}`), player, near)
  const sites = [
    ...(near ? [near] : []),
    ...findStarts(
      world,
      createRng(`sites-peuples:${world.seed}`),
      count + 8,
      undefined,
      state.options.landmass,
    ),
  ]
  const taken: { x: number; y: number }[] = [player]
  for (const site of sites) {
    if (state.peoples.length >= count) break
    if (taken.some((t) => Math.hypot(t.x - site.x, t.y - site.y) < PEOPLE_RULES.spacing)) continue
    taken.push(site)
    const owner = PLAYER + 1 + state.peoples.length
    const tribe = createTribe()
    tribe.population = PEOPLE_RULES.startPopulation
    // Un tirage à part par peuple : les autres aléas du monde ne bougent pas.
    const { min, max } = PEOPLE_RULES.settleYears
    const settleYear = createRng(`sedentarite:${state.world.seed}:${owner}`).range(min, max)
    const people: People = {
      owner,
      name: PEOPLE_NAMES[state.peoples.length % PEOPLE_NAMES.length]!,
      tribe,
      met: false,
      relation: 0,
      settlesAt: Math.round(settleYear * 12),
      zone: [],
    }
    state.peoples.push(people)
    // Il part en une bande nomade, comme le joueur : sa zone la suit.
    state.camps.push(peopleBand(state, owner, site.x + 0.5, site.y + 0.5, tribe.population))
    refreshPeopleZone(state, people)
  }
}

/**
 * Un mois de vie d'un peuple voisin. Nomade, ses bandes cueillent, migrent et se scindent ;
 * sédentaire, ses villages vivent de leurs terres et de leurs champs, et un village assez
 * peuplé lève des colons. Disparu, il laisse ses terres vides.
 */
export function livePeople(state: GameState, people: People, forage: number): void {
  const { tribe, owner } = people
  if (tribe.population <= 0) return
  // Négligée, la relation revient vers la neutralité.
  const drift = RELATION_RULES.driftPerMonth
  people.relation =
    people.relation > 0
      ? Math.max(0, people.relation - drift)
      : Math.min(0, people.relation + drift)
  // Avant la rencontre, les campements voisins s'ignorent : pas de rancune accumulée.
  if (people.met) {
    const friction = Math.min(
      RELATION_RULES.tensionMaxPerMonth,
      RELATION_RULES.tensionPerMonth * closeCamps(state, owner),
    )
    shiftRelation(people, -friction * personalityOf(state, people).tension)
  }
  updateAlliance(state, people)
  planRaid(state, people)
  const camps = state.camps.filter((c) => c.owner === owner)
  const bands = camps.filter((c) => !c.village)
  const month = state.clock.tick % 12
  const home = camps[0]
  const t = home
    ? state.world.temperature[Math.floor(home.y) * state.world.width + Math.floor(home.x)]!
    : 0.5
  const season = seasonalYield(month, swung(state, climateAmplitude(t)))
  const year = (home ? yearAt(state, home.x, home.y) : 1) * climateFactor(state)
  const stage = peopleStage(state.clock.tick)
  if (bands.length > 0) {
    // Nomade : il cueille ce qui reste des zones de ses bandes, et les use, comme le joueur.
    const zone = people.zone ?? []
    const offered =
      forageOf(zone, state.territory.weights, state.abundance) * BAND_RULES.yieldPerCell
    const available = offered * season * year
    let efficiency = 0
    for (const b of bands) efficiency += (b.members ?? 0) * bandEfficiency(b.members ?? 0)
    efficiency = tribe.population > 0 ? efficiency / tribe.population : 1
    tickTribe(tribe, available, { ...NO_BONUS, efficiency })
    exploit(
      zone,
      state.abundance,
      state.depleted,
      available > 0 ? tribe.lastProduction / available : 0,
      0,
    )
    const rect = cellsRect(zone, state.world.width)
    if (rect) state.abundanceDirty = unionRect(state.abundanceDirty, rect)
  } else {
    // Sédentaire : ses villages vivent comme ceux du joueur, d'une part durable de leurs terres
    // et de leurs champs à la moisson, améliorée par les progrès de son époque.
    const available = forage * BAND_RULES.yieldPerCell * season * year
    let crops = 0
    for (const c of fieldsOf(state, month, owner).values()) crops += c * year
    tribe.food += crops
    tickTribe(
      tribe,
      available,
      {
        gather: stage.gather,
        growth: stage.growth,
        storageMonths: VILLAGE_RULES.storageMonths,
      },
      0,
      crops,
    )
  }
  if (tribe.population <= 0) {
    state.camps = state.camps.filter((c) => c.owner !== owner)
    people.zone = []
    // Ses terres redeviennent libres : d'autres pourront s'y étendre.
    const { width } = state.world
    state.territory.owner.forEach((o, i) => {
      if (o === owner) claim(state.territory, i % width, Math.floor(i / width), NO_OWNER)
    })
    if (people.met) emit(state, { type: 'peopleGone', name: people.name }, camps[0] ?? null)
    return
  }
  spreadMembers(camps, tribe.population)
  if (bands.length > 0) {
    roamPeople(state, people, bands)
    return
  }
  // Comme le joueur, un village assez peuplé lève des colons, qui fondent un village plus loin.
  if (camps.length >= stage.maxVillages) return
  const source = camps.find(
    (c) =>
      (c.members ?? 0) >= VILLAGE_RULES.colonistMinVillage && tribe.food >= colonistFoodNeed(c),
  )
  if (!source) return
  const rng = state.peopleRng
  const { min, max } = PEOPLE_RULES.campDistance
  for (let attempt = 0; attempt < PEOPLE_RULES.campAttempts; attempt++) {
    const angle = rng.range(0, Math.PI * 2)
    const dist = rng.range(min, max)
    const cx = Math.floor(source.x + Math.cos(angle) * dist)
    const cy = Math.floor(source.y + Math.sin(angle) * dist)
    if (!inBounds(state.world, cx, cy) || !isPassable(state.world, cx + 0.5, cy + 0.5)) continue
    const held = state.territory.owner[cy * state.world.width + cx]!
    if (held !== NO_OWNER && held !== owner) continue
    const x = cx + 0.5
    const y = cy + 0.5
    if (state.camps.some((c) => Math.hypot(c.x - x, c.y - y) < CAMP_RULES.minDistance)) continue
    // Comme ses bandes, ses colons ne s'installent pas sous le nez d'un autre peuple.
    if (nearStrangers(state, owner, x, y)) continue
    tribe.food -= VILLAGE_RULES.colonistFood
    source.members = (source.members ?? 0) - VILLAGE_RULES.colonists
    const camp: Camp = {
      id: state.nextId++,
      owner,
      x,
      y,
      village: true,
      members: VILLAGE_RULES.colonists,
    }
    state.camps.push(camp)
    claimAround(state.territory, state.world, seatOf(camp), CAMP_RULES.claimRadius)
    return
  }
}

/** Les bandes d'un peuple s'installent : chacune devient un village, et sa zone sa terre. */
export function settlePeople(state: GameState, people: People): void {
  const bands = bandsOwnedBy(state, people.owner)
  if (bands.length === 0) return
  for (const band of bands) {
    band.village = true
    stopMover(band as Mover)
  }
  // Les zones deviennent terres des villages : ils pourront pousser depuis elles.
  frontierOf(state.territory, people.owner).push(
    ...(people.zone ?? []).filter((i) => state.territory.owner[i] === people.owner),
  )
  people.zone = []
}

/** Répartit les gens d'un peuple entre ses campements, au prorata de ce qu'ils avaient. */
function spreadMembers(camps: readonly Camp[], total: number): void {
  if (camps.length === 0) return
  const before = camps.reduce((sum, c) => sum + (c.members ?? 0), 0)
  let left = Math.max(0, Math.round(total))
  camps.forEach((c, k) => {
    const share =
      k === camps.length - 1
        ? left
        : Math.min(
            left,
            Math.round(before > 0 ? ((c.members ?? 0) * total) / before : total / camps.length),
          )
    c.members = share
    left -= share
  })
}

/**
 * Les bandes d'un peuple nomade vivent comme celles du joueur qui migrent seules : elles
 * partent quand leurs terres s'épuisent, ne les nourrissent pas ou sont trop proches d'une
 * autre de leurs bandes. Une bande trop nombreuse se scinde, et la jeune part ailleurs.
 */
function roamPeople(state: GameState, people: People, bands: readonly Camp[]): void {
  let count = bands.length
  for (const band of bands) {
    const members = band.members ?? 0
    if (count < PEOPLE_RULES.maxBands && members > PEOPLE_RULES.splitAbove) {
      const leaving = Math.floor(members / 2)
      band.members = members - leaving
      const young = peopleBand(state, people.owner, band.x, band.y, leaving)
      state.camps.push(young)
      count++
      const site = migrationSite(state, young, 0)
      if (site) orderBand(state, young, site.x, site.y)
    }
    if (band.target) continue
    const why = restless(state, band)
    if (!why) continue
    const site = migrationSite(state, band, why === 'serrées' ? 0 : undefined)
    if (site) orderBand(state, band, site.x, site.y)
  }
  refreshPeopleZone(state, people)
}
