import type { ArrowDirection, ArrowMarkShape, Rect, Shape, TextShape } from './types'

export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
export const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

export const HANDLE_CURSORS: Record<Handle, string> = {
  nw: 'nwse-resize',
  n: 'ns-resize',
  ne: 'nesw-resize',
  e: 'ew-resize',
  se: 'nwse-resize',
  s: 'ns-resize',
  sw: 'nesw-resize',
  w: 'ew-resize'
}

export function normalizeRect(x1: number, y1: number, x2: number, y2: number): Rect {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1)
  }
}

export function pointsBounds(points: number[], pad = 0): Rect {
  if (points.length < 2) return { x: 0, y: 0, w: 0, h: 0 }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = 0; i < points.length; i += 2) {
    minX = Math.min(minX, points[i])
    maxX = Math.max(maxX, points[i])
    minY = Math.min(minY, points[i + 1])
    maxY = Math.max(maxY, points[i + 1])
  }
  return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 }
}

// One detached canvas is enough to measure text; creating one per call during
// a drag would thrash the GC.
let measureCtx: CanvasRenderingContext2D | null = null

function getMeasureContext(): CanvasRenderingContext2D {
  if (!measureCtx) {
    const canvas = document.createElement('canvas')
    canvas.width = 8
    canvas.height = 8
    measureCtx = canvas.getContext('2d')!
  }
  return measureCtx
}

export function fontString(shape: {
  bold: boolean
  italic: boolean
  fontSize: number
  fontFamily: string
}): string {
  const weight = shape.bold ? '700' : '400'
  const style = shape.italic ? 'italic' : 'normal'
  return `${style} ${weight} ${shape.fontSize}px ${shape.fontFamily}`
}

export interface TextLayout {
  lines: string[]
  lineHeight: number
  width: number
  height: number
  padding: number
}

export const TEXT_LINE_RATIO = 1.32

export function layoutText(shape: TextShape): TextLayout {
  const ctx = getMeasureContext()
  ctx.font = fontString(shape)
  const lines = (shape.text.length ? shape.text : ' ').split('\n')
  const lineHeight = Math.round(shape.fontSize * TEXT_LINE_RATIO)
  let width = 0
  for (const line of lines) width = Math.max(width, ctx.measureText(line || ' ').width)
  const padding = shape.bg === 'none' ? 0 : Math.round(shape.fontSize * 0.28)
  return {
    lines,
    lineHeight,
    width: width + padding * 2,
    height: lineHeight * lines.length + padding * 2,
    padding
  }
}

/** Axis-aligned bounds in image space, including stroke thickness. */
export function shapeBounds(shape: Shape): Rect {
  switch (shape.type) {
    case 'rect':
    case 'ellipse': {
      const pad = shape.width / 2
      return { x: shape.x - pad, y: shape.y - pad, w: shape.w + pad * 2, h: shape.h + pad * 2 }
    }
    case 'line': {
      const pad = Math.max(shape.width, 6)
      const r = normalizeRect(shape.x1, shape.y1, shape.x2, shape.y2)
      return { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 }
    }
    case 'pen':
    case 'marker':
    case 'eraser':
      return pointsBounds(shape.points, shape.width / 2)
    case 'text': {
      const layout = layoutText(shape)
      return { x: shape.x, y: shape.y, w: layout.width, h: layout.height }
    }
    case 'step':
      return {
        x: shape.x - shape.radius,
        y: shape.y - shape.radius,
        w: shape.radius * 2,
        h: shape.radius * 2
      }
    case 'mosaic':
    case 'blur':
      if (shape.mode === 'brush' && shape.points?.length) {
        return pointsBounds(shape.points, shape.width / 2)
      }
      return { x: shape.x, y: shape.y, w: shape.w, h: shape.h }
    case 'arrowMark': {
      const pad = shape.stroke === 'none' ? 0 : shape.strokeWidth / 2
      return { x: shape.x - pad, y: shape.y - pad, w: shape.w + pad * 2, h: shape.h + pad * 2 }
    }
    default:
      return { x: 0, y: 0, w: 0, h: 0 }
  }
}

export function distanceToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const lenSq = dx * dx + dy * dy
  let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq
  t = Math.max(0, Math.min(1, t))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

function nearPolyline(points: number[], px: number, py: number, tol: number): boolean {
  if (points.length === 2) return Math.hypot(px - points[0], py - points[1]) <= tol
  for (let i = 0; i + 3 < points.length; i += 2) {
    if (distanceToSegment(px, py, points[i], points[i + 1], points[i + 2], points[i + 3]) <= tol) {
      return true
    }
  }
  return false
}

function insideRect(r: Rect, px: number, py: number, tol = 0): boolean {
  return px >= r.x - tol && px <= r.x + r.w + tol && py >= r.y - tol && py <= r.y + r.h + tol
}

