import { BrowserWindow, Menu, ipcMain, screen } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'

const pinWindows = new Set<BrowserWindow>()

let editorWindowGetter: () => BrowserWindow | null = () => null

/** Snipaste-style "pin to screen": a frameless always-on-top image window. */
export function createPinWindow(dataUrl: string, getMainWindow: () => BrowserWindow | null): void {
  editorWindowGetter = getMainWindow
  const cursor = screen.getCursorScreenPoint()
  const display = screen.getDisplayNearestPoint(cursor)
  const area = display.workArea

  const win = new BrowserWindow({
    width: 480,
    height: 320,
    x: Math.round(area.x + area.width / 2 - 240),
    y: Math.round(area.y + area.height / 2 - 160),
    frame: false,
    show: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })
  win.setAlwaysOnTop(true, 'floating')
  pinWindows.add(win)
  win.on('closed', () => pinWindows.delete(win))

  win.webContents.once('did-finish-load', () => {
    win.webContents.send('pin:data', { dataUrl, workArea: area })
  })
  win.once('ready-to-show', () => win.show())

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/pin.html`)
  } else {
    win.loadFile(join(__dirname, '../renderer/pin.html'))
  }
}

export function closeAllPins(): void {
  for (const win of [...pinWindows]) {
    if (!win.isDestroyed()) win.close()
  }
}

export function registerPinIpc(): void {
  ipcMain.on('pin:close', (e) => {
    BrowserWindow.fromWebContents(e.sender)?.close()
  })

  ipcMain.on('pin:resize', (e, size: { width: number; height: number }) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    if (!win || win.isDestroyed()) return
    const bounds = win.getBounds()
    const width = Math.max(48, Math.round(size.width))
    const height = Math.max(48, Math.round(size.height))
    // Grow/shrink around the window centre so zooming feels anchored.
    win.setBounds({
      x: Math.round(bounds.x + (bounds.width - width) / 2),
      y: Math.round(bounds.y + (bounds.height - height) / 2),
      width,
      height
    })
  })

  ipcMain.on('pin:opacity', (e, value: number) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    if (!win || win.isDestroyed()) return
    win.setOpacity(Math.min(1, Math.max(0.2, value)))
  })

  ipcMain.on('pin:edit', (e, dataUrl: string) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const main = editorWindowGetter()
    if (main && !main.isDestroyed()) {
      if (main.isMinimized()) main.restore()
      main.show()
      main.focus()
      main.webContents.send('editor:load-image', { dataUrl, name: 'pin.png' })
    }
    win?.close()
  })

  ipcMain.on('pin:menu', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    if (!win || win.isDestroyed()) return
    const menu = Menu.buildFromTemplate([
      { label: '複製 (Ctrl+C)', click: () => e.sender.send('pin:action', 'copy') },
      { label: '另存新檔 (Ctrl+S)', click: () => e.sender.send('pin:action', 'save') },
      { label: '在編輯器開啟 (Enter)', click: () => e.sender.send('pin:action', 'edit') },
      { type: 'separator' },
      { label: '實際大小 (Ctrl+0)', click: () => e.sender.send('pin:action', 'reset-zoom') },
      { type: 'separator' },
      { label: '關閉 (Esc)', click: () => win.close() }
    ])
    menu.popup({ window: win })
  })
}
