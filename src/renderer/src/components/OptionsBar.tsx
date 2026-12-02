import { useCallback, type JSX, type ReactNode } from 'react'
import { Icon } from './Icon'
import { ColorPicker } from './ColorPicker'
import { useEditor } from '../state/store'
import { applyStyle, shapePatch } from '../editor/styleSync'
import type { Shape, ShapeType, Style, ToolId } from '../editor/types'

const WIDTH_PRESETS = [2, 4, 8, 14]
const FONT_PRESETS = [14, 18, 24, 32, 48, 64]

const FONT_FAMILIES = [
  { label: '微軟正黑體', value: 'Microsoft JhengHei, Segoe UI, sans-serif' },
  { label: '新細明體', value: 'PMingLiU, serif' },
  { label: '標楷體', value: 'DFKai-SB, serif' },
  { label: 'Segoe UI', value: 'Segoe UI, sans-serif' },
  { label: 'Consolas', value: 'Consolas, monospace' }
]

/** Which shape the options bar is editing: the selection wins over the tool. */
function targetType(tool: ToolId, selected: Shape | undefined): ShapeType | 'none' {
  if (selected) return selected.type
  switch (tool) {
    case 'rect':
    case 'ellipse':
    case 'text':
    case 'step':
    case 'pen':
    case 'marker':
    case 'eraser':
    case 'mosaic':
    case 'blur':
      return tool
    case 'line':
    case 'arrow':
      return 'line'
    case 'arrowUp':
    case 'arrowDown':
      return 'arrowMark'
    default:
      return 'none'
  }
}

