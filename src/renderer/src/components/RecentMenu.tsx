import { useEffect, useRef, useState, type JSX } from 'react'
import { useEditor } from '../state/store'
import { clearRecent, openRecent } from '../actions'
import { bridge } from '../bridge'

function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path
}

function folder(path: string): string {
  const parts = path.split(/[\\/]/)
  parts.pop()
  return parts.join('\\')
}

/** The little caret next to "open" that drops down the recent-files list. */
export function RecentMenu(): JSX.Element | null {
  const recent = useEditor((s) => s.prefs.recentFiles)
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent): void => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  // Without a host filesystem there are no paths to reopen.
  if (!bridge.isElectron) return null

  return (
    <div className="recent-wrap" ref={wrapRef}>
      <button
        type="button"
        className="recent-toggle"
        title="最近開啟的圖片"
        aria-label="最近開啟的圖片"
        aria-expanded={open}
        disabled={recent.length === 0}
        onClick={() => setOpen((v) => !v)}
      >
        <svg viewBox="0 0 10 10" width="9" height="9" aria-hidden="true">
          <path d="M1 3.5L5 7l4-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
      {open && (
        <ul className="recent-menu">
          {recent.map((path) => (
            <li key={path}>
              <button
                type="button"
                title={path}
                onClick={() => {
                  setOpen(false)
                  void openRecent(path)
                }}
              >
                <span className="recent-name">{fileName(path)}</span>
                <span className="recent-path">{folder(path)}</span>
              </button>
            </li>
          ))}
          <li className="recent-footer">
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                void clearRecent()
              }}
            >
              清除清單
            </button>
          </li>
        </ul>
      )}
    </div>
  )
}
