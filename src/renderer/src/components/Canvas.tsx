import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useEditor } from '../state/store'
import { renderAnnotations } from '../editor/render'
import {
  HANDLES,
  HANDLE_CURSORS,
  arrowBoxFromTip,
  arrowMarkSize,
  fitShapeToBounds,
  fontString,
  handlePoint,
  hitShape,
  isResizable,
  layoutText,
  normalizeRect,
  resizeBounds,
  shapeBounds,
  translateShape,
  type Handle
} from '../editor/geometry'
import { createCanvas, pickColor } from '../editor/image'
import { applyStyle } from '../editor/styleSync'
import {
  nextId,
  type LineShape,
  type Rect,
  type Shape,
  type Style,
  type TextShape,
  type ToolId
} from '../editor/types'

const HANDLE_HIT = 8
const CHECKER = 12

type Drag =
  | { kind: 'none' }
  | { kind: 'pan'; sx: number; sy: number; tx: number; ty: number }
  | { kind: 'create'; startX: number; startY: number }
  | { kind: 'move'; id: string; startX: number; startY: number; original: Shape }
  | { kind: 'resize'; id: string; handle: Handle; original: Shape; bounds: Rect }
  | { kind: 'line-end'; id: string; end: 1 | 2; original: LineShape }
  | { kind: 'crop-new'; startX: number; startY: number }
  | { kind: 'crop-move'; startX: number; startY: number; original: Rect }
  | { kind: 'crop-resize'; handle: Handle; original: Rect }

interface TextEditing {
  id: string | null
  x: number
  y: number
  value: string
}

function snapAngle(x1: number, y1: number, x2: number, y2: number): [number, number] {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy)
  const step = Math.PI / 12
  const angle = Math.round(Math.atan2(dy, dx) / step) * step
  return [x1 + Math.cos(angle) * len, y1 + Math.sin(angle) * len]
}

function createDraft(
  tool: ToolId,
  style: Style,
  x: number,
  y: number,
  stepIndex: number
): Shape | null {
  const common = { id: nextId(), opacity: style.opacity, shadow: style.shadow }
  switch (tool) {
    case 'rect':
      return {
        ...common,
        type: 'rect',
        x,
        y,
        w: 0,
        h: 0,
        color: style.color,
        fill: style.fill,
        fillOpacity: style.fillOpacity,
        width: style.width,
        dashed: style.dashed,
        radius: style.radius
      }
    case 'ellipse':
      return {
        ...common,
        type: 'ellipse',
        x,
        y,
        w: 0,
        h: 0,
        color: style.color,
        fill: style.fill,
        fillOpacity: style.fillOpacity,
        width: style.width,
        dashed: style.dashed
      }
    case 'line':
    case 'arrow':
      return {
        ...common,
        type: 'line',
        x1: x,
        y1: y,
        x2: x,
        y2: y,
        color: style.color,
        width: style.width,
        dashed: tool === 'line' ? style.dashed : false,
        arrowStart: style.arrowStart,
        arrowEnd: tool === 'arrow' ? true : style.arrowEnd,
        arrowStyle: style.arrowStyle
      }
    case 'arrowUp':
    case 'arrowDown':
      return {
        ...common,
        type: 'arrowMark',
        x,
        y,
        w: 0,
        h: 0,
        direction: tool === 'arrowUp' ? 'up' : 'down',
        color: style.color,
        stroke: 'none',
        strokeWidth: Math.max(1, style.width / 2)
      }
    case 'pen':
      return { ...common, type: 'pen', points: [x, y], color: style.color, width: style.width }
    case 'marker':
      return {
        ...common,
        type: 'marker',
        points: [x, y],
        color: style.color,
        width: Math.max(style.width * 4, 14)
      }
    case 'eraser':
      return {
        ...common,
        type: 'eraser',
        points: [x, y],
        color: '#000',
        width: Math.max(style.width * 3, 12),
        opacity: 1,
        shadow: false
      }
    case 'step':
      return {
        ...common,
        type: 'step',
        x,
        y,
        index: stepIndex,
        color: style.color,
        textColor: '#ffffff',
        radius: Math.max(12, style.width * 3.2)
      }
    case 'mosaic':
    case 'blur':
      return {
        ...common,
        type: tool,
        mode: style.effectMode,
        x,
        y,
        w: 0,
        h: 0,
        points: style.effectMode === 'brush' ? [x, y] : undefined,
        width: Math.max(style.width * 4, 18),
        block: style.mosaicBlock,
        blur: style.blurRadius,
        opacity: 1,
        shadow: false
      }
    default:
      return null
  }
}

