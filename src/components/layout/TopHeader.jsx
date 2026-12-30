import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  RefreshCw,
  UserCheck,
} from 'lucide-react'
import { findNavigationMeta } from '../../app/navigation'
import { ROLE_LIST } from '../../core/auth/roles'
import { useAuth } from '../../core/auth/useAuth'
import { useNotifications } from '../../core/notifications/useNotifications'
import { APP_CONFIG } from '../../core/settings/appConfig'

function useOutsideClick(ref, isOpen, onClose) {
  useEffect(() => {
    if (!isOpen) return undefined
    function handlePointerDown(event) {
      if (ref.current && !ref.current.contains(event.target)) onClose()
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [ref, isOpen, onClose])
}

function formatRelative(iso) {
  const diffMins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`
  const diffHrs = Math.round(diffMins / 60)
  if (diffHrs < 24) return `${diffHrs}h ago`
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
}

export function TopHeader({ onOpenMobileMenu }) {
  const { activeRole, user, switchRole, logout } = useAuth()
  const { notifications, unreadCount, markAsRead } = useNotifications()
  const location = useLocation()
  const navigate = useNavigate()

  const [openMenu, setOpenMenu] = useState(null)
  const roleRef = useRef(null)
  const notifRef = useRef(null)
  const profileRef = useRef(null)

  useOutsideClick(roleRef, openMenu === 'role', () => setOpenMenu(null))
  useOutsideClick(notifRef, openMenu === 'notifications', () => setOpenMenu(null))
  useOutsideClick(profileRef, openMenu === 'profile', () => setOpenMenu(null))

  const navMeta = findNavigationMeta(location.pathname)

  const handleRoleSwitch = (roleId) => {
    switchRole(roleId)
    setOpenMenu(null)
    navigate('/dashboard', { replace: true })
  }

  const handleLogout = () => {
    setOpenMenu(null)
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <header className="no-print sticky top-0 z-30 flex h-[76px] shrink-0 items-center justify-between gap-4 border-b border-slate-300/80 bg-white px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-300 text-slate-800 transition-colors hover:bg-slate-100 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-6 w-6" />
        </button>

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-[17.5px]">
          <span className="hidden truncate font-medium text-slate-600 md:inline">
            {navMeta.sectionLabel}
          </span>
          <ChevronRight className="hidden h-4.5 w-4.5 shrink-0 text-slate-400 md:inline" />
          <span className="truncate font-bold text-slate-950">{navMeta.label}</span>
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        {/* Role switcher */}
        <div ref={roleRef} className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((curr) => (curr === 'role' ? null : 'role'))}
            className="flex min-h-[46px] cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-[15.5px] font-semibold text-slate-800 transition-colors hover:bg-white"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'role'}
          >
            <RefreshCw className="h-4.5 w-4.5 text-blue-700" aria-hidden="true" />
            <span className="hidden text-slate-600 sm:inline">Role:</span>
            <span className="font-bold text-slate-950">{activeRole?.shortLabel}</span>
            <ChevronDown className="h-4.5 w-4.5 text-slate-500" aria-hidden="true" />
          </button>

          {openMenu === 'role' && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-xl"
            >
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3.5">
                <div className="text-[15.5px] font-bold text-slate-950">Switch Demo Role</div>
                <div className="text-[14px] text-slate-600">Test permissions & department views</div>
              </div>
              <div className="p-2">
                {ROLE_LIST.map((role) => {
                  const isActive = role.id === activeRole?.id
                  return (
                    <button
                      key={role.id}
                      type="button"
                      role="menuitem"
                      onClick={() => handleRoleSwitch(role.id)}
                      className={`flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                        isActive ? 'bg-blue-50 text-blue-950' : 'text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className={`h-3 w-3 shrink-0 rounded-full ${role.accentDot}`} />
                        <div className="min-w-0">
                          <div className="truncate text-[16px] font-bold">{role.label}</div>
                          <div className="truncate text-[14px] text-slate-600">{role.demoUser.name}</div>
                        </div>
                      </div>
                      {isActive && <Check className="h-5 w-5 shrink-0 text-blue-700" />}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Notifications bell */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((curr) => (curr === 'notifications' ? null : 'notifications'))}
            className="relative flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-800 transition-colors hover:bg-slate-100"
            aria-label="Open notifications"
            aria-expanded={openMenu === 'notifications'}
          >
            <Bell className="h-5.5 w-5.5" aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-blue-700 px-1.5 text-[12.5px] font-bold text-white ring-2 ring-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {openMenu === 'notifications' && (
            <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-xl sm:w-[440px]">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                <span className="text-[16.5px] font-bold text-slate-950">Notifications</span>
                <span className="rounded-full bg-blue-50 px-3 py-0.5 text-[14px] font-bold text-blue-800">
                  {unreadCount} New
                </span>
              </div>
              <ul className="max-h-96 divide-y divide-slate-200 overflow-y-auto">
                {notifications.slice(0, 6).map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => markAsRead(item.id)}
                      className={`w-full cursor-pointer px-5 py-3.5 text-left transition-colors hover:bg-slate-50 ${
                        item.read ? 'opacity-80' : 'bg-blue-50/45'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[15.5px] font-bold text-slate-950">{item.title}</p>
                        {!item.read && (
                          <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-blue-700" />
                        )}
                      </div>
                      <p className="mt-1 text-[15px] leading-relaxed text-slate-700">{item.message}</p>
                      <div className="mt-1.5 flex items-center justify-between text-[13.5px] font-medium text-slate-500">
                        <span>{item.targetDepartment}</span>
                        <span>{formatRelative(item.createdAt)}</span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="border-t border-slate-200 bg-slate-50 px-5 py-3 text-right">
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null)
                    navigate('/notifications')
                  }}
                  className="cursor-pointer text-[15.5px] font-bold text-blue-700 hover:text-blue-900"
                >
                  View all alerts →
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Profile menu */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((curr) => (curr === 'profile' ? null : 'profile'))}
            className="flex cursor-pointer items-center gap-2.5 rounded-xl p-1.5 pr-2.5 transition-colors hover:bg-slate-100"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'profile'}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-[15px] font-bold text-white">
              {user?.initials}
            </div>
            <div className="hidden text-left leading-tight md:block">
              <div className="max-w-[170px] truncate text-[16px] font-bold text-slate-950">
                {user?.name}
              </div>
              <div className="max-w-[170px] truncate text-[14px] text-slate-600">
                {APP_CONFIG.siteCode}
              </div>
            </div>
            <ChevronDown className="hidden h-4.5 w-4.5 text-slate-500 md:block" />
          </button>

          {openMenu === 'profile' && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-72 overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-xl"
            >
              <div className="border-b border-slate-200 px-5 py-4">
                <div className="truncate text-[16.5px] font-bold text-slate-950">{user?.name}</div>
                <div className="truncate text-[14.5px] text-slate-700">{user?.title}</div>
                <div className="mt-2.5 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1 text-[14px] font-semibold text-slate-800">
                  <UserCheck className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  {activeRole?.label}
                </div>
              </div>
              <div className="p-2">
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  className="flex min-h-[48px] w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-[16px] font-bold text-rose-700 transition-colors hover:bg-rose-50"
                >
                  <LogOut className="h-5 w-5" aria-hidden="true" />
                  Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
