import {
  DEFAULT_PREFERENCES,
  type AppInfo,
  type HotkeyStatus,
  type LoadedImage,
  type Preferences
} from '../../shared/prefs'
import { blobToUint8, formatFromPath, type ExportFormat } from './editor/image'

/**
 * Everything the editor needs from the host, with a browser fallback so the UI
 * can be developed and exercised with `npm run dev:web` (no Electron, no
 * preload). Features that genuinely need the desktop app report `supported`
 * as false instead of throwing.
 */

export interface SaveRequest {
  defaultName: string
  /** Format suggested to the save dialog (the toolbar choice). */
  format: ExportFormat
  /** Overwrite this path without prompting (Ctrl+S on an opened file). */
  path?: string | null
  /**
   * Encodes the image. Called only once the destination is known, because the
   * extension picked in the dialog decides the format — encoding first is how
   * JPEG bytes ended up inside files named .png.
   */
  encode: (format: ExportFormat) => Promise<Blob>
}

export interface SaveResult {
  path: string | null
  saved: boolean
  format: ExportFormat
}

const electronApi = typeof window !== 'undefined' ? window.api : undefined

export const isElectron = !!electronApi
export const appVersion =
  electronApi?.version ?? (typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev')

const WEB_PREFS_KEY = 'yc-image-editor:prefs'

function readWebPrefs(): Preferences {
  try {
    const raw = localStorage.getItem(WEB_PREFS_KEY)
    if (!raw) return { ...DEFAULT_PREFERENCES }
    return { ...DEFAULT_PREFERENCES, ...(JSON.parse(raw) as Partial<Preferences>) }
  } catch {
    return { ...DEFAULT_PREFERENCES }
  }
}

function writeWebPrefs(prefs: Preferences): void {
  try {
    localStorage.setItem(WEB_PREFS_KEY, JSON.stringify(prefs))
  } catch {
    /* private mode / quota — preferences simply do not persist */
  }
}

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

function pickFilesViaInput(): Promise<LoadedImage[] | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.multiple = true
    input.onchange = async () => {
      const files = Array.from(input.files ?? [])
      if (!files.length) {
        resolve(null)
        return
      }
      const loaded = await Promise.all(
        files.map(
          (file) =>
            new Promise<LoadedImage>((done) => {
              const reader = new FileReader()
              reader.onload = () => done({ name: file.name, dataUrl: String(reader.result) })
              reader.readAsDataURL(file)
            })
        )
      )
      resolve(loaded)
    }
    input.click()
  })
}

export const bridge = {
  isElectron,
  version: appVersion,

  async info(): Promise<AppInfo> {
    if (electronApi) return electronApi.info()
    return {
      version: appVersion,
      portable: false,
      userData: 'localStorage',
      electron: '-',
      chrome: navigator.userAgent
    }
  },

  async getPrefs(): Promise<Preferences> {
    return electronApi ? electronApi.prefs.get() : readWebPrefs()
  },

  async patchPrefs(patch: Partial<Preferences>): Promise<Preferences> {
    if (electronApi) return electronApi.prefs.patch(patch)
    const next = { ...readWebPrefs(), ...patch }
    writeWebPrefs(next)
    return next
  },

  /** Whether each global hotkey actually registered (another app may own it). */
  async hotkeyStatus(): Promise<HotkeyStatus> {
    if (!electronApi) return { capture: 'unset', pinClipboard: 'unset' }
    return electronApi.hotkeys.status()
  },

  onHotkeyStatus(cb: (status: HotkeyStatus) => void): () => void {
    return electronApi ? electronApi.hotkeys.onStatus(cb) : () => undefined
  },

  async clearRecent(): Promise<string[]> {
    if (electronApi) return electronApi.prefs.clearRecent()
    const next = { ...readWebPrefs(), recentFiles: [] }
    writeWebPrefs(next)
    return []
  },

  async openImages(): Promise<LoadedImage[] | null> {
    return electronApi ? electronApi.image.openDialog() : pickFilesViaInput()
  },

  async readImage(path: string): Promise<LoadedImage | null> {
    return electronApi ? electronApi.image.read(path) : null
  },

  async saveImage(request: SaveRequest): Promise<SaveResult> {
    if (!electronApi) {
      const blob = await request.encode(request.format)
      downloadBlob(blob, request.defaultName)
      return { path: null, saved: true, format: request.format }
    }
    let target = request.path ?? null
    if (!target) {
      target = await electronApi.image.saveDialog({
        defaultName: request.defaultName,
        format: request.format
      })
      if (!target) return { path: null, saved: false, format: request.format }
    }
    const format = formatFromPath(target)
    const blob = await request.encode(format)
    const result = await electronApi.image.write(target, await blobToUint8(blob))
    if (!result.ok) throw new Error(result.error ?? '寫入檔案失敗')
    return { path: target, saved: true, format }
  },

  async readClipboardImage(): Promise<string | null> {
    if (electronApi) return electronApi.clipboard.readImage()
    try {
      const items = await navigator.clipboard.read()
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith('image/'))
        if (!type) continue
        const blob = await item.getType(type)
        return await new Promise<string>((resolve) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result))
          reader.readAsDataURL(blob)
        })
      }
    } catch {
      /* clipboard permission denied in the browser */
    }
    return null
  },

  async writeClipboardImage(dataUrl: string): Promise<boolean> {
    if (electronApi) return electronApi.clipboard.writeImage(dataUrl)
    try {
      const blob = await (await fetch(dataUrl)).blob()
      await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })])
      return true
    } catch {
      return false
    }
  },

  /** Region screenshot — desktop only. */
  captureSupported: isElectron,
  async captureRegion(): Promise<string | null> {
    return electronApi ? electronApi.captureRegion() : null
  },

  /** Pin-to-screen — desktop only. */
  pinSupported: isElectron,
  async pin(dataUrl: string): Promise<boolean> {
    return electronApi ? electronApi.pin.create(dataUrl) : false
  },

  /** Real filesystem path of a dropped file, when the host can provide one. */
  pathForFile(file: File): string | null {
    try {
      return electronApi?.getPathForFile(file) || null
    } catch {
      return null
    }
  },

  showItemInFolder(path: string): void {
    electronApi?.showItemInFolder(path)
  },

  setDirty(dirty: boolean): void {
    electronApi?.setDirty(dirty)
  },

  setTitle(title: string): void {
    if (electronApi) electronApi.setTitle(title)
    else document.title = title
  },

  onLoadImage(cb: (image: LoadedImage) => void): () => void {
    return electronApi ? electronApi.onLoadImage(cb) : () => undefined
  }
}