export function Canvas(): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const annRef = useRef<HTMLCanvasElement | null>(null)
  const annShapesRef = useRef<Shape[] | null>(null)
  const annHiddenRef = useRef<string | null>(null)
  const annDraftRef = useRef(false)
  const draftRef = useRef<Shape | null>(null)
  const dragRef = useRef<Drag>({ kind: 'none' })
  const spaceRef = useRef(false)
  const frameRef = useRef(0)
  // Mirrors `editing` so pointer handlers can read it without a stale closure:
  // the textarea blurs and the canvas receives pointerdown in the same tick.
  const editingRef = useRef<TextEditing | null>(null)
  const textDragRef = useRef<{ px: number; py: number; x: number; y: number } | null>(null)

  const [editing, setEditing] = useState<TextEditing | null>(null)
  const [cursor, setCursor] = useState('default')

  const view = useEditor((s) => s.view)
  const base = useEditor((s) => s.base)
  const tool = useEditor((s) => s.tool)
  const style = useEditor((s) => s.style)

  const toImage = useCallback((event: { clientX: number; clientY: number }) => {
    const canvas = canvasRef.current
    const { view: v } = useEditor.getState()
    if (!canvas) return { x: 0, y: 0, sx: 0, sy: 0 }
    const rect = canvas.getBoundingClientRect()
    const sx = event.clientX - rect.left
    const sy = event.clientY - rect.top
    return { x: (sx - v.tx) / v.scale, y: (sy - v.ty) / v.scale, sx, sy }
  }, [])

  const draw = useCallback(() => {
    frameRef.current = 0
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const state = useEditor.getState()
    const dpr = window.devicePixelRatio || 1

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const cssW = canvas.width / dpr
    const cssH = canvas.height / dpr
    ctx.clearRect(0, 0, cssW, cssH)

    const img = state.base
    if (!img) return

    const { scale, tx, ty } = state.view
    const dw = img.width * scale
    const dh = img.height * scale

    // Checkerboard so transparent regions read as transparent, not as the app background.
    ctx.save()
    ctx.beginPath()
    ctx.rect(tx, ty, dw, dh)
    ctx.clip()
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(tx, ty, dw, dh)
    ctx.fillStyle = '#e6e6e6'
    for (let y = 0; y < dh; y += CHECKER) {
      for (let x = ((y / CHECKER) % 2) * CHECKER; x < dw; x += CHECKER * 2) {
        ctx.fillRect(tx + x, ty + y, CHECKER, CHECKER)
      }
    }
    ctx.restore()

    state.effects.setBase(img)

    // The annotation layer is cached and only repainted when something it
    // depends on changed. Shapes are immutable, so array identity is enough.
    let ann = annRef.current
    let recreated = false
    if (!ann || ann.width !== img.width || ann.height !== img.height) {
      ann = createCanvas(img.width, img.height)
      annRef.current = ann
      recreated = true
    }
    const draft = draftRef.current
    const hidden = state.editingTextId
    const needsRepaint =
      recreated ||
      draft !== null ||
      annDraftRef.current !== (draft !== null) ||
      annShapesRef.current !== state.shapes ||
      annHiddenRef.current !== hidden
    if (needsRepaint) {
      const list = draft ? [...state.shapes, draft] : state.shapes
      renderAnnotations(ann, hidden ? list.filter((s) => s.id !== hidden) : list, state.effects)
      annShapesRef.current = state.shapes
      annHiddenRef.current = hidden
      annDraftRef.current = draft !== null
    }

    ctx.imageSmoothingEnabled = scale < 1.5
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, tx, ty, dw, dh)
    ctx.drawImage(ann, tx, ty, dw, dh)
    ctx.imageSmoothingEnabled = true

    // Image border
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'
    ctx.lineWidth = 1
    ctx.strokeRect(tx - 0.5, ty - 0.5, dw + 1, dh + 1)

    if (state.tool === 'crop') {
      drawCropOverlay(ctx, state.cropRect, { scale, tx, ty }, cssW, cssH, img.width, img.height)
    } else {
      const selected = state.shapes.find((s) => s.id === state.selectedId)
      if (selected && state.selectedId !== state.editingTextId) {
        drawSelection(ctx, selected, { scale, tx, ty })
      }
    }
  }, [])

  const scheduleDraw = useCallback(() => {
    if (frameRef.current) return
    frameRef.current = requestAnimationFrame(draw)
  }, [draw])

  // Canvas sizing + redraw subscription
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return

    const resize = (): void => {
      const dpr = window.devicePixelRatio || 1
      const rect = wrap.getBoundingClientRect()
      canvas.width = Math.max(1, Math.round(rect.width * dpr))
      canvas.height = Math.max(1, Math.round(rect.height * dpr))
      canvas.style.width = `${rect.width}px`
      canvas.style.height = `${rect.height}px`
      const state = useEditor.getState()
      const first = state.viewportSize.w === 0
      state.setViewportSize(rect.width, rect.height)
      if (first) state.fitView()
      scheduleDraw()
    }

    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(wrap)
    const unsubscribe = useEditor.subscribe(scheduleDraw)
    window.addEventListener('resize', resize)
    return () => {
      observer.disconnect()
      unsubscribe()
      window.removeEventListener('resize', resize)
      if (frameRef.current) cancelAnimationFrame(frameRef.current)
    }
  }, [scheduleDraw])

  // Picking a tool from the keyboard should change the cursor straight away,
  // without waiting for the next mouse move.
  useEffect(() => {
    setCursor(cursorForTool(tool, spaceRef.current))
  }, [tool])

  // Space bar temporarily switches to panning, like every other image editor.
  useEffect(() => {
    const down = (e: KeyboardEvent): void => {
      if (e.code === 'Space' && !isTypingTarget(e.target)) {
        spaceRef.current = true
        setCursor('grab')
      }
    }
    const up = (e: KeyboardEvent): void => {
      if (e.code === 'Space') {
        spaceRef.current = false
        setCursor('default')
      }
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  const updateEditing = useCallback((entry: TextEditing | null) => {
    editingRef.current = entry
    setEditing(entry)
  }, [])

  const cancelEditing = useCallback(() => {
    if (!editingRef.current) return
    updateEditing(null)
    useEditor.getState().setEditingText(null)
  }, [updateEditing])

  /** Write the in-progress text back into the document. Safe to call twice. */
  const commitText = useCallback(
    (value: string) => {
      const entry = editingRef.current
      if (!entry) return
      updateEditing(null)
      const state = useEditor.getState()
      const trimmed = value.replace(/\s+$/, '')
      state.setEditingText(null)
      if (entry.id) {
        const shape = state.shapes.find((s) => s.id === entry.id) as TextShape | undefined
        if (!shape) return
        if (!trimmed) state.removeShape(entry.id)
        else if (trimmed !== shape.text) state.updateShape(entry.id, { text: trimmed })
        return
      }
      if (!trimmed) return
      const { style: st } = state
      state.addShape({
        id: nextId(),
        type: 'text',
        x: entry.x,
        y: entry.y,
        text: trimmed,
        color: st.color,
        fontSize: st.fontSize,
        fontFamily: st.fontFamily,
        bold: st.bold,
        italic: st.italic,
        bg: st.textBg,
        opacity: st.opacity,
        shadow: st.shadow
      })
    },
    [updateEditing]
  )

  const startTextEdit = useCallback(
    (shape: TextShape | null, x: number, y: number) => {
      const state = useEditor.getState()
      // Focus on the next macrotask, not with autoFocus: the pointerdown that
      // opened this box has a pending default action that moves focus to the
      // page, which would blur (and therefore discard) a box focused now.
      setTimeout(() => textRef.current?.focus(), 0)
      if (shape) {
        state.setEditingText(shape.id)
        state.select(shape.id)
        state.setStyle({
          color: shape.color,
          fontSize: shape.fontSize,
          fontFamily: shape.fontFamily,
          bold: shape.bold,
          italic: shape.italic,
          textBg: shape.bg
        })
        updateEditing({ id: shape.id, x: shape.x, y: shape.y, value: shape.text })
      } else {
        state.setEditingText(null)
        updateEditing({ id: null, x, y, value: '' })
      }
    },
    [updateEditing]
  )

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const state = useEditor.getState()
      if (!state.base) return
      const canvas = canvasRef.current!
      const { x, y, sx, sy } = toImage(event)

      if (editingRef.current) commitText(editingRef.current.value)

      try {
        canvas.setPointerCapture(event.pointerId)
      } catch {
        // The pointer can already be gone (synthetic events, fast taps) — the
        // drag still works, it just stops tracking outside the canvas.
      }

      // Pan: middle button, space, or the dedicated modifier.
      if (event.button === 1 || spaceRef.current) {
        dragRef.current = { kind: 'pan', sx, sy, tx: state.view.tx, ty: state.view.ty }
        setCursor('grabbing')
        return
      }
      if (event.button !== 0) return

      if (state.tool === 'eyedropper') {
        const fromAnnotation = annRef.current ? pickColor(annRef.current, x, y) : null
        const alpha = annRef.current ? sampleAlpha(annRef.current, x, y) : 0
        const color = (alpha > 8 ? fromAnnotation : null) ?? pickColor(state.base, x, y)
        if (color) {
          state.setStyle({ color })
          state.setStatus(`已取色 ${color}`, 'success')
        }
        state.setTool('select')
        return
      }

      if (state.tool === 'crop') {
        const rect = state.cropRect
        if (rect) {
          const handle = hitHandle(rect, sx, sy, state.view)
          if (handle) {
            dragRef.current = { kind: 'crop-resize', handle, original: rect }
            return
          }
          if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) {
            dragRef.current = { kind: 'crop-move', startX: x, startY: y, original: rect }
            return
          }
        }
        state.setCropRect({ x, y, w: 0, h: 0 })
        dragRef.current = { kind: 'crop-new', startX: x, startY: y }
        return
      }

      if (state.tool === 'text') {
        const hit = topmostShape(state.shapes, x, y, HANDLE_HIT / state.view.scale)
        if (hit?.type === 'text') startTextEdit(hit, x, y)
        else startTextEdit(null, x, y)
        return
      }

      if (state.tool === 'select') {
        const selected = state.shapes.find((s) => s.id === state.selectedId)
        if (selected) {
          if (selected.type === 'line') {
            const end = hitLineEnd(selected, sx, sy, state.view)
            if (end) {
              dragRef.current = { kind: 'line-end', id: selected.id, end, original: selected }
              return
            }
          } else if (isResizable(selected)) {
            const bounds = shapeBounds(selected)
            const handle = hitHandle(bounds, sx, sy, state.view)
            if (handle) {
              dragRef.current = {
                kind: 'resize',
                id: selected.id,
                handle,
                original: selected,
                bounds
              }
              return
            }
          }
        }
        const hit = topmostShape(state.shapes, x, y, HANDLE_HIT / state.view.scale)
        if (hit) {
          state.select(hit.id)
          dragRef.current = { kind: 'move', id: hit.id, startX: x, startY: y, original: hit }
          setCursor('move')
        } else {
          state.select(null)
          dragRef.current = { kind: 'pan', sx, sy, tx: state.view.tx, ty: state.view.ty }
          setCursor('grabbing')
        }
        return
      }

      const draft = createDraft(state.tool, state.style, x, y, state.nextStepIndex())
      if (!draft) return
      draftRef.current = draft
      dragRef.current = { kind: 'create', startX: x, startY: y }
      scheduleDraw()
    },
    [commitText, scheduleDraw, startTextEdit, toImage]
  )

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const state = useEditor.getState()
      const drag = dragRef.current
      const { x, y, sx, sy } = toImage(event)

      if (drag.kind === 'none') {
        updateHoverCursor(state, x, y, sx, sy, setCursor, spaceRef.current)
        return
      }

      switch (drag.kind) {
        case 'pan':
          state.setView({ tx: drag.tx + (sx - drag.sx), ty: drag.ty + (sy - drag.sy) })
          return
        case 'crop-new': {
          const rect = normalizeRect(drag.startX, drag.startY, x, y)
          state.setCropRect(clampToImage(rect, state.base))
          return
        }
        case 'crop-move': {
          const dx = x - drag.startX
          const dy = y - drag.startY
          state.setCropRect(
            clampToImage(
              { ...drag.original, x: drag.original.x + dx, y: drag.original.y + dy },
              state.base
            )
          )
          return
        }
        case 'crop-resize': {
          const next = normalizeRectObject(resizeBounds(drag.original, drag.handle, x, y))
          state.setCropRect(clampToImage(next, state.base))
          return
        }
        case 'move': {
          const dx = x - drag.startX
          const dy = y - drag.startY
          draftRef.current = translateShape(drag.original, dx, dy)
          scheduleDraw()
          return
        }
        case 'resize': {
          const next = normalizeRectObject(resizeBounds(drag.bounds, drag.handle, x, y))
          draftRef.current = fitShapeToBounds(drag.original, drag.bounds, next)
          scheduleDraw()
          return
        }
        case 'line-end': {
          const line = { ...drag.original }
          let px = x
          let py = y
          if (event.shiftKey) {
            const anchorX = drag.end === 1 ? line.x2 : line.x1
            const anchorY = drag.end === 1 ? line.y2 : line.y1
            ;[px, py] = snapAngle(anchorX, anchorY, x, y)
          }
          if (drag.end === 1) {
            line.x1 = px
            line.y1 = py
          } else {
            line.x2 = px
            line.y2 = py
          }
          draftRef.current = line
          scheduleDraw()
          return
        }
        case 'create': {
          const draft = draftRef.current
          if (!draft) return
          draftRef.current = updateDraft(draft, drag.startX, drag.startY, x, y, event.shiftKey)
          scheduleDraw()
          return
        }
      }
    },
    [scheduleDraw, toImage]
  )

  const onPointerUp = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const state = useEditor.getState()
      const drag = dragRef.current
      dragRef.current = { kind: 'none' }
      try {
        canvasRef.current?.releasePointerCapture(event.pointerId)
      } catch {
        /* pointer already released */
      }
      setCursor(cursorForTool(state.tool, spaceRef.current))

      if (drag.kind === 'pan' || drag.kind === 'none') return

      if (drag.kind.startsWith('crop')) {
        const rect = state.cropRect
        if (rect && (rect.w < 2 || rect.h < 2)) state.setCropRect(null)
        return
      }

      const draft = draftRef.current
      draftRef.current = null
      if (!draft) return

      if (drag.kind === 'create') {
        const finished = finalizeDraft(draft, state.style.arrowSize)
        if (!finished) {
          scheduleDraw()
          return
        }
        // Dragging out an arrow also teaches the tool that size for next time.
        if (finished.type === 'arrowMark') {
          const size = Math.round(arrowMarkSize(finished))
          if (size !== Math.round(state.style.arrowSize)) state.setStyle({ arrowSize: size })
        }
        state.addShape(finished)
        return
      }
      if (draft.type === 'arrowMark' && drag.kind === 'resize') {
        const size = Math.round(arrowMarkSize(draft))
        if (size !== Math.round(state.style.arrowSize)) state.setStyle({ arrowSize: size })
      }
      state.replaceShape(draft)
    },
    [scheduleDraw]
  )

  const onDoubleClick = useCallback(
    (event: React.MouseEvent<HTMLCanvasElement>) => {
      const state = useEditor.getState()
      if (!state.base) return
      const { x, y } = toImage(event)
      if (state.tool === 'crop') {
        if (state.cropRect) state.applyCrop(state.cropRect)
        return
      }
      const hit = topmostShape(state.shapes, x, y, HANDLE_HIT / state.view.scale)
      if (hit?.type === 'text') startTextEdit(hit, x, y)
    },
    [startTextEdit, toImage]
  )

  /**
   * Dragging the handle above the box moves the text. preventDefault keeps the
   * textarea focused — losing focus here would commit and close the box.
   */
  const onTextHandleDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const entry = editingRef.current
    if (!entry) return
    event.preventDefault()
    event.stopPropagation()
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Same as on the canvas: the drag still works, it just stops tracking
      // once the pointer leaves the handle.
    }
    textDragRef.current = { px: event.clientX, py: event.clientY, x: entry.x, y: entry.y }
  }, [])

  const onTextHandleMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = textDragRef.current
      const entry = editingRef.current
      if (!drag || !entry) return
      const { scale } = useEditor.getState().view
      updateEditing({
        ...entry,
        x: drag.x + (event.clientX - drag.px) / scale,
        y: drag.y + (event.clientY - drag.py) / scale
      })
    },
    [updateEditing]
  )

  const onTextHandleUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (!textDragRef.current) return
    textDragRef.current = null
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      /* pointer already released */
    }
    textRef.current?.focus()
  }, [])

  const onWheel = useCallback(
    (event: React.WheelEvent<HTMLCanvasElement>) => {
      const state = useEditor.getState()
      if (!state.base) return
      const { sx, sy } = toImage(event)
      const up = event.deltaY < 0
      if (event.shiftKey && !event.ctrlKey && !event.altKey) {
        state.setView({ tx: state.view.tx - event.deltaY })
        return
      }
      // The arrow markers are placed at a remembered size, so sizing them with
      // a plain wheel is the whole interaction — no modifier needed there.
      // Otherwise the preference decides. Ctrl always zooms, Alt always sizes,
      // so both behaviours stay reachable without opening settings.
      const arrowTool = state.tool === 'arrowUp' || state.tool === 'arrowDown'
      const wantsSize =
        event.altKey || (!event.ctrlKey && (arrowTool || state.prefs.wheelAction === 'size'))
      if (wantsSize) {
        adjustSizeByWheel(up)
        return
      }
      state.zoomBy(up ? 1.12 : 1 / 1.12, { x: sx, y: sy })
    },
    [toImage]
  )

  // Keep the inline text box glued to the shape while zooming or panning.
  const overlay = editing ? textOverlayStyle(editing, style, view) : null

  return (
    <div className="canvas-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className="canvas"
        style={{ cursor }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
        onWheel={onWheel}
        onContextMenu={(e) => e.preventDefault()}
      />
      {!base && (
        <div className="canvas-empty">
          <h2>把圖片拖進來</h2>
          <p>或按 Ctrl+O 開啟檔案、Ctrl+V 貼上剪貼簿、Ctrl+Shift+A 擷取螢幕</p>
        </div>
      )}
      {editing && overlay && (
        <div className="text-editor" style={overlay.box}>
          <div
            className="text-drag-handle"
            title="拖曳搬移文字位置"
            onPointerDown={onTextHandleDown}
            onPointerMove={onTextHandleMove}
            onPointerUp={onTextHandleUp}
            onPointerCancel={onTextHandleUp}
          >
            <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
              <path
                d="M8 1.5v13M1.5 8h13M8 1.5L6 3.7M8 1.5l2 2.2M8 14.5l-2-2.2M8 14.5l2-2.2M1.5 8l2.2-2M1.5 8l2.2 2M14.5 8l-2.2-2M14.5 8l-2.2 2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <textarea
            className="text-input"
            ref={textRef}
            style={overlay.field}
            value={editing.value}
            onChange={(e) => updateEditing({ ...editing, value: e.target.value })}
            onBlur={(e) => commitText(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Escape') cancelEditing()
              else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey))
                commitText(e.currentTarget.value)
            }}
          />
        </div>
      )}
    </div>
  )
}

