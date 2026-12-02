import { useState, type JSX, type KeyboardEvent } from 'react'

const MODIFIER_KEYS = new Set(['Control', 'Alt', 'Shift', 'Meta', 'OS'])

const NAMED_KEYS: Record<string, string> = {
  ' ': 'Space',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Enter: 'Return',
  Insert: 'Insert',
  Delete: 'Delete',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Backspace: 'Backspace',
  Tab: 'Tab'
}

/** Turn a keypress into an Electron accelerator, or null if it is unusable. */
function toAccelerator(event: KeyboardEvent<HTMLInputElement>): string | null {
  const key = event.key
  if (MODIFIER_KEYS.has(key)) return null

  const parts: string[] = []
  if (event.ctrlKey) parts.push('Ctrl')
  if (event.altKey) parts.push('Alt')
  if (event.shiftKey) parts.push('Shift')
  if (event.metaKey) parts.push('Super')

  const isFunctionKey = /^F([1-9]|1\d|2[0-4])$/.test(key)
  const name = NAMED_KEYS[key] ?? (key.length === 1 ? key.toUpperCase() : key)

  // A global hotkey without a modifier steals the key from every other app,
  // so only function keys are allowed to stand alone.
  if (parts.length === 0 && !isFunctionKey) return null

  parts.push(name)
  return parts.join('+')
}

export function HotkeyInput({
  value,
  onChange,
  invalidHint
}: {
  value: string
  onChange: (accelerator: string) => void
  invalidHint?: string
}): JSX.Element {
  const [hint, setHint] = useState<string | null>(null)

  return (
    <div className="hotkey-input">
      <input
        type="text"
        readOnly
        value={value || '未設定'}
        placeholder="按下組合鍵"
        onKeyDown={(event) => {
          event.preventDefault()
          event.stopPropagation()
          if (event.key === 'Backspace' || event.key === 'Delete') {
            setHint(null)
            onChange('')
            return
          }
          if (event.key === 'Escape') {
            event.currentTarget.blur()
            return
          }
          const accelerator = toAccelerator(event)
          if (!accelerator) {
            setHint('至少要加一個 Ctrl / Alt / Shift（功能鍵除外）')
            return
          }
          setHint(null)
          onChange(accelerator)
        }}
        onFocus={() => setHint('直接按下想用的組合鍵，Backspace 清除')}
        onBlur={() => setHint(null)}
      />
      {(hint || invalidHint) && <small className="hotkey-hint">{hint ?? invalidHint}</small>}
    </div>
  )
}
