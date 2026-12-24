/**
 * Les actes du climat : données pures. La partie commence dans un répit assez doux, puis le
 * grand froid (le Dryas récent) la saisit, et vers -9700 le climat bascule pour de bon : les
 * terres s'enrichissent et le gibier change. La force des deux bascules dépend de la graine.
 */
export type ClimatePhase = 'repit' | 'froid' | 'chaud'

export const CLIMATE_ACTS = {
  /** Années historiques où commencent le froid et le réchauffement. */
  coldYear: -10900,
  warmYear: -9700,
  /** Années historiques que met le réchauffement à s'installer. */
  rampYears: 60,
  /** Cueillette et moissons en moins dans le froid, en plus au chaud (force 1). */
  coldLoss: 0.15,
  warmGain: 0.1,
  /** Écart des saisons ajouté par le froid (force 1), retiré par le chaud. */
  coldAmplitude: 0.08,
  warmAmplitude: -0.05,
  maxAmplitude: 0.85,
  /** Force d'une partie, tirée entre ces bornes. */
  strength: { min: 0.7, max: 1.3 },
  /** Au réchauffement : part des troupeaux de cerfs et de sangliers qui viennent en plus. */
  newHerds: 0.35,
} as const

export const CLIMATE_PHASES: Readonly<Record<ClimatePhase, { name: string; note: string }>> = {
  repit: { name: 'Climat doux', note: 'Un répit avant le grand froid.' },
  froid: {
    name: 'Grand froid',
    note: 'La cueillette et les moissons rendent moins, les hivers sont plus durs.',
  },
  chaud: {
    name: 'Climat réchauffé',
    note: 'Les terres rendent davantage et les hivers sont plus cléments.',
  },
}
