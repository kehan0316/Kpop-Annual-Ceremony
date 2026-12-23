import { useEffect } from 'react'
import { useRoute } from './lib/router'
import { store } from './lib/store'
import { Editor } from './pages/Editor'
import { Home } from './pages/Home'
import { Show } from './pages/Show'

export function App() {
  const route = useRoute()

  useEffect(() => {
    store.removeUnusedImages().catch(() => {})
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route.page])

  if (route.page === 'edit') return <Editor key={route.year} year={route.year} />
  if (route.page === 'show') return <Show key={route.year} year={route.year} />
  return <Home />
}