function Field({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  return (
    <label className="option-field">
      <span className="option-label">{label}</span>
      {children}
    </label>
  )
}

function Toggle({
  label,
  active,
  onClick,
  title
}: {
  label: ReactNode
  active: boolean
  onClick: () => void
  title?: string
}): JSX.Element {
  return (
    <button
      type="button"
      className={`chip${active ? ' is-active' : ''}`}
      onClick={onClick}
      title={title}
      aria-pressed={active}
    >
      {label}
    </button>
  )
}

export function OptionsBar(): JSX.Element | null {
  const tool = useEditor((s) => s.tool)
  const style = useEditor((s) => s.style)
  const selectedId = useEditor((s) => s.selectedId)
  const selected = useEditor((s) => s.shapes.find((sh) => sh.id === s.selectedId))
  const hasImage = useEditor((s) => s.base !== null)

  const apply = useCallback((patch: Partial<Style>) => applyStyle(patch), [])

  /** Live style update while dragging a slider; history entry only on release. */
  const preview = useCallback((patch: Partial<Style>) => {
    useEditor.getState().setStyle(patch)
  }, [])

  const commitPreview = useCallback((keys: (keyof Style)[]) => {
    const state = useEditor.getState()
    const shape = state.shapes.find((s) => s.id === state.selectedId)
    if (!shape) return
    const patch: Partial<Style> = {}
    for (const key of keys) (patch as Record<string, unknown>)[key] = state.style[key]
    const mapped = shapePatch(shape, patch)
    if (mapped) state.updateShape(shape.id, mapped, 'slider')
  }, [])

  if (!hasImage) return null

  const type = targetType(tool, selected)
  const showStroke = type !== 'none' && type !== 'text' && type !== 'arrowMark'
  const showDirection = type === 'arrowMark'
  const showFill = type === 'rect' || type === 'ellipse'
  const showDash = type === 'rect' || type === 'ellipse' || type === 'line'
  const showArrow = type === 'line'
  const showRadius = type === 'rect'
  const showText = type === 'text'
  const showMosaic = type === 'mosaic'
  const showBlur = type === 'blur'
  const showEffectMode = showMosaic || showBlur
  const showColor = type !== 'none' && type !== 'eraser' && type !== 'mosaic' && type !== 'blur'
  const showOpacity = type !== 'none' && type !== 'eraser' && type !== 'mosaic' && type !== 'blur'
  const showShadow = showOpacity && type !== 'marker'

  if (tool === 'crop') {
    return (
      <div className="options-bar">
        <span className="option-hint">拖曳選出要保留的範圍，雙擊或按 Enter 套用，Esc 取消</span>
        <div className="spacer" />
        <button
          type="button"
          className="chip"
          onClick={() => {
            const state = useEditor.getState()
            if (state.cropRect) state.applyCrop(state.cropRect)
          }}
        >
          套用裁切
        </button>
        <button
          type="button"
          className="chip"
          onClick={() => {
            const state = useEditor.getState()
            state.setCropRect(null)
            state.setTool('select')
          }}
        >
          取消
        </button>
      </div>
    )
  }

  if (type === 'none') {
    return (
      <div className="options-bar">
        <span className="option-hint">
          {tool === 'eyedropper'
            ? '點一下畫面取色'
            : '選一個標註可以調整樣式；拖曳空白處可平移畫面'}
        </span>
      </div>
    )
  }

  return (
    <div className="options-bar">
      {showColor && (
        <div className="option-field">
          <span className="option-label">顏色</span>
          <ColorPicker
            label="顏色"
            value={style.color}
            onChange={(color) => apply({ color })}
            opacity={showOpacity ? style.opacity : undefined}
            onOpacityChange={showOpacity ? (v) => apply({ opacity: v }) : undefined}
          />
        </div>
      )}

      {showFill && (
        <Field label="填色">
          <ColorPicker
            label="填色"
            value={style.fill}
            allowNone
            onChange={(fill) => apply({ fill })}
            opacity={style.fillOpacity}
            onOpacityChange={(v) => apply({ fillOpacity: v })}
            opacityLabel="填色濃度"
          />
        </Field>
      )}

      {showStroke && (
        <Field label={type === 'step' ? '大小' : '線寬'}>
          <div className="row">
            {WIDTH_PRESETS.map((w) => (
              <button
                key={w}
                type="button"
                className={`width-dot${style.width === w ? ' is-active' : ''}`}
                title={`${w}px`}
                onClick={() => apply({ width: w })}
              >
                <span style={{ width: Math.min(w + 2, 16), height: Math.min(w + 2, 16) }} />
              </button>
            ))}
            <input
              type="range"
              min={1}
              max={40}
              value={style.width}
              onChange={(e) => preview({ width: Number(e.target.value) })}
              onPointerUp={() => commitPreview(['width'])}
              onKeyUp={() => commitPreview(['width'])}
            />
            <span className="value">{style.width}</span>
          </div>
        </Field>
      )}

      {showRadius && (
        <Field label="圓角">
          <div className="row">
            <input
              type="range"
              min={0}
              max={60}
              value={style.radius}
              onChange={(e) => preview({ radius: Number(e.target.value) })}
              onPointerUp={() => commitPreview(['radius'])}
              onKeyUp={() => commitPreview(['radius'])}
            />
            <span className="value">{style.radius}</span>
          </div>
        </Field>
      )}

      {showDirection && (
        <Field label="方向">
          <div className="row">
            {(
              [
                ['up', '↑'],
                ['down', '↓'],
                ['left', '←'],
                ['right', '→']
              ] as const
            ).map(([dir, glyph]) => (
              <Toggle
                key={dir}
                label={glyph}
                active={style.arrowDirection === dir}
                onClick={() => apply({ arrowDirection: dir })}
              />
            ))}
          </div>
        </Field>
      )}

      {showDirection && (
        <Field label="大小">
          <div className="row">
            <input
              type="range"
              min={10}
              max={300}
              value={Math.round(style.arrowSize)}
              onChange={(e) => preview({ arrowSize: Number(e.target.value) })}
              onPointerUp={() => commitPreview(['arrowSize'])}
              onKeyUp={() => commitPreview(['arrowSize'])}
            />
            <span className="value">{Math.round(style.arrowSize)}</span>
          </div>
        </Field>
      )}

      {showDash && (
        <Toggle
          label="虛線"
          active={style.dashed}
          onClick={() => apply({ dashed: !style.dashed })}
        />
      )}

      {showArrow && (
        <>
          <Toggle
            label="起點箭頭"
            active={style.arrowStart}
            onClick={() => apply({ arrowStart: !style.arrowStart })}
          />
          <Toggle
            label="終點箭頭"
            active={style.arrowEnd}
            onClick={() => apply({ arrowEnd: !style.arrowEnd })}
          />
          <Toggle
            label={style.arrowStyle === 'solid' ? '實心箭頭' : '線條箭頭'}
            active={style.arrowStyle === 'solid'}
            title="切換箭頭造型"
            onClick={() => apply({ arrowStyle: style.arrowStyle === 'solid' ? 'line' : 'solid' })}
          />
        </>
      )}

      {showText && (
        <>
          <Field label="字級">
            <div className="row">
              <select
                value={FONT_PRESETS.includes(style.fontSize) ? style.fontSize : ''}
                onChange={(e) => apply({ fontSize: Number(e.target.value) })}
              >
                {!FONT_PRESETS.includes(style.fontSize) && (
                  <option value="">{style.fontSize}</option>
                )}
                {FONT_PRESETS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <input
                type="range"
                min={8}
                max={160}
                value={style.fontSize}
                onChange={(e) => preview({ fontSize: Number(e.target.value) })}
                onPointerUp={() => commitPreview(['fontSize'])}
                onKeyUp={() => commitPreview(['fontSize'])}
              />
            </div>
          </Field>
          <Field label="字型">
            <select
              value={style.fontFamily}
              onChange={(e) => apply({ fontFamily: e.target.value })}
            >
              {FONT_FAMILIES.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </Field>
          <Toggle
            label="B"
            title="粗體"
            active={style.bold}
            onClick={() => apply({ bold: !style.bold })}
          />
          <Toggle
            label={<em>I</em>}
            title="斜體"
            active={style.italic}
            onClick={() => apply({ italic: !style.italic })}
          />
          <Field label="底色">
            <ColorPicker
              label="文字底色"
              value={style.textBg}
              allowNone
              onChange={(textBg) => apply({ textBg })}
            />
          </Field>
        </>
      )}

      {showEffectMode && (
        <Field label="方式">
          <div className="row">
            <Toggle
              label="框選"
              active={style.effectMode === 'rect'}
              onClick={() => useEditor.getState().setStyle({ effectMode: 'rect' })}
            />
            <Toggle
              label="塗抹"
              active={style.effectMode === 'brush'}
              onClick={() => useEditor.getState().setStyle({ effectMode: 'brush' })}
            />
          </div>
        </Field>
      )}

      {showMosaic && (
        <Field label="顆粒">
          <div className="row">
            <input
              type="range"
              min={2}
              max={60}
              value={style.mosaicBlock}
              onChange={(e) => preview({ mosaicBlock: Number(e.target.value) })}
              onPointerUp={() => commitPreview(['mosaicBlock'])}
              onKeyUp={() => commitPreview(['mosaicBlock'])}
            />
            <span className="value">{style.mosaicBlock}</span>
          </div>
        </Field>
      )}

      {showBlur && (
        <Field label="強度">
          <div className="row">
            <input
              type="range"
              min={1}
              max={40}
              value={style.blurRadius}
              onChange={(e) => preview({ blurRadius: Number(e.target.value) })}
              onPointerUp={() => commitPreview(['blurRadius'])}
              onKeyUp={() => commitPreview(['blurRadius'])}
            />
            <span className="value">{style.blurRadius}</span>
          </div>
        </Field>
      )}

      {showShadow && (
        <Toggle
          label="陰影"
          active={style.shadow}
          onClick={() => apply({ shadow: !style.shadow })}
        />
      )}

      <div className="spacer" />

      {selectedId && (
        <div className="row">
          <button
            type="button"
            className="icon-button"
            title="上移一層"
            onClick={() => useEditor.getState().bringForward(selectedId)}
          >
            <Icon name="front" />
          </button>
          <button
            type="button"
            className="icon-button"
            title="下移一層"
            onClick={() => useEditor.getState().sendBackward(selectedId)}
          >
            <Icon name="back" />
          </button>
          <button
            type="button"
            className="icon-button danger"
            title="刪除 (Delete)"
            onClick={() => useEditor.getState().removeShape(selectedId)}
          >
            <Icon name="trash" />
          </button>
        </div>
      )}
    </div>
  )
}
