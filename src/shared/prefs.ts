export type WheelAction = 'zoom' | 'size'

/** Shared between main, preload and renderer — keep it free of Node/DOM imports. */
export interface Preferences {
  /** Last folder used by the open/save dialogs. */
  lastDir: string | null
  recentFiles: string[]
  /** Remembered editor defaults, restored on launch. */
  color: string
  fillColor: string
  strokeWidth: number
  fontSize: number
  fontFamily: string
  opacity: number
  shadow: boolean
  mosaicBlock: number
  blurRadius: number
  /** Last used size of the up/down arrow markers. */
  arrowSize: number
  recentColors: string[]
  jpegQuality: number
  /** Format the Save As dialog suggests; the toolbar selector edits it. */
  exportFormat: 'png' | 'jpg' | 'webp'
  /** Global hotkeys (Electron accelerator syntax); an empty string disables one. */
  hotkeyCapture: string
  hotkeyPinClipboard: string
  /** Window state. */
  windowBounds: { width: number; height: number; x?: number; y?: number } | null
  windowMaximized: boolean
  /** Copy the result to the clipboard right after a region capture. */
  captureAutoCopy: boolean
  /** Send a fresh capture straight into the editor (otherwise it becomes a pin). */
  captureToEditor: boolean
  /** Keep running in the tray when the editor window is closed. */
  minimizeToTray: boolean
  /** What a plain mouse wheel does over the canvas. */
  wheelAction: WheelAction
}

export const DEFAULT_PREFERENCES: Preferences = {
  lastDir: null,
  recentFiles: [],
  color: '#ff3b30',
  fillColor: 'none',
  strokeWidth: 4,
  fontSize: 24,
  fontFamily: 'Microsoft JhengHei, Segoe UI, sans-serif',
  opacity: 1,
  shadow: false,
  mosaicBlock: 12,
  blurRadius: 8,
  arrowSize: 54,
  recentColors: ['#ff3b30', '#ffcc00', '#34c759', '#007aff', '#000000', '#ffffff'],
  jpegQuality: 0.92,
  exportFormat: 'png',
  // Deliberately not F1/F3: those are Snipaste's defaults, and this app is
  // most useful to people who already run it.
  hotkeyCapture: 'Ctrl+Alt+X',
  hotkeyPinClipboard: 'Ctrl+Alt+V',
  windowBounds: null,
  windowMaximized: false,
  captureAutoCopy: false,
  captureToEditor: true,
  minimizeToTray: true,
  wheelAction: 'zoom'
}

export interface LoadedImage {
  path?: string
  name: string
  dataUrl: string
}

export interface AppInfo {
  version: string
  portable: boolean
  userData: string
  electron: string
  chrome: string
}

export type HotkeyState = 'ok' | 'taken' | 'invalid' | 'unset'

export interface HotkeyStatus {
  capture: HotkeyState
  pinClipboard: HotkeyState
}
