export type Category = 'songs' | 'artists' | 'albums'

export interface Entry {
  id: string
  /** Song title, artist name or album title, depending on the category. */
  name: string
  /** Performing artist. Unused in the artists category. */
  artist: string
  link: string
  imageId: string | null
}

export interface Ceremony {
  year: number
  songs: Entry[]
  artists: Entry[]
  albums: Entry[]
  updatedAt: number
}

export interface StoredImage {
  id: string
  blob: Blob
  createdAt: number
}
