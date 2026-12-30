import { Outlet } from 'react-router-dom'
import { QaProvider } from '../context/QaProvider'

/**
 * Isolates QA state strictly inside the /qa route subtree.
 */
export function QaShell() {
  return (
    <QaProvider>
      <Outlet />
    </QaProvider>
  )
}
