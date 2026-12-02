import { useEffect, useState, type JSX, type ReactNode } from 'react'
import { HotkeyInput } from './HotkeyInput'
import { DEFAULT_PREFERENCES, type HotkeyState, type Preferences } from '../../../shared/prefs'
import { Icon } from './Icon'
import { useEditor } from '../state/store'
import { bridge } from '../bridge'
import { TOOLS } from '../editor/tools'

function Modal({
  title,
  onClose,
  children,
  wide
}: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}): JSX.Element {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className={`modal${wide ? ' is-wide' : ''}`}
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="關閉">
            <Icon name="close" />
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

const GENERAL_SHORTCUTS: [string, string][] = [
  ['Ctrl + N', '新建空白圖'],
  ['Ctrl + O', '開啟圖片'],
  ['Ctrl + S', '儲存（覆蓋原檔）'],
  ['Ctrl + Shift + S', '另存新檔'],
  ['Ctrl + C', '複製整張圖到剪貼簿'],
  ['Ctrl + V', '貼上剪貼簿圖片'],
  ['Ctrl + Z / Ctrl + Y', '復原 / 重做'],
  ['Ctrl + D', '複製選取的標註'],
  ['Delete', '刪除選取的標註'],
  ['Esc', '取消選取 / 離開目前工具'],
  ['Ctrl + Shift + A', '螢幕區域截圖'],
  ['F4', '把目前這張釘在螢幕上'],
  ['Ctrl+Alt+X', '螢幕截圖（全域，設定裡可改）'],
  ['Ctrl+Alt+V', '剪貼簿轉釘圖（全域，設定裡可改）']
]

const VIEW_SHORTCUTS: [string, string][] = [
  ['滑鼠滾輪', '縮放，或調線寬／字級（設定裡切換）'],
  ['滾輪（箭頭工具）', '直接改箭頭標記大小，下次沿用'],
  ['Ctrl + 滾輪', '一定是縮放'],
  ['Alt + 滾輪', '一定是調線寬／字級／箭頭大小'],
  ['Shift + 滾輪', '水平捲動'],
  ['空白鍵 + 拖曳', '平移畫面'],
  ['中鍵拖曳', '平移畫面'],
  ['Ctrl + 0', '符合視窗'],
  ['Ctrl + 1', '實際大小 100%'],
  ['Ctrl + + / -', '放大 / 縮小'],
  ['拖曳空白處', '平移畫面（選取工具）'],
  ['Shift + 拖曳', '正方形 / 正圓 / 15° 角度鎖定']
]

export function ShortcutsModal({ onClose }: { onClose: () => void }): JSX.Element {
  return (
    <Modal title="快速鍵與說明" onClose={onClose} wide>
      <div className="shortcut-columns">
        <section>
          <h3>工具</h3>
          <table className="shortcut-table">
            <tbody>
              {TOOLS.map((t) => (
                <tr key={t.id}>
                  <td>
                    <kbd>{t.key}</kbd>
                  </td>
                  <td>{t.label}</td>
                </tr>
              ))}
              <tr>
                <td>
                  <kbd>[</kbd> / <kbd>]</kbd>
                </td>
                <td>線寬 −／＋</td>
              </tr>
            </tbody>
          </table>
        </section>
        <section>
          <h3>檔案與編輯</h3>
          <table className="shortcut-table">
            <tbody>
              {GENERAL_SHORTCUTS.map(([key, label]) => (
                <tr key={key}>
                  <td>
                    <kbd>{key}</kbd>
                  </td>
                  <td>{label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section>
          <h3>檢視</h3>
          <table className="shortcut-table">
            <tbody>
              {VIEW_SHORTCUTS.map(([key, label]) => (
                <tr key={key}>
                  <td>
                    <kbd>{key}</kbd>
                  </td>
                  <td>{label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
      <p className="modal-note">
        標註是向量物件：畫完之後還能用「選取」工具點選、搬移、改樣式或刪除，存檔時才會壓進圖片裡。
        {bridge.isElectron ? '' : '（瀏覽器預覽模式：截圖、釘圖、覆蓋存檔不可用。）'}
      </p>
    </Modal>
  )
}

export function ResizeModal({ onClose }: { onClose: () => void }): JSX.Element {
  const base = useEditor((s) => s.base)
  const [width, setWidth] = useState(base?.width ?? 0)
  const [height, setHeight] = useState(base?.height ?? 0)
  const [lock, setLock] = useState(true)
  const ratio = base ? base.width / base.height : 1

  if (!base)
    return (
      <Modal title="調整影像大小" onClose={onClose}>
        沒有開啟的圖片。
      </Modal>
    )

  const setW = (value: number): void => {
    setWidth(value)
    if (lock) setHeight(Math.max(1, Math.round(value / ratio)))
  }
  const setH = (value: number): void => {
    setHeight(value)
    if (lock) setWidth(Math.max(1, Math.round(value * ratio)))
  }
  const applyPercent = (percent: number): void => {
    setWidth(Math.max(1, Math.round(base.width * percent)))
    setHeight(Math.max(1, Math.round(base.height * percent)))
  }

  return (
    <Modal title="調整影像大小" onClose={onClose}>
      <p className="modal-note">
        目前尺寸 {base.width} × {base.height}
      </p>
      <div className="form-row">
        <label>
          寬度
          <input
            type="number"
            min={1}
            max={20000}
            value={width}
            onChange={(e) => setW(Number(e.target.value))}
          />
        </label>
        <label>
          高度
          <input
            type="number"
            min={1}
            max={20000}
            value={height}
            onChange={(e) => setH(Number(e.target.value))}
          />
        </label>
      </div>
      <label className="check-row">
        <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} />
        鎖定長寬比
      </label>
      <div className="form-row">
        {[0.25, 0.5, 0.75, 1, 1.5, 2].map((p) => (
          <button key={p} type="button" className="chip" onClick={() => applyPercent(p)}>
            {p * 100}%
          </button>
        ))}
      </div>
      <div className="modal-actions">
        <button type="button" className="chip" onClick={onClose}>
          取消
        </button>
        <button
          type="button"
          className="chip is-primary"
          onClick={() => {
            useEditor.getState().resizeImage(width, height)
            onClose()
          }}
        >
          套用
        </button>
      </div>
    </Modal>
  )
}

const HOTKEY_STATE_HINT: Partial<Record<HotkeyState, string>> = {
  taken: '這組被其他程式佔用了（例如 Snipaste），換一組才會生效',
  invalid: '這組合 Windows 不接受，換一組試試'
}

export function SettingsModal({ onClose }: { onClose: () => void }): JSX.Element {
  const storedPrefs = useEditor((s) => s.prefs)
  const [prefs, setPrefs] = useState<Preferences>(storedPrefs)
  const [status, setStatus] = useState({
    capture: 'unset' as HotkeyState,
    pinClipboard: 'unset' as HotkeyState
  })

  useEffect(() => {
    void bridge.hotkeyStatus().then(setStatus)
    return bridge.onHotkeyStatus(setStatus)
  }, [])

  // Hotkeys re-register as soon as they change, so the status shown stays live.
  const update = (patch: Partial<Preferences>): void => {
    const next = { ...prefs, ...patch }
    setPrefs(next)
    useEditor.getState().setPrefs(next)
    void bridge.patchPrefs(patch).then(() => bridge.hotkeyStatus().then(setStatus))
  }

  return (
    <Modal title="設定" onClose={onClose}>
      {!bridge.isElectron && (
        <p className="modal-note">瀏覽器預覽模式：全域快速鍵與系統匣設定不會生效。</p>
      )}

      <h3 className="settings-heading">全域快速鍵</h3>
      <div className="settings-row">
        <span>螢幕截圖</span>
        <HotkeyInput
          value={prefs.hotkeyCapture}
          onChange={(hotkeyCapture) => update({ hotkeyCapture })}
          invalidHint={HOTKEY_STATE_HINT[status.capture]}
        />
      </div>
      <div className="settings-row">
        <span>剪貼簿轉釘圖</span>
        <HotkeyInput
          value={prefs.hotkeyPinClipboard}
          onChange={(hotkeyPinClipboard) => update({ hotkeyPinClipboard })}
          invalidHint={HOTKEY_STATE_HINT[status.pinClipboard]}
        />
      </div>
      <p className="modal-note">
        全域快速鍵在其他程式視窗裡也會作用。預設刻意避開 Snipaste 的 F1 / F3；按 Backspace
        可以清除停用。
      </p>

      <h3 className="settings-heading">截圖之後</h3>
      <label className="check-row">
        <input
          type="checkbox"
          checked={prefs.captureToEditor}
          onChange={(e) => update({ captureToEditor: e.target.checked })}
        />
        直接開在編輯器裡（取消勾選＝直接變成釘圖）
      </label>
      <label className="check-row">
        <input
          type="checkbox"
          checked={prefs.captureAutoCopy}
          onChange={(e) => update({ captureAutoCopy: e.target.checked })}
        />
        同時複製到剪貼簿
      </label>

      <h3 className="settings-heading">滑鼠滾輪</h3>
      <div className="settings-row">
        <span>在畫布上滾動時</span>
        <div className="row">
          <button
            type="button"
            className={`chip${prefs.wheelAction === 'zoom' ? ' is-active' : ''}`}
            onClick={() => update({ wheelAction: 'zoom' })}
          >
            縮放畫面
          </button>
          <button
            type="button"
            className={`chip${prefs.wheelAction === 'size' ? ' is-active' : ''}`}
            onClick={() => update({ wheelAction: 'size' })}
          >
            調整線寬 / 字級
          </button>
        </div>
      </div>
      <p className="modal-note">
        不管選哪個，<kbd>Ctrl</kbd> + 滾輪一定是縮放、<kbd>Alt</kbd> + 滾輪一定是調大小，
        <kbd>Shift</kbd> + 滾輪水平捲動。調整的對象看目前工具或選取的標註：文字改字級、
        馬賽克改顆粒、模糊改強度，其餘改線寬。
      </p>

      <h3 className="settings-heading">其他</h3>
      <label className="check-row">
        <input
          type="checkbox"
          checked={prefs.minimizeToTray}
          onChange={(e) => update({ minimizeToTray: e.target.checked })}
        />
        關閉視窗時縮到系統匣（快速鍵才能繼續用）
      </label>
      <div className="settings-row">
        <span>JPG 品質</span>
        <div className="row">
          <input
            type="range"
            min={50}
            max={100}
            value={Math.round(prefs.jpegQuality * 100)}
            onChange={(e) => update({ jpegQuality: Number(e.target.value) / 100 })}
          />
          <span className="value">{Math.round(prefs.jpegQuality * 100)}</span>
        </div>
      </div>

      <div className="modal-actions">
        <button
          type="button"
          className="chip"
          onClick={() =>
            update({
              hotkeyCapture: DEFAULT_PREFERENCES.hotkeyCapture,
              hotkeyPinClipboard: DEFAULT_PREFERENCES.hotkeyPinClipboard,
              captureToEditor: DEFAULT_PREFERENCES.captureToEditor,
              captureAutoCopy: DEFAULT_PREFERENCES.captureAutoCopy,
              minimizeToTray: DEFAULT_PREFERENCES.minimizeToTray,
              jpegQuality: DEFAULT_PREFERENCES.jpegQuality
            })
          }
        >
          回復預設
        </button>
        <button type="button" className="chip is-primary" onClick={onClose}>
          完成
        </button>
      </div>
    </Modal>
  )
}
