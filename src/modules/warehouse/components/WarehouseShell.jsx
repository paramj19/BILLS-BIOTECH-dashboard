import { Outlet } from 'react-router-dom'
import { WarehouseProvider } from '../context/WarehouseProvider'

/**
 * Isolates Warehouse state inside the /warehouse route subtree.
 */
export function WarehouseShell() {
  return (
    <WarehouseProvider>
      <Outlet />
    </WarehouseProvider>
  )
}
