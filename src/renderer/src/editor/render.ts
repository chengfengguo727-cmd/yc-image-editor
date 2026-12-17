import type { EffectCache } from './effects'
import { arrowMarkPoints, fontString, layoutText, shapeBounds } from './geometry'
import type { ArrowMarkShape, EffectShape, LineShape, Shape, StrokeShape } from './types'

/** Reused by every brush-shaped effect so a drag does not allocate per frame. */
let scratch: HTMLCanvasElement | null = null

function getScratch(width: number, height: number): HTMLCanvasElement {
  if (!scratch) scratch = document.createElement('canvas')
  const w = Math.max(1, Math.ceil(width))
  const h = Math.max(1, Math.ceil(height))
  if (scratch.width !== w || scratch.height !== h) {
    scratch.width = w
    scratch.height = h
  } else {
    scratch.getContext('2d')!.clearRect(0, 0, w, h)
  }
  return scratch
}

function applyShadow(ctx: CanvasRenderingContext2D, on: boolean, width: number): void {
  if (!on) {
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetX = 0
    ctx.shadowOffsetY = 0
    return
  }
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'
  ctx.shadowBlur = Math.max(3, width * 1.1)
  ctx.shadowOffsetX = 1
  ctx.shadowOffsetY = 1
}

function setDash(ctx: CanvasRenderingContext2D, dashed: boolean, width: number): void {
  ctx.setLineDash(dashed ? [Math.max(4, width * 2.2), Math.max(3, width * 1.6)] : [])
}

function strokePath(points: number[], ctx: CanvasRenderingContext2D): void {
  if (points.length < 2) return
  ctx.beginPath()
  ctx.moveTo(points[0], points[1])
  if (points.length === 2) {
    // A single tap still deserves a dot.
    ctx.lineTo(points[0] + 0.01, points[1])
  } else if (points.length === 4) {
    ctx.lineTo(points[2], points[3])
  } else {
    // Quadratic smoothing through midpoints keeps freehand strokes from
    // looking like a chain of straight segments.
    for (let i = 2; i + 3 < points.length; i += 2) {
      const midX = (points[i] + points[i + 2]) / 2
      const midY = (points[i + 1] + points[i + 3]) / 2
      ctx.quadraticCurveTo(points[i], points[i + 1], midX, midY)
    }
    ctx.lineTo(points[points.length - 2], points[points.length - 1])
  }
}

/** Snipaste-style tapered arrow: a solid polygon rather than a line plus head. */
function solidArrowPath(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  headAtStart: boolean
): void {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy)
  if (len < 0.5) return
  const angle = Math.atan2(dy, dx)
  const headLen = Math.min(Math.max(width * 4.2, 12), len * 0.62)
  const headHalf = headLen * 0.48
  const tailHalf = Math.max(width * 0.34, 0.7)
  const baseHalf = Math.max(width * 0.95, tailHalf + 0.6)

  const local: [number, number][] = [
    [0, -tailHalf],
    [len - headLen, -baseHalf],
    [len - headLen, -headHalf],
    [len, 0],
    [len - headLen, headHalf],
    [len - headLen, baseHalf],
    [0, tailHalf]
  ]

  ctx.save()
  ctx.translate(x1, y1)
  ctx.rotate(angle)
  if (headAtStart) {
    // Mirror along the shaft so the head lands on the other end.
    ctx.translate(len, 0)
    ctx.scale(-1, 1)
  }
  ctx.beginPath()
  ctx.moveTo(local[0][0], local[0][1])
  for (let i = 1; i < local.length; i += 1) ctx.lineTo(local[i][0], local[i][1])
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function lineArrowHead(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  fromX: number,
  fromY: number,
  width: number
): void {
  const angle = Math.atan2(tipY - fromY, tipX - fromX)
  const size = Math.max(width * 3.2, 10)
  const spread = Math.PI / 7
  ctx.beginPath()
  ctx.moveTo(tipX, tipY)
  ctx.lineTo(tipX - size * Math.cos(angle - spread), tipY - size * Math.sin(angle - spread))
  ctx.moveTo(tipX, tipY)
  ctx.lineTo(tipX - size * Math.cos(angle + spread), tipY - size * Math.sin(angle + spread))
  ctx.stroke()
}

/**
 * The tapered solid arrow is a single filled polygon, so it cannot carry a
 * dash pattern. A dashed one is drawn as a dashed shaft ending in a filled
 * triangular head of the same proportions instead.
 */