/**
 * Wheel-to-resize: nudges whatever "size" means for the current tool or
 * selection — font size for text, stroke width for everything else.
 */
function adjustSizeByWheel(up: boolean): void {
  const state = useEditor.getState()
  const selected = state.shapes.find((s) => s.id === state.selectedId)
  const tool = state.tool
  const target = selected?.type ?? (tool === 'arrowUp' || tool === 'arrowDown' ? 'arrowMark' : tool)
  if (target === 'text') {
    const next = Math.min(200, Math.max(8, Math.round(state.style.fontSize + (up ? 2 : -2))))
    if (next !== state.style.fontSize) applyStyle({ fontSize: next }, 'wheel-size')
    return
  }
  if (target === 'arrowMark') {
    const step = Math.max(2, Math.round(state.style.arrowSize * 0.12))
    const next = Math.min(600, Math.max(8, state.style.arrowSize + (up ? step : -step)))
    if (next !== state.style.arrowSize) applyStyle({ arrowSize: next }, 'wheel-size')
    return
  }
  if (target === 'mosaic') {
    const next = Math.min(60, Math.max(2, state.style.mosaicBlock + (up ? 1 : -1)))
    if (next !== state.style.mosaicBlock) applyStyle({ mosaicBlock: next }, 'wheel-size')
    return
  }
  if (target === 'blur') {
    const next = Math.min(40, Math.max(1, state.style.blurRadius + (up ? 1 : -1)))
    if (next !== state.style.blurRadius) applyStyle({ blurRadius: next }, 'wheel-size')
    return
  }
  const next = Math.min(40, Math.max(1, state.style.width + (up ? 1 : -1)))
  if (next !== state.style.width) applyStyle({ width: next }, 'wheel-size')
}

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable
}

