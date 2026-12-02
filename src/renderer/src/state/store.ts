import { create } from 'zustand'
import { DEFAULT_PREFERENCES, type Preferences } from '../../../shared/prefs'
import { EffectCache } from '../editor/effects'
import { mapShape } from '../editor/geometry'
import {
  cropCanvas,
  flipCanvas,
  rotateCanvas,
  scaleCanvas,
  type ExportFormat
} from '../editor/image'
import {
  DEFAULT_STYLE,
  type Rect,
  type Shape,
  type Style,
  type ToolId,
  type Viewport
} from '../editor/types'

const MAX_HISTORY = 60
/** How long repeated commits with the same key keep folding together. */
const COALESCE_MS = 800
const MIN_SCALE = 0.05
const MAX_SCALE = 32

export interface HistoryEntry {
  base: HTMLCanvasElement | null
  shapes: Shape[]
}

export type StatusTone = 'info' | 'success' | 'error'

export interface EditorState {
  /** Flattened raster layer; annotations live on top of it as vectors. */
  base: HTMLCanvasElement | null
  shapes: Shape[]
  fileName: string
  filePath: string | null
  dirty: boolean

  past: HistoryEntry[]
  future: HistoryEntry[]
  lastCommit: { key: string; at: number } | null

  tool: ToolId
  style: Style
  selectedId: string | null
  editingTextId: string | null
  cropRect: Rect | null

  view: Viewport
  viewportSize: { w: number; h: number }

  effects: EffectCache
  prefs: Preferences
  exportFormat: ExportFormat
  status: { text: string; tone: StatusTone; at: number } | null

  setStatus: (text: string, tone?: StatusTone) => void
  setPrefs: (prefs: Preferences) => void
  setTool: (tool: ToolId) => void
  setStyle: (patch: Partial<Style>) => void
  setExportFormat: (format: ExportFormat) => void

  setImage: (base: HTMLCanvasElement, name: string, path: string | null) => void
  markSaved: (name: string, path: string | null) => void

  commit: (changes: { base?: HTMLCanvasElement; shapes?: Shape[] }, coalesceKey?: string) => void
  addShape: (shape: Shape) => void
  updateShape: (id: string, patch: Partial<Shape>, coalesceKey?: string) => void
  replaceShape: (shape: Shape) => void
  removeShape: (id: string) => void
  clearShapes: () => void
  select: (id: string | null) => void
  setEditingText: (id: string | null) => void
  bringForward: (id: string) => void
  sendBackward: (id: string) => void

  undo: () => void
  redo: () => void

  setView: (view: Partial<Viewport>) => void
  setViewportSize: (w: number, h: number) => void
  fitView: () => void
  zoomTo: (scale: number, anchor?: { x: number; y: number }) => void
  zoomBy: (factor: number, anchor?: { x: number; y: number }) => void

  setCropRect: (rect: Rect | null) => void
  applyCrop: (rect: Rect) => void
  rotate: (clockwise: boolean) => void
  flip: (horizontal: boolean) => void
  resizeImage: (width: number, height: number) => void

  nextStepIndex: () => number
}

function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
}

