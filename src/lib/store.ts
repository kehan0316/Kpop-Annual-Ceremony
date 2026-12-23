import { openDB, type DBSchema } from 'idb'
import { imageIdsOf } from './ceremony'
import type { Ceremony, StoredImage } from './types'

/**
 * Everything the app needs from persistence. Pages only talk to this interface,
 * so a cloud backend can replace IndexedDB later without touching them.
 */
export interface CeremonyStore {
  listCeremonies(): Promise<Ceremony[]>
  getCeremony(year: number): Promise<Ceremony | undefined>
  saveCeremony(ceremony: Ceremony): Promise<void>
  deleteCeremony(year: number): Promise<void>
  getImage(id: string): Promise<Blob | undefined>
  addImage(blob: Blob): Promise<string>
  /** Writes all ceremonies and images, or none of them if anything fails. */
  importAll(ceremonies: Ceremony[], images: StoredImage[]): Promise<void>
  removeUnusedImages(): Promise<void>
}

interface Schema extends DBSchema {
  ceremonies: { key: number; value: Ceremony }
  images: { key: string; value: StoredImage }
}

/** Fresh images may belong to an edit that is not saved yet, so leave them alone. */
const UNUSED_IMAGE_GRACE_MS = 60 * 60 * 1000

let connection: ReturnType<typeof open> | null = null

function open() {
  return openDB<Schema>('kpop-annual-ceremony', 1, {
    upgrade(db) {
      db.createObjectStore('ceremonies', { keyPath: 'year' })
      db.createObjectStore('images', { keyPath: 'id' })
    },
    terminated() {
      connection = null
    },
  })
}

function database() {
  connection ??= open().catch((error) => {
    connection = null
    throw error
  })
  return connection
}

export const store: CeremonyStore = {
  async listCeremonies() {
    const all = await (await database()).getAll('ceremonies')
    return all.sort((a, b) => b.year - a.year)
  },

  async getCeremony(year) {
    return (await database()).get('ceremonies', year)
  },

  async saveCeremony(ceremony) {
    await (await database()).put('ceremonies', ceremony)
  },

  async deleteCeremony(year) {
    await (await database()).delete('ceremonies', year)
  },

  async getImage(id) {
    return (await (await database()).get('images', id))?.blob
  },

  async addImage(blob) {
    const id = crypto.randomUUID()
    await (await database()).put('images', { id, blob, createdAt: Date.now() })
    return id
  },

  async importAll(ceremonies, images) {
    const tx = (await database()).transaction(['ceremonies', 'images'], 'readwrite')
    await Promise.all([
      ...images.map((image) => tx.objectStore('images').put(image)),
      ...ceremonies.map((ceremony) => tx.objectStore('ceremonies').put(ceremony)),
      tx.done,
    ])
  },

  async removeUnusedImages() {
    const tx = (await database()).transaction(['ceremonies', 'images'], 'readwrite')
    const used = new Set((await tx.objectStore('ceremonies').getAll()).flatMap(imageIdsOf))
    const cutoff = Date.now() - UNUSED_IMAGE_GRACE_MS
    let cursor = await tx.objectStore('images').openCursor()
    while (cursor) {
      if (!used.has(cursor.key) && cursor.value.createdAt < cutoff) await cursor.delete()
      cursor = await cursor.continue()
    }
    await tx.done
  },
}

/** Asks the browser not to evict our data under storage pressure. Best effort. */
export function requestPersistentStorage() {
  void navigator.storage?.persist?.().catch(() => {})
}
