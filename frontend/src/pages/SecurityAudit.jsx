import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ShieldAlert, ShieldCheck, KeyRound, Activity, Lock,
  Unlock, Download, Search, RefreshCw, CheckCircle2, XCircle
} from 'lucide-react'
import api from '../lib/api'
import { useToast } from '../components/Toast'
import './PageLayout.css'

export default function SecurityAudit() {
  const toast = useToast()
  const toastRef = useRef(toast)
  toastRef.current = toast

  const [tab, setTab] = useState('posture')
  const [overview, setOverview] = useState(null)
  const [loadingOverview, setLoadingOverview] = useState(true)

  const [auditRows, setAuditRows] = useState([])
  const [auditModules, setAuditModules] = useState([])
  const [auditPage, setAuditPage] = useState(1)
  const [auditTotalPages, setAuditTotalPages] = useState(1)
  const [auditTotal, setAuditTotal] = useState(0)
  const [auditFilters, setAuditFilters] = useState({ module: '', action: '', user_role: '', from: '', to: '', search: '' })
  const [loadingAudit, setLoadingAudit] = useState(false)

  const [loginRows, setLoginRows] = useState([])
  const [loginPage, setLoginPage] = useState(1)
  const [loginTotalPages, setLoginTotalPages] = useState(1)
  const [loginTotal, setLoginTotal] = useState(0)
  const [loginFilters, setLoginFilters] = useState({ status: '', search: '' })
  const [loadingLogins, setLoadingLogins] = useState(false)
  const [unlockingEmail, setUnlockingEmail] = useState('')

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true)
    try {
      const { data } = await api.get('/security/overview')
      setOverview(data)
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || 'Failed to load security overview')
    } finally {
      setLoadingOverview(false)
    }
  }, [])

  const loadAuditLogs = useCallback(async () => {
    setLoadingAudit(true)
    try {
      const { data } = await api.get('/security/audit-logs', {
        params: { ...auditFilters, page: auditPage, limit: 20 },
      })
      setAuditRows(data.rows || [])
      setAuditModules(data.modules || [])
      setAuditTotalPages(data.pagination?.totalPages || 1)
      setAuditTotal(data.pagination?.total || 0)
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || 'Failed to load audit logs')
    } finally {
      setLoadingAudit(false)
    }
  }, [auditFilters, auditPage])

  const loadLoginAttempts = useCallback(async () => {
    setLoadingLogins(true)
    try {
      const { data } = await api.get('/security/login-attempts', {
        params: { ...loginFilters, page: loginPage, limit: 20 },
      })
      setLoginRows(data.rows || [])
      setLoginTotalPages(data.pagination?.totalPages || 1)
      setLoginTotal(data.pagination?.total || 0)
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || 'Failed to load login attempts')
    } finally {
      setLoadingLogins(false)
    }
  }, [loginFilters, loginPage])

  useEffect(() => {
    loadOverview()
  }, [loadOverview])

  useEffect(() => {
    if (tab === 'audit') loadAuditLogs()
  }, [tab, loadAuditLogs])

  useEffect(() => {
    if (tab === 'logins') loadLoginAttempts()
  }, [tab, loadLoginAttempts])

  async function handleUnlock(email) {
    setUnlockingEmail(email)
    try {
      await api.post('/security/unlock', { email })
      toastRef.current?.success(`Unlocked login lockout for ${email}`)
      await Promise.all([loadOverview(), tab === 'logins' ? loadLoginAttempts() : Promise.resolve()])
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || 'Failed to unlock account')
    } finally {
      setUnlockingEmail('')
    }
  }

  async function handleExportAuditCsv() {
    try {
      const { data } = await api.get('/security/audit-logs', {
        params: { ...auditFilters, format: 'csv' },
        responseType: 'blob',
      })
      const url = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8;' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `ggcc-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || 'Failed to export audit logs')
    }
  }

  const posture = overview?.posture || {}
  const checks = [
    { label: 'Plaintext Password Storage Removed', ok: Boolean(posture.plaintext_removed), detail: `${posture.plaintext_columns_count ?? 0} legacy columns remaining` },
    { label: 'Bcrypt Password Hashing', ok: Boolean(posture.bcrypt_hashing), detail: '12-round salt hashing active' },
    { label: 'JWT Signing Secret (>= 32 chars)', ok: Boolean(posture.jwt_secret_strong), detail: `Algorithm: ${posture.jwt_algorithm || 'HS256'}` },
    { label: 'Password-Change Token Invalidation', ok: Boolean(posture.token_revocation_enabled), detail: 'token_version enforced per request' },
    { label: 'Brute-Force Account Lockout', ok: Boolean(posture.account_lockout_enabled), detail: '5 failed attempts / 15 min window' },
    { label: 'API & Auth Rate Limiting', ok: Boolean(posture.rate_limiting_enabled), detail: 'express-rate-limit active' },
    { label: 'Magic-Byte Upload Verification', ok: Boolean(posture.magic_byte_upload_validation), detail: 'Photos, PDFs & assignments verified' },
    { label: 'Helmet Security Headers & CSP', ok: Boolean(posture.helmet_security_headers), detail: 'XSS, Clickjacking & MIME sniff blocked' },
  ]

  return (
    <div className="space-y-6">
      {/* Security Hero */}
      <div className="rounded-2xl bg-gradient-to-r from-[#061B35] via-[#0E294D] to-[#163864] text-white p-6 shadow-md border border-[#E8B52D]/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="h-12 w-12 rounded-xl bg-[#E8B52D]/20 border border-[#E8B52D]/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6 text-[#E8B52D]" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Security Center & Audit Logs</h1>
              <p className="text-xs sm:text-sm text-white/75 mt-1">
                Monitor live security posture, failed login tracking, temporary lockouts, and immutable system audit trails.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              loadOverview()
              if (tab === 'audit') loadAuditLogs()
              if (tab === 'logins') loadLoginAttempts()
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold border border-white/20 transition self-start md:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Telemetry
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-[#E8B52D] font-bold">24h Sign-Ins</div>
            <div className="text-2xl font-extrabold mt-1">{overview?.logins_24h?.successful ?? '—'}</div>
            <div className="text-[11px] text-white/70 mt-0.5">Successful authentications</div>
          </div>
          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-[#E8B52D] font-bold">24h Failed Logins</div>
            <div className="text-2xl font-extrabold mt-1">{overview?.logins_24h?.failed ?? '—'}</div>
            <div className="text-[11px] text-white/70 mt-0.5">{overview?.logins_24h?.locked_blocks ?? 0} lockout block(s)</div>
          </div>
          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-[#E8B52D] font-bold">Locked Accounts</div>
            <div className="text-2xl font-extrabold mt-1">{overview?.locked_accounts?.length ?? 0}</div>
            <div className="text-[11px] text-white/70 mt-0.5">Active 15-min lockouts</div>
          </div>
          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-[#E8B52D] font-bold">Audit Events (24h)</div>
            <div className="text-2xl font-extrabold mt-1">{overview?.audit?.last_24h ?? '—'}</div>
            <div className="text-[11px] text-white/70 mt-0.5">{overview?.audit?.total ?? 0} total recorded</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'posture', label: 'Security Posture & Lockouts', icon: Lock },
          { id: 'audit', label: 'System Audit Logs', icon: Activity },
          { id: 'logins', label: 'Login Attempts Tracker', icon: KeyRound },
        ].map((t) => {
          const Icon = t.icon
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition ${
                tab === t.id
                  ? 'bg-[#061B35] text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          )
        })}
      </div>

      {tab === 'posture' ? (
        <div className="space-y-6">
          {overview?.locked_accounts?.length > 0 && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 space-y-3">
              <div className="flex items-center gap-2 text-rose-800 font-bold text-sm">
                <ShieldAlert className="w-4 h-4" />
                Temporarily Locked Accounts ({overview.locked_accounts.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {overview.locked_accounts.map((acc) => (
                  <div key={acc.email} className="bg-white rounded-xl border border-rose-200 p-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-sm text-slate-800">{acc.email}</div>
                      <div className="text-xs text-slate-500">
                        {acc.failed_attempts} failed attempts · Last: {String(acc.last_attempt_at || '').slice(0, 19)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={unlockingEmail === acc.email}
                      onClick={() => handleUnlock(acc.email)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#061B35] text-white text-xs font-semibold hover:bg-[#0E294D] disabled:opacity-50"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      Unlock
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <h2 className="text-base font-bold text-slate-800 mb-4">Active Security Hardening Controls</h2>
            {loadingOverview ? (
              <div className="py-8 text-center text-slate-500 text-sm">Verifying security controls...</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {checks.map((c) => (
                  <div key={c.label} className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/60">
                    <div>
                      <div className="font-semibold text-sm text-slate-800">{c.label}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{c.detail}</div>
                    </div>
                    {c.ok ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 shrink-0">
                        <XCircle className="w-3.5 h-3.5" /> Review
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : tab === 'audit' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap gap-3 items-center justify-between">
            <div className="flex flex-wrap gap-2 items-center flex-1">
              <div className="relative min-w-[200px] flex-1 max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditFilters.search}
                  onChange={(e) => { setAuditPage(1); setAuditFilters((p) => ({ ...p, search: e.target.value })) }}
                  placeholder="Search actor, IP, or event..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
                />
              </div>
              <select
                value={auditFilters.module}
                onChange={(e) => { setAuditPage(1); setAuditFilters((p) => ({ ...p, module: e.target.value })) }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">All Modules</option>
                {auditModules.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <select
                value={auditFilters.user_role}
                onChange={(e) => { setAuditPage(1); setAuditFilters((p) => ({ ...p, user_role: e.target.value })) }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">All Roles</option>
                {['admin', 'teacher', 'staff', 'student', 'anonymous', 'applicant', 'system'].map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <input
                type="date"
                value={auditFilters.from}
                onChange={(e) => { setAuditPage(1); setAuditFilters((p) => ({ ...p, from: e.target.value })) }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              />
              <input
                type="date"
                value={auditFilters.to}
                onChange={(e) => { setAuditPage(1); setAuditFilters((p) => ({ ...p, to: e.target.value })) }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              />
            </div>
            <button
              type="button"
              onClick={handleExportAuditCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#061B35] text-white text-xs font-semibold hover:bg-[#0E294D]"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Module</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingAudit ? (
                  <tr><td colSpan={6} className="py-8 text-center text-slate-500">Loading audit logs...</td></tr>
                ) : auditRows.length ? (
                  auditRows.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 text-xs text-slate-500 whitespace-nowrap">{String(r.created_at || '').slice(0, 19)}</td>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-800">{r.user_name || 'System'}</div>
                        <div className="text-[11px] text-slate-400">{r.user_role || 'system'}</div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-700">{r.module}</td>
                      <td className="py-2.5 px-4">
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {r.action}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 max-w-md">{r.description}</td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500">{r.ip_address || '—'}</td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan={6} className="py-8 text-center text-slate-500">No audit records match your filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 bg-slate-50/50">
            <span>{auditTotal} total record(s)</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={auditPage <= 1}
                onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white disabled:opacity-40"
              >
                Prev
              </button>
              <span>Page {auditPage} of {auditTotalPages}</span>
              <button
                type="button"
                disabled={auditPage >= auditTotalPages}
                onClick={() => setAuditPage((p) => Math.min(auditTotalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap gap-3 items-center justify-between">
            <div className="flex flex-wrap gap-2 items-center flex-1">
              <div className="relative min-w-[200px] flex-1 max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={loginFilters.search}
                  onChange={(e) => { setLoginPage(1); setLoginFilters((p) => ({ ...p, search: e.target.value })) }}
                  placeholder="Search email, IP, or reason..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
                />
              </div>
              <select
                value={loginFilters.status}
                onChange={(e) => { setLoginPage(1); setLoginFilters((p) => ({ ...p, status: e.target.value })) }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">All Attempts</option>
                <option value="success">Successful</option>
                <option value="failed">Failed</option>
                <option value="locked">Locked / Blocked</option>
              </select>
            </div>
            <span className="text-xs text-slate-500 font-semibold">{loginTotal} tracked attempt(s)</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Account</th>
                  <th className="py-3 px-4">Outcome</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">IP Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loadingLogins ? (
                  <tr><td colSpan={6} className="py-8 text-center text-slate-500">Loading login attempts...</td></tr>
                ) : loginRows.length ? (
                  loginRows.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 text-xs text-slate-500 whitespace-nowrap">{String(r.attempted_at || '').slice(0, 19)}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-800">{r.email}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{r.full_name ? `${r.full_name} (${r.role})` : '—'}</td>
                      <td className="py-2.5 px-4">
                        <span className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full ${
                          r.success ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {r.success ? 'Success' : 'Failed'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{r.failure_reason || '—'}</td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500">{r.ip_address || '—'}</td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan={6} className="py-8 text-center text-slate-500">No login attempts recorded yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 bg-slate-50/50">
            <span>{loginTotal} record(s)</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loginPage <= 1}
                onClick={() => setLoginPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white disabled:opacity-40"
              >
                Prev
              </button>
              <span>Page {loginPage} of {loginTotalPages}</span>
              <button
                type="button"
                disabled={loginPage >= loginTotalPages}
                onClick={() => setLoginPage((p) => Math.min(loginTotalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