export const useEditor = create<EditorState>()((set, get) => ({
  base: null,
  shapes: [],
  fileName: '未命名',
  filePath: null,
  dirty: false,

  past: [],
  future: [],
  lastCommit: null,

  tool: 'select',
  style: { ...DEFAULT_STYLE },
  selectedId: null,
  editingTextId: null,
  cropRect: null,

  view: { scale: 1, tx: 0, ty: 0 },
  viewportSize: { w: 0, h: 0 },

  effects: new EffectCache(),
  prefs: { ...DEFAULT_PREFERENCES },
  exportFormat: 'png',
  status: null,

  setStatus: (text, tone = 'info') => set({ status: { text, tone, at: Date.now() } }),

  setPrefs: (prefs) => set({ prefs }),

  setTool: (tool) =>
    set((state) => ({
      tool,
      // Leaving the select tool drops the selection so handles do not linger
      // over a shape you can no longer manipulate.
      selectedId: tool === 'select' ? state.selectedId : null,
      editingTextId: null,
      cropRect: tool === 'crop' ? state.cropRect : null
    })),

  setStyle: (patch) => set((state) => ({ style: { ...state.style, ...patch } })),

  setExportFormat: (exportFormat) => set({ exportFormat }),

  setImage: (base, name, path) => {
    get().effects.setBase(base)
    set({
      base,
      shapes: [],
      fileName: name,
      filePath: path,
      dirty: false,
      past: [],
      future: [],
      lastCommit: null,
      selectedId: null,
      editingTextId: null,
      cropRect: null
    })
    get().fitView()
  },

  markSaved: (name, path) => set({ fileName: name, filePath: path, dirty: false }),

  commit: (changes, coalesceKey) => {
    const state = get()
    const now = Date.now()
    // Rapid repeats of the same gesture (a slider drag, wheel steps) fold into
    // the history entry they started, so one gesture is one undo.
    const merge =
      !!coalesceKey &&
      state.lastCommit?.key === coalesceKey &&
      now - state.lastCommit.at < COALESCE_MS
    const entry: HistoryEntry = { base: state.base, shapes: state.shapes }
    const past = merge ? state.past : [...state.past, entry].slice(-MAX_HISTORY)
    if (changes.base) state.effects.setBase(changes.base)
    set({
      ...changes,
      past,
      future: [],
      dirty: true,
      lastCommit: coalesceKey ? { key: coalesceKey, at: now } : null
    })
  },

  addShape: (shape) => {
    get().commit({ shapes: [...get().shapes, shape] })
    set({ selectedId: shape.id })
  },

  updateShape: (id, patch, coalesceKey) => {
    const shapes = get().shapes.map((s) => (s.id === id ? ({ ...s, ...patch } as Shape) : s))
    get().commit({ shapes }, coalesceKey)
  },

  replaceShape: (shape) => {
    const shapes = get().shapes.map((s) => (s.id === shape.id ? shape : s))
    get().commit({ shapes })
  },

  removeShape: (id) => {
    get().commit({ shapes: get().shapes.filter((s) => s.id !== id) })
    set({ selectedId: null, editingTextId: null })
  },

  clearShapes: () => {
    if (get().shapes.length === 0) return
    get().commit({ shapes: [] })
    set({ selectedId: null, editingTextId: null })
  },

  select: (id) => set({ selectedId: id }),
  setEditingText: (id) => set({ editingTextId: id }),

  bringForward: (id) => {
    const shapes = [...get().shapes]
    const i = shapes.findIndex((s) => s.id === id)
    if (i < 0 || i === shapes.length - 1) return
    ;[shapes[i], shapes[i + 1]] = [shapes[i + 1], shapes[i]]
    get().commit({ shapes })
  },

  sendBackward: (id) => {
    const shapes = [...get().shapes]
    const i = shapes.findIndex((s) => s.id === id)
    if (i <= 0) return
    ;[shapes[i], shapes[i - 1]] = [shapes[i - 1], shapes[i]]
    get().commit({ shapes })
  },

  undo: () => {
    const state = get()
    if (state.past.length === 0) return
    const entry = state.past[state.past.length - 1]
    const future: HistoryEntry = { base: state.base, shapes: state.shapes }
    if (entry.base) state.effects.setBase(entry.base)
    set({
      base: entry.base,
      shapes: entry.shapes,
      past: state.past.slice(0, -1),
      future: [future, ...state.future].slice(0, MAX_HISTORY),
      lastCommit: null,
      selectedId: null,
      editingTextId: null,
      dirty: true
    })
  },

  redo: () => {
    const state = get()
    if (state.future.length === 0) return
    const entry = state.future[0]
    const past: HistoryEntry = { base: state.base, shapes: state.shapes }
    if (entry.base) state.effects.setBase(entry.base)
    set({
      base: entry.base,
      shapes: entry.shapes,
      past: [...state.past, past].slice(-MAX_HISTORY),
      future: state.future.slice(1),
      lastCommit: null,
      selectedId: null,
      editingTextId: null,
      dirty: true
    })
  },

  setView: (view) => set((state) => ({ view: { ...state.view, ...view } })),

  setViewportSize: (w, h) => set({ viewportSize: { w, h } }),

  fitView: () => {
    const { base, viewportSize } = get()
    if (!base || viewportSize.w === 0 || viewportSize.h === 0) return
    const padding = 48
    const scale = clampScale(
      Math.min((viewportSize.w - padding) / base.width, (viewportSize.h - padding) / base.height, 1)
    )
    set({
      view: {
        scale,
        tx: (viewportSize.w - base.width * scale) / 2,
        ty: (viewportSize.h - base.height * scale) / 2
      }
    })
  },

  zoomTo: (scale, anchor) => {
    const { view, viewportSize } = get()
    const next = clampScale(scale)
    const ax = anchor?.x ?? viewportSize.w / 2
    const ay = anchor?.y ?? viewportSize.h / 2
    // Keep the point under the cursor pinned while the scale changes.
    const imgX = (ax - view.tx) / view.scale
    const imgY = (ay - view.ty) / view.scale
    set({ view: { scale: next, tx: ax - imgX * next, ty: ay - imgY * next } })
  },

  zoomBy: (factor, anchor) => get().zoomTo(get().view.scale * factor, anchor),

  setCropRect: (cropRect) => set({ cropRect }),

  applyCrop: (rect) => {
    const { base, shapes } = get()
    if (!base) return
    const x = Math.max(0, Math.round(rect.x))
    const y = Math.max(0, Math.round(rect.y))
    const w = Math.min(base.width - x, Math.round(rect.w))
    const h = Math.min(base.height - y, Math.round(rect.h))
    if (w < 1 || h < 1) return
    const next = cropCanvas(base, x, y, w, h)
    const moved = shapes.map((s) => mapShape(s, (px, py) => [px - x, py - y], 1))
    get().commit({ base: next, shapes: moved })
    set({ cropRect: null, tool: 'select', selectedId: null })
    get().fitView()
  },

  rotate: (clockwise) => {
    const { base, shapes } = get()
    if (!base) return
    const w = base.width
    const h = base.height
    const next = rotateCanvas(base, clockwise)
    const point = clockwise
      ? (x: number, y: number): [number, number] => [h - y, x]
      : (x: number, y: number): [number, number] => [y, w - x]
    get().commit({ base: next, shapes: shapes.map((s) => mapShape(s, point, 1)) })
    get().fitView()
  },

  flip: (horizontal) => {
    const { base, shapes } = get()
    if (!base) return
    const w = base.width
    const h = base.height
    const next = flipCanvas(base, horizontal)
    const point = horizontal
      ? (x: number, y: number): [number, number] => [w - x, y]
      : (x: number, y: number): [number, number] => [x, h - y]
    get().commit({ base: next, shapes: shapes.map((s) => mapShape(s, point, 1)) })
  },

  resizeImage: (width, height) => {
    const { base, shapes } = get()
    if (!base) return
    const targetW = Math.max(1, Math.round(width))
    const targetH = Math.max(1, Math.round(height))
    if (targetW === base.width && targetH === base.height) return
    const sx = targetW / base.width
    const sy = targetH / base.height
    const next = scaleCanvas(base, targetW, targetH)
    const scaled = shapes.map((s) =>
      mapShape(s, (x, y) => [x * sx, y * sy], (Math.abs(sx) + Math.abs(sy)) / 2)
    )
    get().commit({ base: next, shapes: scaled })
    get().fitView()
  },

  nextStepIndex: () => {
    const used = get()
      .shapes.filter((s) => s.type === 'step')
      .map((s) => (s as { index: number }).index)
    const base = get().style.stepStart
    return used.length ? Math.max(base, Math.max(...used) + 1) : base
  }
}))

// Dev-only handle for poking at the document from the console / automation.
if (import.meta.env.DEV) {
  ;(window as unknown as { __editor: typeof useEditor }).__editor = useEditor
}
