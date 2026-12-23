import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react'
import { StageCanvas } from '../components/StageCanvas'
import { CATEGORY_TEXT, buildScenes, imageIdsOf, type Scene } from '../lib/ceremony'
import { normalizeLink, youtubeEmbedUrl } from '../lib/links'
import { hrefFor, navigate } from '../lib/router'
import { store } from '../lib/store'
import type { Category, Ceremony, Entry } from '../lib/types'

const GOLD = '236, 199, 119'
const LIGHTS: Record<Category, string> = {
  songs: '244, 128, 164',
  artists: '112, 200, 226',
  albums: '176, 142, 240',
}

type Loaded = { ceremony: Ceremony | null; images: Map<string, string> }

/** Loads every picture up front so that no reveal has to wait for one. */
function useShowData(year: number) {
  const [data, setData] = useState<Loaded | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    const images = new Map<string, string>()
    const release = () => images.forEach((url) => URL.revokeObjectURL(url))
    async function load() {
      const ceremony = (await store.getCeremony(year)) ?? null
      await Promise.all(
        (ceremony ? imageIdsOf(ceremony) : []).map(async (id) => {
          const blob = await store.getImage(id)
          if (blob) images.set(id, URL.createObjectURL(blob))
        }),
      )
      if (active) setData({ ceremony, images })
      else release()
    }
    load().catch(() => active && setFailed(true))
    return () => {
      active = false
      release()
    }
  }, [year])

  return { data, failed }
}

function Poster({ entry, category, url }: { entry: Entry; category: Category; url?: string }) {
  return (
    <div className={`poster ${category}`}>
      {url ? (
        <img src={url} alt="" />
      ) : (
        <span className="poster-letter" aria-hidden="true">
          {Array.from(entry.name.trim())[0]}
        </span>
      )}
    </div>
  )
}

