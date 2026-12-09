import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ShieldCheck, Lock, RotateCcw, Save, Users, BookOpen,
  Search, CheckCircle2, AlertTriangle, UserCog
} from 'lucide-react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import './PageLayout.css'

const ROLE_META = {
  admin: { label: 'Administrator', badge: 'bg-indigo-100 text-indigo-800 border-indigo-200', desc: 'Full college governance & security authority' },
  teacher: { label: 'Teacher / Faculty', badge: 'bg-sky-100 text-sky-800 border-sky-200', desc: 'Scoped strictly to assigned classes & subjects' },
  staff: { label: 'Office Staff', badge: 'bg-amber-100 text-amber-800 border-amber-200', desc: 'Admissions, fees, records & clerical operations' },
  student: { label: 'Student', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200', desc: 'Self-service access to own academic & fee records' },
}

const ACTION_LABELS = {
  view: 'View',
  create: 'Create',
  edit: 'Edit',
  delete: 'Delete',
  publish: 'Publish',
  export: 'Export',
}

export default function RolesPermissions() {
  const { user, refreshPermissions } = useAuth()
  const toast = useToast()
  const toastRef = useRef(toast)
  toastRef.current = toast

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [tab, setTab] = useState('matrix')

  const [roles, setRoles] = useState(['admin', 'teacher', 'staff', 'student'])
  const [actions, setActions] = useState(['view', 'create', 'edit', 'delete', 'publish', 'export'])
  const [modules, setModules] = useState([])
  const [matrix, setMatrix] = useState({})
  const [draftMatrix, setDraftMatrix] = useState({})
  const [roleCounts, setRoleCounts] = useState({})
  const [users, setUsers] = useState([])
  const [teachers, setTeachers] = useState([])

  const [activeRole, setActiveRole] = useState('teacher')
  const [userSearch, setUserSearch] = useState('')
  const [userRoleFilter, setUserRoleFilter] = useState('')
  const [changingUserId, setChangingUserId] = useState(null)

  const [selectedTeacherId, setSelectedTeacherId] = useState('')
  const [teacherScopeData, setTeacherScopeData] = useState(null)
  const [scopeLoading, setScopeLoading] = useState(false)

  const loadMatrix = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/roles/matrix')
      setRoles(data.roles || ['admin', 'teacher', 'staff', 'student'])
      setActions(data.actions || ['view', 'create', 'edit', 'delete', 'publish', 'export'])
      setModules(data.modules || [])
      setMatrix(data.matrix || {})
      setDraftMatrix(JSON.parse(JSON.stringify(data.matrix || {})))
      setRoleCounts(data.role_counts || {})
      setUsers(data.users || [])
      setTeachers(data.teachers || [])
      if (data.teachers?.length && !selectedTeacherId) {
        setSelectedTeacherId(String(data.teachers[0].id))
      }
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || 'Failed to load RBAC permission matrix')
    } finally {
      setLoading(false)
    }
  }, [selectedTeacherId])

  useEffect(() => {
    loadMatrix()
  }, [loadMatrix])

  const loadTeacherScope = useCallback(async (tid) => {
    if (!tid) {
      setTeacherScopeData(null)
      return
    }
    setScopeLoading(true)
    try {
      const { data } = await api.get(`/roles/teacher-scope/${tid}`)
      setTeacherScopeData(data)
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || 'Failed to load teacher authorization scope')
    } finally {
      setScopeLoading(false)
    }
  }, [])

  useEffect(() => {
    if (tab === 'scope' && selectedTeacherId) {
      loadTeacherScope(selectedTeacherId)
    }
  }, [tab, selectedTeacherId, loadTeacherScope])

  const isRoleDirty = useMemo(() => {
    return JSON.stringify(draftMatrix[activeRole] || {}) !== JSON.stringify(matrix[activeRole] || {})
  }, [draftMatrix, matrix, activeRole])

  function togglePerm(modKey, act) {
    if (activeRole === 'admin' && modKey === 'users_roles') return
    setDraftMatrix((prev) => {
      const roleMap = { ...(prev[activeRole] || {}) }
      const modMap = { ...(roleMap[modKey] || {}) }
      modMap[act] = !modMap[act]
      roleMap[modKey] = modMap
      return { ...prev, [activeRole]: roleMap }
    })
  }

  function setRowAll(modKey, value) {
    if (activeRole === 'admin' && modKey === 'users_roles') return
    setDraftMatrix((prev) => {
      const roleMap = { ...(prev[activeRole] || {}) }
      const nextMod = {}
      for (const act of actions) nextMod[act] = Boolean(value)
      roleMap[modKey] = nextMod
      return { ...prev, [activeRole]: roleMap }
    })
  }

  async function saveRolePermissions() {
    setSaving(true)
    try {
      const { data } = await api.put('/roles/permissions', {
        role: activeRole,
        permissions: draftMatrix[activeRole] || {},
      })
      setMatrix(data.matrix || {})
      setDraftMatrix(JSON.parse(JSON.stringify(data.matrix || {})))
      await refreshPermissions()
      toastRef.current?.success(`Saved permissions for ${ROLE_META[activeRole]?.label || activeRole}`)
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || 'Failed to update permissions')
    } finally {
      setSaving(false)
    }
  }

  async function handleReset(roleOnly) {
    const label = roleOnly ? (ROLE_META[activeRole]?.label || activeRole) : 'ALL roles'
    if (!window.confirm(`Restore default permissions for ${label}?`)) return
    setResetting(true)
    try {
      const { data } = await api.post('/roles/reset', roleOnly ? { role: activeRole } : {})
      setMatrix(data.matrix || {})
      setDraftMatrix(JSON.parse(JSON.stringify(data.matrix || {})))
      await refreshPermissions()
      toastRef.current?.success(`Restored default permissions for ${label}`)
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || 'Failed to reset permissions')
    } finally {
      setResetting(false)
    }
  }

  async function handleRoleChange(targetUser, nextRole) {
    if (targetUser.role === nextRole) return
    setChangingUserId(targetUser.id)
    try {
      await api.put(`/roles/users/${targetUser.id}/role`, { role: nextRole })
      toastRef.current?.success(`Updated ${targetUser.full_name}'s role to ${ROLE_META[nextRole]?.label || nextRole}`)
      await loadMatrix()
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || 'Failed to change user role')
    } finally {
      setChangingUserId(null)
    }
  }

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase()
    return users.filter((u) => {
      if (userRoleFilter && u.role !== userRoleFilter) return false
      if (!q) return true
      return (
        String(u.full_name || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q)
      )
    })
  }, [users, userSearch, userRoleFilter])

  const activeRolePerms = draftMatrix[activeRole] || {}

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="rounded-2xl bg-gradient-to-r from-[#061B35] via-[#0E294D] to-[#163864] text-white p-6 shadow-md border border-[#E8B52D]/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="h-12 w-12 rounded-xl bg-[#E8B52D]/20 border border-[#E8B52D]/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6 text-[#E8B52D]" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">User Roles & Access Control</h1>
              <p className="text-xs sm:text-sm text-white/75 mt-1">
                Configure module-level permissions across Admin, Teacher, Staff, and Student roles. All rules are strictly enforced on backend APIs and data queries.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleReset(false)}
              disabled={resetting || loading}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold border border-white/20 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset All Defaults
            </button>
          </div>
        </div>

        {/* Role Overview Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          {roles.map((r) => {
            const counts = roleCounts[r] || { total: 0, active: 0 }
            const modMap = draftMatrix[r] || {}
            const enabledViews = Object.values(modMap).filter((m) => m?.view).length
            return (
              <button
                key={r}
                type="button"
                onClick={() => { setActiveRole(r); setTab('matrix') }}
                className={`text-left rounded-xl p-3.5 border transition ${
                  activeRole === r && tab === 'matrix'
                    ? 'bg-white/15 border-[#E8B52D] shadow-sm'
                    : 'bg-white/5 border-white/15 hover:bg-white/10'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#E8B52D]">
                    {ROLE_META[r]?.label || r}
                  </span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white/15">
                    {counts.active}/{counts.total} active
                  </span>
                </div>
                <p className="text-[11px] text-white/70 mt-1.5 line-clamp-1">{ROLE_META[r]?.desc}</p>
                <p className="text-xs font-medium text-white/90 mt-2">
                  {enabledViews} / {modules.length || 13} modules visible
                </p>
              </button>
            )
          })}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'matrix', label: 'Permission Matrix', icon: Lock },
          { id: 'users', label: 'User Role Assignment', icon: UserCog },
          { id: 'scope', label: 'Teacher Authorized Scope', icon: BookOpen },
        ].map((t) => {
          const Icon = t.icon
          const active = tab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition ${
                active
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

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
          Loading permission policies...
        </div>
      ) : tab === 'matrix' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-50/70">
            <div className="flex flex-wrap items-center gap-2">
              {roles.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setActiveRole(r)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition ${
                    activeRole === r
                      ? 'bg-[#061B35] text-white border-[#061B35]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {ROLE_META[r]?.label || r}
                </button>
              ))}
              {isRoleDirty && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                  <AlertTriangle className="w-3.5 h-3.5" /> Unsaved Changes
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleReset(true)}
                disabled={resetting || saving}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-300 text-slate-700 bg-white hover:bg-slate-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset {ROLE_META[activeRole]?.label || activeRole}
              </button>
              <button
                type="button"
                onClick={saveRolePermissions}
                disabled={saving || !isRoleDirty}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-[#061B35] text-white hover:bg-[#0E294D] disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Permissions'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4">Module</th>
                  {actions.map((act) => (
                    <th key={act} className="py-3 px-3 text-center">{ACTION_LABELS[act] || act}</th>
                  ))}
                  <th className="py-3 px-4 text-right">Row Quick</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {modules.map((m) => {
                  const row = activeRolePerms[m.key] || {}
                  const locked = activeRole === 'admin' && m.key === 'users_roles'
                  const allOn = actions.every((a) => Boolean(row[a]))
                  return (
                    <tr key={m.key} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800 flex items-center gap-2">
                          {m.label}
                          {locked && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                              <Lock className="w-3 h-3" /> Safeguarded
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">{m.key}</div>
                      </td>
                      {actions.map((act) => {
                        const checked = Boolean(row[act])
                        return (
                          <td key={act} className="py-3 px-3 text-center">
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => togglePerm(m.key, act)}
                              aria-label={`${m.label} ${act}`}
                              className={`h-7 w-11 rounded-full p-1 transition inline-flex items-center ${
                                checked ? 'bg-emerald-600 justify-end' : 'bg-slate-200 justify-start'
                              } ${locked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                            >
                              <span className="h-5 w-5 rounded-full bg-white shadow-sm block" />
                            </button>
                          </td>
                        )
                      })}
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => setRowAll(m.key, !allOn)}
                          className="text-xs font-semibold text-[#061B35] hover:underline disabled:opacity-40"
                        >
                          {allOn ? 'Clear' : 'Allow All'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'users' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row gap-3 sm:items-center justify-between bg-slate-50/70">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search user by name or email..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#061B35]/30"
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">All Roles</option>
                {roles.map((r) => (
                  <option key={r} value={r}>{ROLE_META[r]?.label || r}</option>
                ))}
              </select>
              <span className="text-xs font-semibold text-slate-500">
                <Users className="w-3.5 h-3.5 inline mr-1" />
                {filteredUsers.length} user(s)
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Current Role</th>
                  <th className="py-3 px-4 text-right">Change Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredUsers.map((u) => {
                  const isSelf = Number(u.id) === Number(user?.id)
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-semibold text-slate-800">
                        {u.full_name}
                        {isSelf && <span className="ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">You</span>}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{u.email}</td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                          u.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {u.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-block text-xs font-bold px-2.5 py-1 rounded-full border ${ROLE_META[u.role]?.badge || 'bg-slate-100 text-slate-700'}`}>
                          {ROLE_META[u.role]?.label || u.role}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <select
                          disabled={isSelf || changingUserId === u.id}
                          value={u.role}
                          onChange={(e) => handleRoleChange(u, e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white disabled:opacity-50"
                        >
                          {roles.map((r) => (
                            <option key={r} value={r}>{ROLE_META[r]?.label || r}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  )
                })}
                {!filteredUsers.length && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500 text-sm">
                      No matching users found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-800">Teacher Class & Subject Authorization Scope</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Derived live from Class Teacher, Subject Assignment, and Weekly Timetable records. Teachers are strictly blocked on backend APIs from modifying or exporting classes outside this scope.
              </p>
            </div>
            <select
              value={selectedTeacherId}
              onChange={(e) => setSelectedTeacherId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-medium bg-white min-w-[240px]"
            >
              <option value="">Select Teacher...</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>{t.full_name} ({t.email})</option>
              ))}
            </select>
          </div>

          {scopeLoading ? (
            <div className="py-8 text-center text-slate-500 text-sm">Inspecting authorized classes & subjects...</div>
          ) : teacherScopeData ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/50">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
                  Authorized Classes ({teacherScopeData.authorized_classes?.length || 0})
                </h3>
                {teacherScopeData.authorized_classes?.length ? (
                  <div className="space-y-2">
                    {teacherScopeData.authorized_classes.map((c) => (
                      <div key={c.id} className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-200 text-sm">
                        <span className="font-semibold text-slate-800">{c.name}</span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-semibold">{c.semester}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No classes assigned yet via Class Teacher, Subjects, or Timetable.</p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/50">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
                  Authorized Subjects ({teacherScopeData.authorized_subjects?.length || 0})
                </h3>
                {teacherScopeData.authorized_subjects?.length ? (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {teacherScopeData.authorized_subjects.map((s) => (
                      <div key={s.id} className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-200 text-sm">
                        <div>
                          <div className="font-semibold text-slate-800">{s.name}</div>
                          <div className="text-[11px] text-slate-500">{s.class_name} ({s.semester})</div>
                        </div>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No subjects assigned yet.</p>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Select a teacher to inspect their authorized class and subject scope.</p>
          )}
        </div>
      )}
    </div>
  )
}
