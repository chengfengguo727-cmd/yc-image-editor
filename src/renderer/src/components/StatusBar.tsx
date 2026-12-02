import { useEffect, useState, type JSX } from 'react'
import { useEditor, type StatusTone } from '../state/store'
import { bridge } from '../bridge'

const STATUS_TTL_MS = 4000

const SHAPE_LABELS: Record<string, string> = {
  rect: '矩形',
  ellipse: '橢圓',
  line: '線條',
  pen: '畫筆',
  marker: '螢光筆',
  eraser: '橡皮擦',
  text: '文字',
  step: '序號',
  mosaic: '馬賽克',
  blur: '模糊',
  arrowMark: '箭頭標記'
}

/**
 * Rendered with the message timestamp as its key, so every new status gets a
 * fresh instance (and therefore a fresh timer) instead of the parent having to
 * mirror the store into state.
 */
function StatusMessage({ text, tone }: { text: string; tone: StatusTone }): JSX.Element | null {
  const [expired, setExpired] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setExpired(true), STATUS_TTL_MS)
    return () => clearTimeout(timer)
  }, [])

  if (expired) return null
  return <span className={`status-message is-${tone}`}>{text}</span>
}

export function StatusBar(): JSX.Element {
  const fileName = useEditor((s) => s.fileName)
  const filePath = useEditor((s) => s.filePath)
  const dirty = useEditor((s) => s.dirty)
  const base = useEditor((s) => s.base)
  const scale = useEditor((s) => s.view.scale)
  const shapeCount = useEditor((s) => s.shapes.length)
  const selected = useEditor((s) => s.shapes.find((sh) => sh.id === s.selectedId))
  const status = useEditor((s) => s.status)

  return (
    <footer className="status-bar">
      <span className="status-name" title={filePath ?? fileName}>
        {dirty ? '● ' : ''}
        {fileName}
      </span>
      {base && (
        <span>
          {base.width} × {base.height}
        </span>
      )}
      <span>{Math.round(scale * 100)}%</span>
      <span>標註 {shapeCount}</span>
      {selected && <span>已選取：{SHAPE_LABELS[selected.type] ?? selected.type}</span>}
      <div className="spacer" />
      {status && <StatusMessage key={status.at} text={status.text} tone={status.tone} />}
      <span className="status-version">v{bridge.version}</span>
    </footer>
  )
}
