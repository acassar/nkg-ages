/**
 * Joueur automatique : il joue la tribu dans la sonde d'équilibrage, le mode spectateur et
 * le bench, comme un débutant appliqué (ou avec un autre tempérament, voir `TEMPERS`). Il ne
 * lit que l'état et n'agit que par des commandes, comme l'interface.
 */
import {
  applyCommand,
  cannotBuildCity,
  cannotBuildWork,
  campCrowding,
  cannotHuntMammoth,
  pendingOrientation,
  orientationsOf,
  mammothOdds,
  larderOf,
  campCapacity,
  cannotBuildVillage,
  cannotRaiseColonists,
  FERTILITY,
  PLAYER,
  VILLAGE_RULES,
  Visibility,
  BAND_RULES,
  bandsOf,
  cannotGift,
  cannotPayRaid,
  cannotFightEpidemic,
  careCost,
  cannotSetPosture,
  spreadOf,
  type PostureId,
  TRIBUTE_KINDS,
  campDefense,
  repelOdds,
  type Camp,
  type RaidParty,
  cannotStart,
  cannotBuy,
  cannotTrade,
  cannotSendMission,
  NO_ROUTE,
  MISSION_RULES,
  requestCost,
  missionsOpen,
  RESOURCE_RULES,
  herdsSeenBy,
  BUYABLE_KINDS,
  MATERIAL_CAP,
  frontierTarget,
  sameLand,
  cannotChoose,
  cannotFeast,
  feastCost,
  storedFood,
  type ChoiceId,
  type MissionKind,
  INVENTION_KINDS,
  INVENTION_RULES,
  practicedShare,
  RELATION_RULES,
  ALLY_RULES,
  WORK_RULES,
  BUILDING_RULES,
  cannotConstruct,
  type BuildingKind,
  victoriesOpen,
  victoryRules,
  type GameState,
} from '@/engine'
import type { BiomeId } from '@/engine/content/biomes'

/** Réglages du joueur automatique, communs à tous les tempéraments. */
export const BOT_RULES = {
  /** Attaque le mammouth avec au moins ces chances, quand la réserve a de la place. */
  mammothChance: 0.5,
  /** Passe aux outils au-delà de tant de silex, et y renonce sous `keepBelow`. */
  toolsAbove: 150,
  keepBelow: 60,
  /** Donne une fête s'il lui reste encore tant de silex après. */
  feastSpare: 150,
  /** Mois de repas qu'il garde quand il accorde une demande à un voisin. */
  keepMonths: 2,
  /** Au-delà, il n'envoie pas de groupe. */
  missionRange: 70,
  /** Jusqu'où une bande s'enfuit. */
  fleeDistance: 24,
  /** Il envoie un groupe chasser au loin quand la réserve est sous cette part. */
  huntAwayBelow: 0.6,
  /** Il va chercher un matériau dont la réserve est sous ce niveau. */
  fetchBelow: 40,
  /** Mois entre deux missions (reconnaissance) lancées sans besoin pressant. */
  scoutEvery: 36,
  /** Mois de repas devant elle pour qu'une bande parte explorer. */
  exploreMonths: 3,
  /** Il achète un métal dont la réserve est sous ce niveau, avec tant de mois de repas. */
  buyBelow: 50,
  buyMonths: 6,
  /** Villages de plus que ce qu'il administre, avant de ne plus lever de colons. */
  spreadSlack: 4,
  /** Bandes au-delà desquelles il ne scinde plus : elles n'auraient où s'installer. */
  maxBands: 12,
  /** À l'Antiquité, il courtise ses voisins avec tant de mois de repas devant lui. */
  courtMonths: 3,
  /** Il échange son silex quand la réserve en déborde (part du plafond) ou que la faim vient. */
  tradeSurplus: 0.5,
  tradeMonths: 3,
} as const

export interface Temper {
  /** Offre un présent à un voisin dont la relation tombe sous ce seuil, si les vivres le permettent. */
  giftBelow: number
  /** En dessous de cette chance de repousser des pillards, il paie ou fuit (0 : il se bat toujours). */
  fightOdds: number
  /** Mois entre deux départs vers l'inconnu. */
  exploreEvery: number
}