function nearRectBorder(r: Rect, px: number, py: number, tol: number): boolean {
  if (!insideRect(r, px, py, tol)) return false
  const inner = { x: r.x + tol, y: r.y + tol, w: r.w - tol * 2, h: r.h - tol * 2 }
  if (inner.w <= 0 || inner.h <= 0) return true
  return !insideRect(inner, px, py, 0)
}

/** Point-in-shape test used by the select tool (callers walk shapes topmost-first). */
export function hitShape(shape: Shape, px: number, py: number, tol: number): boolean {
  switch (shape.type) {
    case 'rect': {
      const r = { x: shape.x, y: shape.y, w: shape.w, h: shape.h }
      const band = Math.max(shape.width / 2 + tol, tol)
      return shape.fill !== 'none' ? insideRect(r, px, py, band) : nearRectBorder(r, px, py, band)
    }
    case 'ellipse': {
      const cx = shape.x + shape.w / 2
      const cy = shape.y + shape.h / 2
      const rx = Math.max(shape.w / 2, 0.001)
      const ry = Math.max(shape.h / 2, 0.001)
      const band = shape.width / 2 + tol
      const norm = ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2
      const outer = (1 + band / Math.min(rx, ry)) ** 2
      if (shape.fill !== 'none') return norm <= outer
      const inner = Math.max(0, 1 - band / Math.min(rx, ry)) ** 2
      return norm <= outer && norm >= inner
    }
    case 'line':
      return (
        distanceToSegment(px, py, shape.x1, shape.y1, shape.x2, shape.y2) <=
        Math.max(shape.width / 2, 3) + tol
      )
    case 'pen':
    case 'marker':
    case 'eraser':
      return nearPolyline(shape.points, px, py, shape.width / 2 + tol)
    case 'text':
      return insideRect(shapeBounds(shape), px, py, tol)
    case 'step':
      return Math.hypot(px - shape.x, py - shape.y) <= shape.radius + tol
    case 'mosaic':
    case 'blur':
      if (shape.mode === 'brush' && shape.points?.length) {
        return nearPolyline(shape.points, px, py, shape.width / 2 + tol)
      }
      return insideRect({ x: shape.x, y: shape.y, w: shape.w, h: shape.h }, px, py, tol)
    case 'arrowMark':
      return pointInPolygon(arrowMarkPoints(shape), px, py, tol)
    default:
      return false
  }
}

/**
 * The seven corners of a solid arrow inside its bounding box, starting at the
 * tip and going clockwise. Shared by hit testing and rendering so the two can
 * never disagree.
 */
export function arrowMarkPoints(shape: {
  x: number
  y: number
  w: number
  h: number
  direction: 'up' | 'down' | 'left' | 'right'
}): number[] {
  const { x, y, w, h } = shape
  // Work in "points up" space on a unit box, then map onto the real box.
  const headEnd = 0.46
  const shaftLeft = 0.31
  const shaftRight = 0.69
  const unit: [number, number][] = [
    [0.5, 0],
    [1, headEnd],
    [shaftRight, headEnd],
    [shaftRight, 1],
    [shaftLeft, 1],
    [shaftLeft, headEnd],
    [0, headEnd]
  ]
  const out: number[] = []
  for (const [ux, uy] of unit) {
    let fx = ux
    let fy = uy
    if (shape.direction === 'down') fy = 1 - uy
    if (shape.direction === 'left') {
      fx = uy
      fy = ux
    }
    if (shape.direction === 'right') {
      fx = 1 - uy
      fy = ux
    }
    out.push(x + fx * w, y + fy * h)
  }
  return out
}

/** Proportion of an arrow marker's length that its head is wide. */
export const ARROW_MARK_ASPECT = 0.63

/** The arrow's length along the direction it points. */
export function arrowMarkSize(shape: ArrowMarkShape): number {
  return shape.direction === 'left' || shape.direction === 'right' ? shape.w : shape.h
}

export function arrowMarkTip(shape: ArrowMarkShape): [number, number] {
  return arrowTipAndTail(shape)[0]
}

/**
 * Build an arrow's box from the point it should aim at. Resizing and turning
 * keep the tip pinned, so the arrow never drifts off what it is pointing to.
 */
export function arrowBoxFromTip(
  tipX: number,
  tipY: number,
  size: number,
  direction: ArrowDirection
): Rect {
  const len = Math.max(6, size)
  const thick = Math.max(4, len * ARROW_MARK_ASPECT)
  switch (direction) {
    case 'up':
      return { x: tipX - thick / 2, y: tipY, w: thick, h: len }
    case 'down':
      return { x: tipX - thick / 2, y: tipY - len, w: thick, h: len }
    case 'left':
      return { x: tipX, y: tipY - thick / 2, w: len, h: thick }
    case 'right':
      return { x: tipX - len, y: tipY - thick / 2, w: len, h: thick }
  }
}