function sampleAlpha(canvas: HTMLCanvasElement, x: number, y: number): number {
  const px = Math.floor(x)
  const py = Math.floor(y)
  if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) return 0
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  return ctx.getImageData(px, py, 1, 1).data[3]
}

function topmostShape(shapes: Shape[], x: number, y: number, tol: number): Shape | null {
  for (let i = shapes.length - 1; i >= 0; i -= 1) {
    if (hitShape(shapes[i], x, y, tol)) return shapes[i]
  }
  return null
}

function hitHandle(
  bounds: Rect,
  sx: number,
  sy: number,
  view: { scale: number; tx: number; ty: number }
): Handle | null {
  for (const handle of HANDLES) {
    const [hx, hy] = handlePoint(bounds, handle)
    const px = hx * view.scale + view.tx
    const py = hy * view.scale + view.ty
    if (Math.abs(px - sx) <= HANDLE_HIT && Math.abs(py - sy) <= HANDLE_HIT) return handle
  }
  return null
}

function hitLineEnd(
  line: LineShape,
  sx: number,
  sy: number,
  view: { scale: number; tx: number; ty: number }
): 1 | 2 | null {
  const p1x = line.x1 * view.scale + view.tx
  const p1y = line.y1 * view.scale + view.ty
  const p2x = line.x2 * view.scale + view.tx
  const p2y = line.y2 * view.scale + view.ty
  if (Math.hypot(p1x - sx, p1y - sy) <= HANDLE_HIT) return 1
  if (Math.hypot(p2x - sx, p2y - sy) <= HANDLE_HIT) return 2
  return null
}

