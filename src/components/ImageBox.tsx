import { useRef, useState } from 'react'
import { imageFileFrom } from '../lib/images'
import { useImageUrl } from '../lib/useImageUrl'

const PASTE_KEYS = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘V' : 'Ctrl+V'

interface Props {
  label: string
  imageId: string | null
  busy: boolean
  onFile: (file: File) => void
  onRemove: () => void
}

/**
 * Focusable picture slot. Pasting is handled by the editor, which sends an image
 * on the clipboard to whichever entry currently has focus.
 */
export function ImageBox({ label, imageId, busy, onFile, onRemove }: Props) {
  const url = useImageUrl(imageId)
  const input = useRef<HTMLInputElement>(null)
  const [dropping, setDropping] = useState(false)

  return (
    <div
      className={`image-box${dropping ? ' dropping' : ''}${url ? ' has-image' : ''}`}
      tabIndex={0}
      role="group"
      aria-label={`${label}，选中后可以粘贴图片`}
      aria-busy={busy}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        setDropping(true)
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDropping(false)
        const file = imageFileFrom(event.dataTransfer)
        if (file) onFile(file)
      }}
    >
      {url && <img src={url} alt="" draggable={false} />}
      {!url && !busy && (
        <span className="image-empty">
          {label}
          <small>上传或粘贴</small>
        </span>
      )}
      {busy && <span className="image-empty">处理中</span>}
      <div className="image-tools">
        <button type="button" onClick={() => input.current?.click()}>
          {imageId ? '更换' : '上传'}
        </button>
        {imageId && (
          <button type="button" onClick={onRemove}>
            移除
          </button>
        )}
        <span>{PASTE_KEYS} 粘贴</span>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label={`上传${label}`}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) onFile(file)
        }}
      />
    </div>
  )
}
