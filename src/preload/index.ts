import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { AppInfo, HotkeyStatus, LoadedImage, Preferences } from '../shared/prefs'

export interface CaptureBackground {
  dataUrl: string
  width: number
  height: number
  scaleFactor: number
}

export interface WriteResult {
  ok: boolean
  path?: string
  error?: string
}

type Unsubscribe = () => void

function on(channel: string, handler: (...args: unknown[]) => void): Unsubscribe {
  const listener = (_e: unknown, ...args: unknown[]): void => handler(...args)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api = {
  version: __APP_VERSION__,
  isElectron: true,
  info: (): Promise<AppInfo> => ipcRenderer.invoke('app:info'),

  prefs: {
    get: (): Promise<Preferences> => ipcRenderer.invoke('prefs:get'),
    patch: (patch: Partial<Preferences>): Promise<Preferences> =>
      ipcRenderer.invoke('prefs:patch', patch),
    clearRecent: (): Promise<string[]> => ipcRenderer.invoke('recent:clear')
  },

  hotkeys: {
    status: (): Promise<HotkeyStatus> => ipcRenderer.invoke('hotkeys:status'),
    onStatus: (cb: (status: HotkeyStatus) => void): Unsubscribe =>
      on('hotkeys:status', (status) => cb(status as HotkeyStatus))
  },

  image: {
    openDialog: (): Promise<LoadedImage[] | null> => ipcRenderer.invoke('image:open-dialog'),
    read: (path: string): Promise<LoadedImage | null> => ipcRenderer.invoke('image:read', path),
    saveDialog: (args: {
      defaultName: string
      format: 'png' | 'jpg' | 'webp'
    }): Promise<string | null> => ipcRenderer.invoke('image:save-dialog', args),
    write: (path: string, data: Uint8Array): Promise<WriteResult> =>
      ipcRenderer.invoke('image:write', path, data)
  },

  clipboard: {
    readImage: (): Promise<string | null> => ipcRenderer.invoke('clipboard:read-image'),
    writeImage: (dataUrl: string): Promise<boolean> =>
      ipcRenderer.invoke('clipboard:write-image', dataUrl),
    writeText: (text: string): Promise<boolean> => ipcRenderer.invoke('clipboard:write-text', text)
  },

  captureRegion: (): Promise<string | null> => ipcRenderer.invoke('capture:region'),
  /** Electron 32+ removed File.path; this is the supported replacement. */
  getPathForFile: (file: File): string => webUtils.getPathForFile(file),
  showItemInFolder: (path: string): void => void ipcRenderer.invoke('shell:show-item', path),
  setTitle: (title: string): void => void ipcRenderer.invoke('window:set-title', title),
  /** Lets the main process warn before quitting with unsaved annotations. */
  setDirty: (dirty: boolean): void => ipcRenderer.send('window:set-dirty', dirty),

  /** Editor window events pushed from main. */
  onLoadImage: (cb: (image: LoadedImage) => void): Unsubscribe =>
    on('editor:load-image', (image) => cb(image as LoadedImage)),

  /** Pin-to-screen windows. */
  pin: {
    create: (dataUrl: string): Promise<boolean> => ipcRenderer.invoke('pin:create', dataUrl),
    close: (): void => ipcRenderer.send('pin:close'),
    resize: (size: { width: number; height: number }): void => ipcRenderer.send('pin:resize', size),
    opacity: (value: number): void => ipcRenderer.send('pin:opacity', value),
    menu: (): void => ipcRenderer.send('pin:menu'),
    edit: (dataUrl: string): void => ipcRenderer.send('pin:edit', dataUrl),
    onData: (cb: (payload: { dataUrl: string }) => void): Unsubscribe =>
      on('pin:data', (payload) => cb(payload as { dataUrl: string })),
    onAction: (cb: (action: string) => void): Unsubscribe =>
      on('pin:action', (action) => cb(action as string))
  },

  /** Region-capture overlay windows. */
  overlay: {
    getBackground: (displayId: number): Promise<CaptureBackground | null> =>
      ipcRenderer.invoke('capture:get-bg', displayId),
    ready: (): void => ipcRenderer.send('capture:ready'),
    done: (dataUrl: string): void => ipcRenderer.send('capture:done', dataUrl),
    cancel: (): void => ipcRenderer.send('capture:cancel')
  }
}

export type EditorApi = typeof api

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