function normalizeRectObject(rect: Rect): Rect {
  return normalizeRect(rect.x, rect.y, rect.x + rect.w, rect.y + rect.h)
}

function clampToImage(rect: Rect, base: HTMLCanvasElement | null): Rect {
  if (!base) return rect
  const x = Math.max(0, Math.min(rect.x, base.width))
  const y = Math.max(0, Math.min(rect.y, base.height))
  return {
    x,
    y,
    w: Math.max(0, Math.min(rect.w, base.width - x)),
    h: Math.max(0, Math.min(rect.h, base.height - y))
  }
}

function updateDraft(
  draft: Shape,
  startX: number,
  startY: number,
  x: number,
  y: number,
  shift: boolean
): Shape {
  switch (draft.type) {
    case 'arrowMark':
    case 'rect':
    case 'ellipse':
    case 'mosaic':
    case 'blur': {
      if ((draft.type === 'mosaic' || draft.type === 'blur') && draft.mode === 'brush') {
        const points = [...(draft.points ?? []), x, y]
        return { ...draft, points }
      }
      let ex = x
      let ey = y
      if (shift) {
        const size = Math.max(Math.abs(x - startX), Math.abs(y - startY))
        ex = startX + Math.sign(x - startX || 1) * size
        ey = startY + Math.sign(y - startY || 1) * size
      }
      const r = normalizeRect(startX, startY, ex, ey)
      return { ...draft, x: r.x, y: r.y, w: r.w, h: r.h }
    }
    case 'line': {
      if (shift) {
        const [px, py] = snapAngle(startX, startY, x, y)
        return { ...draft, x2: px, y2: py }
      }
      return { ...draft, x2: x, y2: y }
    }
    case 'pen':
    case 'marker':
    case 'eraser': {
      const points = draft.points
      const lastX = points[points.length - 2]
      const lastY = points[points.length - 1]
      // Drop sub-pixel samples so long strokes stay light.
      if (Math.hypot(x - lastX, y - lastY) < 1.2) return draft
      return { ...draft, points: [...points, x, y] }
    }
    default:
      return draft
  }
}

