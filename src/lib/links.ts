/**
 * Extracts a safe http(s) URL from what the user pasted. Music apps often copy
 * a whole sentence ("Share song ... https://...") rather than a bare link.
 */
export function normalizeLink(input: string): string | null {
  const text = input.trim()
  if (!text) return null
  const embedded = text.match(/https?:\/\/[^\s<>"'，。（）【】《》]+/i)
  const candidate = embedded
    ? embedded[0].replace(/[).,;!?]+$/, '')
    : /^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(text)
      ? `https://${text}`
      : null
  if (!candidate) return null
  try {
    const url = new URL(candidate)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

function parseStart(value: string | null): number {
  if (!value) return 0
  if (/^\d+$/.test(value)) return Number(value)
  const match = value.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/)
  if (!match) return 0
  return Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0)
}

/** Returns an embeddable player URL for YouTube links, or null for anything else. */
export function youtubeEmbedUrl(link: string): string | null {
  const normalized = normalizeLink(link)
  if (!normalized) return null
  const url = new URL(normalized)
  const host = url.hostname.replace(/^(www|m|music)\./, '')
  const segments = url.pathname.split('/').filter(Boolean)

  let videoId: string | null = null
  if (host === 'youtu.be') {
    videoId = segments[0] ?? null
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    videoId = ['shorts', 'embed', 'live'].includes(segments[0])
      ? (segments[1] ?? null)
      : url.searchParams.get('v')
  } else {
    return null
  }

  const params = new URLSearchParams({ autoplay: '1', rel: '0' })
  if (videoId && /^[\w-]{11}$/.test(videoId)) {
    const start = parseStart(url.searchParams.get('t') ?? url.searchParams.get('start'))
    if (start > 0) params.set('start', String(start))
    return `https://www.youtube-nocookie.com/embed/${videoId}?${params}`
  }
  const list = url.searchParams.get('list')
  if (list && /^[\w-]+$/.test(list)) {
    params.set('list', list)
    return `https://www.youtube-nocookie.com/embed/videoseries?${params}`
  }
  return null
}
