import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { useCallback, useEffect, useRef, useState } from 'react'
import { EntryRow } from '../components/EntryRow'
import {
  CATEGORIES,
  CATEGORY_TEXT,
  FIXED_SLOTS,
  createEntry,
  filledEntries,
  hasGap,
} from '../lib/ceremony'
import { ImageError, compressImage, imageFileFrom } from '../lib/images'
import { hrefFor, startShow } from '../lib/router'
import { store } from '../lib/store'
import type { Category, Entry } from '../lib/types'
import { useCeremony } from '../lib/useCeremony'

interface Undo {
  category: Category
  index: number
  entry: Entry
  /** The blank slot that took the entry's place, if the list has fixed slots. */
  replacementId: string | null
}

export function Editor({ year }: { year: number }) {
  const { ceremony, loadFailed, status, update, retrySave } = useCeremony(year)
  const [category, setCategory] = useState<Category>('songs')
  const [busyImages, setBusyImages] = useState<ReadonlySet<string>>(new Set())
  const [imageErrors, setImageErrors] = useState<Record<string, string>>({})
  const [undo, setUndo] = useState<Undo | null>(null)
  const [addedId, setAddedId] = useState<string | null>(null)
  const tabs = useRef<Partial<Record<Category, HTMLButtonElement | null>>>({})
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const changeEntry = useCallback(
    (id: string, change: Partial<Entry>) => {
      const apply = (entries: Entry[]) =>
        entries.map((entry) => (entry.id === id ? { ...entry, ...change } : entry))
      update((current) => ({
        ...current,
        songs: apply(current.songs),
        artists: apply(current.artists),
        albums: apply(current.albums),
      }))
      // Undoing now would overwrite what was just typed into the cleared slot.
      setUndo((current) => (current?.replacementId === id ? null : current))
    },
    [update],
  )

  const attachImage = useCallback(
    async (id: string, file: File) => {
      setBusyImages((current) => new Set(current).add(id))
      setImageErrors(({ [id]: _, ...rest }) => rest)
      try {
        changeEntry(id, { imageId: await store.addImage(await compressImage(file)) })
      } catch (error) {
        const message =
          error instanceof ImageError ? error.message : '照片没能保存，可能是浏览器存储空间不足。'
        setImageErrors((current) => ({ ...current, [id]: message }))
      } finally {
        setBusyImages((current) => {
          const next = new Set(current)
          next.delete(id)
          return next
        })
      }
    },
    [changeEntry],
  )

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const file = imageFileFrom(event.clipboardData)
      const focused = document.activeElement
      const row = focused?.closest<HTMLElement>('[data-entry-id]')
      if (!file || !row) return
      // Office apps put a picture next to copied text; text fields want the text.
      if (focused instanceof HTMLInputElement && event.clipboardData?.getData('text/plain')) return
      event.preventDefault()
      void attachImage(row.dataset.entryId!, file)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [attachImage])

  if (loadFailed) {
    return (
      <main className="editor">
        <p className="notice error" role="alert">
          读不到 {year} 年的内容。请确认没有使用无痕模式，然后刷新页面。
        </p>
        <a href={hrefFor({ page: 'home' })}>返回首页</a>
      </main>
    )
  }
  if (!ceremony) return null

  const entries = ceremony[category]
  const slots = FIXED_SLOTS[category]
  const nothingToShow = CATEGORIES.every((c) => filledEntries(ceremony, c).length === 0)

  function moveEntry({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    update((current) => {
      const list = current[category]
      const from = list.findIndex((entry) => entry.id === active.id)
      const to = list.findIndex((entry) => entry.id === over.id)
      return { ...current, [category]: arrayMove(list, from, to) }
    })
  }

  function removeEntry(entry: Entry, index: number) {
    const replacement = slots === null ? null : createEntry()
    update((current) => ({
      ...current,
      [category]: current[category].flatMap((item) =>
        item.id !== entry.id ? [item] : replacement ? [replacement] : [],
      ),
    }))
    setUndo({ category, index, entry, replacementId: replacement?.id ?? null })
  }

  function undoRemove({ category: target, index, entry, replacementId }: Undo) {
    update((current) => ({
      ...current,
      [target]: replacementId
        ? current[target].map((item) => (item.id === replacementId ? entry : item))
        : current[target].toSpliced(index, 0, entry),
    }))
    setCategory(target)
    setUndo(null)
  }

  function addAlbum() {
    const entry = createEntry()
    setAddedId(entry.id)
    update((current) => ({ ...current, albums: [...current.albums, entry] }))
  }

  function selectTab(next: Category) {
    setCategory(next)
    setAddedId(null)
  }

  return (
    <main className="editor">
      <header className="editor-header">
        <a className="back" href={hrefFor({ page: 'home' })}>
          全部年份
        </a>
        <h1>
          <span className="year-number">{year}</span> 年度榜单
        </h1>
        <p className={`save-status ${status}`} role="status">
          {status === 'saved' && '已保存'}
          {status === 'saving' && '正在保存'}
          {status === 'error' && (
            <>
              没能保存，可能是存储空间不足。
              <button className="button quiet" onClick={() => void retrySave()}>
                再试一次
              </button>
            </>
          )}
        </p>
        <button className="button primary" disabled={nothingToShow} onClick={() => startShow(year)}>
          开始展示
        </button>
      </header>

      <div
        className="tabs"
        role="tablist"
        aria-label="奖项"
        onKeyDown={(event) => {
          const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
          if (!step) return
          const index = CATEGORIES.indexOf(category) + step + CATEGORIES.length
          const next = CATEGORIES[index % CATEGORIES.length]
          selectTab(next)
          tabs.current[next]?.focus()
        }}
      >
        {CATEGORIES.map((item) => {
          const count = filledEntries(ceremony, item).length
          return (
            <button
              key={item}
              ref={(element) => {
                tabs.current[item] = element
              }}
              id={`tab-${item}`}
              role="tab"
              aria-selected={item === category}
              aria-controls="entries-panel"
              tabIndex={item === category ? 0 : -1}
              onClick={() => selectTab(item)}
            >
              {CATEGORY_TEXT[item].title}
              <span className="count">
                {count}
                {FIXED_SLOTS[item] && `/${FIXED_SLOTS[item]}`}
              </span>
            </button>
          )
        })}
      </div>

      <section id="entries-panel" role="tabpanel" aria-labelledby={`tab-${category}`}>
        <p className="panel-note">
          第 1 名就是{CATEGORY_TEXT[category].grandPrize}。
          {hasGap(entries) && '中间有空位，展示时后面的名次会往前补。'}
        </p>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={moveEntry}
          accessibility={{
            screenReaderInstructions: {
              draggable: '按空格键拿起，用上下方向键移动，再按空格键放下，按 Esc 取消。',
            },
          }}
        >
          <SortableContext items={entries} strategy={verticalListSortingStrategy}>
            <ol className="entries">
              {entries.map((entry, index) => (
                <EntryRow
                  key={entry.id}
                  category={category}
                  entry={entry}
                  position={index + 1}
                  autoFocus={entry.id === addedId}
                  imageBusy={busyImages.has(entry.id)}
                  imageError={imageErrors[entry.id]}
                  onChange={(change) => changeEntry(entry.id, change)}
                  onFile={(file) => void attachImage(entry.id, file)}
                  onRemove={() => removeEntry(entry, index)}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
        {category === 'albums' && (
          <button className="button add" onClick={addAlbum}>
            添加专辑
          </button>
        )}
      </section>

      {undo && (
        <div className="toast" role="status">
          <span>
            已{undo.replacementId ? '清空' : '删除'}
            {undo.entry.name.trim() ? `「${undo.entry.name.trim()}」` : '这一项'}
          </span>
          <button className="button quiet" onClick={() => undoRemove(undo)}>
            撤销
          </button>
          <button className="button quiet" onClick={() => setUndo(null)}>
            关闭
          </button>
        </div>
      )}
    </main>
  )
}
