import { useEffect, useRef, useState, type JSX } from 'react'
import { useEditor } from '../state/store'
import { bridge } from '../bridge'

/**
 * TradingView-style colour popover: a greyscale row, a row of base hues, and a
 * tint/shade matrix underneath. Hovering a base hue highlights its column so
 * the shades that belong to it are easy to pick out.
 */

const GREYS = [
  '#ffffff',
  '#e9e9e9',
  '#d1d1d1',
  '#b3b3b3',
  '#949494',
  '#757575',
  '#5c5c5c',
  '#3d3d3d',
  '#1f1f1f',
  '#000000'
]

/** Hue plus saturation for each column of the matrix. */
const HUES: [number, number][] = [
  [4, 82],
  [22, 88],
  [45, 92],
  [96, 62],
  [145, 62],
  [174, 70],
  [205, 78],
  [232, 68],
  [270, 58],
  [330, 70]
]

/** Lightness steps: two tints, the base hue, then three shades. */
const LIGHTNESS = [88, 76, 58, 44, 32, 22]
const BASE_ROW = 2

function hsl(h: number, s: number, l: number): string {
  return `hsl(${h} ${s}% ${l}%)`
}

/** Normalises `hsl(...)` and `#rgb` to `#rrggbb` so equality checks work. */
function toHex(color: string): string {
  if (color.startsWith('#')) {
    if (color.length === 4) {
      return `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}`.toLowerCase()
    }
    return color.toLowerCase()
  }
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  const hex = (v: number): string => v.toString(16).padStart(2, '0')
  return `#${hex(r)}${hex(g)}${hex(b)}`
}

const MATRIX = HUES.map(([h, s]) => LIGHTNESS.map((l) => toHex(hsl(h, s, l))))

export interface ColorPickerProps {
  label: string
  /** Current colour, or 'none'. */
  value: string
  onChange: (color: string) => void
  /** Show a "no colour" swatch (used by fill and text background). */
  allowNone?: boolean
  /** Opacity row shown inside the popover; omitted when not applicable. */
  opacity?: number
  onOpacityChange?: (value: number) => void
  opacityLabel?: string
}

export function ColorPicker({
  label,
  value,
  onChange,
  allowNone,
  opacity,
  onOpacityChange,
  opacityLabel = '不透明度'
}: ColorPickerProps): JSX.Element {
  const [open, setOpen] = useState(false)
  const [hoverColumn, setHoverColumn] = useState<number | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const recentColors = useEditor((s) => s.prefs.recentColors)
  const current = value === 'none' ? 'none' : toHex(value)

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent): void => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const remember = (color: string): void => {
    const state = useEditor.getState()
    const known = GREYS.includes(color) || MATRIX.some((column) => column.includes(color))
    if (known) return
    const list = [color, ...state.prefs.recentColors.filter((c) => c !== color)].slice(0, 10)
    state.setPrefs({ ...state.prefs, recentColors: list })
    void bridge.patchPrefs({ recentColors: list })
  }

  const pick = (color: string, close = true): void => {
    onChange(color)
    if (color !== 'none') remember(color)
    if (close) setOpen(false)
  }

  const swatch = (color: string, key: string, extraClass = ''): JSX.Element => (
    <button
      key={key}
      type="button"
      className={`cp-swatch${current === color ? ' is-active' : ''}${extraClass}`}
      style={{ background: color }}
      title={color}
      onClick={() => pick(color)}
    />
  )

  return (
    <div className="color-picker" ref={wrapRef}>
      <button
        type="button"
        className="cp-trigger"
        title={`${label}：${current === 'none' ? '無' : current}`}
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span
          className={`cp-preview${current === 'none' ? ' is-none' : ''}`}
          style={current === 'none' ? undefined : { background: current }}
        />
        <svg viewBox="0 0 10 10" width="8" height="8" aria-hidden="true">
          <path d="M1 3.5L5 7l4-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>

      {open && (
        <div className="cp-panel" role="dialog" aria-label={label}>
          <div className="cp-row">
            {allowNone && (
              <button
                type="button"
                className={`cp-swatch cp-none${current === 'none' ? ' is-active' : ''}`}
                title="不填色"
                onClick={() => pick('none')}
              />
            )}
            {GREYS.map((c, i) => swatch(c, `grey-${i}`))}
          </div>

          <div className="cp-grid" onMouseLeave={() => setHoverColumn(null)}>
            {MATRIX.map((column, ci) => (
              <div
                key={`col-${ci}`}
                className={`cp-column${hoverColumn === ci ? ' is-hovered' : ''}`}
                onMouseEnter={() => setHoverColumn(ci)}
              >
                {column.map((c, ri) =>
                  swatch(c, `c${ci}-${ri}`, ri === BASE_ROW ? ' is-base' : '')
                )}
              </div>
            ))}
          </div>

          {recentColors.length > 0 && (
            <>
              <div className="cp-divider" />
              <div className="cp-row">
                {recentColors.slice(0, 10).map((c, i) => swatch(c, `recent-${i}`))}
              </div>
            </>
          )}

          <div className="cp-divider" />
          <label className="cp-custom">
            <input
              type="color"
              value={current === 'none' ? '#ffffff' : current}
              onChange={(e) => pick(e.target.value, false)}
              onBlur={(e) => remember(e.target.value)}
            />
            <span>自訂顏色…</span>
          </label>

          {opacity !== undefined && onOpacityChange && (
            <>
              <div className="cp-divider" />
              <div className="cp-opacity">
                <span>{opacityLabel}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(opacity * 100)}
                  onChange={(e) => onOpacityChange(Number(e.target.value) / 100)}
                />
                <span className="cp-opacity-value">{Math.round(opacity * 100)}%</span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
