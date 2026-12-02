import { app } from 'electron'
import { existsSync, mkdirSync } from 'fs'
import { dirname, join } from 'path'

/**
 * Portable mode: keep every byte the app writes (preferences, recent list)
 * next to the executable instead of %APPDATA%, so the whole thing can live on
 * a USB stick and leave no trace on the host.
 *
 * Two ways in:
 *  - electron-builder's `portable` target, which exports PORTABLE_EXECUTABLE_DIR
 *  - the zip / unpacked build, when a `data` folder or `portable.txt` marker
 *    sits next to the exe (documented in the README)
 */
export function portableRoot(): string | null {
  const envDir = process.env['PORTABLE_EXECUTABLE_DIR']
  if (envDir) return envDir
  if (!app.isPackaged) return null
  const exeDir = dirname(app.getPath('exe'))
  if (existsSync(join(exeDir, 'portable.txt')) || existsSync(join(exeDir, 'data'))) return exeDir
  return null
}

let portable = false

export function isPortable(): boolean {
  return portable
}

/** Must run before `app.whenReady()` so Electron never touches %APPDATA%. */
export function applyPortablePaths(): void {
  const root = portableRoot()
  if (!root) return
  const dataDir = join(root, 'data')
  try {
    mkdirSync(dataDir, { recursive: true })
    app.setPath('userData', dataDir)
    app.setPath('sessionData', join(dataDir, 'session'))
    app.setPath('temp', join(dataDir, 'temp'))
    portable = true
  } catch (e) {
    // Read-only location (e.g. unpacked into Program Files) — fall back to
    // the normal roaming profile rather than failing to start.
    console.warn('portable mode unavailable, using default userData:', e)
  }
}
