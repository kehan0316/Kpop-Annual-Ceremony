import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Dialog } from '../components/Dialog'
import { createBackup, parseBackup, pickYears, type Backup } from '../lib/backup'
import {
  CATEGORIES,
  CATEGORY_TEXT,
  MAX_YEAR,
  MIN_YEAR,
  createCeremony,
  filledEntries,
  isValidYear,
} from '../lib/ceremony'
import { hrefFor, navigate, startShow } from '../lib/router'
import { store } from '../lib/store'
import type { Ceremony } from '../lib/types'

type Notice = { tone: 'ok' | 'error'; text: string }

function describe(ceremony: Ceremony): string {
  const parts = CATEGORIES.map((category) => ({
    title: CATEGORY_TEXT[category].title,
    count: filledEntries(ceremony, category).length,
  })).filter((part) => part.count > 0)
  return parts.map((part) => `${part.title} ${part.count}`).join('　') || '还没有填写'
}

export function Home() {
  const [ceremonies, setCeremonies] = useState<Ceremony[] | null>(null)
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [yearError, setYearError] = useState('')
  const [notice, setNotice] = useState<Notice | null>(null)
  const [deleting, setDeleting] = useState<Ceremony | null>(null)
  const [pendingImport, setPendingImport] = useState<Backup | null>(null)
  const [busy, setBusy] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const reload = useCallback(async () => {
    try {
      setCeremonies(await store.listCeremonies())
    } catch {
      setCeremonies([])
      setNotice({
        tone: 'error',
        text: '读不到保存的内容。请确认没有使用无痕模式，然后刷新页面。',
      })
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const existingYears = new Set(ceremonies?.map((ceremony) => ceremony.year))
  const conflicts =
    pendingImport?.ceremonies.map((c) => c.year).filter((y) => existingYears.has(y)) ?? []

  async function addYear(event: FormEvent) {
    event.preventDefault()
    const value = Number(year)
    if (!isValidYear(value)) {
      setYearError(`请输入 ${MIN_YEAR} 到 ${MAX_YEAR} 之间的年份。`)
      return
    }
    try {
      if (!(await store.getCeremony(value))) await store.saveCeremony(createCeremony(value))
      navigate({ page: 'edit', year: value })
    } catch {
      setYearError('没能保存这一年，请刷新页面后再试。')
    }
  }

  async function confirmDelete(target: Ceremony) {
    setDeleting(null)
    try {
      await store.deleteCeremony(target.year)
      setNotice({ tone: 'ok', text: `已删除 ${target.year} 年的榜单。` })
    } catch {
      setNotice({ tone: 'error', text: `没能删除 ${target.year} 年的榜单，请再试一次。` })
    }
    await reload()
  }

  async function exportBackup() {
    setBusy(true)
    setNotice(null)
    try {
      const url = URL.createObjectURL(await createBackup(store))
      const now = new Date()
      const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
        .map((part) => String(part).padStart(2, '0'))
        .join('-')
      const link = document.createElement('a')
      link.href = url
      link.download = `kpop-ceremony-backup-${date}.json`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
      setNotice({ tone: 'ok', text: '备份已导出到浏览器的下载文件夹。' })
    } catch {
      setNotice({ tone: 'error', text: '导出失败，请刷新页面后再试。' })
    } finally {
      setBusy(false)
    }
  }

  async function runImport(backup: Backup) {
    setPendingImport(null)
    setBusy(true)
    try {
      await store.importAll(backup.ceremonies, backup.images)
      const years = backup.ceremonies.map((ceremony) => ceremony.year).sort()
      setNotice({
        tone: 'ok',
        text: years.length ? `已导入 ${years.join('、')} 年的榜单。` : '备份里没有新的年份，什么都没有改动。',
      })
    } catch {
      setNotice({ tone: 'error', text: '导入失败，原来的内容没有改动。可能是浏览器存储空间不足。' })
    } finally {
      setBusy(false)
      await reload()
    }
  }

  async function chooseBackup(file: File) {
    setNotice(null)
    try {
      const backup = parseBackup(await file.text())
      if (backup.ceremonies.some((ceremony) => existingYears.has(ceremony.year))) {
        setPendingImport(backup)
      } else {
        await runImport(backup)
      }
    } catch (error) {
      setNotice({ tone: 'error', text: error instanceof Error ? error.message : '读取备份失败。' })
    }
  }

  return (
    <main className="home">
      <header className="home-header">
        <h1>K-pop 年度颁奖典礼</h1>
        <form className="year-form" onSubmit={addYear} noValidate>
          <label htmlFor="year">年份</label>
          <input
            id="year"
            inputMode="numeric"
            maxLength={4}
            value={year}
            aria-invalid={yearError !== ''}
            aria-describedby="year-error"
            onChange={(event) => {
              setYear(event.target.value)
              setYearError('')
            }}
          />
          <button className="button primary">
            {existingYears.has(Number(year)) ? '继续填写' : '新建榜单'}
          </button>
        </form>
        <p id="year-error" className="field-error" role="alert">
          {yearError}
        </p>
      </header>

      {notice && (
        <p className={`notice ${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
          {notice.text}
        </p>
      )}

      {ceremonies && ceremonies.length > 0 && (
        <ul className="years">
          {ceremonies.map((ceremony) => {
            const empty = CATEGORIES.every((c) => filledEntries(ceremony, c).length === 0)
            return (
              <li key={ceremony.year}>
                <a className="year-link" href={hrefFor({ page: 'edit', year: ceremony.year })}>
                  <span className="year-number">{ceremony.year}</span>
                  <span className="year-summary">{describe(ceremony)}</span>
                </a>
                <div className="year-actions">
                  <button
                    className="button"
                    disabled={empty}
                    onClick={() => startShow(ceremony.year)}
                  >
                    开始展示
                  </button>
                  <button
                    className="button quiet"
                    aria-label={`删除 ${ceremony.year} 年`}
                    onClick={() => setDeleting(ceremony)}
                  >
                    删除
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {ceremonies?.length === 0 && (
        <p className="empty">还没有榜单。输入年份新建一份，或者导入以前的备份。</p>
      )}

      <section className="backup" aria-labelledby="backup-title">
        <div>
          <h2 id="backup-title">备份</h2>
          <p>榜单和照片只存在这个浏览器里。填完后导出一份，换电脑或清理浏览器后可以导入恢复。</p>
        </div>
        <div className="backup-actions">
          <button
            className="button"
            disabled={busy || !ceremonies?.length}
            onClick={() => void exportBackup()}
          >
            导出备份
          </button>
          <button className="button" disabled={busy} onClick={() => fileInput.current?.click()}>
            导入备份
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            hidden
            aria-label="选择备份文件"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void chooseBackup(file)
            }}
          />
        </div>
      </section>

      {deleting && (
        <Dialog
          title={`删除 ${deleting.year} 年的榜单？`}
          onClose={() => setDeleting(null)}
          actions={
            <>
              <button className="button" onClick={() => setDeleting(null)}>
                取消
              </button>
              <button className="button danger" onClick={() => void confirmDelete(deleting)}>
                删除榜单
              </button>
            </>
          }
        >
          <p>这一年的内容和照片会一起删除，无法恢复。想留底的话，先取消并导出备份。</p>
        </Dialog>
      )}

      {pendingImport && (
        <Dialog
          title="有年份已经存在"
          onClose={() => setPendingImport(null)}
          actions={
            <>
              <button className="button" onClick={() => setPendingImport(null)}>
                取消
              </button>
              {conflicts.length < pendingImport.ceremonies.length && (
                <button
                  className="button"
                  onClick={() => {
                    const fresh = pendingImport.ceremonies
                      .map((ceremony) => ceremony.year)
                      .filter((y) => !existingYears.has(y))
                    void runImport(pickYears(pendingImport, new Set(fresh)))
                  }}
                >
                  只导入新年份
                </button>
              )}
              <button className="button danger" onClick={() => void runImport(pendingImport)}>
                覆盖并导入
              </button>
            </>
          }
        >
          <p>
            {conflicts.sort().join('、')} 年在这个浏览器里已经有榜单。覆盖后，现在的内容会换成备份里的内容，无法恢复。
          </p>
        </Dialog>
      )}
    </main>
  )
}