function EntryScene({
  scene,
  url,
}: {
  scene: Extract<Scene, { kind: 'entry' | 'grandPrize' }>
  url?: string
}) {
  const [playing, setPlaying] = useState(false)
  const { entry, category } = scene
  const grand = scene.kind === 'grandPrize'
  const name = entry.name.trim()
  const link = category === 'artists' ? null : normalizeLink(entry.link)
  const embed = link ? youtubeEmbedUrl(link) : null
  const size = Array.from(name).length > 22 ? ' longest' : Array.from(name).length > 10 ? ' long' : ''

  // A focused player swallows the arrow keys, so hand the keyboard back.
  useEffect(() => {
    if (!playing) return
    const reclaimFocus = () =>
      window.setTimeout(() => {
        if (document.activeElement instanceof HTMLIFrameElement) document.activeElement.blur()
      })
    window.addEventListener('blur', reclaimFocus)
    return () => window.removeEventListener('blur', reclaimFocus)
  }, [playing])

  return (
    <div className={`scene entry-scene${grand ? ' grand' : ''}${playing ? ' playing' : ''}`}>
      {playing && embed ? (
        <iframe
          className="player"
          src={embed}
          title={`播放 ${name}`}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      ) : (
        <Poster entry={entry} category={category} url={url} />
      )}
      <div className="entry-text">
        {grand ? (
          <p className="prize">{CATEGORY_TEXT[category].grandPrize}</p>
        ) : (
          <p className="rank" aria-label={`第 ${scene.rank} 名`}>
            {scene.rank}
          </p>
        )}
        <h2 className={`entry-name${size}`}>{name}</h2>
        {category !== 'artists' && entry.artist.trim() && (
          <p className="entry-artist">{entry.artist.trim()}</p>
        )}
        {link && (
          <div className="play-actions">
            {embed && (
              <button className="button" onClick={() => setPlaying((current) => !current)}>
                {playing ? '停止播放' : '播放'}
              </button>
            )}
            {(!embed || playing) && (
              <a className="button" href={link} target="_blank" rel="noreferrer">
                在新标签页打开
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function SceneView({ scene, year, images }: { scene: Scene; year: number; images: Loaded['images'] }) {
  switch (scene.kind) {
    case 'opening':
      return (
        <div className="scene title-scene opening">
          <p className="opening-year">{year}</p>
          <h1>K-pop 年度颁奖典礼</h1>
          <p className="stage-hint">按空格键或点击画面，揭晓下一个</p>
        </div>
      )
    case 'category':
      return (
        <div className="scene title-scene">
          <h2>{CATEGORY_TEXT[scene.category].title}</h2>
        </div>
      )
    case 'closing':
      return (
        <div className="scene closing">
          <h2>{year} 年度金奖</h2>
          <ul>
            {scene.winners.map(({ category, entry }) => (
              <li key={category}>
                <Poster entry={entry} category={category} url={images.get(entry.imageId ?? '')} />
                <p className="prize">{CATEGORY_TEXT[category].grandPrize}</p>
                <p className="winner-name">{entry.name.trim()}</p>
                {category !== 'artists' && <p className="winner-artist">{entry.artist.trim()}</p>}
              </li>
            ))}
          </ul>
        </div>
      )
    default:
      return <EntryScene scene={scene} url={images.get(scene.entry.imageId ?? '')} />
  }
}

function lightsFor(scene: Scene): string {
  return scene.kind === 'entry' || scene.kind === 'category' ? LIGHTS[scene.category] : GOLD
}

export function Show({ year }: { year: number }) {
  const { data, failed } = useShowData(year)
  const [index, setIndex] = useState(0)
  const scenes = useMemo(() => (data?.ceremony ? buildScenes(data.ceremony) : []), [data])
  const last = scenes.length - 1

  const next = useCallback(() => setIndex((i) => Math.min(i + 1, Math.max(last, 0))), [last])
  const back = useCallback(() => setIndex((i) => Math.max(i - 1, 0)), [])
  const exit = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    navigate({ page: 'edit', year })
  }, [year])
  const toggleFullscreen = useCallback(() => {
    const change = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen?.()
    void change?.catch(() => {})
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      const onControl = event.target instanceof Element && event.target.closest('a, button')
      if (onControl && (event.key === ' ' || event.key === 'Enter')) return
      switch (event.key) {
        case ' ':
        case 'Enter':
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
          event.preventDefault()
          return next()
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
          event.preventDefault()
          return back()
        case 'f':
        case 'F':
          return toggleFullscreen()
        case 'Escape':
          return exit()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [next, back, exit, toggleFullscreen])

  if (failed || (data && scenes.length === 0)) {
    return (
      <main className="show-empty">
        <p>{failed ? '读不到这一年的内容，请刷新页面。' : `${year} 年还没有可以展示的内容。`}</p>
        <a className="button primary" href={hrefFor({ page: 'edit', year })}>
          去填写
        </a>
      </main>
    )
  }
  if (!data) return <main className="show" />

  const scene = scenes[index]

  function onClick(event: MouseEvent) {
    const control = (event.target as Element).closest<HTMLElement>('a, button')
    if (!control) return next()
    // After a mouse click the space bar should reveal, not press the button again.
    if (event.detail > 0) control.blur()
  }

  return (
    <main className={`show ${scene.kind}`} onClick={onClick}>
      <div className="beams" aria-hidden="true" style={{ color: `rgb(${lightsFor(scene)})` }}>
        <i />
        <i />
        <i />
        <i />
      </div>
      <StageCanvas color={lightsFor(scene)} confetti={scene.kind === 'grandPrize'} />
      <div className="scene-frame" aria-live="polite" key={index}>
        <SceneView scene={scene} year={year} images={data.images} />
      </div>
      <nav className="show-controls" aria-label="展示控制">
        <button className="button quiet" onClick={back} disabled={index === 0}>
          上一个
        </button>
        <button className="button quiet" onClick={next} disabled={index === last}>
          下一个
        </button>
        <button className="button quiet" onClick={toggleFullscreen}>
          全屏
        </button>
        <button className="button quiet" onClick={exit}>
          退出
        </button>
      </nav>
    </main>
  )
}