/** Where the arrow points from and to, in image coordinates. */
function arrowTipAndTail(shape: ArrowMarkShape): [[number, number], [number, number]] {
  const cx = shape.x + shape.w / 2
  const cy = shape.y + shape.h / 2
  switch (shape.direction) {
    case 'up':
      return [
        [cx, shape.y],
        [cx, shape.y + shape.h]
      ]
    case 'down':
      return [
        [cx, shape.y + shape.h],
        [cx, shape.y]
      ]
    case 'left':
      return [
        [shape.x, cy],
        [shape.x + shape.w, cy]
      ]
    case 'right':
      return [
        [shape.x + shape.w, cy],
        [shape.x, cy]
      ]
  }
}

function pointInPolygon(points: number[], px: number, py: number, tol: number): boolean {
  let inside = false
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const xi = points[i]
    const yi = points[i + 1]
    const xj = points[j]
    const yj = points[j + 1]
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside
  }
  if (inside || tol <= 0) return inside
  // Near-miss tolerance: treat a point just outside an edge as a hit.
  for (let i = 0; i + 1 < points.length; i += 2) {
    const j = (i + 2) % points.length
    if (distanceToSegment(px, py, points[i], points[i + 1], points[j], points[j + 1]) <= tol) {
      return true
    }
  }
  return false
}

export function handlePoint(bounds: Rect, handle: Handle): [number, number] {
  const { x, y, w, h } = bounds
  switch (handle) {
    case 'nw':
      return [x, y]
    case 'n':
      return [x + w / 2, y]
    case 'ne':
      return [x + w, y]
    case 'e':
      return [x + w, y + h / 2]
    case 'se':
      return [x + w, y + h]
    case 's':
      return [x + w / 2, y + h]
    case 'sw':
      return [x, y + h]
    case 'w':
      return [x, y + h / 2]
  }
}

/** Resize a bounding box by dragging one handle. */
export function resizeBounds(bounds: Rect, handle: Handle, px: number, py: number): Rect {
  let { x, y, w, h } = bounds
  const right = x + w
  const bottom = y + h
  if (handle.includes('w')) {
    x = px
    w = right - px
  }
  if (handle.includes('e')) {
    w = px - x
  }
  if (handle.includes('n')) {
    y = py
    h = bottom - py
  }
  if (handle.includes('s')) {
    h = py - y
  }
  return { x, y, w, h }
}

/** Shapes that expose 8 resize handles (lines get endpoint handles instead). */
export function isResizable(shape: Shape): boolean {
  return shape.type !== 'line' && shape.type !== 'step' && shape.type !== 'text'
}

export function translateShape<T extends Shape>(shape: T, dx: number, dy: number): T {
  switch (shape.type) {
    case 'line':
      return {
        ...shape,
        x1: shape.x1 + dx,
        y1: shape.y1 + dy,
        x2: shape.x2 + dx,
        y2: shape.y2 + dy
      }
    case 'pen':
    case 'marker':
    case 'eraser':
      return { ...shape, points: shape.points.map((v, i) => (i % 2 === 0 ? v + dx : v + dy)) }
    case 'mosaic':
    case 'blur':
      return {
        ...shape,
        x: shape.x + dx,
        y: shape.y + dy,
        points: shape.points?.map((v, i) => (i % 2 === 0 ? v + dx : v + dy))
      }
    default:
      return {
        ...shape,
        x: (shape as unknown as Rect).x + dx,
        y: (shape as unknown as Rect).y + dy
      }
  }
}

/**
 * Re-fit a shape from one bounding box to another — the resize handles and
 * whole-image scaling both go through this.
 */
export function fitShapeToBounds<T extends Shape>(shape: T, from: Rect, to: Rect): T {
  const sx = from.w === 0 ? 1 : to.w / from.w
  const sy = from.h === 0 ? 1 : to.h / from.h
  const mapX = (x: number): number => to.x + (x - from.x) * sx
  const mapY = (y: number): number => to.y + (y - from.y) * sy
  const avg = (Math.abs(sx) + Math.abs(sy)) / 2

  switch (shape.type) {
    case 'rect':
    case 'ellipse':
    case 'arrowMark':
      return { ...shape, x: mapX(shape.x), y: mapY(shape.y), w: shape.w * sx, h: shape.h * sy }
    case 'line':
      return {
        ...shape,
        x1: mapX(shape.x1),
        y1: mapY(shape.y1),
        x2: mapX(shape.x2),
        y2: mapY(shape.y2)
      }
    case 'pen':
    case 'marker':
    case 'eraser':
      return {
        ...shape,
        points: shape.points.map((v, i) => (i % 2 === 0 ? mapX(v) : mapY(v))),
        width: Math.max(1, shape.width * avg)
      }
    case 'text':
      return { ...shape, x: mapX(shape.x), y: mapY(shape.y) }
    case 'step':
      return { ...shape, x: mapX(shape.x), y: mapY(shape.y) }
    case 'mosaic':
    case 'blur':
      return {
        ...shape,
        x: mapX(shape.x),
        y: mapY(shape.y),
        w: shape.w * sx,
        h: shape.h * sy,
        points: shape.points?.map((v, i) => (i % 2 === 0 ? mapX(v) : mapY(v))),
        width: Math.max(1, shape.width * avg)
      }
    default:
      return shape
  }
}

