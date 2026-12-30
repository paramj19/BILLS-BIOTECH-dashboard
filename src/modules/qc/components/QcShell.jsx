import { Outlet } from 'react-router-dom'
import { QcProvider } from '../context/QcProvider'

/**
 * Isolates QC state strictly inside the /qc route subtree.
 */
export function QcShell() {
  return (
    <QcProvider>
      <Outlet />
    </QcProvider>
  )
}
