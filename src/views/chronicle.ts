/**
 * La chronique : les jalons du journal, racontés. Le moteur choisit ce qui fait date
 * (`milestonesOf`), cette vue l'écrit en une phrase.
 */
import {
  ANIMAL_RULES,
  ERAS,
  eraWith,
  INVENTION_RULES,
  orientationRules,
  type GameEvent,
  victoryRules,
} from '@/engine'
import type { StoryView } from './types'

const DEEDS: Readonly<Record<string, (who: string) => string>> = {
  essaimer: (who) => `Trop nombreux pour un seul feu, ${who} essaime.`,
  sedentaires: () => 'Pour la première fois, les siens bâtissent des maisons pour rester.',
  centaine: (who) => `${who} compte désormais cent âmes.`,
  alliance: (who) => `${who} noue sa première alliance.`,
  merveille: (who) => `${who} tient un lieu que l’on dit sacré.`,
  cite: () => 'La première cité s’élève.',
}

/** `who` : « le Clan du Loup ». Null : l'événement n'a rien à raconter. */
export function storyOf(who: string, event: GameEvent): StoryView | null {
  const big = (text: string): StoryView => ({ text, major: true })
  const small = (text: string): StoryView => ({ text, major: false })
  const era = (id: (typeof ERAS)[number]['id']) => ERAS.find((e) => e.id === id)!
  switch (event.type) {
    case 'eraReached':
      return big(`${who} entre ${eraWith(era(event.era), 'dans')}.`)
    case 'eraGoal':
      return big(`${who} accomplit ce qu’il visait : l’objectif ${eraWith(era(event.era), 'de')}.`)
    case 'oriented':
      return big(`${who} choisit de suivre la voie ${orientationRules(event.orientation)!.way}.`)
    case 'riverCrossed':
      return small(`La bande ${event.camp?.name ?? 'des éclaireurs'} franchit son premier fleuve.`)
    case 'victory': {
      const { story } = victoryRules(event.path)
      return big(`${who} ${story}`)
    }
    case 'defeat':
      return big(`Le dernier des siens s’éteint : ${who} n’est plus.`)
    case 'invented': {
      const name = INVENTION_RULES[event.invention].name
      return event.rank === 'S'
        ? big(`${who} apprend un savoir dont on parlera longtemps : ${name}.`)
        : small(`${who} apprend un nouveau savoir : ${name}.`)
    }
    case 'peopleMet':
      return big(`${who} découvre qu’il n’est pas seul : voici le ${event.name}.`)
    case 'peopleGone':
      return big(`Le ${event.name} disparaît, ses terres sont désertes.`)
    case 'climate':
      return big(
        event.phase === 'froid'
          ? 'Le grand froid s’abat sur le monde.'
          : 'Le monde se réchauffe et les terres reverdissent.',
      )
    case 'achievement': {
      // Les autres succès redisent ce que la chronique raconte déjà, ou ne font pas date.
      const text = DEEDS[event.id]
      return text ? big(text(who)) : null
    }
    case 'herdTamed':
      return small(
        `Les ${ANIMAL_RULES[event.animal].name.toLowerCase()} ne fuient plus : ${event.camp?.name ?? 'un village'} en garde un troupeau.`,
      )
    case 'mammothHunt':
      return event.success ? big(`Les chasseurs abattent leur premier mammouth.`) : null
    case 'famine':
      return small('La faim frappe : les réserves sont vides.')
    case 'raid':
      if (event.repelled)
        return event.killed > 0
          ? big(`Les guerriers du ${event.name} sont repoussés au prix du sang.`)
          : small(`Les guerriers du ${event.name} sont mis en fuite.`)
      return event.killed > 0
        ? big(`Le ${event.name} attaque : on pleure des morts.`)
        : small(`Le ${event.name} pille les réserves.`)
    case 'epidemicEnded':
      return big(`${who} enterre ${event.killed} des siens, emportés par l’épidémie.`)
    case 'raidPaid':
      return small(`${who} paie tribut au ${event.name} pour avoir la paix.`)
    case 'feast':
      return small('Une grande fête réunit les peuples : des inconnus restent.')
    case 'relocated':
      return small(
        `${event.camp?.name ?? (event.city ? 'La cité' : 'Le village')} renaît sur un nouveau site.`,
      )
    default:
      return null
  }
}

/** La majuscule en tête de phrase (« le Clan… » commence souvent la sienne). */
export function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
