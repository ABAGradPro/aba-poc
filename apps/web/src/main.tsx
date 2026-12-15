// =============================================================================
// main.tsx - the starting point of the GUI.
// Vite loads this first; it draws <App /> into the <div id="root"> of index.html.
// StrictMode runs extra checks while developing (it has no effect in a build).
// =============================================================================
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
