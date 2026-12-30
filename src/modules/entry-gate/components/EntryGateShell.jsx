import { Outlet } from 'react-router-dom'
import { EntryGateProvider } from '../context/EntryGateProvider'

/**
 * Isolates Entry Gate state inside the module route tree so other future
 * modules never share or pollute Entry Gate's context.
 */
export function EntryGateShell() {
  return (
    <EntryGateProvider>
      <Outlet />
    </EntryGateProvider>
  )
}
