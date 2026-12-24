/** L'aiguillage des commandes : chaque domaine exécute les siennes. */
import type { Command, CommandResult } from '../commands'
import { choose } from './dilemmas'
import { huntMammothCommand } from './hunting'
import { recallMission, sendMission } from './missions'
import { moveCamp, setRoaming, splitBand } from './march'
import { closeReport } from './milestones'
import { closeEnding } from './victory'
import { orient } from './orientations'
import { setPosture } from './posture'
import { fightEpidemic } from './epidemics'
import { payRaid } from './raids'
import { buy, feast, gift, setMaterialUse, trade } from './relations'
import { invent, inventPath, unqueue } from './research'
import {
  buildCity,
  buildVillage,
  buildWork,
  construct,
  raiseColonists,
  relocateVillage,
} from './settlements'
import type { GameState } from './state'
import { setPaused, setSpeed, skipAhead, togglePause } from './turn'

export function applyCommand(state: GameState, command: Command): CommandResult {
  if (state.outcome?.type === 'defeat') return { ok: false, reason: 'La tribu a disparu' }
  switch (command.type) {
    case 'setSpeed':
      return setSpeed(state, command)
    case 'setPaused':
      return setPaused(state, command)
    case 'togglePause':
      return togglePause(state)
    case 'skipAhead':
      return skipAhead(state)
    case 'invent':
      return invent(state, command)
    case 'inventPath':
      return inventPath(state, command)
    case 'choose':
      return choose(state, command.choice)
    case 'orient':
      return orient(state, command)
    case 'setPosture':
      return setPosture(state, command)
    case 'setMaterialUse':
      return setMaterialUse(state, command)
    case 'feast':
      return feast(state)
    case 'closeReport':
      return closeReport(state)
    case 'closeEnding':
      return closeEnding(state)
    case 'unqueue':
      return unqueue(state, command)
    case 'moveCamp':
      return moveCamp(state, command)
    case 'sendMission':
      return sendMission(state, command)
    case 'recallMission':
      return recallMission(state, command)
    case 'huntMammoth':
      return huntMammothCommand(state, command)
    case 'splitBand':
      return splitBand(state, command)
    case 'setRoaming':
      return setRoaming(state, command)
    case 'gift':
      return gift(state, command)
    case 'trade':
      return trade(state, command)
    case 'buy':
      return buy(state, command)
    case 'fightEpidemic':
      return fightEpidemic(state, command)
    case 'payRaid':
      return payRaid(state, command)
    case 'buildVillage':
      return buildVillage(state, command)
    case 'raiseColonists':
      return raiseColonists(state, command)
    case 'relocateVillage':
      return relocateVillage(state, command)
    case 'buildCity':
      return buildCity(state, command)
    case 'construct':
      return construct(state, command)
    case 'buildWork':
      return buildWork(state, command)
    default: {
      const unknown: never = command
      return { ok: false, reason: `Commande inconnue : ${JSON.stringify(unknown)}` }
    }
  }
}