/** Manières de jouer : la sonde les compare, le mode spectateur joue « appliqué ». */
export const TEMPERS = {
  applique: { giftBelow: RELATION_RULES.raidBelow + 20, fightOdds: 0.6, exploreEvery: 24 },
  prudent: { giftBelow: 0, fightOdds: 0.9, exploreEvery: 48 },
  explorateur: { giftBelow: RELATION_RULES.raidBelow + 20, fightOdds: 0.6, exploreEvery: 6 },
  guerrier: { giftBelow: RELATION_RULES.min, fightOdds: 0, exploreEvery: 24 },
} as const satisfies Record<string, Temper>
export type TemperName = keyof typeof TEMPERS

export interface Bot {
  /** Décide et agit pour ce mois. À appeler avant chaque pas du moteur. */
  play(state: GameState): void
}

/** Par où passent les commandes du robot : la sonde s'y glisse pour les compter. */
export type Send = typeof applyCommand

export function createBot(
  _seed: string,
  send: Send = applyCommand,
  temper: TemperName = 'applique',
): Bot {
  const rules: Temper = TEMPERS[temper]
  // Destinations refusées (terre hors d'atteinte) : les redemander chaque mois coûte une
  // recherche de chemin entière pour rien.
  const unreachable = new Set<string>()
  return {
    play(state) {
      decide(state, send)
      orient(state, send)
      posture(state, send)
      invent(state, send)
      grow(state, send, unreachable)
      mammoth(state, send)
      works(state, send)
      buildings(state, send)
      materials(state, send)
      bands(state, send)
      diplomacy(state, send, rules)
      commerce(state, send)
      explore(state, send, rules, unreachable)
      missions(state, send, rules, unreachable)
      raids(state, send, rules)
      epidemics(state, send)
    },
  }
}

/** Une épidémie : soigner si les réserves le permettent, fermer les chemins si elle gagne. */
function epidemics(state: GameState, send: Send): void {
  const current = state.epidemics.current
  if (!current) return
  const spare = storedFood(state) - careCost(state.tribe.population)
  if (spare >= state.tribe.population && cannotFightEpidemic(state, 'soigner') === null)
    send(state, { type: 'fightEpidemic', response: 'soigner' })
  if (current.sick.length > 1 && cannotFightEpidemic(state, 'isoler') === null)
    send(state, { type: 'fightEpidemic', response: 'isoler' })
}

/** La voie de l'ère : la défense si des pillards rôdent, sinon la première proposée. */
function orient(state: GameState, send: Send): void {
  const era = pendingOrientation(state)
  if (!era) return
  const ways = orientationsOf(era.id)
  const threatened = state.raids.length > 0 || state.peoples.some((p) => p.relation < 0)
  const way = (threatened && ways.find((w) => w.effects.defense)) || ways[0]
  if (way) send(state, { type: 'orient', orientation: way.id })
}

/** La posture : se défendre si des pillards marchent, sinon apprendre tant qu'il reste à savoir. */
function posture(state: GameState, send: Send): void {
  const unknown = INVENTION_KINDS.some((k) => !state.inventions.ranks[k])
  const fed = storedFood(state) >= state.tribe.population * BOT_RULES.exploreMonths
  const wanted: PostureId =
    state.raids.length > 0 ? 'defendre' : unknown && fed ? 'apprendre' : 'prosperer'
  if (cannotSetPosture(state, wanted) === null) send(state, { type: 'setPosture', posture: wanted })
}

/**
 * Répond aux événements à choix selon ses vivres : les gens d'abord quand la réserve le
 * permet, la réserve d'abord quand elle est basse.
 */
function decide(state: GameState, send: Send): void {
  const event = state.dilemma?.event
  if (!event) {
    // Un voisin demande : on donne quand on le peut sans se mettre en danger.
    if (!state.request) return
    // Ce qu'il garde après avoir donné : un tribut ne doit pas affamer la tribu.
    const fed =
      storedFood(state) - requestCost(state).food >= state.tribe.population * BOT_RULES.keepMonths
    const yes = fed && cannotChoose(state, 'accorder') === null
    send(state, { type: 'choose', choice: yes ? 'accorder' : 'refuser' })
    return
  }
  // Mois de repas devant soi.
  const months = storedFood(state) / Math.max(1, state.tribe.population)
  const choice = ((): ChoiceId | null => {
    switch (event) {
      case 'maladie':
        return months >= 3 && cannotChoose(state, 'veiller') === null ? 'veiller' : 'ecarter'
      case 'nouveauxVenus':
        return months >= 3 ? 'accueillir' : 'troquer'
      case 'tempete':
        return months >= 4 ? 'abriter' : 'sauver'
      case 'migration':
        return months < 3 ? 'battue' : 'suivre'
      case 'pierres':
        return 'ramasser'
      case 'ruche':
        return months < 3 ? 'miel' : 'prudence'
      case 'rongeurs':
        return months >= 4 ? 'enfumer' : 'trier'
      case 'querelle':
        return months >= 3 && cannotChoose(state, 'festin') === null ? 'festin' : 'partir'
      case 'colporteur':
        return state.inventions.current ? 'ecouter' : 'vivres'
      case 'traces':
        return months >= 3 && cannotChoose(state, 'guetter') === null ? 'guetter' : 'detour'
      case 'ancienne':
        return state.inventions.current && cannotChoose(state, 'apprendre') === null
          ? 'apprendre'
          : 'carriere'
      case 'paroi':
        return months >= 3 && cannotChoose(state, 'peindre') === null ? 'peindre' : 'eclats'
      default:
        return null
    }
  })()
  if (choice) send(state, { type: 'choose', choice })
}