function dashedSolidArrow(ctx: CanvasRenderingContext2D, shape: LineShape): void {
  const headAtStart = !shape.arrowEnd
  const tipX = headAtStart ? shape.x1 : shape.x2
  const tipY = headAtStart ? shape.y1 : shape.y2
  const tailX = headAtStart ? shape.x2 : shape.x1
  const tailY = headAtStart ? shape.y2 : shape.y1
  const len = Math.hypot(tipX - tailX, tipY - tailY)
  if (len < 0.5) return
  const ux = (tipX - tailX) / len
  const uy = (tipY - tailY) / len
  const headLen = Math.min(Math.max(shape.width * 4.2, 12), len * 0.62)
  const headHalf = headLen * 0.48
  const baseX = tipX - ux * headLen
  const baseY = tipY - uy * headLen

  setDash(ctx, true, shape.width)
  ctx.beginPath()
  ctx.moveTo(tailX, tailY)
  ctx.lineTo(baseX, baseY)
  ctx.stroke()
  ctx.setLineDash([])

  ctx.beginPath()
  ctx.moveTo(tipX, tipY)
  ctx.lineTo(baseX - uy * headHalf, baseY + ux * headHalf)
  ctx.lineTo(baseX + uy * headHalf, baseY - ux * headHalf)
  ctx.closePath()
  ctx.fill()
}

function drawLine(ctx: CanvasRenderingContext2D, shape: LineShape): void {
  ctx.strokeStyle = shape.color
  ctx.fillStyle = shape.color
  ctx.lineWidth = shape.width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  const solidHead = shape.arrowStyle === 'solid' && (shape.arrowEnd || shape.arrowStart)
  if (solidHead && !(shape.arrowEnd && shape.arrowStart)) {
    if (shape.dashed) dashedSolidArrow(ctx, shape)
    else solidArrowPath(ctx, shape.x1, shape.y1, shape.x2, shape.y2, shape.width, !shape.arrowEnd)
    return
  }

  setDash(ctx, shape.dashed, shape.width)
  ctx.beginPath()
  ctx.moveTo(shape.x1, shape.y1)
  ctx.lineTo(shape.x2, shape.y2)
  ctx.stroke()
  ctx.setLineDash([])
  if (shape.arrowEnd) lineArrowHead(ctx, shape.x2, shape.y2, shape.x1, shape.y1, shape.width)
  if (shape.arrowStart) lineArrowHead(ctx, shape.x1, shape.y1, shape.x2, shape.y2, shape.width)
}

function drawStroke(ctx: CanvasRenderingContext2D, shape: StrokeShape): void {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = shape.width
  ctx.strokeStyle = shape.color
  if (shape.type === 'eraser') {
    // Erase whatever annotations sit underneath, leaving the photo intact.
    ctx.globalCompositeOperation = 'destination-out'
    ctx.strokeStyle = '#000'
    ctx.globalAlpha = 1
    applyShadow(ctx, false, 0)
  } else if (shape.type === 'marker') {
    // Translucent so the image reads through, like a highlighter pen.
    ctx.globalAlpha = ctx.globalAlpha * 0.45
    applyShadow(ctx, false, 0)
  }
  strokePath(shape.points, ctx)
  ctx.stroke()
  ctx.globalCompositeOperation = 'source-over'
}

function drawEffect(
  ctx: CanvasRenderingContext2D,
  shape: EffectShape,
  effects: EffectCache,
  canvasWidth: number,
  canvasHeight: number
): void {
  const source =
    shape.type === 'mosaic' ? effects.getMosaic(shape.block) : effects.getBlur(shape.blur)
  if (!source) return

  const bounds = shapeBounds(shape)
  const x = Math.max(0, Math.floor(bounds.x))
  const y = Math.max(0, Math.floor(bounds.y))
  const w = Math.min(canvasWidth, Math.ceil(bounds.x + bounds.w)) - x
  const h = Math.min(canvasHeight, Math.ceil(bounds.y + bounds.h)) - y
  if (w <= 0 || h <= 0) return

  applyShadow(ctx, false, 0)

  if (shape.mode !== 'brush' || !shape.points?.length) {
    ctx.drawImage(source, x, y, w, h, x, y, w, h)
    return
  }

  // Brush mode: paint the effect into a scratch buffer, then keep only the
  // pixels the stroke covers.
  const pad = shape.width
  const sx = Math.max(0, x - pad)
  const sy = Math.max(0, y - pad)
  const sw = Math.min(canvasWidth - sx, w + pad * 2)
  const sh = Math.min(canvasHeight - sy, h + pad * 2)
  if (sw <= 0 || sh <= 0) return

  const buffer = getScratch(sw, sh)
  const bctx = buffer.getContext('2d')!
  bctx.clearRect(0, 0, sw, sh)
  bctx.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh)
  bctx.globalCompositeOperation = 'destination-in'
  bctx.lineCap = 'round'
  bctx.lineJoin = 'round'
  bctx.lineWidth = shape.width
  bctx.strokeStyle = '#000'
  bctx.save()
  bctx.translate(-sx, -sy)
  strokePath(shape.points, bctx)
  bctx.stroke()
  bctx.restore()
  bctx.globalCompositeOperation = 'source-over'
  ctx.drawImage(buffer, sx, sy)
}

/** Fill the current path, letting the fill be more transparent than the outline. */
function fillShape(ctx: CanvasRenderingContext2D, fill: string, fillOpacity: number): void {
  if (fill === 'none') return
  const alpha = ctx.globalAlpha
  ctx.fillStyle = fill
  ctx.globalAlpha = alpha * (fillOpacity ?? 1)
  ctx.fill()
  ctx.globalAlpha = alpha
}

