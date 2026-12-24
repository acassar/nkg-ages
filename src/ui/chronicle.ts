/** Mise en forme de la chronique : chapitres par ère et moments à retenir. */
import type { JournalEntryView } from '@/views/types'

export interface Chapter {
  name: string
  lines: { id: number; year: string; text: string; major: boolean }[]
}

/** Les chapitres dans l'ordre du temps, à partir du commencement. */
export function chaptersOf(
  origin: { year: string; chapter: string; text: string },
  entries: readonly JournalEntryView[],
): Chapter[] {
  const chapters: Chapter[] = [
    {
      name: origin.chapter,
      lines: [{ id: 0, year: origin.year, text: origin.text, major: true }],
    },
  ]
  for (const entry of entries) {
    if (!entry.story) continue
    let chapter = chapters.at(-1)!
    if (chapter.name !== entry.chapter)
      chapters.push((chapter = { name: entry.chapter, lines: [] }))
    chapter.lines.push({ id: entry.id, year: entry.year, ...entry.story })
  }
  return chapters
}

/** Les derniers grands moments (d'une ère, si elle est donnée), dans l'ordre du temps. */
export function highlights(
  entries: readonly JournalEntryView[],
  count: number,
  chapter?: string,
): JournalEntryView[] {
  return entries
    .filter((e) => e.story?.major && (chapter === undefined || e.chapter === chapter))
    .slice(-count)
}

/** Au plus `count` grands moments répartis sur toute l'histoire, le premier et le dernier compris. */
export function keyMoments(
  entries: readonly JournalEntryView[],
  count: number,
): JournalEntryView[] {
  const major = entries.filter((e) => e.story?.major)
  if (major.length <= count) return major
  return Array.from(
    { length: count },
    (_, i) => major[Math.round((i * (major.length - 1)) / (count - 1))]!,
  )
}
