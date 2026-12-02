import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './assets/base.css'
import './assets/app.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
