import {
  app,
  BrowserWindow,
  Menu,
  Tray,
  clipboard,
  dialog,
  globalShortcut,
  nativeImage
} from 'electron'
import { existsSync } from 'fs'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { applyPortablePaths } from './paths'
import { getPreferences } from './preferences'
import {
  hasUnsavedChanges,
  isImagePath,
  readImageFile,
  registerIpc,
  sendToEditor,
  setHotkeyStatus
} from './ipc'
import type { HotkeyState, HotkeyStatus } from '../shared/prefs'
import { captureRegionBehind, registerCaptureIpc } from './capture'
import { closeAllPins, createPinWindow, registerPinIpc } from './pin'

// Must run before anything touches app paths, otherwise Electron has already
// resolved userData to %APPDATA% and portable mode leaks files onto the host.
applyPortablePaths()

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false

const getMainWindow = (): BrowserWindow | null => mainWindow

function imagePathsFromArgv(argv: string[]): string[] {
  return argv.slice(1).filter((arg) => !arg.startsWith('--') && isImagePath(arg) && existsSync(arg))
}

async function openPaths(paths: string[]): Promise<void> {
  for (const path of paths) {
    const img = await readImageFile(path)
    if (img) sendToEditor(mainWindow, img)
  }
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow()
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  if (!mainWindow.isVisible()) mainWindow.show()
  mainWindow.focus()
}

async function runCapture(): Promise<void> {
  const prefs = getPreferences()
  const dataUrl = await captureRegionBehind(mainWindow)
  if (!dataUrl) return
  const { captureAutoCopy, captureToEditor } = prefs.getAll()
  if (captureAutoCopy) {
    const img = nativeImage.createFromDataURL(dataUrl)
    if (!img.isEmpty()) clipboard.writeImage(img)
  }
  if (captureToEditor) {
    showMainWindow()
    sendToEditor(mainWindow, { dataUrl, name: 'capture.png' })
  } else {
    createPinWindow(dataUrl, getMainWindow)
  }
}

function pinFromClipboard(): void {
  const img = clipboard.readImage()
  if (img.isEmpty()) return
  createPinWindow(img.toDataURL(), getMainWindow)
}

function confirmDiscard(win: BrowserWindow): boolean {
  const choice = dialog.showMessageBoxSync(win, {
    type: 'warning',
    buttons: ['取消', '不儲存就離開'],
    defaultId: 0,
    cancelId: 0,
    title: 'YC Image Editor',
    message: '還有沒存檔的編輯',
    detail: '離開後這次加上的標註就沒了。要先存檔嗎？'
  })
  return choice === 1
}

function createWindow(): void {
  const prefs = getPreferences().getAll()
  const bounds = prefs.windowBounds

  mainWindow = new BrowserWindow({
    width: bounds?.width ?? 1280,
    height: bounds?.height ?? 820,
    x: bounds?.x,
    y: bounds?.y,
    minWidth: 900,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#1b1c1f',
    title: 'YC Image Editor',
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  if (prefs.windowMaximized) mainWindow.maximize()

  mainWindow.on('ready-to-show', () => mainWindow?.show())

  mainWindow.on('close', (event) => {
    if (!mainWindow || mainWindow.isDestroyed()) return
    const store = getPreferences()
    store.patch({
      windowMaximized: mainWindow.isMaximized(),
      windowBounds: mainWindow.isMaximized() ? store.getAll().windowBounds : mainWindow.getBounds()
    })
    // Closing the editor keeps the tray agent alive so the capture hotkey
    // still works, unless the user explicitly quit.
    if (!quitting && store.getAll().minimizeToTray) {
      event.preventDefault()
      mainWindow.hide()
      return
    }
    // This really is goodbye — do not drop unsaved annotations silently.
    if (hasUnsavedChanges() && !confirmDiscard(mainWindow)) {
      event.preventDefault()
      quitting = false
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindow.webContents.once('did-finish-load', () => {
    void openPaths(imagePathsFromArgv(process.argv))
  })
}

function createTray(): void {
  const image = nativeImage.createFromPath(icon)
  tray = new Tray(
    image.isEmpty() ? nativeImage.createEmpty() : image.resize({ width: 16, height: 16 })
  )
  tray.setToolTip('YC Image Editor')
  const menu = Menu.buildFromTemplate([
    { label: '開啟編輯器', click: showMainWindow },
    { type: 'separator' },
    { label: '螢幕截圖', click: () => void runCapture() },
    { label: '把剪貼簿貼成釘圖', click: pinFromClipboard },
    { label: '關閉所有釘圖', click: closeAllPins },
    { type: 'separator' },
    {
      label: '結束',
      click: () => {
        quitting = true
        app.quit()
      }
    }
  ])
  tray.setContextMenu(menu)
  tray.on('double-click', showMainWindow)
}

function registerHotkeys(): void {
  globalShortcut.unregisterAll()
  const { hotkeyCapture, hotkeyPinClipboard } = getPreferences().getAll()
  const status: HotkeyStatus = { capture: 'unset', pinClipboard: 'unset' }

  const bind = (accel: string, fn: () => void): HotkeyState => {
    if (!accel) return 'unset'
    try {
      // register() returns false when another app already owns the combo.
      return globalShortcut.register(accel, fn) ? 'ok' : 'taken'
    } catch (e) {
      console.warn(`hotkey ${accel} could not be registered:`, e)
      return 'invalid'
    }
  }

  status.capture = bind(hotkeyCapture, () => void runCapture())
  status.pinClipboard = bind(hotkeyPinClipboard, pinFromClipboard)
  setHotkeyStatus(status)

  const failed = Object.entries(status).filter(([, state]) => state === 'taken')
  if (failed.length) {
    console.warn(`hotkeys already owned by another app: ${failed.map(([k]) => k).join(', ')}`)
  }
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', (_event, argv) => {
    showMainWindow()
    void openPaths(imagePathsFromArgv(argv))
  })

  app.whenReady().then(() => {
    electronApp.setAppUserModelId('com.yc.image-editor')
    Menu.setApplicationMenu(null)

    app.on('browser-window-created', (_, window) => {
      optimizer.watchWindowShortcuts(window)
    })

    registerIpc(getMainWindow, { onHotkeysChanged: registerHotkeys })
    registerCaptureIpc()
    registerPinIpc()

    createWindow()
    createTray()
    registerHotkeys()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('before-quit', () => {
    quitting = true
  })

  app.on('will-quit', () => {
    globalShortcut.unregisterAll()
  })

  app.on('window-all-closed', () => {
    // Deliberately not quitting on Windows: the tray agent owns the lifetime.
    if (process.platform === 'darwin') return
    if (quitting || !getPreferences().getAll().minimizeToTray) app.quit()
  })
}
