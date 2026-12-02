// Browser-only preview of the editor UI (no Electron APIs).
// `npm run dev:web` serves the renderer in a plain browser so the canvas
// engine can be exercised without launching Electron. File open/save fall
// back to <input type="file"> and a download link — see src/renderer/src/bridge.ts.
import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  define: { __APP_VERSION__: JSON.stringify('dev-web') },
  resolve: {
    alias: { '@renderer': resolve(__dirname, 'src/renderer/src') }
  },
  server: { port: 5199, strictPort: true },
  plugins: [react()]
})
