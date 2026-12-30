import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from '../core/auth/AuthProvider'
import { NotificationProvider } from '../core/notifications/NotificationProvider'
import { AppRoutes } from './AppRoutes'

function App() {
  return (
    <AuthProvider>
      <NotificationProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </NotificationProvider>
    </AuthProvider>
  )
}

export default App
