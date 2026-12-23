import { describe, expect, it } from 'vitest'
import { BackupError, createBackup, parseBackup, pickYears } from './backup'
import { buildScenes, createCeremony, hasGap, isMissingName } from './ceremony'
import { normalizeLink, youtubeEmbedUrl } from './links'
import type { Ceremony, Entry } from './types'

const entry = (name: string, extra: Partial<Entry> = {}): Entry => ({
  id: name || 'blank',
  name,
  artist: '',
  link: '',
  imageId: null,
  ...extra,
})

const summary = (ceremony: Ceremony) =>
  buildScenes(ceremony).map((scene) => {
    if (scene.kind === 'entry') return `${scene.rank}:${scene.entry.name}`
    if (scene.kind === 'grandPrize') return `gold:${scene.entry.name}`
    if (scene.kind === 'category') return scene.category
    return scene.kind
  })

describe('buildScenes', () => {
  it('counts down each category and awards the grand prize at number one', () => {
    const ceremony = createCeremony(2026)
    ceremony.songs = ['A', 'B', 'C'].map((name) => entry(name))
    ceremony.albums = [entry('X')]
    expect(summary(ceremony)).toEqual([
      'opening', 'songs', '3:C', '2:B', 'gold:A', 'albums', 'gold:X', 'closing',
    ])
  })

  it('reveals all ten slots from tenth to first', () => {
    const ceremony = createCeremony(2026)
    ceremony.artists = Array.from({ length: 10 }, (_, i) => entry(`a${i + 1}`))
    const steps = summary(ceremony)
    expect(steps[2]).toBe('10:a10')
    expect(steps.at(-2)).toBe('gold:a1')
    expect(steps).toHaveLength(13)
  })

  it('skips blank slots and closes ranks', () => {
    const ceremony = createCeremony(2026)
    ceremony.songs = [entry(''), entry('B'), entry('  '), entry('D')]
    expect(summary(ceremony)).toEqual(['opening', 'songs', '2:D', 'gold:B', 'closing'])
    expect(hasGap(ceremony.songs)).toBe(true)
    expect(hasGap([entry('A'), entry('')])).toBe(false)
  })

  it('has nothing to show for an empty ceremony', () => {
    expect(buildScenes(createCeremony(2026))).toEqual([])
  })

  it('flags entries that would be dropped for lacking a name', () => {
    expect(isMissingName(entry('', { artist: 'IVE' }))).toBe(true)
    expect(isMissingName(entry(''))).toBe(false)
  })
})

describe('links', () => {
  it('accepts bare links, missing schemes and share sentences', () => {
    expect(normalizeLink('youtu.be/abc')).toBe('https://youtu.be/abc')
    expect(normalizeLink('分享歌曲《X》: https://163cn.tv/abc (来自@网易云音乐)')).toBe(
      'https://163cn.tv/abc',
    )
  })

  it('rejects unsafe or meaningless input', () => {
    expect(normalizeLink('javascript:alert(1)')).toBeNull()
    expect(normalizeLink('hello')).toBeNull()
    expect(normalizeLink('')).toBeNull()
  })

  it('embeds the common YouTube link shapes', () => {
    const id = 'dQw4w9WgXcQ'
    for (const link of [
      `https://www.youtube.com/watch?v=${id}&list=PL1`,
      `https://youtu.be/${id}?si=x`,
      `https://music.youtube.com/watch?v=${id}`,
      `https://m.youtube.com/shorts/${id}`,
    ]) {
      expect(youtubeEmbedUrl(link)).toContain(`/embed/${id}?`)
    }
    expect(youtubeEmbedUrl(`https://youtu.be/${id}?t=1m5s`)).toContain('start=65')
    expect(youtubeEmbedUrl('https://www.youtube.com/playlist?list=PLabc')).toContain('list=PLabc')
    expect(youtubeEmbedUrl('https://open.spotify.com/track/1')).toBeNull()
    expect(youtubeEmbedUrl(`https://notyoutube.com/watch?v=${id}`)).toBeNull()
  })
})

describe('backup', () => {
  const raw = (over: object = {}) => {
    const ceremony = createCeremony(2026)
    ceremony.songs[0] = entry('A', { imageId: 'img' })
    ceremony.songs[1] = entry('B', { imageId: 'missing' })
    return JSON.stringify({
      format: 'kpop-annual-ceremony',
      version: 1,
      ceremonies: [ceremony, createCeremony(2025)],
      images: [{ id: 'img', data: 'data:image/png;base64,aGk=' }],
      ...over,
    })
  }

  it('restores entries and images and drops dangling image references', async () => {
    const { ceremonies, images } = parseBackup(raw())
    expect(ceremonies[0].songs).toHaveLength(10)
    expect(ceremonies[0].songs[0].imageId).toBe('img')
    expect(ceremonies[0].songs[1].imageId).toBeNull()
    expect(await images[0].blob.text()).toBe('hi')
  })

  it('imports only the chosen years and their images', () => {
    const picked = pickYears(parseBackup(raw()), new Set([2025]))
    expect(picked.ceremonies.map((c) => c.year)).toEqual([2025])
    expect(picked.images).toEqual([])
  })

  it('rejects foreign and damaged files', () => {
    for (const text of [
      'nope',
      '{}',
      raw({ version: 2 }),
      raw({ ceremonies: [{ year: 'x' }] }),
      raw({ images: [{ id: 'img', data: 'https://example.com/a.png' }] }),
    ]) {
      expect(() => parseBackup(text)).toThrow(BackupError)
    }
  })

  it('exports without images when there are none', async () => {
    const ceremony = createCeremony(2026)
    ceremony.albums = [entry('X')]
    const blob = await createBackup({
      listCeremonies: async () => [ceremony],
      getImage: async () => undefined,
    } as unknown as Parameters<typeof createBackup>[0])
    expect(parseBackup(await blob.text()).ceremonies[0].albums[0].name).toBe('X')
  })
})
