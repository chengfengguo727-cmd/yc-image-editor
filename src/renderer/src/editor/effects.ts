/**
 * Pixelate / blur sources for the mosaic and blur tools.
 *
 * Both effects sample the *base* image (never other annotations), so the
 * result is a plain full-size canvas that region shapes can clip out of. They
 * are expensive to build and cheap to reuse, so each parameter value is cached
 * until the base image itself changes.
 */

const MAX_ENTRIES = 4

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  return canvas
}

function buildMosaic(base: HTMLCanvasElement, block: number): HTMLCanvasElement {
  const out = createCanvas(base.width, base.height)
  const ctx = out.getContext('2d')!
  const smallW = Math.max(1, Math.round(base.width / block))
  const smallH = Math.max(1, Math.round(base.height / block))
  const small = createCanvas(smallW, smallH)
  const sctx = small.getContext('2d')!
  sctx.imageSmoothingEnabled = true
  sctx.drawImage(base, 0, 0, smallW, smallH)
  // Nearest-neighbour on the way back up is what turns it into visible blocks.
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(small, 0, 0, smallW, smallH, 0, 0, out.width, out.height)
  return out
}

function buildBlur(base: HTMLCanvasElement, radius: number): HTMLCanvasElement {
  // Blurring right up to the canvas edge samples transparent pixels and fades
  // the border out, so the image is first padded with stretched edge pixels.
  const margin = Math.ceil(radius * 2) + 2
  const w = base.width
  const h = base.height
  const padded = createCanvas(w + margin * 2, h + margin * 2)
  const pctx = padded.getContext('2d')!
  pctx.drawImage(base, margin, margin)
  pctx.drawImage(base, 0, 0, 1, h, 0, margin, margin, h)
  pctx.drawImage(base, w - 1, 0, 1, h, margin + w, margin, margin, h)
  pctx.drawImage(base, 0, 0, w, 1, margin, 0, w, margin)
  pctx.drawImage(base, 0, h - 1, w, 1, margin, margin + h, w, margin)
  pctx.drawImage(base, 0, 0, 1, 1, 0, 0, margin, margin)
  pctx.drawImage(base, w - 1, 0, 1, 1, margin + w, 0, margin, margin)
  pctx.drawImage(base, 0, h - 1, 1, 1, 0, margin + h, margin, margin)
  pctx.drawImage(base, w - 1, h - 1, 1, 1, margin + w, margin + h, margin, margin)

  const blurred = createCanvas(padded.width, padded.height)
  const bctx = blurred.getContext('2d')!
  bctx.filter = `blur(${radius}px)`
  bctx.drawImage(padded, 0, 0)
  bctx.filter = 'none'

  const out = createCanvas(w, h)
  out.getContext('2d')!.drawImage(blurred, margin, margin, w, h, 0, 0, w, h)
  return out
}

export class EffectCache {
  private base: HTMLCanvasElement | null = null
  private mosaics = new Map<number, HTMLCanvasElement>()
  private blurs = new Map<number, HTMLCanvasElement>()

  /** Swapping the base image (crop, rotate, new file) invalidates everything. */
  setBase(base: HTMLCanvasElement | null): void {
    if (this.base === base) return
    this.base = base
    this.mosaics.clear()
    this.blurs.clear()
  }

  private static trim(map: Map<number, HTMLCanvasElement>): void {
    while (map.size > MAX_ENTRIES) {
      const oldest = map.keys().next().value
      if (oldest === undefined) break
      map.delete(oldest)
    }
  }

  getMosaic(block: number): HTMLCanvasElement | null {
    if (!this.base) return null
    const key = Math.max(2, Math.round(block))
    let cached = this.mosaics.get(key)
    if (!cached) {
      cached = buildMosaic(this.base, key)
      this.mosaics.set(key, cached)
      EffectCache.trim(this.mosaics)
    }
    return cached
  }

  getBlur(radius: number): HTMLCanvasElement | null {
    if (!this.base) return null
    const key = Math.max(1, Math.round(radius))
    let cached = this.blurs.get(key)
    if (!cached) {
      cached = buildBlur(this.base, key)
      this.blurs.set(key, cached)
      EffectCache.trim(this.blurs)
    }
    return cached
  }
}
