import { useMemo, useState } from 'react'
import { Bell, CheckCheck } from 'lucide-react'
import { useNotifications } from '../core/notifications/useNotifications'
import { Button } from '../components/common/Button'
import { Card, CardContent, CardHeader } from '../components/common/Card'
import { EmptyState } from '../components/common/EmptyState'
import { PageHeader } from '../components/common/PageHeader'
import { StatusBadge } from '../components/common/StatusBadge'

const SEVERITY_TONE = {
  success: 'success',
  warning: 'warning',
  danger: 'danger',
  info: 'info',
}

export function NotificationsPage() {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications()
  const [targetFilter, setTargetFilter] = useState('All')

  const departments = useMemo(() => {
    const unique = new Set(
      notifications
        .map((n) => String(n.targetDepartment || '').trim())
        .filter((dept) => dept && dept !== 'All')
    )
    return ['All', ...unique]
  }, [notifications])

  const filtered = useMemo(() => {
    if (targetFilter === 'All') return notifications
    return notifications.filter((item) => item.targetDepartment === targetFilter)
  }, [notifications, targetFilter])

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Core Shared Service"
        title="Cross-Module Notifications"
        subtitle="Central notification inbox showing demonstration alerts published by active modules (e.g., Entry Gate notifying Warehouse or QA)."
        actions={
          <Button
            variant="secondary"
            size="sm"
            disabled={unreadCount === 0}
            onClick={markAllAsRead}
          >
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </Button>
        }
      />

      <Card>
        <CardHeader
          title={`Alert Feed (${filtered.length})`}
          subtitle={`${unreadCount} unread notification${unreadCount === 1 ? '' : 's'} stored in localStorage.`}
          action={
            <div className="flex flex-wrap gap-1.5">
              {departments.map((dept) => (
                <button
                  key={dept}
                  type="button"
                  onClick={() => setTargetFilter(dept)}
                  className={`cursor-pointer rounded-lg border px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                    targetFilter === dept
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {dept}
                </button>
              ))}
            </div>
          }
        />
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <EmptyState
              title="No notifications for this filter"
              description="Register an incoming material or outgoing finished-goods dispatch in Entry Gate to generate a live department notification."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {filtered.map((item) => (
                <li
                  key={item.id}
                  className={`flex flex-col gap-3 px-4 py-2.5 sm:flex-row sm:items-start sm:justify-between ${
                    item.read ? 'bg-white' : 'bg-blue-50/30'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-blue-700">
                      <Bell className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13.5px] font-bold text-slate-900">
                          {item.title}
                        </span>
                        <StatusBadge tone={SEVERITY_TONE[item.severity] ?? 'info'}>
                          {item.targetDepartment}
                        </StatusBadge>
                        {!item.read && (
                          <span className="rounded-full bg-blue-700 px-2.5 py-0.5 text-[12px] font-bold text-white uppercase">
                            New
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-slate-600">
                        {item.message}
                      </p>
                      <p className="mt-1 text-[13px] text-slate-600">
                        Source: {item.sourceModule} •{' '}
                        {new Date(item.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>
                  {!item.read && (
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => markAsRead(item.id)}
                    >
                      Mark Read
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