/**
 * Toujours une invention en cours : d'abord les savoirs jamais faits, du plus vite fini au plus
 * long (la pratique en a peut-être déjà fait une part ; à égalité, l'ordre du contenu), puis
 * on perfectionne.
 */
function invent(state: GameState, send: Send): void {
  if (state.inventions.current) return
  const inv = state.inventions
  const fresh = INVENTION_KINDS.map((k, i) => ({
    k,
    i,
    left: (INVENTION_RULES[k].firstWork ?? INVENTION_RULES[k].work) * (1 - practicedShare(inv, k)),
  }))
    .filter((e) => !inv.ranks[e.k])
    .sort((a, b) => a.left - b.left || a.i - b.i)
    .map((e) => e.k)
  const again = INVENTION_KINDS.filter((k) => inv.ranks[k])
  for (const invention of [...fresh, ...again]) {
    if (cannotStart(state.inventions, invention, state.tribe.materials) !== null) continue
    send(state, { type: 'invent', invention })
    return
  }
}

/**
 * Villages et cités dès qu'on le peut ; un village assez grand lève des colons, que l'on
 * mène vers la terre connue la plus fertile hors de portée des autres villages.
 */
function grow(state: GameState, send: Send, unreachable: Set<string>): void {
  if (cannotBuildCity(state) === null) send(state, { type: 'buildCity' })
  // Une bande ne se fixe qu'avec de quoi tenir trois mois après avoir bâti : sinon le
  // village naissant a faim jusqu'à sa première moisson.
  for (const band of bandsOf(state)) {
    const spare = (band.larder?.food ?? 0) - VILLAGE_RULES.foodCost
    if (spare >= (band.members ?? 0) * 3 && cannotBuildVillage(state, band.id) === null)
      send(state, { type: 'buildVillage', campId: band.id })
  }
  if (!state.inventions.ranks.agriculture) return
  // Pas de nouveaux colons tant que d'autres cherchent encore où s'installer.
  const waiting = bandsOf(state).length > 0
  // Ni au-delà de ce que le peuple administre : l'étalement freinerait tout le monde.
  const spread = spreadOf(state)
  const full = spread.settlements >= spread.capacity + BOT_RULES.spreadSlack
  const villages = state.camps.filter((c) => c.owner === PLAYER && c.village)
  for (const village of villages)
    if (
      !waiting &&
      !full &&
      cannotRaiseColonists(state, village) === null &&
      colonySite(state, village.x, village.y, unreachable)
    )
      send(state, { type: 'raiseColonists', campId: village.id })
  for (const band of bandsOf(state)) {
    if (band.target || !/Trop près/.test(cannotBuildVillage(state, band.id) ?? '')) continue
    const site = colonySite(state, band.x, band.y, unreachable)
    if (site && !send(state, { type: 'moveCamp', campId: band.id, ...site }).ok)
      unreachable.add(`${site.x},${site.y}`)
  }
}

/**
 * Terre connue la plus fertile, assez loin de tout village : à quelques jours de marche, ou
 * plus loin quand tout est pris aux alentours.
 */
