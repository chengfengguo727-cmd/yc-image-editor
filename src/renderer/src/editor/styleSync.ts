import { useEditor } from '../state/store'
import { arrowBoxFromTip, arrowMarkSize, arrowMarkTip } from './geometry'
import type { Shape, Style } from './types'

/** Translate a style change into a patch for one concrete shape. */
export function shapePatch(shape: Shape, patch: Partial<Style>): Partial<Shape> | null {
  const out: Record<string, unknown> = {}
  const has = (key: keyof Style): boolean => key in patch
  if (has('opacity') && shape.type !== 'eraser') out.opacity = patch.opacity
  if (has('shadow')) out.shadow = patch.shadow

  switch (shape.type) {
    case 'rect':
      if (has('color')) out.color = patch.color
      if (has('fill')) out.fill = patch.fill
      if (has('fillOpacity')) out.fillOpacity = patch.fillOpacity
      if (has('width')) out.width = patch.width
      if (has('dashed')) out.dashed = patch.dashed
      if (has('radius')) out.radius = patch.radius
      break
    case 'ellipse':
      if (has('color')) out.color = patch.color
      if (has('fill')) out.fill = patch.fill
      if (has('fillOpacity')) out.fillOpacity = patch.fillOpacity
      if (has('width')) out.width = patch.width
      if (has('dashed')) out.dashed = patch.dashed
      break
    case 'arrowMark': {
      if (has('color')) out.color = patch.color
      if (has('width')) out.strokeWidth = Math.max(1, (patch.width ?? 4) / 2)
      // Size and direction both change the box, and both keep the tip fixed.
      const direction = has('arrowDirection')
        ? (patch.arrowDirection ?? shape.direction)
        : shape.direction
      const size = has('arrowSize')
        ? (patch.arrowSize ?? arrowMarkSize(shape))
        : arrowMarkSize(shape)
      if (has('arrowDirection') || has('arrowSize')) {
        const [tipX, tipY] = arrowMarkTip(shape)
        Object.assign(out, { direction }, arrowBoxFromTip(tipX, tipY, size, direction))
      }
      break
    }
    case 'line':
      if (has('color')) out.color = patch.color
      if (has('width')) out.width = patch.width
      if (has('dashed')) out.dashed = patch.dashed
      if (has('arrowStart')) out.arrowStart = patch.arrowStart
      if (has('arrowEnd')) out.arrowEnd = patch.arrowEnd
      if (has('arrowStyle')) out.arrowStyle = patch.arrowStyle
      break
    case 'pen':
      if (has('color')) out.color = patch.color
      if (has('width')) out.width = patch.width
      break
    case 'marker':
      if (has('color')) out.color = patch.color
      if (has('width')) out.width = Math.max((patch.width ?? 4) * 4, 14)
      break
    case 'eraser':
      if (has('width')) out.width = Math.max((patch.width ?? 4) * 3, 12)
      break
    case 'text':
      if (has('color')) out.color = patch.color
      if (has('fontSize')) out.fontSize = patch.fontSize
      if (has('fontFamily')) out.fontFamily = patch.fontFamily
      if (has('bold')) out.bold = patch.bold
      if (has('italic')) out.italic = patch.italic
      if (has('textBg')) out.bg = patch.textBg
      break
    case 'step':
      if (has('color')) out.color = patch.color
      if (has('width')) out.radius = Math.max(12, (patch.width ?? 4) * 3.2)
      break
    case 'mosaic':
      if (has('mosaicBlock')) out.block = patch.mosaicBlock
      if (has('width')) out.width = Math.max((patch.width ?? 4) * 4, 18)
      break
    case 'blur':
      if (has('blurRadius')) out.blur = patch.blurRadius
      if (has('width')) out.width = Math.max((patch.width ?? 4) * 4, 18)
      break
  }
  return Object.keys(out).length ? (out as Partial<Shape>) : null
}

/**
 * Apply a style change to the tool defaults and, when something is selected,
 * to that shape as well.
 *
 * `coalesceKey` merges rapid repeats (slider drags, wheel steps) into a single
 * undo step instead of one per event.
 */
export function applyStyle(patch: Partial<Style>, coalesceKey?: string): void {
  const state = useEditor.getState()
  state.setStyle(patch)
  const shape = state.shapes.find((s) => s.id === state.selectedId)
  if (!shape) return
  const mapped = shapePatch(shape, patch)
  if (mapped) state.updateShape(shape.id, mapped, coalesceKey)
}
