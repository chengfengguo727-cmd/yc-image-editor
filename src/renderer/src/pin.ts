/**
 * Pin-to-screen window: a frameless always-on-top copy of an image.
 * Plain DOM on purpose — this window should start instantly and stay tiny.
 */
import './assets/pin.css'

const api = window.api
const root = document.getElementById('pin-root')!
const img = document.createElement('img')
img.className = 'pin-image'
img.draggable = false
root.appendChild(img)

const badge = document.createElement('div')
badge.className = 'pin-badge'
root.appendChild(badge)

let dataUrl = ''
let naturalWidth = 0
let naturalHeight = 0
let zoom = 1
let opacity = 1

function showBadge(text: string): void {
  badge.textContent = text
  badge.classList.add('is-visible')
  window.clearTimeout(Number(badge.dataset.timer ?? 0))
  badge.dataset.timer = String(window.setTimeout(() => badge.classList.remove('is-visible'), 900))
}

function applyZoom(next: number): void {
  zoom = Math.min(8, Math.max(0.1, next))
  api?.pin.resize({
    width: Math.round(naturalWidth * zoom),
    height: Math.round(naturalHeight * zoom)
  })
  showBadge(`${Math.round(zoom * 100)}%`)
}

async function copyToClipboard(): Promise<void> {
  if (!dataUrl) return
  const ok = await api?.clipboard.writeImage(dataUrl)
  showBadge(ok ? '已複製' : '複製失敗')
}

async function saveToDisk(): Promise<void> {
  if (!api || !dataUrl) return
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const target = await api.image.saveDialog({ defaultName: `pin-${stamp}.png`, format: 'png' })
  if (!target) return
  const blob = await (await fetch(dataUrl)).blob()
  const result = await api.image.write(target, new Uint8Array(await blob.arrayBuffer()))
  showBadge(result.ok ? '已儲存' : '儲存失敗')
}

function handleAction(action: string): void {
  switch (action) {
    case 'copy':
      void copyToClipboard()
      break
    case 'save':
      void saveToDisk()
      break
    case 'edit':
      api?.pin.edit(dataUrl)
      break
    case 'reset-zoom':
      applyZoom(1)
      break
  }
}

api?.pin.onData((payload) => {
  dataUrl = payload.dataUrl
  img.onload = () => {
    naturalWidth = img.naturalWidth
    naturalHeight = img.naturalHeight
    // Never open larger than the screen it lands on.
    const maxW = window.screen.availWidth * 0.9
    const maxH = window.screen.availHeight * 0.9
    const fit = Math.min(1, maxW / naturalWidth, maxH / naturalHeight)
    applyZoom(fit)
  }
  img.src = payload.dataUrl
})

api?.pin.onAction(handleAction)

window.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault()
    if (event.shiftKey) {
      opacity = Math.min(1, Math.max(0.2, opacity + (event.deltaY < 0 ? 0.05 : -0.05)))
      api?.pin.opacity(opacity)
      showBadge(`透明度 ${Math.round(opacity * 100)}%`)
      return
    }
    applyZoom(zoom * (event.deltaY < 0 ? 1.1 : 1 / 1.1))
  },
  { passive: false }
)

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') api?.pin.close()
  else if (event.key === 'Enter') api?.pin.edit(dataUrl)
  else if (event.ctrlKey && event.key.toLowerCase() === 'c') void copyToClipboard()
  else if (event.ctrlKey && event.key.toLowerCase() === 's') void saveToDisk()
  else if (event.ctrlKey && event.key === '0') applyZoom(1)
})

window.addEventListener('contextmenu', (event) => {
  event.preventDefault()
  api?.pin.menu()
})

// Double-click closes, matching the habit from other pinning tools.
window.addEventListener('dblclick', () => api?.pin.close())