/** Apply a whole-image transform (rotate / flip / scale) to a shape. */
export function mapShape<T extends Shape>(
  shape: T,
  point: (x: number, y: number) => [number, number],
  scale: number
): T {
  const scaled = (v: number): number => v * scale
  switch (shape.type) {
    case 'rect':
    case 'ellipse': {
      const [ax, ay] = point(shape.x, shape.y)
      const [bx, by] = point(shape.x + shape.w, shape.y + shape.h)
      const r = normalizeRect(ax, ay, bx, by)
      return { ...shape, x: r.x, y: r.y, w: r.w, h: r.h, width: scaled(shape.width) }
    }
    case 'arrowMark': {
      const [ax, ay] = point(shape.x, shape.y)
      const [bx, by] = point(shape.x + shape.w, shape.y + shape.h)
      const r = normalizeRect(ax, ay, bx, by)
      // The arrow has to turn with the image, otherwise a rotated screenshot
      // ends up with arrows pointing the wrong way. Map the tip and the tail
      // and read the new direction off the result.
      const [tip, tail] = arrowTipAndTail(shape)
      const [tipX, tipY] = point(tip[0], tip[1])
      const [tailX, tailY] = point(tail[0], tail[1])
      const dx = tipX - tailX
      const dy = tipY - tailY
      const direction: ArrowDirection =
        Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'
      return {
        ...shape,
        x: r.x,
        y: r.y,
        w: r.w,
        h: r.h,
        direction,
        strokeWidth: scaled(shape.strokeWidth)
      }
    }
    case 'line': {
      const [x1, y1] = point(shape.x1, shape.y1)
      const [x2, y2] = point(shape.x2, shape.y2)
      return { ...shape, x1, y1, x2, y2, width: scaled(shape.width) }
    }
    case 'pen':
    case 'marker':
    case 'eraser': {
      const pts: number[] = []
      for (let i = 0; i < shape.points.length; i += 2) {
        const [x, y] = point(shape.points[i], shape.points[i + 1])
        pts.push(x, y)
      }
      return { ...shape, points: pts, width: scaled(shape.width) }
    }
    case 'text': {
      const bounds = shapeBounds(shape)
      const [ax, ay] = point(bounds.x, bounds.y)
      const [bx, by] = point(bounds.x + bounds.w, bounds.y + bounds.h)
      const r = normalizeRect(ax, ay, bx, by)
      return { ...shape, x: r.x, y: r.y, fontSize: Math.max(6, scaled(shape.fontSize)) }
    }
    case 'step': {
      const [x, y] = point(shape.x, shape.y)
      return { ...shape, x, y, radius: scaled(shape.radius) }
    }
    case 'mosaic':
    case 'blur': {
      const [ax, ay] = point(shape.x, shape.y)
      const [bx, by] = point(shape.x + shape.w, shape.y + shape.h)
      const r = normalizeRect(ax, ay, bx, by)
      let pts: number[] | undefined
      if (shape.points) {
        pts = []
        for (let i = 0; i < shape.points.length; i += 2) {
          const [x, y] = point(shape.points[i], shape.points[i + 1])
          pts.push(x, y)
        }
      }
      return {
        ...shape,
        x: r.x,
        y: r.y,
        w: r.w,
        h: r.h,
        points: pts,
        width: scaled(shape.width),
        block: Math.max(2, Math.round(scaled(shape.block))),
        blur: Math.max(1, scaled(shape.blur))
      }
    }
    default:
      return shape
  }
}

export function unionBounds(rects: Rect[]): Rect {
  if (rects.length === 0) return { x: 0, y: 0, w: 0, h: 0 }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const r of rects) {
    minX = Math.min(minX, r.x)
    minY = Math.min(minY, r.y)
    maxX = Math.max(maxX, r.x + r.w)
    maxY = Math.max(maxY, r.y + r.h)
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

export function clampRectToCanvas(rect: Rect, width: number, height: number): Rect {
  const x = Math.max(0, Math.min(rect.x, width))
  const y = Math.max(0, Math.min(rect.y, height))
  return {
    x,
    y,
    w: Math.max(1, Math.min(rect.w, width - x)),
    h: Math.max(1, Math.min(rect.h, height - y))
  }
}