/** Reject degenerate shapes produced by an accidental click. */
function finalizeDraft(draft: Shape, arrowSize: number): Shape | null {
  switch (draft.type) {
    case 'arrowMark': {
      if (draft.w >= 3 && draft.h >= 3) return draft
      // A plain click drops an arrow at the remembered size, tip on the spot
      // you clicked, so pointing at something takes exactly one click.
      return { ...draft, ...arrowBoxFromTip(draft.x, draft.y, arrowSize, draft.direction) }
    }
    case 'rect':
    case 'ellipse':
      return draft.w >= 3 && draft.h >= 3 ? draft : null
    case 'mosaic':
    case 'blur':
      if (draft.mode === 'brush') return (draft.points?.length ?? 0) >= 2 ? draft : null
      return draft.w >= 3 && draft.h >= 3 ? draft : null
    case 'line':
      return Math.hypot(draft.x2 - draft.x1, draft.y2 - draft.y1) >= 3 ? draft : null
    case 'pen':
    case 'marker':
    case 'eraser':
      return draft.points.length >= 2 ? draft : null
    default:
      return draft
  }
}

function cursorForTool(tool: ToolId, spaceHeld: boolean): string {
  if (spaceHeld) return 'grab'
  switch (tool) {
    case 'select':
      return 'default'
    case 'text':
      return 'text'
    case 'eyedropper':
      return 'crosshair'
    case 'arrowUp':
    case 'arrowDown':
      return 'copy'
    default:
      return 'crosshair'
  }
}

