import type { OutcomeView } from '@/views/types'

/** Une fin de partie pour les essais de l'interface. */
export const ending = (type: OutcomeView['type'], closed = false): OutcomeView => ({
  type,
  score: 10,
  dateLabel: '8 000 av. J.-C.',
  title: type === 'victory' ? 'Le peuple des sages' : 'Défaite',
  text: 'Le Clan du Loup s’est éteint.',
  closed,
  annals: [
    { year: 1, population: 20, territory: 0, inventions: 1 },
    { year: 2, population: 30, territory: 40, inventions: 2 },
  ],
})