function colonySite(
  state: GameState,
  x: number,
  y: number,
  unreachable: ReadonlySet<string>,
): { x: number; y: number } | null {
  const { world } = state
  const fixed = state.camps.filter((c) => c.owner !== PLAYER || c.village)
  let best: { x: number; y: number } | null = null
  let bestScore = -Infinity
  // Au-delà des cinq premiers anneaux, on ne pousse que faute de site plus proche.
  for (let d = 0; d < 20 && (d < 5 || !best); d++)
    for (let k = 0; k < 16; k++) {
      const r = VILLAGE_RULES.foundDistance + 2 + d * 6
      const a = (k / 16) * Math.PI * 2
      const px = Math.floor(x + Math.cos(a) * r) + 0.5
      const py = Math.floor(y + Math.sin(a) * r) + 0.5
      if (px < 0 || py < 0 || px >= world.width || py >= world.height) continue
      if (unreachable.has(`${px},${py}`) || !sameLand(world, { x, y }, { x: px, y: py })) continue
      const i = Math.floor(py) * world.width + Math.floor(px)
      if (state.fog.cells[i] === Visibility.Unknown) continue
      const fertility = FERTILITY[world.biome[i] as BiomeId] ?? 0
      if (fertility <= 0) continue
      if (fixed.some((c) => Math.hypot(c.x - px, c.y - py) < VILLAGE_RULES.foundDistance + 1))
        continue
      const score = fertility - d * 0.1
      if (score > bestScore) {
        bestScore = score
        best = { x: px, y: py }
      }
    }
  return best
}

/** Les temples que demande la voie des sages. */
const TEMPLES_WANTED = victoryRules('savoir').needs.find((n) => n.fact === 'temples')!.atLeast

/**
 * Met-il de côté pour un grand temple ? Oui tant qu'il lui en manque et qu'une cité peut le
 * recevoir : sinon le silex part en outils, en fêtes ou en remparts avant d'y suffire.
 */
function savingForTemple(state: GameState): boolean {
  if (!state.inventions.ranks[WORK_RULES.temple.requires]) return false
  const cities = state.camps.filter((c) => c.owner === PLAYER && c.city)
  const temples = cities.filter((c) => c.works?.includes('temple')).length
  return temples < TEMPLES_WANTED && temples < cities.length
}

/** Les ouvrages dès qu'on peut les payer : les temples d'abord, puis les aqueducs où l'on s'entasse. */
function works(state: GameState, send: Send): void {
  for (const work of ['temple', 'aqueduc', 'rempart'] as const)
    for (const camp of state.camps) {
      if (cannotBuildWork(state, camp.id, work) !== null) continue
      if (work !== 'temple' && savingForTemple(state)) continue
      if (work === 'aqueduc' && campCrowding(state, camp) >= 1) continue
      send(state, { type: 'buildWork', campId: camp.id, work })
    }
}

/**
 * Les places des villages : d'abord de quoi garder les vivres, puis le savoir et les
 * naissances ; une palissade d'abord quand des pillards marchent. Il garde deux mois de repas
 * et de quoi bâtir ses ouvrages.
 */
function buildings(state: GameState, send: Send): void {
  const order: readonly BuildingKind[] =
    state.raids.length > 0
      ? ['palissade', 'grenier', 'atelier', 'sanctuaire']
      : ['grenier', 'atelier', 'sanctuaire', 'palissade']
  const saving = savingForTemple(state)
  for (const camp of state.camps) {
    if (camp.owner !== PLAYER || !camp.village) continue
    for (const building of order) {
      if (cannotConstruct(state, camp.id, building) !== null) continue
      const { food, cost } = BUILDING_RULES[building]
      const silex = cost.silex ?? 0
      if (silex > 0 && (saving || (state.tribe.materials.silex ?? 0) - silex < BOT_RULES.keepBelow))
        continue
      if (larderOf(camp).food - food < (camp.members ?? 0) * BOT_RULES.keepMonths) continue
      send(state, { type: 'construct', campId: camp.id, building })
    }
  }
}

/**
 * Les matériaux qui s'entassent : des armes quand des pillards marchent, sinon des outils,
 * en gardant de quoi bâtir ; une fête quand la réserve déborde.
 */
function materials(state: GameState, send: Send): void {
  const silex = state.tribe.materials.silex ?? 0
  const current = state.usage.use
  const saving = savingForTemple(state)
  const use =
    silex < BOT_RULES.keepBelow || (saving && state.raids.length === 0)
      ? 'garder'
      : state.raids.length > 0
        ? 'armes'
        : silex > BOT_RULES.toolsAbove || current !== 'garder'
          ? 'outils'
          : 'garder'
  if (use !== current) send(state, { type: 'setMaterialUse', use })
  const spare = silex - feastCost(state.tribe.population).silex
  if (!saving && spare >= BOT_RULES.feastSpare && cannotFeast(state) === null)
    send(state, { type: 'feast' })
}