function updateHoverCursor(
  state: ReturnType<typeof useEditor.getState>,
  x: number,
  y: number,
  sx: number,
  sy: number,
  setCursor: (value: string) => void,
  spaceHeld: boolean
): void {
  if (spaceHeld) {
    setCursor('grab')
    return
  }
  if (state.tool === 'crop' && state.cropRect) {
    const handle = hitHandle(state.cropRect, sx, sy, state.view)
    setCursor(handle ? HANDLE_CURSORS[handle] : 'crosshair')
    return
  }
  if (state.tool !== 'select') {
    setCursor(cursorForTool(state.tool, false))
    return
  }
  const selected = state.shapes.find((s) => s.id === state.selectedId)
  if (selected) {
    if (selected.type === 'line') {
      if (hitLineEnd(selected, sx, sy, state.view)) {
        setCursor('pointer')
        return
      }
    } else if (isResizable(selected)) {
      const handle = hitHandle(shapeBounds(selected), sx, sy, state.view)
      if (handle) {
        setCursor(HANDLE_CURSORS[handle])
        return
      }
    }
  }
  const hover = topmostShape(state.shapes, x, y, HANDLE_HIT / state.view.scale)
  setCursor(hover ? 'move' : 'default')
}

function drawSelection(
  ctx: CanvasRenderingContext2D,
  shape: Shape,
  view: { scale: number; tx: number; ty: number }
): void {
  const toScreen = (x: number, y: number): [number, number] => [
    x * view.scale + view.tx,
    y * view.scale + view.ty
  ]
  ctx.save()
  ctx.setLineDash([4, 3])
  ctx.strokeStyle = '#3b82f6'
  ctx.lineWidth = 1

  if (shape.type === 'line') {
    const [x1, y1] = toScreen(shape.x1, shape.y1)
    const [x2, y2] = toScreen(shape.x2, shape.y2)
    ctx.setLineDash([])
    drawHandle(ctx, x1, y1)
    drawHandle(ctx, x2, y2)
    ctx.restore()
    return
  }

  const bounds = shapeBounds(shape)
  const [bx, by] = toScreen(bounds.x, bounds.y)
  const w = bounds.w * view.scale
  const h = bounds.h * view.scale
  ctx.strokeRect(bx, by, w, h)
  ctx.setLineDash([])
  if (isResizable(shape)) {
    for (const handle of HANDLES) {
      const [hx, hy] = handlePoint(bounds, handle)
      const [px, py] = toScreen(hx, hy)
      drawHandle(ctx, px, py)
    }
  }
  ctx.restore()
}

