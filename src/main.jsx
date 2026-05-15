import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RegionProvider } from './context/RegionContext.jsx'
import App from './App.jsx'
import './styles/app.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RegionProvider>
      <App />
    </RegionProvider>
  </StrictMode>
)
