import { bridge } from './bridge'
import { flatten } from './editor/render'
import {
  blankCanvas,
  canvasFromSource,
  canvasToBlob,
  canvasToDataUrl,
  formatFromPath,
  type ExportFormat
} from './editor/image'
import { useEditor } from './state/store'

function baseName(name: string): string {
  return name.replace(/\.[^./\\]+$/, '')
}

function timestampName(): string {
  const now = new Date()
  const pad = (v: number): string => String(v).padStart(2, '0')
  return `image-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

/** base + annotations, at the image's own resolution. */
export function flattenCurrent(): HTMLCanvasElement | null {
  const { base, shapes, effects } = useEditor.getState()
  if (!base) return null
  effects.setBase(base)
  return flatten(base, shapes, effects)
}

/** Pull the recent-files list back from the host after it changed. */
async function refreshPrefs(): Promise<void> {
  useEditor.getState().setPrefs(await bridge.getPrefs())
}

export async function loadImage(dataUrl: string, name: string, path: string | null): Promise<void> {
  const state = useEditor.getState()
  try {
    const canvas = await canvasFromSource(dataUrl)
    state.setImage(canvas, name, path)
    bridge.setTitle(`${name} — YC Image Editor`)
    if (path) void refreshPrefs()
  } catch (e) {
    state.setStatus(e instanceof Error ? e.message : '載入圖片失敗', 'error')
  }
}

export async function openFiles(): Promise<void> {
  const files = await bridge.openImages()
  if (!files?.length) return
  const first = files[0]
  await loadImage(first.dataUrl, first.name, first.path ?? null)
  if (files.length > 1) {
    useEditor.getState().setStatus(`已開啟 ${first.name}（一次只能編輯一張）`, 'info')
  }
}

export function newBlank(width = 1280, height = 720): void {
  useEditor.getState().setImage(blankCanvas(width, height, '#ffffff'), '未命名', null)
}

export async function saveImage(forceDialog: boolean): Promise<void> {
  const state = useEditor.getState()
  const canvas = flattenCurrent()
  if (!canvas) return
  const path = forceDialog ? null : state.filePath
  const format: ExportFormat = path ? formatFromPath(path) : state.exportFormat
  const defaultName = `${baseName(state.fileName === '未命名' ? timestampName() : state.fileName)}.${format === 'jpg' ? 'jpg' : format}`
  try {
    const result = await bridge.saveImage({
      defaultName,
      format,
      path,
      encode: (chosen) => canvasToBlob(canvas, chosen, state.prefs.jpegQuality)
    })
    if (!result.saved) return
    if (result.path) {
      const name = result.path.split(/[\\/]/).pop() ?? defaultName
      state.markSaved(name, result.path)
      bridge.setTitle(`${name} — YC Image Editor`)
      state.setStatus(`已儲存 ${result.path}`, 'success')
      void refreshPrefs()
    } else {
      state.setStatus(`已下載 ${defaultName}`, 'success')
    }
  } catch (e) {
    state.setStatus(e instanceof Error ? e.message : '儲存失敗', 'error')
  }
}

export async function copyImage(): Promise<void> {
  const state = useEditor.getState()
  const canvas = flattenCurrent()
  if (!canvas) return
  const ok = await bridge.writeClipboardImage(canvasToDataUrl(canvas, 'png'))
  state.setStatus(ok ? '已複製到剪貼簿' : '複製失敗', ok ? 'success' : 'error')
}

export async function pasteImage(): Promise<void> {
  const state = useEditor.getState()
  const dataUrl = await bridge.readClipboardImage()
  if (!dataUrl) {
    state.setStatus('剪貼簿裡沒有圖片', 'error')
    return
  }
  await loadImage(dataUrl, `${timestampName()}.png`, null)
  state.setStatus('已貼上剪貼簿圖片', 'success')
}

export async function captureScreen(): Promise<void> {
  const state = useEditor.getState()
  if (!bridge.captureSupported) {
    state.setStatus('螢幕截圖只在桌面版可用', 'error')
    return
  }
  const dataUrl = await bridge.captureRegion()
  if (!dataUrl) return
  await loadImage(dataUrl, `${timestampName()}.png`, null)
}

export async function pinCurrent(): Promise<void> {
  const state = useEditor.getState()
  if (!bridge.pinSupported) {
    state.setStatus('釘圖只在桌面版可用', 'error')
    return
  }
  const canvas = flattenCurrent()
  if (!canvas) return
  await bridge.pin(canvasToDataUrl(canvas, 'png'))
  state.setStatus('已釘在螢幕上', 'success')
}

/** Open one of the paths from the recent-files list. */
export async function openRecent(path: string): Promise<void> {
  const image = await bridge.readImage(path)
  if (!image) {
    useEditor.getState().setStatus('檔案已經不在了，可能被搬走或刪掉', 'error')
    return
  }
  await loadImage(image.dataUrl, image.name, image.path ?? null)
}

export async function clearRecent(): Promise<void> {
  await bridge.clearRecent()
  useEditor.getState().setPrefs(await bridge.getPrefs())
}

/** Accepts files dropped on the window. */
export async function loadDroppedFile(file: File): Promise<void> {
  if (!file.type.startsWith('image/')) {
    useEditor.getState().setStatus('只能拖入圖片檔', 'error')
    return
  }
  const dataUrl = await new Promise<string>((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.readAsDataURL(file)
  })
  const path = bridge.pathForFile(file)
  await loadImage(dataUrl, file.name, path)
}
