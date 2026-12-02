import type { JSX } from 'react'

export type IconName =
  | 'select'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'pen'
  | 'marker'
  | 'text'
  | 'step'
  | 'mosaic'
  | 'blur'
  | 'eraser'
  | 'crop'
  | 'eyedropper'
  | 'open'
  | 'save'
  | 'saveAs'
  | 'copy'
  | 'paste'
  | 'capture'
  | 'pin'
  | 'undo'
  | 'redo'
  | 'rotateLeft'
  | 'rotateRight'
  | 'flipH'
  | 'flipV'
  | 'resize'
  | 'trash'
  | 'help'
  | 'zoomIn'
  | 'zoomOut'
  | 'fit'
  | 'close'
  | 'plus'
  | 'front'
  | 'back'
  | 'settings'
  | 'arrowUp'
  | 'arrowDown'

const SHAPES: Record<IconName, JSX.Element> = {
  select: <path d="M5.5 3.2l13 6.6-5.6 1.6-1.7 5.7z" fill="currentColor" stroke="none" />,
  rect: <rect x="3.5" y="6" width="17" height="12" rx="1.5" />,
  ellipse: <ellipse cx="12" cy="12" rx="8.5" ry="6.5" />,
  line: <path d="M5 19L19 5" />,
  arrow: (
    <>
      <path d="M5 19L18.5 5.5" />
      <path d="M12 5h7v7" />
    </>
  ),
  pen: (
    <>
      <path d="M4 20l4.2-1 9.3-9.3-3.2-3.2L5 15.8z" />
      <path d="M14.3 6.5l3.2 3.2" />
    </>
  ),
  marker: (
    <>
      <path d="M7 14.5l5.5-5.5 3.5 3.5-5.5 5.5H7z" />
      <path d="M14.5 6.5l3 3" />
      <path d="M4 21h9" />
    </>
  ),
  text: (
    <>
      <path d="M5 6.5V5h14v1.5" />
      <path d="M12 5v14" />
      <path d="M9 19h6" />
    </>
  ),
  step: (
    <>
      <circle cx="12" cy="12" r="8" />
      <text
        x="12"
        y="15.6"
        textAnchor="middle"
        fontSize="10"
        fontWeight="700"
        fill="currentColor"
        stroke="none"
      >
        1
      </text>
    </>
  ),
  mosaic: (
    <>
      <rect x="4" y="4" width="5" height="5" />
      <rect x="15" y="4" width="5" height="5" />
      <rect x="9.5" y="9.5" width="5" height="5" />
      <rect x="4" y="15" width="5" height="5" />
      <rect x="15" y="15" width="5" height="5" />
    </>
  ),
  blur: (
    <>
      <circle cx="12" cy="12" r="8.2" strokeDasharray="2.4 2.6" />
      <circle cx="12" cy="12" r="4" />
    </>
  ),
  eraser: (
    <>
      <path d="M9 17.5L4.5 13 12 5.5l4.5 4.5z" />
      <path d="M9 17.5h10" />
    </>
  ),
  crop: (
    <>
      <path d="M6.5 2.5v15h15" />
      <path d="M2.5 6.5h15v15" />
    </>
  ),
  eyedropper: (
    <>
      <path d="M15.5 4.5l4 4" />
      <path d="M13.5 6.5L5 15v4h4l8.5-8.5z" />
    </>
  ),
  open: (
    <path d="M3 7.5A1.5 1.5 0 014.5 6H9l2 2h8.5A1.5 1.5 0 0121 9.5v8A1.5 1.5 0 0119.5 19h-15A1.5 1.5 0 013 17.5z" />
  ),
  save: (
    <>
      <path d="M4.5 4.5h11.5L19.5 8v11.5h-15z" />
      <path d="M8 4.5v5h7v-5" />
      <rect x="8" y="13" width="8" height="6.5" />
    </>
  ),
  saveAs: (
    <>
      <path d="M4.5 4.5h9.5l3 3v4" />
      <path d="M4.5 4.5v15h6" />
      <path d="M7.5 4.5v4.5h5.5V4.5" />
      <path d="M13.5 21h2.5l5.5-5.5-2.5-2.5L13.5 18.5z" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11" height="11" rx="1.5" />
      <path d="M15.5 5.5h-11v11" />
    </>
  ),
  paste: (
    <>
      <path d="M9 4.5H6.5A1.5 1.5 0 005 6v13a1.5 1.5 0 001.5 1.5h11A1.5 1.5 0 0019 19V6a1.5 1.5 0 00-1.5-1.5H15" />
      <rect x="9" y="2.8" width="6" height="3.6" rx="1" />
    </>
  ),
  capture: (
    <>
      <path d="M4 8.5V4h4.5" />
      <path d="M15.5 4H20v4.5" />
      <path d="M20 15.5V20h-4.5" />
      <path d="M8.5 20H4v-4.5" />
      <rect x="9" y="9" width="6" height="6" />
    </>
  ),
  pin: (
    <>
      <path d="M9.5 3h5l-.8 6 3.8 3.5H6.5L10.3 9z" />
      <path d="M12 12.5V21" />
    </>
  ),
  undo: (
    <>
      <path d="M5 8h9.5a4.5 4.5 0 110 9H9" />
      <path d="M8 5L5 8l3 3" />
    </>
  ),
  redo: (
    <>
      <path d="M19 8H9.5a4.5 4.5 0 100 9H15" />
      <path d="M16 5l3 3-3 3" />
    </>
  ),
  rotateLeft: (
    <>
      <rect x="6" y="10" width="12" height="10.5" rx="1.5" />
      <path d="M9 6.6A7 7 0 003.6 12.6" />
      <path d="M12.6 3.9L8.2 6.4l2.5 4.3z" fill="currentColor" stroke="none" />
    </>
  ),
  rotateRight: (
    <>
      <rect x="6" y="10" width="12" height="10.5" rx="1.5" />
      <path d="M15 6.6A7 7 0 0120.4 12.6" />
      <path d="M11.4 3.9l4.4 2.5-2.5 4.3z" fill="currentColor" stroke="none" />
    </>
  ),
  flipH: (
    <>
      <path d="M12 3v18" strokeDasharray="2.5 2.5" />
      <path d="M9.5 7L4 12l5.5 5z" />
      <path d="M14.5 7L20 12l-5.5 5z" />
    </>
  ),
  flipV: (
    <>
      <path d="M3 12h18" strokeDasharray="2.5 2.5" />
      <path d="M7 9.5L12 4l5 5.5z" />
      <path d="M7 14.5L12 20l5-5.5z" />
    </>
  ),
  resize: (
    <>
      <path d="M4 14v6h6" />
      <path d="M20 10V4h-6" />
      <path d="M4.5 19.5L19.5 4.5" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16" />
      <path d="M9.5 7V4h5v3" />
      <path d="M6.5 7l1 13h9l1-13" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.4a2.5 2.5 0 114 2.1c-.9.7-1.6 1.2-1.6 2.5" />
      <circle cx="12" cy="17.4" r="0.7" fill="currentColor" stroke="none" />
    </>
  ),
  zoomIn: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L21 21" />
      <path d="M10.5 7.5v6M7.5 10.5h6" />
    </>
  ),
  zoomOut: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L21 21" />
      <path d="M7.5 10.5h6" />
    </>
  ),
  fit: (
    <>
      <path d="M4 9V4h5" />
      <path d="M15 4h5v5" />
      <path d="M20 15v5h-5" />
      <path d="M9 20H4v-5" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  front: (
    <>
      <rect x="4" y="4" width="11" height="11" rx="1.5" strokeDasharray="2.5 2.5" />
      <rect x="9" y="9" width="11" height="11" rx="1.5" />
    </>
  ),
  back: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="1.5" strokeDasharray="2.5 2.5" />
      <rect x="4" y="4" width="11" height="11" rx="1.5" />
    </>
  ),
  arrowUp: (
    <path
      d="M12 3l7.5 8.2h-4.3V21H8.8v-9.8H4.5z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  ),
  arrowDown: (
    <path
      d="M12 21l7.5-8.2h-4.3V3H8.8v9.8H4.5z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21" />
      <path d="M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M18.4 5.6l-1.7 1.7M7.3 16.7l-1.7 1.7" />
    </>
  )
}

export function Icon({ name, size = 18 }: { name: IconName; size?: number }): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {SHAPES[name]}
    </svg>
  )
}
