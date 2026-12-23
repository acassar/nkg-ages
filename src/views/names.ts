import type { Camp } from '@/engine'

/** « Bande du Renard », « Colons de la Loutre », « Pierrefeu » : le nom à montrer. */
export function campTitle(camp: Camp, settlers = false): string {
  const name = camp.name ?? ''
  if (camp.village || camp.convoy) return name
  return `${settlers ? 'Colons' : 'Bande'} ${name}`.trim()
}

/** Le même dans une phrase : « la bande du Renard », « Pierrefeu ». */
export function campPhrase(camp: Camp): string {
  if (camp.village || camp.convoy) return camp.name ?? 'un village'
  return `la bande ${camp.name ?? ''}`.trim()
}
