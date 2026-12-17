import { useCallback, useEffect, useState, type JSX } from 'react'
import { TopBar } from './components/TopBar'
import { Toolbar } from './components/Toolbar'
import { OptionsBar } from './components/OptionsBar'
import { Canvas } from './components/Canvas'
import { StatusBar } from './components/StatusBar'
import { ResizeModal, SettingsModal, ShortcutsModal } from './components/Modals'
import { useEditor } from './state/store'
import { bridge } from './bridge'
import {
  captureScreen,
  copyImage,
  loadDroppedFile,
  loadImage,
  newBlank,
  openFiles,
  pasteImage,
  pinCurrent,
  saveImage
} from './actions'
import { nextId, type Shape, type ToolId } from './editor/types'
import { pickTool } from './editor/tools'
import { translateShape } from './editor/geometry'

const TOOL_KEYS: Record<string, ToolId> = {
  v: 'select',
  r: 'rect',
  o: 'ellipse',
  l: 'line',
  a: 'arrow',
  p: 'pen',
  h: 'marker',
  t: 'text',
  n: 'step',
  m: 'mosaic',
  b: 'blur',
  e: 'eraser',
  c: 'crop',
  i: 'eyedropper',
  u: 'arrowUp',
  d: 'arrowDown'
}

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable
}

function duplicateSelected(): void {
  const state = useEditor.getState()
  const shape = state.shapes.find((s) => s.id === state.selectedId)
  if (!shape) return
  const copy = { ...translateShape(shape, 14, 14), id: nextId() } as Shape
  state.addShape(copy)
}

export function App(): JSX.Element {
  const [showHelp, setShowHelp] = useState(false)
  const [showResize, setShowResize] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [dragging, setDragging] = useState(false)

  // Restore remembered drawing defaults.
  useEffect(() => {
    void (async () => {
      const prefs = await bridge.getPrefs()
      const state = useEditor.getState()
      state.setPrefs(prefs)
      state.setExportFormat(prefs.exportFormat ?? 'png')
      state.setStyle({
        color: prefs.color,
        fill: prefs.fillColor,
        width: prefs.strokeWidth,
        fontSize: prefs.fontSize,
        fontFamily: prefs.fontFamily,
        opacity: prefs.opacity,
        shadow: prefs.shadow,
        mosaicBlock: prefs.mosaicBlock,
        blurRadius: prefs.blurRadius,
        arrowSize: prefs.arrowSize
      })
    })()
  }, [])

  // Persist the drawing defaults, coalesced so slider drags do not spam disk.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const unsubscribe = useEditor.subscribe((state, prev) => {
      if (state.style === prev.style) return
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        const s = useEditor.getState().style
        void bridge.patchPrefs({
          color: s.color,
          fillColor: s.fill,
          strokeWidth: s.width,
          fontSize: s.fontSize,
          fontFamily: s.fontFamily,
          opacity: s.opacity,
          shadow: s.shadow,
          mosaicBlock: s.mosaicBlock,
          blurRadius: s.blurRadius,
          arrowSize: s.arrowSize
        })
      }, 600)
    })
    return () => {
      if (timer) clearTimeout(timer)
      unsubscribe()
    }
  }, [])

  // Keep the main process informed so it can warn before quitting.
  useEffect(
    () =>
      useEditor.subscribe((state, prev) => {
        if (state.dirty !== prev.dirty) bridge.setDirty(state.dirty)
      }),
    []
  )

  // Images pushed from the main process (capture, file association, tray).
  useEffect(
    () =>
      bridge.onLoadImage((image) => {
        void loadImage(image.dataUrl, image.name, image.path ?? null)
      }),
    []
  )

  const onKeyDown = useCallback((event: KeyboardEvent) => {
    if (isTypingTarget(event.target)) return
    const state = useEditor.getState()
    const ctrl = event.ctrlKey || event.metaKey
    const key = event.key.toLowerCase()

    if (ctrl) {
      switch (key) {
        case 'z':
          event.preventDefault()
          if (event.shiftKey) state.redo()
          else state.undo()
          return
        case 'y':
          event.preventDefault()
          state.redo()
          return
        case 's':
          event.preventDefault()
          void saveImage(event.shiftKey)
          return
        case 'o':
          event.preventDefault()
          void openFiles()
          return
        case 'n':
          event.preventDefault()
          newBlank()
          return
        case 'c':
          event.preventDefault()
          void copyImage()
          return
        case 'v':
          event.preventDefault()
          void pasteImage()
          return
        case 'd':
          event.preventDefault()
          duplicateSelected()
          return
        case 'a':
          // In-window capture shortcut, so screenshots still work when the
          // global hotkey is owned by another app.
          if (!event.shiftKey) return
          event.preventDefault()
          void captureScreen()
          return
        case '0':
          event.preventDefault()
          state.fitView()
          return
        case '1':
          event.preventDefault()
          state.zoomTo(1)
          return
        case '=':
        case '+':
          event.preventDefault()
          state.zoomBy(1.25)
          return
        case '-':
          event.preventDefault()
          state.zoomBy(1 / 1.25)
          return
        default:
          return
      }
    }

    if (event.key === 'F4') {
      event.preventDefault()
      void pinCurrent()
      return
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (state.selectedId) {
        event.preventDefault()
        state.removeShape(state.selectedId)
      }
      return
    }
    if (event.key === 'Enter' && state.tool === 'crop' && state.cropRect) {
      event.preventDefault()
      state.applyCrop(state.cropRect)
      return
    }
    if (event.key === 'Escape') {
      if (state.cropRect) state.setCropRect(null)
      else if (state.selectedId) state.select(null)
      else if (state.tool !== 'select') state.setTool('select')
      return
    }
    if (event.key === '[') {
      state.setStyle({ width: Math.max(1, state.style.width - 1) })
      return
    }
    if (event.key === ']') {
      state.setStyle({ width: Math.min(40, state.style.width + 1) })
      return
    }

    const tool = TOOL_KEYS[key]
    if (tool && state.base) pickTool(tool)
  }, [])

  useEffect(() => {
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onKeyDown])

  // Native paste keeps working even when focus sits on a button.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent): void => {
      if (isTypingTarget(event.target)) return
      const file = Array.from(event.clipboardData?.files ?? []).find((f) =>
        f.type.startsWith('image/')
      )
      if (!file) return
      event.preventDefault()
      void loadDroppedFile(file)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  return (
    <div
      className={`app${dragging ? ' is-dragging' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        if (!dragging) setDragging(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        const file = e.dataTransfer.files[0]
        if (file) void loadDroppedFile(file)
      }}
    >
      <TopBar
        onShowHelp={() => setShowHelp(true)}
        onShowResize={() => setShowResize(true)}
        onShowSettings={() => setShowSettings(true)}
      />
      <div className="workspace">
        <Toolbar />
        <div className="stage">
          <OptionsBar />
          <Canvas />
        </div>
      </div>
      <StatusBar />
      {showHelp && <ShortcutsModal onClose={() => setShowHelp(false)} />}
      {showResize && <ResizeModal onClose={() => setShowResize(false)} />}
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
      {dragging && <div className="drop-hint">放開以開啟圖片</div>}
    </div>
  )
}
