import type { JSX } from 'react'
import { Icon, type IconName } from './Icon'
import { RecentMenu } from './RecentMenu'
import { useEditor } from '../state/store'
import { bridge } from '../bridge'
import {
  captureScreen,
  copyImage,
  newBlank,
  openFiles,
  pasteImage,
  pinCurrent,
  saveImage
} from '../actions'
import type { ExportFormat } from '../editor/image'

function BarButton({
  icon,
  label,
  onClick,
  disabled,
  accent,
  text
}: {
  icon: IconName
  label: string
  onClick: () => void
  disabled?: boolean
  accent?: boolean
  /** Shown next to the icon — used for the file actions, which are hard to
      recognise from a glyph alone. */
  text?: string
}): JSX.Element {
  return (
    <button
      type="button"
      className={`bar-button${accent ? ' is-accent' : ''}${text ? ' has-text' : ''}`}
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} />
      {text && <span>{text}</span>}
    </button>
  )
}

export function TopBar({
  onShowHelp,
  onShowResize,
  onShowSettings
}: {
  onShowHelp: () => void
  onShowResize: () => void
  onShowSettings: () => void
}): JSX.Element {
  const hasImage = useEditor((s) => s.base !== null)
  const canUndo = useEditor((s) => s.past.length > 0)
  const canRedo = useEditor((s) => s.future.length > 0)
  const hasShapes = useEditor((s) => s.shapes.length > 0)
  const scale = useEditor((s) => s.view.scale)
  const exportFormat = useEditor((s) => s.exportFormat)
  const store = useEditor.getState

  return (
    <header className="top-bar">
      <div className="bar-group">
        <BarButton icon="plus" label="新建空白圖 (Ctrl+N)" onClick={() => newBlank()} />
        <BarButton
          icon="open"
          label="開啟圖片 (Ctrl+O)"
          text="開啟"
          onClick={() => void openFiles()}
        />
        <RecentMenu />
        <BarButton
          icon="save"
          label="儲存 (Ctrl+S)"
          text="儲存"
          disabled={!hasImage}
          onClick={() => void saveImage(false)}
        />
        <BarButton
          icon="saveAs"
          label="另存新檔 (Ctrl+Shift+S)"
          text="另存新檔"
          disabled={!hasImage}
          onClick={() => void saveImage(true)}
        />
        <select
          className="format-select"
          value={exportFormat}
          title="另存新檔的預設格式（會記住）"
          onChange={(e) => {
            const format = e.target.value as ExportFormat
            store().setExportFormat(format)
            void bridge.patchPrefs({ exportFormat: format })
          }}
        >
          <option value="png">PNG</option>
          <option value="jpg">JPG</option>
          <option value="webp">WebP</option>
        </select>
      </div>

      <div className="bar-group">
        <BarButton
          icon="copy"
          label="複製到剪貼簿 (Ctrl+C)"
          disabled={!hasImage}
          onClick={() => void copyImage()}
        />
        <BarButton icon="paste" label="貼上剪貼簿圖片 (Ctrl+V)" onClick={() => void pasteImage()} />
      </div>

      {bridge.isElectron && (
        <div className="bar-group">
          <BarButton
            icon="capture"
            label="螢幕截圖 (F1)"
            onClick={() => void captureScreen()}
            accent
          />
          <BarButton
            icon="pin"
            label="釘在螢幕上 (F4)"
            disabled={!hasImage}
            onClick={() => void pinCurrent()}
          />
        </div>
      )}

      <div className="bar-group">
        <BarButton
          icon="undo"
          label="復原 (Ctrl+Z)"
          disabled={!canUndo}
          onClick={() => store().undo()}
        />
        <BarButton
          icon="redo"
          label="重做 (Ctrl+Y)"
          disabled={!canRedo}
          onClick={() => store().redo()}
        />
      </div>

      <div className="bar-group">
        <BarButton
          icon="rotateLeft"
          label="逆時針旋轉 90°"
          disabled={!hasImage}
          onClick={() => store().rotate(false)}
        />
        <BarButton
          icon="rotateRight"
          label="順時針旋轉 90°"
          disabled={!hasImage}
          onClick={() => store().rotate(true)}
        />
        <BarButton
          icon="flipH"
          label="水平翻轉"
          disabled={!hasImage}
          onClick={() => store().flip(true)}
        />
        <BarButton
          icon="flipV"
          label="垂直翻轉"
          disabled={!hasImage}
          onClick={() => store().flip(false)}
        />
        <BarButton icon="resize" label="調整影像大小" disabled={!hasImage} onClick={onShowResize} />
        <BarButton
          icon="trash"
          label="清除所有標註"
          disabled={!hasShapes}
          onClick={() => store().clearShapes()}
        />
      </div>

      <div className="spacer" />

      <div className="bar-group">
        <BarButton
          icon="zoomOut"
          label="縮小 (Ctrl+-)"
          disabled={!hasImage}
          onClick={() => store().zoomBy(1 / 1.25)}
        />
        <button
          type="button"
          className="zoom-value"
          title="回到 100% (Ctrl+1)"
          disabled={!hasImage}
          onClick={() => store().zoomTo(1)}
        >
          {Math.round(scale * 100)}%
        </button>
        <BarButton
          icon="zoomIn"
          label="放大 (Ctrl++)"
          disabled={!hasImage}
          onClick={() => store().zoomBy(1.25)}
        />
        <BarButton
          icon="fit"
          label="符合視窗 (Ctrl+0)"
          disabled={!hasImage}
          onClick={() => store().fitView()}
        />
        <BarButton icon="settings" label="設定" onClick={onShowSettings} />
        <BarButton icon="help" label="快速鍵與說明" onClick={onShowHelp} />
      </div>
    </header>
  )
}
