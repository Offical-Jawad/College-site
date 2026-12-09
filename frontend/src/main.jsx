import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import LoadingScreen from './components/LoadingScreen.jsx'
import './index.css'
import './styles/StitchMotion.css'
import './styles/PortalMotionFX.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <LoadingScreen>
        <App />
      </LoadingScreen>
    </BrowserRouter>
  </React.StrictMode>
)
