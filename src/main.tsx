import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { WeglotProvider } from '@weglot/translate-react/react'
import './index.css'
import './admin.css'
import './genealogy.css'
import './lms.css'
import './portals.css'
import App from './App.tsx'
import { initAdminTheme } from '@/lib/admin-theme'
import { initI18n } from '@/lib/i18n'

initAdminTheme()
initI18n()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WeglotProvider>
      <App />
    </WeglotProvider>
  </StrictMode>,
)
