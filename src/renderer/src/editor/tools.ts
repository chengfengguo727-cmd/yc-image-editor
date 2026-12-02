import type { IconName } from '../components/Icon'
import { useEditor } from '../state/store'
import type { ToolId } from './types'

export interface ToolDef {
  id: ToolId
  icon: IconName
  label: string
  key: string
  /** Close a visual group after this tool. */
  divider?: boolean
}

export const TOOLS: ToolDef[] = [
  { id: 'select', icon: 'select', label: '選取 / 移動', key: 'V', divider: true },
  { id: 'rect', icon: 'rect', label: '矩形', key: 'R' },
  { id: 'ellipse', icon: 'ellipse', label: '橢圓', key: 'O' },
  { id: 'line', icon: 'line', label: '直線', key: 'L' },
  { id: 'arrow', icon: 'arrow', label: '箭頭', key: 'A' },
  { id: 'arrowUp', icon: 'arrowUp', label: '向上箭頭標記', key: 'U' },
  { id: 'arrowDown', icon: 'arrowDown', label: '向下箭頭標記', key: 'D', divider: true },
  { id: 'pen', icon: 'pen', label: '畫筆', key: 'P' },
  { id: 'marker', icon: 'marker', label: '螢光筆', key: 'H' },
  { id: 'text', icon: 'text', label: '文字', key: 'T' },
  { id: 'step', icon: 'step', label: '序號標記', key: 'N', divider: true },
  { id: 'mosaic', icon: 'mosaic', label: '馬賽克', key: 'M' },
  { id: 'blur', icon: 'blur', label: '模糊', key: 'B' },
  { id: 'eraser', icon: 'eraser', label: '橡皮擦（擦掉標註）', key: 'E', divider: true },
  { id: 'crop', icon: 'crop', label: '裁切', key: 'C' },
  { id: 'eyedropper', icon: 'eyedropper', label: '色彩選取器', key: 'I' }
]

/** Select a tool, applying the defaults that make it behave as expected. */
export function pickTool(tool: ToolId): void {
  const { setStyle, setTool } = useEditor.getState()
  if (tool === 'arrow') setStyle({ arrowEnd: true, dashed: false })
  if (tool === 'line') setStyle({ arrowEnd: false, arrowStart: false })
  if (tool === 'arrowUp') setStyle({ arrowDirection: 'up' })
  if (tool === 'arrowDown') setStyle({ arrowDirection: 'down' })
  setTool(tool)
}
