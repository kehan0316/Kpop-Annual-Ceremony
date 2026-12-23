import { useCallback, useEffect, useRef, useState } from 'react'
import { createCeremony } from './ceremony'
import { requestPersistentStorage, store } from './store'
import type { Ceremony } from './types'

const SAVE_DELAY_MS = 400

export type SaveStatus = 'saved' | 'saving' | 'error'

/** Loads one year and saves every change automatically. */
export function useCeremony(year: number) {
  const [ceremony, setCeremony] = useState<Ceremony | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [status, setStatus] = useState<SaveStatus>('saved')
  const latest = useRef<Ceremony | null>(null)
  const unsaved = useRef(false)
  const timer = useRef<number | undefined>(undefined)

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current)
    if (!unsaved.current || !latest.current) return
    unsaved.current = false
    try {
      await store.saveCeremony(latest.current)
      if (!unsaved.current) setStatus('saved')
    } catch {
      unsaved.current = true
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    let active = true
    store
      .getCeremony(year)
      .then((found) => {
        if (!active) return
        latest.current = found ?? createCeremony(year)
        setCeremony(latest.current)
      })
      .catch(() => active && setLoadFailed(true))
    return () => {
      active = false
    }
  }, [year])

  useEffect(() => {
    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') void flush()
    }
    const flushNow = () => void flush()
    document.addEventListener('visibilitychange', flushWhenHidden)
    window.addEventListener('pagehide', flushNow)
    return () => {
      document.removeEventListener('visibilitychange', flushWhenHidden)
      window.removeEventListener('pagehide', flushNow)
      void flush()
    }
  }, [flush])

  const update = useCallback(
    (change: (current: Ceremony) => Ceremony) => {
      if (!latest.current) return
      latest.current = { ...change(latest.current), updatedAt: Date.now() }
      setCeremony(latest.current)
      if (!unsaved.current) requestPersistentStorage()
      unsaved.current = true
      setStatus('saving')
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS)
    },
    [flush],
  )

  return { ceremony, loadFailed, status, update, retrySave: flush }
}
