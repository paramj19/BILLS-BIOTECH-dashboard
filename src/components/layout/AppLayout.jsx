import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { APP_CONFIG } from '../../core/settings/appConfig'
import { ToastContainer } from '../common/ToastContainer'
import { Sidebar } from './Sidebar'
import { TopHeader } from './TopHeader'

export function AppLayout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader onOpenMobileMenu={() => setMobileMenuOpen(true)} />

        <main className="mx-auto w-full max-w-[1560px] flex-1 px-4 py-4 sm:px-5 lg:px-6">
          <Outlet />
        </main>

        <footer className="no-print border-t border-slate-300/80 bg-white px-4 py-3 text-[12.5px] text-slate-700 sm:px-5 lg:px-6">
          <div className="mx-auto flex max-w-[1560px] flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <span>
              <strong className="font-semibold text-slate-700">{APP_CONFIG.companyName}</strong>{' '}
              Management System • Modular Architecture ({APP_CONFIG.version})
            </span>
            <span>{APP_CONFIG.environmentLabel}</span>
          </div>
        </footer>
      </div>

      <ToastContainer />
    </div>
  )
}