/** La grande chasse, quand les chances sont bonnes et que la viande trouvera sa place. */
function mammoth(state: GameState, send: Send): void {
  for (const camp of state.camps) {
    if (camp.owner !== PLAYER || cannotHuntMammoth(state, camp) !== null) continue
    if (mammothOdds(state.inventions, camp.members ?? 0).chance < BOT_RULES.mammothChance) continue
    if (larderOf(camp).food > campCapacity(state, camp) / 2) continue
    send(state, { type: 'huntMammoth', campId: camp.id })
  }
}

/** Les bandes migrent seules ; une bande qui dépasse sa taille idéale se scinde. */
function bands(state: GameState, send: Send): void {
  let count = bandsOf(state).length
  for (const band of bandsOf(state)) {
    // Des colons (l'agriculture connue) vont où le joueur les mène : grow() s'en charge.
    if (!band.roaming && !state.inventions.ranks.agriculture)
      send(state, { type: 'setRoaming', campId: band.id, roaming: true })
    if (count < BOT_RULES.maxBands && (band.members ?? 0) > BAND_RULES.comfortSize)
      if (send(state, { type: 'splitBand', campId: band.id }).ok) count++
  }
}

/**
 * Des pillards en vue : se battre si l'on est assez fort, sinon payer, sinon (une bande)
 * prendre la fuite à l'opposé.
 */
function raids(state: GameState, send: Send, rules: Temper): void {
  for (const party of [...state.raids]) {
    const camp = state.camps.find((c) => c.id === party.campId)
    if (!camp || repelOdds(campDefense(state, camp), party.size) >= rules.fightOdds) continue
    // Les matériaux d'abord (ils s'entassent), les vivres ensuite.
    const kind = [...TRIBUTE_KINDS].reverse().find((k) => cannotPayRaid(state, party, k) === null)
    if (kind) send(state, { type: 'payRaid', raidId: party.id, with: kind })
    else if (!camp.village && !camp.target) flee(state, camp, party, send)
  }
}

/** La bande part à l'opposé des pillards, ou de biais si le terrain ne le permet pas. */
function flee(state: GameState, camp: Camp, party: RaidParty, send: Send): void {
  const away = Math.atan2(camp.y - party.y, camp.x - party.x)
  for (const turn of [0, 0.8, -0.8, 1.6, -1.6]) {
    const x = camp.x + Math.cos(away + turn) * BOT_RULES.fleeDistance
    const y = camp.y + Math.sin(away + turn) * BOT_RULES.fleeDistance
    if (send(state, { type: 'moveCamp', campId: camp.id, x, y }).ok) return
  }
}

/**
 * Un présent aux voisins qui deviennent hostiles. Les voies de victoire ouvertes, un joueur
 * amical courtise aussi les autres jusqu'à l'alliance, puis l'entretient.
 */
function diplomacy(state: GameState, send: Send, rules: Temper): void {
  const friendly = rules.giftBelow > RELATION_RULES.raidBelow
  const court = friendly && victoriesOpen(state) && monthsOfFood(state) >= BOT_RULES.courtMonths
  for (const people of state.peoples) {
    if (!people.met) continue
    const wanted = !court
      ? rules.giftBelow
      : people.ally
        ? ALLY_RULES.keep + RELATION_RULES.giftRelation
        : ALLY_RULES.from
    if (people.relation >= wanted) continue
    if (cannotGift(state, people) === null) send(state, { type: 'gift', people: people.owner })
  }
}

/** Mois de repas que la tribu a devant elle. */
function monthsOfFood(state: GameState): number {
  return storedFood(state) / Math.max(1, state.tribe.population)
}

/** Échange le silex qui déborde, et achète les métaux qui manquent quand les vivres abondent. */
function commerce(state: GameState, send: Send): void {
  for (const people of state.peoples) {
    if (!people.met) continue
    const surplus =
      (state.tribe.materials.silex ?? 0) >= (MATERIAL_CAP.silex ?? 0) * BOT_RULES.tradeSurplus
    if (
      (surplus || monthsOfFood(state) < BOT_RULES.tradeMonths) &&
      cannotTrade(state, people) === null
    )
      send(state, { type: 'trade', people: people.owner })
    for (const kind of BUYABLE_KINDS)
      if (
        (state.tribe.materials[kind] ?? 0) < BOT_RULES.buyBelow &&
        monthsOfFood(state) >= BOT_RULES.buyMonths &&
        cannotBuy(state, people, kind) === null
      )
        send(state, { type: 'buy', people: people.owner, kind })
  }
}

