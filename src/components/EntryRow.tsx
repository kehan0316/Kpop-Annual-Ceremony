import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CATEGORY_TEXT, isMissingName } from '../lib/ceremony'
import { normalizeLink } from '../lib/links'
import type { Category, Entry } from '../lib/types'
import { ImageBox } from './ImageBox'

interface Props {
  category: Category
  entry: Entry
  position: number
  autoFocus: boolean
  imageBusy: boolean
  imageError: string | undefined
  onChange: (change: Partial<Entry>) => void
  onFile: (file: File) => void
  onRemove: () => void
}

export function EntryRow({
  category,
  entry,
  position,
  autoFocus,
  imageBusy,
  imageError,
  onChange,
  onFile,
  onRemove,
}: Props) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: entry.id })
  const text = CATEGORY_TEXT[category]
  const isAlbum = category === 'albums'
  const isBlank = !entry.name && !entry.artist && !entry.link && !entry.imageId
  const badLink = entry.link.trim() !== '' && normalizeLink(entry.link) === null

  return (
    <li
      ref={setNodeRef}
      data-entry-id={entry.id}
      className={`entry${position === 1 ? ' first' : ''}${isDragging ? ' dragging' : ''}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        className="handle"
        {...attributes}
        {...listeners}
        aria-label={`拖动第 ${position} 名来调整名次`}
      >
        <svg viewBox="0 0 10 16" aria-hidden="true">
          {[2, 8, 14].flatMap((y) =>
            [2, 8].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.3" />),
          )}
        </svg>
      </button>
      <span className="position">{position}</span>
      <ImageBox
        label={text.imageLabel}
        imageId={entry.imageId}
        busy={imageBusy}
        onFile={onFile}
        onRemove={() => onChange({ imageId: null })}
      />
      <div className="fields">
        <label className="field name-field">
          <span>{text.nameLabel}</span>
          <input
            value={entry.name}
            autoFocus={autoFocus}
            onChange={(event) => onChange({ name: event.target.value })}
          />
        </label>
        {category !== 'artists' && (
          <>
            <label className="field">
              <span>歌手</span>
              <input
                value={entry.artist}
                onChange={(event) => onChange({ artist: event.target.value })}
              />
            </label>
            <label className="field">
              <span>{isAlbum ? '链接（选填）' : '歌曲链接'}</span>
              <input
                value={entry.link}
                inputMode="url"
                aria-invalid={badLink}
                onChange={(event) => onChange({ link: event.target.value })}
              />
            </label>
          </>
        )}
        {isMissingName(entry) && <p className="hint">填了{text.nameLabel}才会出现在展示里。</p>}
        {badLink && <p className="hint">这不是有效的链接，展示时不会出现播放按钮。</p>}
        {imageError && (
          <p className="field-error" role="alert">
            {imageError}
          </p>
        )}
      </div>
      <button
        type="button"
        className="button quiet remove"
        disabled={!isAlbum && isBlank}
        aria-label={`${isAlbum ? '删除' : '清空'}第 ${position} 名`}
        onClick={onRemove}
      >
        {isAlbum ? '删除' : '清空'}
      </button>
    </li>
  )
}
