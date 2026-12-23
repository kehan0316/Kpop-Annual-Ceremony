import { useEffect, useState } from 'react'
import { store } from './store'

/** Object URL for a stored image, released when the image changes or unmounts. */
export function useImageUrl(imageId: string | null): string | null {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!imageId) return
    let active = true
    let created: string | null = null
    store
      .getImage(imageId)
      .then((blob) => {
        if (!active || !blob) return
        created = URL.createObjectURL(blob)
        setUrl(created)
      })
      .catch(() => {})
    return () => {
      active = false
      setUrl(null)
      if (created) URL.revokeObjectURL(created)
    }
  }, [imageId])

  return url
}
