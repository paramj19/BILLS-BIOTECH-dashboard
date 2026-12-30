import { Link } from 'react-router-dom'
import { ArrowLeft, FileQuestion } from 'lucide-react'
import { useAuth } from '../core/auth/useAuth'

export function NotFoundPage() {
  const { isAuthenticated } = useAuth()

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
          <FileQuestion className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="mt-4 text-[11.5px] font-semibold tracking-wider text-blue-700 uppercase">
          Error 404
        </p>
        <h1 className="mt-1.5 text-[22px] font-semibold tracking-tight text-slate-900">
          Page Not Found
        </h1>
        <p className="mt-2 text-[15.5px] text-slate-600">
          The requested route does not exist in the Bills Biotech Management System.
        </p>
        <Link
          to={isAuthenticated ? '/dashboard' : '/login'}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-[15px] font-semibold text-white transition-colors hover:bg-blue-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {isAuthenticated ? 'Back to Workspace' : 'Go to Login'}
        </Link>
      </div>
    </div>
  )
}
