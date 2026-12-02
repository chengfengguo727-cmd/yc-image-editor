import { BrowserWindow, desktopCapturer, ipcMain, screen } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'

export interface CaptureBackground {
  dataUrl: string
  width: number
  height: number
  scaleFactor: number
}

interface PendingCapture {
  windows: BrowserWindow[]
  resolve: (value: string | null) => void
  settled: boolean
}

let pending: PendingCapture | null = null
/** Listener for the overlay's "I have painted" signal, cleared with the capture. */
let readyListener: (() => void) | null = null
const backgrounds = new Map<number, CaptureBackground>()

function clearReadyListener(): void {
  if (!readyListener) return
  ipcMain.removeListener('capture:ready', readyListener)
  readyListener = null
}

function closeOverlays(): void {
  if (!pending) return
  for (const win of pending.windows) {
    if (!win.isDestroyed()) win.destroy()
  }
  pending.windows = []
}

function settle(value: string | null): void {
  if (!pending || pending.settled) return
  pending.settled = true
  const { resolve } = pending
  clearReadyListener()
  closeOverlays()
  pending = null
  resolve(value)
}

/**
 * Screenshot every display. desktopCapturer takes a single thumbnailSize for
 * the whole call and scales each source to fit it, so displays are grouped by
 * pixel size and captured one group at a time. Otherwise a 1080p screen in a
 * 4K setup comes back upscaled and the crop is soft.
 */
async function grabBackgrounds(): Promise<void> {
  backgrounds.clear()
  const displays = screen.getAllDisplays()
  const groups = new Map<string, typeof displays>()
  for (const d of displays) {
    const w = Math.round(d.bounds.width * d.scaleFactor)
    const h = Math.round(d.bounds.height * d.scaleFactor)
    const key = `${w}x${h}`
    const list = groups.get(key) ?? []
    list.push(d)
    groups.set(key, list)
  }

  for (const [key, list] of groups) {
    const [w, h] = key.split('x').map(Number)
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: w, height: h }
      })
      for (const display of list) {
        const src = sources.find((s) => s.display_id === String(display.id))
        if (!src || src.thumbnail.isEmpty()) continue
        const size = src.thumbnail.getSize()
        backgrounds.set(display.id, {
          dataUrl: src.thumbnail.toDataURL(),
          width: size.width,
          height: size.height,
          scaleFactor: display.scaleFactor
        })
      }
    } catch (e) {
      console.error('capture: failed to grab displays', key, e)
    }
  }
}

/** Show the region picker across every display; resolves with a PNG data URL. */
export async function captureRegion(): Promise<string | null> {
  if (pending) settle(null)
  await grabBackgrounds()
  if (backgrounds.size === 0) return null

  return new Promise<string | null>((resolve) => {
    const windows: BrowserWindow[] = []
    pending = { windows, resolve, settled: false }

    for (const display of screen.getAllDisplays()) {
      if (!backgrounds.has(display.id)) continue
      const overlay = new BrowserWindow({
        x: display.bounds.x,
        y: display.bounds.y,
        width: display.bounds.width,
        height: display.bounds.height,
        frame: false,
        show: false,
        transparent: false,
        backgroundColor: '#000000',
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        hasShadow: false,
        autoHideMenuBar: true,
        webPreferences: {
          preload: join(__dirname, '../preload/index.js'),
          sandbox: false
        }
      })
      overlay.setAlwaysOnTop(true, 'screen-saver')
      overlay.on('closed', () => {
        // If every overlay is gone without a result (alt+F4, crash), release
        // the awaiting promise instead of leaving it dangling forever.
        if (pending && pending.windows.every((w) => w.isDestroyed())) settle(null)
      })

      if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
        overlay.loadURL(
          `${process.env['ELECTRON_RENDERER_URL']}/capture.html?display=${display.id}`
        )
      } else {
        overlay.loadFile(join(__dirname, '../renderer/capture.html'), {
          query: { display: String(display.id) }
        })
      }

      windows.push(overlay)
    }

    if (windows.length === 0) {
      settle(null)
      return
    }

    // Reveal only once a renderer says it has painted its screenshot, so the
    // overlays never flash black over the desktop.
    let shown = false
    const showAll = (): void => {
      if (shown || !pending) return
      shown = true
      clearReadyListener()
      for (const win of pending.windows) {
        if (!win.isDestroyed()) win.show()
      }
      pending.windows.find((w) => !w.isDestroyed())?.focus()
    }
    const readyTimer = setTimeout(showAll, 1200)
    clearReadyListener()
    readyListener = () => {
      clearTimeout(readyTimer)
      showAll()
    }
    ipcMain.once('capture:ready', readyListener)
  })
}

export function registerCaptureIpc(): void {
  ipcMain.handle('capture:get-bg', (_e, displayId: number) => backgrounds.get(displayId) ?? null)
  ipcMain.on('capture:done', (_e, dataUrl: string) => settle(dataUrl))
  ipcMain.on('capture:cancel', () => settle(null))
}

/**
 * Region capture with the editor window temporarily out of the way, so the
 * screenshot shows the desktop rather than the app taking it.
 */
export async function captureRegionBehind(win: BrowserWindow | null): Promise<string | null> {
  const wasVisible = !!win && !win.isDestroyed() && win.isVisible() && !win.isMinimized()
  if (win && wasVisible) win.hide()
  try {
    if (wasVisible) await new Promise((r) => setTimeout(r, 180))
    return await captureRegion()
  } finally {
    if (win && wasVisible && !win.isDestroyed()) win.show()
  }
}
