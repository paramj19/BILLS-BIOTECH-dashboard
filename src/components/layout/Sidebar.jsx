import { NavLink } from 'react-router-dom'
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { usePermission } from '../../core/permissions/usePermission'
import { BrandLogo } from '../common/BrandLogo'
import { IconResolver } from '../common/IconResolver'
import { buildNavigationForPermissions } from '../../app/navigation'

function SidebarNavContent({ collapsed, onNavigate }) {
  const { can } = usePermission()
  const { sections } = buildNavigationForPermissions(can)

  return (
    <nav className="flex-1 overflow-y-auto px-2.5 py-3.5" aria-label="Main navigation">
      <div className="space-y-4">
        {sections.map((section) => (
          <div key={section.id}>
            {!collapsed ? (
              <div className="mb-1.5 px-3 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                {section.label}
              </div>
            ) : (
              <div className="mx-auto mb-1.5 h-px w-6 bg-slate-200" aria-hidden="true" />
            )}

            <ul className="space-y-0.5">
              {section.items.map((item) => (
                <li key={item.id}>
                  <NavLink
                    to={item.path}
                    end={Boolean(item.end)}
                    onClick={onNavigate}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `group relative flex min-h-[38px] items-center gap-2.5 rounded-lg px-3 py-2 text-[14px] font-medium transition-colors ${
                        collapsed ? 'justify-center px-0' : ''
                      } ${
                        isActive
                          ? 'bg-blue-50 font-semibold text-blue-900'
                          : 'text-slate-800 hover:bg-slate-100 hover:text-slate-950'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <span
                            className="absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r bg-blue-700"
                            aria-hidden="true"
                          />
                        )}
                        <IconResolver
                          name={item.icon}
                          className={`h-4.5 w-4.5 shrink-0 transition-colors ${
                            isActive
                              ? 'text-blue-700'
                              : 'text-slate-500 group-hover:text-slate-700'
                          }`}
                        />
                        {!collapsed && (
                          <span className="truncate flex-1">{item.label}</span>
                        )}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  )
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) {
  return (
    <>
      <aside
        className={`no-print hidden shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 lg:flex ${
          collapsed ? 'w-[68px]' : 'w-[260px]'
        }`}
      >
        <div
          className={`flex h-[64px] shrink-0 items-center border-b border-slate-200 px-3.5 ${
            collapsed ? 'justify-center px-2' : 'justify-between'
          }`}
        >
          <BrandLogo compact={collapsed} />
          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="flex h-8.5 w-8.5 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              <PanelLeftClose className="h-4.5 w-4.5" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center border-b border-slate-200 py-1.5">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="flex h-8.5 w-8.5 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <PanelLeftOpen className="h-4.5 w-4.5" />
            </button>
          </div>
        )}

        <SidebarNavContent collapsed={collapsed} />
      </aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-[272px] max-w-[90vw] flex-col border-r border-slate-200 bg-white shadow-2xl">
            <div className="flex h-[64px] shrink-0 items-center justify-between border-b border-slate-200 px-3.5">
              <BrandLogo />
              <button
                type="button"
                onClick={onCloseMobile}
                className="flex h-8.5 w-8.5 cursor-pointer items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <SidebarNavContent collapsed={false} onNavigate={onCloseMobile} />
          </aside>
        </div>
      )}
    </>
  )
}