function drawArrowMark(ctx: CanvasRenderingContext2D, shape: ArrowMarkShape): void {
  const points = arrowMarkPoints(shape)
  ctx.beginPath()
  ctx.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
  ctx.closePath()
  ctx.fillStyle = shape.color
  ctx.fill()
  if (shape.stroke !== 'none' && shape.strokeWidth > 0) {
    ctx.strokeStyle = shape.stroke
    ctx.lineWidth = shape.strokeWidth
    ctx.lineJoin = 'round'
    ctx.stroke()
  }
}

export function drawShape(
  ctx: CanvasRenderingContext2D,
  shape: Shape,
  effects: EffectCache,
  canvasWidth: number,
  canvasHeight: number
): void {
  ctx.save()
  ctx.globalAlpha = shape.opacity
  applyShadow(ctx, shape.shadow, 'width' in shape ? shape.width : 4)

  switch (shape.type) {
    case 'rect': {
      ctx.lineWidth = shape.width
      ctx.strokeStyle = shape.color
      setDash(ctx, shape.dashed, shape.width)
      ctx.beginPath()
      const radius = Math.min(shape.radius, Math.abs(shape.w) / 2, Math.abs(shape.h) / 2)
      if (radius > 0) ctx.roundRect(shape.x, shape.y, shape.w, shape.h, radius)
      else ctx.rect(shape.x, shape.y, shape.w, shape.h)
      fillShape(ctx, shape.fill, shape.fillOpacity)
      if (shape.width > 0) ctx.stroke()
      ctx.setLineDash([])
      break
    }
    case 'ellipse': {
      ctx.lineWidth = shape.width
      ctx.strokeStyle = shape.color
      setDash(ctx, shape.dashed, shape.width)
      ctx.beginPath()
      ctx.ellipse(
        shape.x + shape.w / 2,
        shape.y + shape.h / 2,
        Math.abs(shape.w / 2),
        Math.abs(shape.h / 2),
        0,
        0,
        Math.PI * 2
      )
      fillShape(ctx, shape.fill, shape.fillOpacity)
      if (shape.width > 0) ctx.stroke()
      ctx.setLineDash([])
      break
    }
    case 'line':
      drawLine(ctx, shape)
      break
    case 'pen':
    case 'marker':
    case 'eraser':
      drawStroke(ctx, shape)
      break
    case 'text': {
      const layout = layoutText(shape)
      if (shape.bg !== 'none') {
        ctx.fillStyle = shape.bg
        ctx.beginPath()
        ctx.roundRect(shape.x, shape.y, layout.width, layout.height, layout.padding)
        ctx.fill()
      }
      ctx.font = fontString(shape)
      ctx.textBaseline = 'top'
      ctx.fillStyle = shape.color
      layout.lines.forEach((line, i) => {
        ctx.fillText(
          line,
          shape.x + layout.padding,
          shape.y + layout.padding + i * layout.lineHeight
        )
      })
      break
    }
    case 'step': {
      ctx.beginPath()
      ctx.arc(shape.x, shape.y, shape.radius, 0, Math.PI * 2)
      ctx.fillStyle = shape.color
      ctx.fill()
      applyShadow(ctx, false, 0)
      ctx.font = fontString({
        bold: true,
        italic: false,
        fontSize: Math.round(shape.radius * 1.25),
        fontFamily: 'Segoe UI, Microsoft JhengHei, sans-serif'
      })
      ctx.fillStyle = shape.textColor
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(shape.index), shape.x, shape.y + shape.radius * 0.05)
      ctx.textAlign = 'start'
      break
    }
    case 'mosaic':
    case 'blur':
      drawEffect(ctx, shape, effects, canvasWidth, canvasHeight)
      break
    case 'arrowMark':
      drawArrowMark(ctx, shape)
      break
  }

  ctx.restore()
}

/** Repaint the whole annotation layer (transparent, image-sized). */
export function renderAnnotations(
  canvas: HTMLCanvasElement,
  shapes: Shape[],
  effects: EffectCache
): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  for (const shape of shapes) {
    drawShape(ctx, shape, effects, canvas.width, canvas.height)
  }
}

/**
 * Flatten base + annotations into a new canvas, for export or clipboard.
 *
 * Annotations go through their own transparent layer first — exactly like the
 * on-screen composite — because the eraser draws with `destination-out`, and
 * running that straight over the photo would punch holes through it.
 */
export function flatten(
  base: HTMLCanvasElement,
  shapes: Shape[],
  effects: EffectCache
): HTMLCanvasElement {
  const out = document.createElement('canvas')
  out.width = base.width
  out.height = base.height
  const ctx = out.getContext('2d')!
  ctx.drawImage(base, 0, 0)

  const layer = document.createElement('canvas')
  layer.width = base.width
  layer.height = base.height
  renderAnnotations(layer, shapes, effects)
  ctx.drawImage(layer, 0, 0)
  return out
}
