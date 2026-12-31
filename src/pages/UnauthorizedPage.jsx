import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, ShieldAlert } from 'lucide-react'
import { useAuth } from '../core/auth/useAuth'

export function UnauthorizedPage() {
  const { activeRole } = useAuth()
  const location = useLocation()

  const attemptedPath = location.state?.attemptedPath
  const requiredPermission = location.state?.requiredPermission

  return (
    <div className="flex min-h-[60vh] items-center justify-center py-8">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="mt-4 text-[13px] font-bold tracking-wider text-amber-700 uppercase">
          Access Restricted • Permission Guard
        </div>
        <h1 className="mt-1.5 text-[20px] font-bold tracking-tight text-slate-900">
          Module Permission Required
        </h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-slate-600">
          Your active role{' '}
          <strong className="text-slate-900">{activeRole?.label ?? 'Unknown'}</strong> does
          not hold the required permission to open{' '}
          {attemptedPath ? (
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] text-slate-800">
              {attemptedPath}
            </code>
          ) : (
            'this page'
          )}
          .
        </p>

        {requiredPermission && (
          <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-[12px] text-slate-600">
            Required permission key:{' '}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11.5px] font-semibold text-slate-900 border border-slate-200">
              {Array.isArray(requiredPermission)
                ? requiredPermission.join(', ')
                : requiredPermission}
            </code>
          </div>
        )}

        <p className="mt-4 text-[13.5px] text-slate-600">
          Use the <strong>Role</strong> switcher in the top header to switch to an authorized role.
        </p>

        <div className="mt-6 flex justify-center">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-[12.5px] font-semibold text-white transition-colors hover:bg-blue-800"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Return to Workspace
          </Link>
        </div>
      </div>
    </div>
  )
}
