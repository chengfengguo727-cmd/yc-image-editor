import type { JSX } from 'react'
import { Icon } from './Icon'
import { useEditor } from '../state/store'
import { TOOLS, pickTool } from '../editor/tools'

export function Toolbar(): JSX.Element {
  const tool = useEditor((s) => s.tool)
  const hasImage = useEditor((s) => s.base !== null)

  return (
    <nav className="toolbar" aria-label="工具">
      {TOOLS.map((item) => (
        <div key={item.id} className={item.divider ? 'tool-group-end' : undefined}>
          <button
            type="button"
            className={`tool-button${tool === item.id ? ' is-active' : ''}`}
            title={`${item.label} (${item.key})`}
            aria-label={item.label}
            aria-pressed={tool === item.id}
            disabled={!hasImage}
            onClick={() => pickTool(item.id)}
          >
            <Icon name={item.icon} size={20} />
          </button>
        </div>
      ))}
    </nav>
  )
}
