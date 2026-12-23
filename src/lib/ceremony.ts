import type { Category, Ceremony, Entry } from './types'

export const CATEGORIES: Category[] = ['songs', 'artists', 'albums']

/** Songs and artists have a fixed number of slots; albums can grow freely. */
export const FIXED_SLOTS: Record<Category, number | null> = {
  songs: 10,
  artists: 10,
  albums: null,
}

export const CATEGORY_TEXT: Record<
  Category,
  { title: string; grandPrize: string; nameLabel: string; imageLabel: string }
> = {
  songs: { title: '十佳歌曲', grandPrize: '最佳歌曲', nameLabel: '歌名', imageLabel: '封面' },
  artists: { title: '十大艺人', grandPrize: '最佳艺人', nameLabel: '艺人名', imageLabel: '照片' },
  albums: { title: '年度神专', grandPrize: '最佳专辑', nameLabel: '专辑名', imageLabel: '封面' },
}

export const MIN_YEAR = 1990
export const MAX_YEAR = 2100

export function isValidYear(year: unknown): year is number {
  return Number.isInteger(year) && (year as number) >= MIN_YEAR && (year as number) <= MAX_YEAR
}

export function createEntry(): Entry {
  return { id: crypto.randomUUID(), name: '', artist: '', link: '', imageId: null }
}

export function createCeremony(year: number): Ceremony {
  const slots = (category: Category) =>
    Array.from({ length: FIXED_SLOTS[category] ?? 0 }, createEntry)
  return {
    year,
    songs: slots('songs'),
    artists: slots('artists'),
    albums: slots('albums'),
    updatedAt: Date.now(),
  }
}

/** An entry takes part in the ceremony once it has a name. */
export function isFilled(entry: Entry): boolean {
  return entry.name.trim() !== ''
}

/** Has some content but no name, so it would silently be left out of the show. */
export function isMissingName(entry: Entry): boolean {
  return (
    !isFilled(entry) &&
    (entry.artist.trim() !== '' || entry.link.trim() !== '' || entry.imageId !== null)
  )
}

export function filledEntries(ceremony: Ceremony, category: Category): Entry[] {
  return ceremony[category].filter(isFilled)
}

/** True when an empty slot sits above a filled one, which shifts the shown ranks. */
export function hasGap(entries: Entry[]): boolean {
  const lastFilled = entries.findLastIndex(isFilled)
  return entries.slice(0, lastFilled + 1).some((entry) => !isFilled(entry))
}

export function imageIdsOf(ceremony: Ceremony): string[] {
  return CATEGORIES.flatMap((category) => ceremony[category])
    .map((entry) => entry.imageId)
    .filter((id) => id !== null)
}

export type Scene =
  | { kind: 'opening' }
  | { kind: 'category'; category: Category; count: number }
  | { kind: 'entry'; category: Category; rank: number; entry: Entry }
  | { kind: 'grandPrize'; category: Category; entry: Entry }
  | { kind: 'closing'; winners: { category: Category; entry: Entry }[] }

/**
 * Turns a ceremony into the ordered list of scenes. Blank slots are skipped and
 * the remaining entries close ranks, so every non-empty category has a winner.
 * Returns an empty list when there is nothing to show.
 */
export function buildScenes(ceremony: Ceremony): Scene[] {
  const scenes: Scene[] = []
  const winners: { category: Category; entry: Entry }[] = []

  for (const category of CATEGORIES) {
    const entries = filledEntries(ceremony, category)
    if (entries.length === 0) continue
    scenes.push({ kind: 'category', category, count: entries.length })
    for (let index = entries.length - 1; index > 0; index--) {
      scenes.push({ kind: 'entry', category, rank: index + 1, entry: entries[index] })
    }
    scenes.push({ kind: 'grandPrize', category, entry: entries[0] })
    winners.push({ category, entry: entries[0] })
  }

  if (scenes.length === 0) return []
  return [{ kind: 'opening' }, ...scenes, { kind: 'closing', winners }]
}
