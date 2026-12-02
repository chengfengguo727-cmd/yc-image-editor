export type ToolId =
  | 'select'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'pen'
  | 'marker'
  | 'text'
  | 'step'
  | 'mosaic'
  | 'blur'
  | 'eraser'
  | 'crop'
  | 'eyedropper'
  | 'arrowUp'
  | 'arrowDown'

export type ShapeType =
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'pen'
  | 'marker'
  | 'eraser'
  | 'text'
  | 'step'
  | 'mosaic'
  | 'blur'
  | 'arrowMark'

/** Direction of a TradingView-style solid arrow marker. */
export type ArrowDirection = 'up' | 'down' | 'left' | 'right'

export type ArrowStyle = 'solid' | 'line'
export type EffectMode = 'rect' | 'brush'

/** The tool options bar edits this; every new shape copies what it needs. */
export interface Style {
  color: string
  /** 'none' or a CSS colour. */
  fill: string
  width: number
  opacity: number
  shadow: boolean
  dashed: boolean
  radius: number
  arrowStart: boolean
  arrowEnd: boolean
  arrowStyle: ArrowStyle
  fontSize: number
  fontFamily: string
  bold: boolean
  italic: boolean
  /** 'none' or a CSS colour drawn behind text. */
  textBg: string
  mosaicBlock: number
  blurRadius: number
  effectMode: EffectMode
  stepStart: number
  /** Opacity of the fill only, on top of the shape's own opacity. */
  fillOpacity: number
  arrowDirection: ArrowDirection
  /** Length of an arrow marker along the way it points; remembered between uses. */
  arrowSize: number
}

interface ShapeBase {
  id: string
  opacity: number
  shadow: boolean
}

export interface RectShape extends ShapeBase {
  type: 'rect'
  x: number
  y: number
  w: number
  h: number
  color: string
  fill: string
  /** Applied on top of the shape opacity, so an outline can stay solid. */
  fillOpacity: number
  width: number
  dashed: boolean
  radius: number
}

export interface EllipseShape extends ShapeBase {
  type: 'ellipse'
  x: number
  y: number
  w: number
  h: number
  color: string
  fill: string
  fillOpacity: number
  width: number
  dashed: boolean
}

export interface LineShape extends ShapeBase {
  type: 'line'
  x1: number
  y1: number
  x2: number
  y2: number
  color: string
  width: number
  dashed: boolean
  arrowStart: boolean
  arrowEnd: boolean
  arrowStyle: ArrowStyle
}

export interface StrokeShape extends ShapeBase {
  type: 'pen' | 'marker' | 'eraser'
  /** Flat [x0, y0, x1, y1, ...] in image space. */
  points: number[]
  color: string
  width: number
}

export interface TextShape extends ShapeBase {
  type: 'text'
  x: number
  y: number
  text: string
  color: string
  fontSize: number
  fontFamily: string
  bold: boolean
  italic: boolean
  bg: string
}

export interface StepShape extends ShapeBase {
  type: 'step'
  x: number
  y: number
  index: number
  color: string
  textColor: string
  radius: number
}

export interface EffectShape extends ShapeBase {
  type: 'mosaic' | 'blur'
  mode: EffectMode
  x: number
  y: number
  w: number
  h: number
  /** Present when mode === 'brush'. */
  points?: number[]
  width: number
  /** Mosaic block size in px. */
  block: number
  /** Gaussian blur radius in px. */
  blur: number
}

/**
 * A chunky solid arrow used to point at something — the same idea as
 * TradingView's arrow markers, for flagging a spot on a chart screenshot.
 */
export interface ArrowMarkShape extends ShapeBase {
  type: 'arrowMark'
  x: number
  y: number
  w: number
  h: number
  direction: ArrowDirection
  color: string
  /** 'none' for a solid arrow, otherwise the outline colour. */
  stroke: string
  strokeWidth: number
}

export type Shape =
  | RectShape
  | EllipseShape
  | LineShape
  | StrokeShape
  | TextShape
  | StepShape
  | EffectShape
  | ArrowMarkShape

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Viewport {
  scale: number
  tx: number
  ty: number
}

export const DEFAULT_STYLE: Style = {
  color: '#ff3b30',
  fill: 'none',
  width: 4,
  opacity: 1,
  shadow: false,
  dashed: false,
  radius: 0,
  arrowStart: false,
  arrowEnd: true,
  arrowStyle: 'solid',
  fontSize: 24,
  fontFamily: 'Microsoft JhengHei, Segoe UI, sans-serif',
  bold: true,
  italic: false,
  textBg: 'none',
  mosaicBlock: 12,
  blurRadius: 8,
  effectMode: 'rect',
  stepStart: 1,
  fillOpacity: 1,
  arrowDirection: 'up',
  arrowSize: 54
}

let idCounter = 0

export function nextId(): string {
  idCounter += 1
  return `s${Date.now().toString(36)}${idCounter.toString(36)}`
}
