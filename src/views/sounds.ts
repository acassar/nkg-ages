import { EVENT_RULES, type GameEvent } from '@/engine'
import type { SoundCue } from './types'

/**
 * Le son qui signale un événement du moteur, ou null s'il passe sans bruit.
 * Les alertes qui apparaissent (bande trop grande, terres épuisées) sonnent aussi : c'est le
 * lecteur de sons qui les repère, d'une vue à l'autre.
 */
export function cueOf(event: GameEvent): SoundCue | null {
  switch (event.type) {
    case 'invented':
      return 'invention'
    case 'eraReached':
      return 'ere'
    // Un savoir secret se révèle : une bonne surprise, plus légère qu'une invention achevée.
    case 'discovered':
      return 'aubaine'
    case 'missionReturned':
      return 'succes'
    case 'missionLost':
      return 'danger'
    case 'mammothHunt':
      return event.success ? 'aubaine' : 'danger'
    case 'smoke':
    case 'abandonedCamp':
      return 'rencontre'
    case 'victory':
      return 'victoire'
    case 'pathContested':
      return 'danger'
    case 'pathBroken':
    case 'pathPeril':
      return 'coupDuSort'
    case 'defeat':
      return 'defaite'
    case 'achievement':
    case 'eraGoal':
    case 'pathStarted':
    case 'challenge':
      return 'succes'
    case 'climate':
      return event.phase === 'froid' ? 'coupDuSort' : 'aubaine'
    // Un village déménagé s'est réinstallé : un travail achevé, comme un succès.
    case 'feast':
    case 'oriented':
    case 'postured':
    case 'relocated':
    // Un troupeau apprivoisé : un travail de longue haleine qui aboutit.
    case 'herdTamed':
      return 'succes'
    case 'riverCrossed':
    case 'peopleMet':
      return 'rencontre'
    case 'famine':
    case 'raid':
    case 'raidComing':
    case 'epidemicStarted':
    case 'hunterKilled':
      return 'danger'
    case 'bandGaveUp':
      return 'avertissement'
    case 'rare':
    case 'dilemma':
      return EVENT_RULES[event.event].harmful ? 'coupDuSort' : 'aubaine'
    // La réponse à un choix : le joueur vient de la donner.
    case 'requestAnswered':
      return null
    case 'alliance':
    case 'request':
      return 'rencontre'
    case 'raidPaid':
    case 'raidEscaped':
    case 'epidemicEnded':
    case 'winter':
    case 'year':
    case 'peopleGone':
    case 'meatLost':
    // La réponse à un choix : le joueur vient de la donner.
    case 'chosen':
      return null
  }
}

/** Les sons des événements nés depuis la vue précédente, sans doublon, dans l'ordre. */
export function cuesOf(events: readonly GameEvent[]): SoundCue[] {
  const cues = new Set<SoundCue>()
  for (const event of events) {
    const cue = cueOf(event)
    if (cue) cues.add(cue)
  }
  return [...cues]
}
