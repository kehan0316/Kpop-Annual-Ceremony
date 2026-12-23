import { CATEGORIES, FIXED_SLOTS, createEntry, imageIdsOf, isValidYear } from './ceremony'
import type { CeremonyStore } from './store'
import type { Category, Ceremony, Entry, StoredImage } from './types'

const FORMAT = 'kpop-annual-ceremony'
const VERSION = 1

export interface Backup {
  ceremonies: Ceremony[]
  images: StoredImage[]
}

export class BackupError extends Error {}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

function dataUrlToBlob(dataUrl: string): Blob {
  const match = dataUrl.match(/^data:(image\/[\w.+-]+);base64,([A-Za-z0-9+/=]*)$/)
  if (!match) throw new BackupError('备份文件里有损坏的照片，没有导入任何内容。')
  const bytes = Uint8Array.from(atob(match[2]), (char) => char.charCodeAt(0))
  return new Blob([bytes], { type: match[1] })
}

export async function createBackup(store: CeremonyStore): Promise<Blob> {
  const ceremonies = await store.listCeremonies()
  const images: { id: string; data: string }[] = []
  for (const id of new Set(ceremonies.flatMap(imageIdsOf))) {
    const blob = await store.getImage(id)
    if (blob) images.push({ id, data: await blobToDataUrl(blob) })
  }
  const content = {
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    ceremonies,
    images,
  }
  return new Blob([JSON.stringify(content)], { type: 'application/json' })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseEntry(value: unknown, imageIds: Set<string>): Entry {
  if (!isRecord(value)) throw new BackupError('备份文件的内容不完整，没有导入任何内容。')
  const text = (field: unknown) => (typeof field === 'string' ? field : '')
  const imageId = text(value.imageId)
  return {
    id: text(value.id) || crypto.randomUUID(),
    name: text(value.name),
    artist: text(value.artist),
    link: text(value.link),
    imageId: imageIds.has(imageId) ? imageId : null,
  }
}

function parseEntries(value: unknown, category: Category, imageIds: Set<string>): Entry[] {
  if (!Array.isArray(value)) throw new BackupError('备份文件的内容不完整，没有导入任何内容。')
  const entries = value.map((item) => parseEntry(item, imageIds))
  const slots = FIXED_SLOTS[category]
  if (slots === null) return entries
  while (entries.length < slots) entries.push(createEntry())
  return entries.slice(0, slots)
}

/** Validates a backup completely before anything is written to storage. */
export function parseBackup(text: string): Backup {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new BackupError('这不是有效的备份文件，请选择从本网站导出的 .json 文件。')
  }
  if (!isRecord(data) || data.format !== FORMAT) {
    throw new BackupError('这不是有效的备份文件，请选择从本网站导出的 .json 文件。')
  }
  if (data.version !== VERSION) {
    throw new BackupError('这个备份来自不同版本的网站，请刷新网页后再试。')
  }
  if (!Array.isArray(data.ceremonies) || !Array.isArray(data.images)) {
    throw new BackupError('备份文件的内容不完整，没有导入任何内容。')
  }

  const images = data.images.map((image: unknown): StoredImage => {
    if (!isRecord(image) || typeof image.id !== 'string' || typeof image.data !== 'string') {
      throw new BackupError('备份文件里有损坏的照片，没有导入任何内容。')
    }
    return { id: image.id, blob: dataUrlToBlob(image.data), createdAt: Date.now() }
  })
  const imageIds = new Set(images.map((image) => image.id))

  const ceremonies = data.ceremonies.map((item: unknown): Ceremony => {
    if (!isRecord(item) || !isValidYear(item.year)) {
      throw new BackupError('备份文件的内容不完整，没有导入任何内容。')
    }
    const [songs, artists, albums] = CATEGORIES.map((category) =>
      parseEntries(item[category], category, imageIds),
    )
    const updatedAt = typeof item.updatedAt === 'number' ? item.updatedAt : Date.now()
    return { year: item.year, songs, artists, albums, updatedAt }
  })
  return { ceremonies, images }
}

/** Keeps only the given years, together with the images they use. */
export function pickYears(backup: Backup, years: Set<number>): Backup {
  const ceremonies = backup.ceremonies.filter((ceremony) => years.has(ceremony.year))
  const used = new Set(ceremonies.flatMap(imageIdsOf))
  return { ceremonies, images: backup.images.filter((image) => used.has(image.id)) }
}
