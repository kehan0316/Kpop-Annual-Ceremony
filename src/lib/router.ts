import { useSyncExternalStore } from 'react'
import { isValidYear } from './ceremony'

export type Route = { page: 'home' } | { page: 'edit' | 'show'; year: number }

/** Hash routes keep deep links working on GitHub Pages, which has no rewrites. */
export function parseRoute(hash: string): Route {
  const match = hash.match(/^#\/(edit|show)\/(\d{4})$/)
  if (match && isValidYear(Number(match[2]))) {
    return { page: match[1] as 'edit' | 'show', year: Number(match[2]) }
  }
  return { page: 'home' }
}

export function hrefFor(route: Route): string {
  return route.page === 'home' ? '#/' : `#/${route.page}/${route.year}`
}

export function navigate(route: Route) {
  window.location.hash = hrefFor(route)
}

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

export function useRoute(): Route {
  return parseRoute(useSyncExternalStore(subscribe, () => window.location.hash))
}

/** Must run inside a click handler: browsers only allow fullscreen on user input. */
export function startShow(year: number) {
  void document.documentElement.requestFullscreen?.().catch(() => {})
  navigate({ page: 'show', year })
}
