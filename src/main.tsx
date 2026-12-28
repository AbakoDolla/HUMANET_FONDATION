import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { WeglotProvider } from '@weglot/translate-react/react'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WeglotProvider>
      <App />
    </WeglotProvider>
  </StrictMode>,
)