function drawHandle(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#3b82f6'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.rect(x - 4, y - 4, 8, 8)
  ctx.fill()
  ctx.stroke()
}

function drawCropOverlay(
  ctx: CanvasRenderingContext2D,
  rect: Rect | null,
  view: { scale: number; tx: number; ty: number },
  cssW: number,
  cssH: number,
  imgW: number,
  imgH: number
): void {
  const area = rect ?? { x: 0, y: 0, w: imgW, h: imgH }
  const x = area.x * view.scale + view.tx
  const y = area.y * view.scale + view.ty
  const w = area.w * view.scale
  const h = area.h * view.scale

  ctx.save()
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  ctx.beginPath()
  ctx.rect(0, 0, cssW, cssH)
  ctx.rect(x, y, w, h)
  ctx.fill('evenodd')

  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 1
  ctx.strokeRect(x + 0.5, y + 0.5, w, h)

  // Rule-of-thirds guides
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.beginPath()
  for (let i = 1; i < 3; i += 1) {
    ctx.moveTo(x + (w * i) / 3, y)
    ctx.lineTo(x + (w * i) / 3, y + h)
    ctx.moveTo(x, y + (h * i) / 3)
    ctx.lineTo(x + w, y + (h * i) / 3)
  }
  ctx.stroke()

  if (rect) {
    for (const handle of HANDLES) {
      const [hx, hy] = handlePoint(rect, handle)
      drawHandle(ctx, hx * view.scale + view.tx, hy * view.scale + view.ty)
    }
    const label = `${Math.round(rect.w)} × ${Math.round(rect.h)}`
    ctx.font = '12px Segoe UI, sans-serif'
    const width = ctx.measureText(label).width + 12
    const ly = y > 26 ? y - 24 : y + 6
    ctx.fillStyle = 'rgba(0,0,0,0.7)'
    ctx.fillRect(x, ly, width, 20)
    ctx.fillStyle = '#fff'
    ctx.fillText(label, x + 6, ly + 14)
  }
  ctx.restore()
}

function textOverlayStyle(
  editing: TextEditing,
  style: Style,
  view: { scale: number; tx: number; ty: number }
): { box: React.CSSProperties; field: React.CSSProperties } {
  const shape: TextShape = {
    id: 'preview',
    type: 'text',
    x: editing.x,
    y: editing.y,
    text: editing.value,
    color: style.color,
    fontSize: style.fontSize,
    fontFamily: style.fontFamily,
    bold: style.bold,
    italic: style.italic,
    bg: style.textBg,
    opacity: style.opacity,
    shadow: style.shadow
  }
  const layout = layoutText(shape)
  return {
    box: {
      left: editing.x * view.scale + view.tx,
      top: editing.y * view.scale + view.ty
    },
    field: {
      width: Math.max(layout.width, style.fontSize * 3) * view.scale,
      height: layout.height * view.scale,
      font: fontString({ ...shape, fontSize: shape.fontSize * view.scale }),
      lineHeight: `${Math.round(shape.fontSize * 1.32 * view.scale)}px`,
      color: style.color,
      padding: `${layout.padding * view.scale}px`,
      background: style.textBg === 'none' ? 'transparent' : style.textBg,
      caretColor: style.color
    }
  }
}
