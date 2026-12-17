import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { useStore } from './store/store'
import { useTheme } from './store/theme'

// Applica subito tema + accento salvati (prima del primo render, niente "flash").
const theme = useTheme.getState()
theme.setAccent(useStore.getState().settings.accent)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
