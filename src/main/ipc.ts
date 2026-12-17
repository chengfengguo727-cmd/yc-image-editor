import { app, BrowserWindow, clipboard, dialog, ipcMain, nativeImage, shell } from 'electron'
import { promises as fsp } from 'fs'
import { basename, extname, join } from 'path'
import { getPreferences, type Preferences } from './preferences'
import type { HotkeyStatus } from '../shared/prefs'
import { isPortable } from './paths'
import { captureRegionBehind } from './capture'
import { createPinWindow } from './pin'

export interface LoadedImage {
  path: string
  name: string
  dataUrl: string
}

export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'bmp', 'webp', 'gif', 'avif', 'ico']

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  bmp: 'image/bmp',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  ico: 'image/x-icon'
}

let documentDirty = false
let hotkeyStatus: HotkeyStatus = { capture: 'unset', pinClipboard: 'unset' }

/**
 * Global hotkeys can silently belong to another app (Snipaste owns F1/F3 on
 * many machines), so the result is kept here and shown in the settings dialog
 * instead of only reaching the console.
 */
export function setHotkeyStatus(status: HotkeyStatus, win?: BrowserWindow | null): void {
  hotkeyStatus = status
  if (win && !win.isDestroyed()) win.webContents.send('hotkeys:status', status)
}

/** Whether the editor has annotations or edits that were never saved. */
export function hasUnsavedChanges(): boolean {
  return documentDirty
}

export function isImagePath(path: string): boolean {
  return IMAGE_EXTENSIONS.includes(extname(path).slice(1).toLowerCase())
}

export async function readImageFile(path: string): Promise<LoadedImage | null> {
  try {
    const ext = extname(path).slice(1).toLowerCase()
    const mime = MIME_BY_EXT[ext] ?? 'image/png'
    const buf = await fsp.readFile(path)
    getPreferences().pushRecent(path)
    return { path, name: basename(path), dataUrl: `data:${mime};base64,${buf.toString('base64')}` }
  } catch (e) {
    console.error('readImageFile failed', path, e)
    return null
  }
}

/** Push an image into the editor window, creating/showing it if needed. */
export function sendToEditor(win: BrowserWindow | null, payload: unknown): void {
  if (!win || win.isDestroyed()) return
  if (win.isMinimized()) win.restore()
  if (!win.isVisible()) win.show()
  win.focus()
  win.webContents.send('editor:load-image', payload)
}

export interface IpcHooks {
  /** Called when a preference patch touched a global hotkey binding. */
  onHotkeysChanged: () => void
}

export function registerIpc(getMainWindow: () => BrowserWindow | null, hooks: IpcHooks): void {
  const prefs = getPreferences()

  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    portable: isPortable(),
    userData: app.getPath('userData'),
    electron: process.versions.electron,
    chrome: process.versions.chrome
  }))

  ipcMain.handle('prefs:get', () => prefs.getAll())
  ipcMain.handle('hotkeys:status', () => hotkeyStatus)
  ipcMain.handle('prefs:patch', (_e, patch: Partial<Preferences>) => {
    const next = prefs.patch(patch)
    if ('hotkeyCapture' in patch || 'hotkeyPinClipboard' in patch) {
      hooks.onHotkeysChanged()
      getMainWindow()?.webContents.send('hotkeys:status', hotkeyStatus)
    }
    return next
  })
  ipcMain.handle('recent:clear', () => {
    prefs.clearRecent()
    return prefs.getAll().recentFiles
  })

  ipcMain.handle('image:open-dialog', async (): Promise<LoadedImage[] | null> => {
    const win = getMainWindow()
    const result = await dialog.showOpenDialog(win ?? undefined!, {
      title: '開啟圖片',
      defaultPath: prefs.getAll().lastDir ?? undefined,
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: '圖片檔', extensions: IMAGE_EXTENSIONS },
        { name: '所有檔案', extensions: ['*'] }
      ]
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const loaded: LoadedImage[] = []
    for (const p of result.filePaths) {
      const img = await readImageFile(p)
      if (img) loaded.push(img)
    }
    return loaded.length ? loaded : null
  })

  ipcMain.handle('image:read', (_e, path: string) => readImageFile(path))

  ipcMain.handle(
    'image:save-dialog',
    async (_e, args: { defaultName: string; format: 'png' | 'jpg' | 'webp' }) => {
      const win = getMainWindow()
      const { lastDir } = prefs.getAll()
      const formats = [
        { key: 'png', name: 'PNG', extensions: ['png'] },
        { key: 'jpg', name: 'JPEG', extensions: ['jpg', 'jpeg'] },
        { key: 'webp', name: 'WebP', extensions: ['webp'] }
      ]
      // Windows preselects the first filter and rewrites the extension to
      // match it, so the format picked in the toolbar has to come first.
      const ordered = [
        ...formats.filter((f) => f.key === args.format),
        ...formats.filter((f) => f.key !== args.format)
      ]
      const result = await dialog.showSaveDialog(win ?? undefined!, {
        title: '另存圖片',
        defaultPath: lastDir ? join(lastDir, args.defaultName) : args.defaultName,
        filters: ordered.map(({ name, extensions }) => ({ name, extensions }))
      })
      if (result.canceled || !result.filePath) return null
      // A name typed without an extension still has to say what it is.
      const ext = extname(result.filePath).slice(1).toLowerCase()
      if (!['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return `${result.filePath}.${args.format}`
      return result.filePath
    }
  )

  ipcMain.handle('image:write', async (_e, path: string, data: Uint8Array) => {
    try {
      await fsp.writeFile(path, Buffer.from(data))
      prefs.pushRecent(path)
      return { ok: true as const, path }
    } catch (e) {
      console.error('image:write failed', e)
      return { ok: false as const, error: String(e) }
    }
  })

  ipcMain.handle('clipboard:read-image', () => {
    const img = clipboard.readImage()
    if (img.isEmpty()) return null
    return img.toDataURL()
  })

  ipcMain.handle('clipboard:write-image', (_e, dataUrl: string) => {
    try {
      const img = nativeImage.createFromDataURL(dataUrl)
      if (img.isEmpty()) return false
      clipboard.writeImage(img)
      return true
    } catch (e) {
      console.error('clipboard:write-image failed', e)
      return false
    }
  })

  ipcMain.handle('clipboard:write-text', (_e, text: string) => {
    clipboard.writeText(text)
    return true
  })

  ipcMain.handle('shell:show-item', (_e, path: string) => {
    shell.showItemInFolder(path)
  })

  ipcMain.handle('capture:region', () => captureRegionBehind(getMainWindow()))

  ipcMain.handle('pin:create', (_e, dataUrl: string) => {
    createPinWindow(dataUrl, getMainWindow)
    return true
  })

  ipcMain.handle('window:set-title', (_e, title: string) => {
    getMainWindow()?.setTitle(title)
  })

  ipcMain.on('window:set-dirty', (_e, dirty: boolean) => {
    documentDirty = dirty
  })
}
