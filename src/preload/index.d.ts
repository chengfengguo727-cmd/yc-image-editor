import type { ElectronAPI } from '@electron-toolkit/preload'
import type { EditorApi } from './index'

declare global {
  interface Window {
    electron?: ElectronAPI
    /** Absent when the renderer runs in a plain browser (`npm run dev:web`). */
    api?: EditorApi
  }
}

export {}
