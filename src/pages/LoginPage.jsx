import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Info, Lock, ShieldCheck } from 'lucide-react'
import { ROLE_IDS, ROLE_LIST, getRoleById } from '../core/auth/roles'
import { useAuth } from '../core/auth/useAuth'
import { BrandLogo } from '../components/common/BrandLogo'

export function LoginPage() {
  const { isAuthenticated, loginAsRole } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [selectedRoleId, setSelectedRoleId] = useState(ROLE_IDS.SECURITY)
  const [emailInput, setEmailInput] = useState(getRoleById(ROLE_IDS.SECURITY).demoUser.email)
  const [passwordInput, setPasswordInput] = useState('demo-access-only')

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />
  }

  const selectedRole = getRoleById(selectedRoleId)
  const redirectTarget = location.state?.from?.pathname || '/dashboard'

  const handleSelectRole = (roleId) => {
    const role = getRoleById(roleId)
    if (!role) return
    setSelectedRoleId(roleId)
    setEmailInput(role.demoUser.email)
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (loginAsRole(selectedRoleId, { email: emailInput })) {
      const target =
        redirectTarget === '/login'
          ? selectedRoleId === ROLE_IDS.SECURITY
            ? '/entry-gate'
            : selectedRoleId === ROLE_IDS.WAREHOUSE
            ? '/warehouse'
            : selectedRoleId === ROLE_IDS.QC
            ? '/qc'
            : '/dashboard'
          : redirectTarget
      navigate(target, { replace: true })
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      <aside className="relative flex flex-col justify-between overflow-hidden bg-slate-900 px-8 py-10 text-white lg:w-[44%] lg:px-12 lg:py-12">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #93c5fd 1px, transparent 1px), linear-gradient(to bottom, #93c5fd 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-blue-600/25 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <BrandLogo light />

          <div className="mt-10 max-w-md lg:mt-14">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/30 bg-blue-500/15 px-3 py-1 text-[11px] font-semibold tracking-wide text-blue-200 uppercase">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Modular Enterprise Platform
            </span>
            <h1 className="mt-5 text-[28px] font-semibold leading-tight tracking-tight text-white lg:text-[34px]">
              Bills Biotech Management System
            </h1>
            <p className="mt-4 text-[15.5px] leading-relaxed text-slate-300">
              Registry-driven pharmaceutical manufacturing platform with independent
              modules, shared permissions, and cross-module notifications.
            </p>
          </div>

          <ul className="mt-8 space-y-3 text-[15px] text-slate-200">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
              <span><strong>Active Module:</strong> Security Office / Entry Gate Management</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
              <span>Future modules (Warehouse, QC, QA, Production, Engineering, HR/Admin) plug into the central registry</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
              <span>Browser localStorage persistence • CCTV & 3D plant view excluded from this phase</span>
            </li>
          </ul>
        </div>

        <div className="relative z-10 mt-10 border-t border-white/10 pt-5 text-[12px] text-slate-400">
          <p className="font-medium text-slate-300">Demonstration Environment</p>
          <p className="mt-1">
            No backend or real authentication server is connected. Choose a role on the right to simulate access and permissions.
          </p>
        </div>
      </aside>

      <main className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8 lg:px-12">
        <div className="w-full max-w-[540px]">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[24px] font-bold tracking-tight text-slate-900">
                  Sign in to Workspace
                </h2>
                <p className="mt-1 text-[15.5px] text-slate-600">
                  Select a demo role to enter the application shell.
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[15px] font-semibold text-blue-700">
                Simulated
              </span>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div>
                <label className="mb-2 block text-[15.5px] font-bold tracking-wide text-slate-700 uppercase">
                  Select Role
                </label>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {ROLE_LIST.map((role) => {
                    const active = role.id === selectedRoleId
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => handleSelectRole(role.id)}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-3 text-left transition-all ${
                          active
                            ? 'border-blue-600 bg-blue-50/75 ring-1 ring-blue-600'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                        }`}
                      >
                        <span
                          className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${role.accentDot}`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div
                            className={`truncate text-[15.5px] font-semibold ${
                              active ? 'text-blue-900' : 'text-slate-900'
                            }`}
                          >
                            {role.label}
                          </div>
                          <div className="truncate text-[15.5px] text-slate-600">
                            {role.demoUser.name}
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="demo-email"
                    className="mb-1.5 block text-[15px] font-semibold text-slate-800"
                  >
                    Demo Work Email
                  </label>
                  <input
                    id="demo-email"
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    required
                    className="min-h-[52px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="demo-password"
                    className="mb-1.5 block text-[15px] font-semibold text-slate-800"
                  >
                    Password (Simulated)
                  </label>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="demo-password"
                      type="password"
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      className="min-h-[52px] w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-[16px] text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {selectedRole && (
                <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-3 text-[15.5px] text-slate-700">
                  <Info className="mt-0.5 h-4.5 w-4.5 shrink-0 text-blue-700" aria-hidden="true" />
                  <p>
                    <strong className="text-slate-900">{selectedRole.demoUser.name}:</strong>{' '}
                    {selectedRole.description}
                  </p>
                </div>
              )}

              <button
                type="submit"
                className="flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-[16.5px] font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 focus:ring-2 focus:ring-blue-600/30 focus:outline-none"
              >
                Continue as {selectedRole?.label}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  )
}