/** De temps en temps, la bande la mieux pourvue part voir ce qu'il y a au-delà du connu. */
function explore(state: GameState, send: Send, rules: Temper, unreachable: Set<string>): void {
  if (state.clock.tick === 0 || state.clock.tick % rules.exploreEvery !== 0) return
  let best: Camp | null = null
  let most = 0
  for (const band of bandsOf(state)) {
    const months = larderOf(band).food / Math.max(1, band.members ?? 0)
    // Une bande déjà en route garde son but ; des colons vont fonder leur village.
    if (band.target || (!band.roaming && state.inventions.ranks.agriculture)) continue
    if (months >= BOT_RULES.exploreMonths && months > most) {
      best = band
      most = months
    }
  }
  if (!best) return
  const site = frontierTarget(state.world, state.fog, best)
  if (!site || unreachable.has(`${site.x},${site.y}`)) return
  if (!send(state, { type: 'moveCamp', campId: best.id, ...site }).ok)
    unreachable.add(`${site.x},${site.y}`)
}

/**
 * Les missions : le gisement d'un matériau qui manque, la chasse au loin quand une réserve
 * baisse et qu'aucun gibier n'est en vue, et de temps en temps des éclaireurs.
 */
function missions(state: GameState, send: Send, rules: Temper, unreachable: Set<string>): void {
  if (!missionsOpen(state)) return
  const camps = state.camps.filter((c) => c.owner === PLAYER)
  // Un point refusé n'est pas redemandé : la recherche de chemin coûte cher.
  const attempt = (camp: Camp, mission: MissionKind, at: { x: number; y: number }) => {
    const key = `${mission}:${camp.id}:${Math.floor(at.x)},${Math.floor(at.y)}`
    if (unreachable.has(key)) return false
    const result = send(state, { type: 'sendMission', campId: camp.id, mission, ...at })
    // Faute de vivres, on réessaiera ; faute de chemin, non.
    if (!result.ok && result.reason === NO_ROUTE) unreachable.add(key)
    return result.ok
  }
  const scarce = (Object.keys(MATERIAL_CAP) as (keyof typeof MATERIAL_CAP)[]).filter(
    (kind) => (state.tribe.materials[kind] ?? 0) < BOT_RULES.fetchBelow,
  )
  for (const camp of camps) {
    if (cannotSendMission(state, camp, 'reconnaitre') !== null) continue
    const near = (p: { x: number; y: number }) => Math.hypot(p.x - camp.x, p.y - camp.y)
    const deposit = state.deposits
      .filter(
        (d) =>
          scarce.includes(d.kind) &&
          state.clock.tick - (d.workedAt ?? -Infinity) >= MISSION_RULES.depositRest &&
          RESOURCE_RULES[d.kind].category === 'material' &&
          near(d) > BAND_RULES.radius &&
          near(d) < BOT_RULES.missionRange,
      )
      .sort((a, b) => near(a) - near(b))[0]
    if (deposit && attempt(camp, 'exploiter', { x: deposit.x + 0.5, y: deposit.y + 0.5 })) continue
    const hungry = larderOf(camp).food < campCapacity(state, camp) * BOT_RULES.huntAwayBelow
    if (hungry && herdsSeenBy(state, camp).length === 0) {
      const herd = state.herds
        .filter((h) => h.kind !== 'mammouth' && near(h) < BOT_RULES.missionRange)
        .filter((h) => state.fog.cells[cellIndex(state, h)] !== Visibility.Unknown)
        .sort((a, b) => near(a) - near(b))[0]
      if (herd && attempt(camp, 'chasser', { x: herd.x, y: herd.y })) continue
    }
    if (
      state.clock.tick % rules.exploreEvery === 0 &&
      state.clock.tick % BOT_RULES.scoutEvery === 0
    ) {
      const site = frontierTarget(state.world, state.fog, camp)
      if (site) attempt(camp, 'reconnaitre', site)
    }
  }
}

function cellIndex(state: GameState, p: { x: number; y: number }): number {
  return Math.floor(p.y) * state.world.width + Math.floor(p.x)
}
