import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// After a deploy, a tab left open asks for page files that no longer exist. Reload once to pick up the new version
// (at most once a minute, so a file that's really missing shows the error screen instead of reloading forever).
window.addEventListener('vite:preloadError', (event) => {
  try {
    if (Date.now() - Number(sessionStorage.getItem('reloadedForUpdate') ?? 0) < 60_000) return
    sessionStorage.setItem('reloadedForUpdate', String(Date.now()))
  } catch {
    return // no sessionStorage (private mode): leave it to the error screen's Reload button
  }
  event.preventDefault()
  location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
