/**
 * Region-capture overlay. One of these covers each display; the first one the
 * user drags on produces the crop and every overlay is torn down.
 */
import './assets/capture.css'

const api = window.api
const displayId = Number(new URLSearchParams(window.location.search).get('display') ?? '0')

const canvas = document.createElement('canvas')
canvas.className = 'capture-canvas'
document.body.appendChild(canvas)

const hint = document.createElement('div')
hint.className = 'capture-hint'
hint.textContent = '拖曳選取範圍 · Esc 或右鍵取消'
document.body.appendChild(hint)

const ctx = canvas.getContext('2d')!
let screenshot: HTMLImageElement | null = null
/** Screenshot pixels per CSS pixel — displays are usually scaled. */
let pixelRatio = 1
let start: { x: number; y: number } | null = null
let current: { x: number; y: number } | null = null
let pointer = { x: -1, y: -1 }
let finished = false

function resize(): void {
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.round(window.innerWidth * dpr)
  canvas.height = Math.round(window.innerHeight * dpr)
  canvas.style.width = `${window.innerWidth}px`
  canvas.style.height = `${window.innerHeight}px`
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  draw()
}

function selectionRect(): { x: number; y: number; w: number; h: number } | null {
  if (!start || !current) return null
  return {
    x: Math.min(start.x, current.x),
    y: Math.min(start.y, current.y),
    w: Math.abs(current.x - start.x),
    h: Math.abs(current.y - start.y)
  }
}

function draw(): void {
  const w = window.innerWidth
  const h = window.innerHeight
  ctx.clearRect(0, 0, w, h)
  if (screenshot) ctx.drawImage(screenshot, 0, 0, w, h)

  const rect = selectionRect()
  ctx.save()
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
  ctx.beginPath()
  ctx.rect(0, 0, w, h)
  if (rect) ctx.rect(rect.x, rect.y, rect.w, rect.h)
  ctx.fill('evenodd')
  ctx.restore()

  if (!rect) {
    // Crosshair while nothing is selected yet.
    if (pointer.x >= 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(pointer.x + 0.5, 0)
      ctx.lineTo(pointer.x + 0.5, h)
      ctx.moveTo(0, pointer.y + 0.5)
      ctx.lineTo(w, pointer.y + 0.5)
      ctx.stroke()
    }
    return
  }

  ctx.strokeStyle = '#4c9dff'
  ctx.lineWidth = 1.5
  ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w, rect.h)

  const label = `${Math.round(rect.w * pixelRatio)} × ${Math.round(rect.h * pixelRatio)}`
  ctx.font = '12px Segoe UI, Microsoft JhengHei, sans-serif'
  const width = ctx.measureText(label).width + 14
  const ly = rect.y > 26 ? rect.y - 24 : rect.y + 6
  ctx.fillStyle = 'rgba(0,0,0,0.75)'
  ctx.fillRect(rect.x, ly, width, 20)
  ctx.fillStyle = '#fff'
  ctx.fillText(label, rect.x + 7, ly + 14)
}

function cancel(): void {
  if (finished) return
  finished = true
  api?.overlay.cancel()
}

function confirm(): void {
  const rect = selectionRect()
  if (finished || !rect || !screenshot) {
    cancel()
    return
  }
  const sx = Math.round(rect.x * pixelRatio)
  const sy = Math.round(rect.y * pixelRatio)
  const sw = Math.round(rect.w * pixelRatio)
  const sh = Math.round(rect.h * pixelRatio)
  if (sw < 2 || sh < 2) {
    cancel()
    return
  }
  const out = document.createElement('canvas')
  out.width = sw
  out.height = sh
  out.getContext('2d')!.drawImage(screenshot, sx, sy, sw, sh, 0, 0, sw, sh)
  finished = true
  api?.overlay.done(out.toDataURL('image/png'))
}

window.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) {
    cancel()
    return
  }
  start = { x: event.clientX, y: event.clientY }
  current = { ...start }
  hint.classList.add('is-hidden')
  draw()
})

window.addEventListener('pointermove', (event) => {
  pointer = { x: event.clientX, y: event.clientY }
  if (start) current = { x: event.clientX, y: event.clientY }
  draw()
})

window.addEventListener('pointerup', (event) => {
  if (event.button !== 0 || !start) return
  current = { x: event.clientX, y: event.clientY }
  confirm()
})

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') cancel()
  else if (event.key === 'Enter') confirm()
})

window.addEventListener('contextmenu', (event) => {
  event.preventDefault()
  cancel()
})

window.addEventListener('resize', resize)

void (async () => {
  const background = await api?.overlay.getBackground(displayId)
  if (!background) {
    cancel()
    return
  }
  const image = new Image()
  image.onload = () => {
    screenshot = image
    pixelRatio = image.naturalWidth / window.innerWidth
    resize()
    api?.overlay.ready()
  }
  image.src = background.dataUrl
})()

resize()
