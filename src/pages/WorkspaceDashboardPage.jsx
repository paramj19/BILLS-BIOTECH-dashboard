import { Link } from 'react-router-dom'
import { ArrowRight, Bell, ShieldCheck } from 'lucide-react'
import { getEnabledModules } from '../app/moduleRegistry'
import { useAuth } from '../core/auth/useAuth'
import { useNotifications } from '../core/notifications/useNotifications'
import { usePermission } from '../core/permissions/usePermission'
import { APP_CONFIG } from '../core/settings/appConfig'
import { Card, CardContent, CardHeader } from '../components/common/Card'
import { IconResolver } from '../components/common/IconResolver'
import { PageHeader } from '../components/common/PageHeader'
import { StatusBadge } from '../components/common/StatusBadge'

export function WorkspaceDashboardPage() {
  const { activeRole, user } = useAuth()
  const { canAny } = usePermission()
  const { unreadCount, notifications } = useNotifications()

  const enabledModules = getEnabledModules().filter((mod) =>
    canAny(mod.requiredPermissions)
  )

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={APP_CONFIG.companyName}
        badges={
          activeRole && (
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-[12.5px] font-semibold ${activeRole.badgeClass}`}
            >
              <span className={`h-2.5 w-2.5 rounded-full ${activeRole.accentDot}`} />
              {activeRole.label}
            </span>
          )
        }
        title={`Welcome, ${user?.name ?? 'User'}`}
        subtitle="Open a department below to get started."
        actions={
          <Link
            to="/notifications"
            className="inline-flex min-h-[36px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[13.5px] font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50"
          >
            <Bell className="h-5 w-5 text-blue-700" />
            Alerts ({unreadCount})
          </Link>
        }
      />

      {/* Department shortcuts — show ONLY modules this user can access */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {enabledModules.length === 0 ? (
          <Card className="p-4 md:col-span-2 xl:col-span-3">
            <div className="flex items-start gap-3 text-[14px] text-slate-700">
              <ShieldCheck className="mt-1 h-6 w-6 shrink-0 text-blue-700" />
              <p>
                No operational modules are assigned to <strong>{activeRole?.label}</strong> yet.
                Check <strong>Alerts</strong> for cross-department updates or switch roles in the top bar.
              </p>
            </div>
          </Card>
        ) : (
          enabledModules.map((mod) => (
            <Link
              key={mod.id}
              to={mod.basePath}
              className="group flex flex-col justify-between rounded-xl border border-slate-300 bg-white p-4 shadow-xs transition-all hover:border-blue-600 hover:bg-blue-50/30"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <IconResolver name={mod.icon} className="h-6.5 w-6.5" />
                </div>
                <ArrowRight className="h-5.5 w-5.5 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-blue-700" />
              </div>

              <div className="mt-5">
                <h2 className="text-[17px] font-bold text-slate-950">{mod.name}</h2>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-600">
                  {mod.description}
                </p>
              </div>
            </Link>
          ))
        )}
      </section>

      {/* Compact Recent Alerts */}
      <Card>
        <CardHeader
          title="Recent Alerts"
          action={
            <Link
              to="/notifications"
              className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-blue-700 hover:text-blue-900"
            >
              View all
              <ArrowRight className="h-4.5 w-4.5" />
            </Link>
          }
        />
        <CardContent className="p-0">
          <ul className="divide-y divide-slate-200">
            {notifications.slice(0, 4).map((item) => (
              <li key={item.id} className="px-4 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold text-slate-950">
                    {item.title}
                  </span>
                  <StatusBadge tone={item.read ? 'neutral' : 'info'}>
                    {item.targetDepartment}
                  </StatusBadge>
                </div>
                <p className="mt-1 text-[13px] text-slate-600">{item.message}</p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
