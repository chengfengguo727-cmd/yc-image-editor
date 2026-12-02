/** Loading, converting and exporting raster data. */

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  return canvas
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('無法解析圖片資料'))
    img.src = src
  })
}

export async function canvasFromSource(src: string): Promise<HTMLCanvasElement> {
  const img = await loadImageElement(src)
  const canvas = createCanvas(img.naturalWidth || img.width, img.naturalHeight || img.height)
  canvas.getContext('2d')!.drawImage(img, 0, 0)
  return canvas
}

export function cloneCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const out = createCanvas(source.width, source.height)
  out.getContext('2d')!.drawImage(source, 0, 0)
  return out
}

export function blankCanvas(
  width: number,
  height: number,
  fill: string | null = '#ffffff'
): HTMLCanvasElement {
  const canvas = createCanvas(width, height)
  if (fill) {
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = fill
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  return canvas
}

export function cropCanvas(
  source: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number
): HTMLCanvasElement {
  const out = createCanvas(w, h)
  out.getContext('2d')!.drawImage(source, -Math.round(x), -Math.round(y))
  return out
}

export function rotateCanvas(source: HTMLCanvasElement, clockwise: boolean): HTMLCanvasElement {
  const out = createCanvas(source.height, source.width)
  const ctx = out.getContext('2d')!
  if (clockwise) {
    ctx.translate(out.width, 0)
    ctx.rotate(Math.PI / 2)
  } else {
    ctx.translate(0, out.height)
    ctx.rotate(-Math.PI / 2)
  }
  ctx.drawImage(source, 0, 0)
  return out
}

export function flipCanvas(source: HTMLCanvasElement, horizontal: boolean): HTMLCanvasElement {
  const out = createCanvas(source.width, source.height)
  const ctx = out.getContext('2d')!
  if (horizontal) {
    ctx.translate(out.width, 0)
    ctx.scale(-1, 1)
  } else {
    ctx.translate(0, out.height)
    ctx.scale(1, -1)
  }
  ctx.drawImage(source, 0, 0)
  return out
}

export function scaleCanvas(
  source: HTMLCanvasElement,
  width: number,
  height: number
): HTMLCanvasElement {
  const out = createCanvas(width, height)
  const ctx = out.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, out.width, out.height)
  return out
}

export type ExportFormat = 'png' | 'jpg' | 'webp'

const MIME_BY_FORMAT: Record<ExportFormat, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp'
}

export function formatFromPath(path: string): ExportFormat {
  const ext = path.split('.').pop()?.toLowerCase()
  if (ext === 'jpg' || ext === 'jpeg') return 'jpg'
  if (ext === 'webp') return 'webp'
  return 'png'
}

/** JPEG has no alpha, so flatten onto white before encoding. */
function withOpaqueBackground(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const out = createCanvas(canvas.width, canvas.height)
  const ctx = out.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.drawImage(canvas, 0, 0)
  return out
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: ExportFormat,
  quality: number
): Promise<Blob> {
  const source = format === 'jpg' ? withOpaqueBackground(canvas) : canvas
  return new Promise((resolve, reject) => {
    source.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('圖片編碼失敗'))),
      MIME_BY_FORMAT[format],
      format === 'png' ? undefined : quality
    )
  })
}

export function canvasToDataUrl(
  canvas: HTMLCanvasElement,
  format: ExportFormat = 'png',
  quality = 0.92
): string {
  const source = format === 'jpg' ? withOpaqueBackground(canvas) : canvas
  return source.toDataURL(MIME_BY_FORMAT[format], format === 'png' ? undefined : quality)
}

export async function blobToUint8(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer())
}

/** Sample a single pixel, returned as #rrggbb. */
export function pickColor(canvas: HTMLCanvasElement, x: number, y: number): string | null {
  const px = Math.floor(x)
  const py = Math.floor(y)
  if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) return null
  const data = canvas
    .getContext('2d', { willReadFrequently: true })!
    .getImageData(px, py, 1, 1).data
  const hex = (v: number): string => v.toString(16).padStart(2, '0')
  return `#${hex(data[0])}${hex(data[1])}${hex(data[2])}`
}
