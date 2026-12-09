import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Settings, Building2, CalendarRange, Award, ClipboardCheck,
  Wallet, Bell, Database, UserCog, Save, RotateCcw,
  Upload, Download, Plus, Trash2, Lock
} from 'lucide-react'
import api from '../lib/api'
import { useToast } from '../components/Toast'
import { COLLEGE_LOGO_URL } from '../components/CollegeBrand'
import './PageLayout.css'

const WORKING_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const TERMS = ['Fall', 'Spring', 'Summer', 'Annual']
const BACKUP_FREQS = ['daily', 'weekly', 'monthly']

export default function SystemSettings() {
  const toast = useToast()
  const toastRef = useRef(toast)
  toastRef.current = toast

  const [loading, setLoading] = useState(true)
  const [savingKey, setSavingKey] = useState('')
  const [exportingBackup, setExportingBackup] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)

  const [canManage, setCanManage] = useState(false)
  const [system, setSystem] = useState({})
  const [myPrefs, setMyPrefs] = useState({ notification_prefs: {}, profile_prefs: {} })
  const [userProfile, setUserProfile] = useState({ full_name: '', phone: '', email: '', role: '' })
  const [tab, setTab] = useState('college_profile')

  const loadSettings = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/settings')
      setCanManage(Boolean(data.can_manage_system))
      setSystem(data.system || {})
      setMyPrefs(data.my_preferences || { notification_prefs: {}, profile_prefs: {} })
      if (data.user_profile) setUserProfile(data.user_profile)
      if (!data.can_manage_system) {
        setTab((prev) => (['college_profile', 'my_notifications', 'my_profile'].includes(prev) ? prev : 'my_notifications'))
      }
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || 'Failed to load system settings')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  const tabs = useMemo(() => {
    if (canManage) {
      return [
        { id: 'college_profile', label: 'College Profile & Logo', icon: Building2 },
        { id: 'academic', label: 'Academic Year & Semesters', icon: CalendarRange },
        { id: 'grading', label: 'Grading Scale', icon: Award },
        { id: 'attendance', label: 'Attendance Rules', icon: ClipboardCheck },
        { id: 'fees', label: 'Fee Settings', icon: Wallet },
        { id: 'notifications', label: 'System Notifications', icon: Bell },
        { id: 'backup', label: 'Backup & Export', icon: Database },
        { id: 'my_notifications', label: 'My Alerts', icon: Bell },
        { id: 'my_profile', label: 'My Profile Prefs', icon: UserCog },
      ]
    }
    return [
      { id: 'college_profile', label: 'College Info', icon: Building2 },
      { id: 'my_notifications', label: 'My Notification Prefs', icon: Bell },
      { id: 'my_profile', label: 'My Profile Settings', icon: UserCog },
    ]
  }, [canManage])

  function updateSection(section, field, value) {
    setSystem((prev) => ({
      ...prev,
      [section]: { ...(prev[section] || {}), [field]: value },
    }))
  }

  async function saveCategory(category) {
    setSavingKey(category)
    try {
      const { data } = await api.put(`/settings/${category}`, system[category] || {})
      setSystem((prev) => ({ ...prev, [category]: data.data }))
      toastRef.current?.success(`Saved ${category.replace('_', ' ')} settings`)
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || `Failed to save ${category}`)
    } finally {
      setSavingKey('')
    }
  }

  async function saveAcademicAndSemester() {
    setSavingKey('academic')
    try {
      const [ayRes, semRes] = await Promise.all([
        api.put('/settings/academic_year', system.academic_year || {}),
        api.put('/settings/semester', system.semester || {}),
      ])
      setSystem((prev) => ({
        ...prev,
        academic_year: ayRes.data.data,
        semester: semRes.data.data,
      }))
      toastRef.current?.success('Saved academic year and semester settings')
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || 'Validation failed for academic/semester settings')
    } finally {
      setSavingKey('')
    }
  }

  async function handleLogoUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingLogo(true)
    try {
      const fd = new FormData()
      fd.append('logo', file)
      const { data } = await api.post('/settings/logo', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setSystem((prev) => ({ ...prev, college_profile: data.college_profile }))
      toastRef.current?.success('Official college logo updated')
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || 'Failed to upload college logo')
    } finally {
      setUploadingLogo(false)
      e.target.value = ''
    }
  }

  async function handleDownloadBackup() {
    setExportingBackup(true)
    try {
      const { data } = await api.post('/settings/backup/export', {}, { responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `ggcc-scholaros-backup-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      toastRef.current?.success('Sanitized MySQL backup snapshot downloaded')
      await loadSettings()
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || 'Backup export failed')
    } finally {
      setExportingBackup(false)
    }
  }

  async function handleResetCategory(category) {
    if (!window.confirm(`Restore default values for ${category ? category.replace('_', ' ') : 'ALL system settings'}?`)) return
    setSavingKey(category || 'all')
    try {
      const { data } = await api.post('/settings/reset', category ? { category } : {})
      setSystem(data.system || {})
      toastRef.current?.success('Settings restored to college defaults')
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || 'Failed to reset settings')
    } finally {
      setSavingKey('')
    }
  }

  async function saveMyPreferences() {
    setSavingKey('my_preferences')
    try {
      const { data } = await api.put('/settings/my-preferences', {
        notification_prefs: myPrefs.notification_prefs,
        profile_prefs: myPrefs.profile_prefs,
        user_profile: {
          full_name: userProfile.full_name,
          phone: userProfile.phone,
        },
      })
      setMyPrefs(data.my_preferences)
      if (data.user_profile) setUserProfile(data.user_profile)
      toastRef.current?.success('Saved personal notification & profile settings')
    } catch (err) {
      toastRef.current?.error(err?.response?.data?.error || 'Failed to save preferences')
    } finally {
      setSavingKey('')
    }
  }

  const cp = system.college_profile || {}
  const ay = system.academic_year || {}
  const sem = system.semester || {}
  const gr = system.grading || {}
  const att = system.attendance || {}
  const fee = system.fees || {}
  const sysNotif = system.notifications || {}
  const bkp = system.backup || {}
  const myNotif = myPrefs.notification_prefs || {}
  const myProf = myPrefs.profile_prefs || {}

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-[#061B35] via-[#0E294D] to-[#163864] text-white p-6 shadow-md border border-[#E8B52D]/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="h-12 w-12 rounded-xl bg-[#E8B52D]/20 border border-[#E8B52D]/40 flex items-center justify-center shrink-0">
              <Settings className="w-6 h-6 text-[#E8B52D]" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">System Settings & Configuration</h1>
              <p className="text-xs sm:text-sm text-white/75 mt-1">
                {canManage
                  ? 'Configure institutional identity, academic sessions, grading scale, attendance thresholds, fee policies, backups, and personal preferences.'
                  : 'View college profile details and manage your personal notification and profile preferences.'}
              </p>
            </div>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={() => handleResetCategory(null)}
              disabled={savingKey === 'all' || loading}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold border border-white/20 transition self-start md:self-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset All Defaults
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((t) => {
          const Icon = t.icon
          const active = tab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition ${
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
          Loading configuration from MySQL...
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6">
          {/* 1. COLLEGE PROFILE */}
          {tab === 'college_profile' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-4">
                  <div className="h-16 w-16 rounded-xl border-2 border-[#E8B52D] bg-white overflow-hidden flex items-center justify-center shrink-0">
                    <img
                      src={cp.logo_url || COLLEGE_LOGO_URL}
                      alt="College Crest"
                      className="w-full h-full object-contain p-1"
                    />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-800">{cp.college_name}</h2>
                    <p className="text-xs text-slate-500">{cp.tagline}</p>
                    {!canManage && (
                      <span className="inline-flex items-center gap-1 mt-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                        <Lock className="w-3 h-3" /> Administrator-only configuration
                      </span>
                    )}
                  </div>
                </div>

                {canManage && (
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingLogo ? 'Uploading...' : 'Upload New Logo'}
                    <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoUpload} disabled={uploadingLogo} className="hidden" />
                  </label>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { key: 'college_name', label: 'Official College Name' },
                  { key: 'short_name', label: 'Short Name / Abbreviation' },
                  { key: 'principal_name', label: 'Principal Name' },
                  { key: 'tagline', label: 'Portal Tagline' },
                  { key: 'email', label: 'Official Email', type: 'email' },
                  { key: 'phone', label: 'Contact Phone' },
                  { key: 'whatsapp', label: 'WhatsApp Number' },
                  { key: 'city', label: 'City' },
                  { key: 'facebook_url', label: 'Facebook Page URL' },
                  { key: 'address', label: 'Campus Address' },
                ].map((f) => (
                  <div key={f.key}>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">{f.label}</label>
                    <input
                      type={f.type || 'text'}
                      disabled={!canManage}
                      value={cp[f.key] || ''}
                      onChange={(e) => updateSection('college_profile', f.key, e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                ))}
              </div>

              {canManage && (
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handleResetCategory('college_profile')}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Reset Defaults
                  </button>
                  <button
                    type="button"
                    disabled={savingKey === 'college_profile'}
                    onClick={() => saveCategory('college_profile')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#061B35] text-white text-xs font-bold hover:bg-[#0E294D] disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingKey === 'college_profile' ? 'Saving...' : 'Save College Profile'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 2. ACADEMIC YEAR & SEMESTERS */}
          {tab === 'academic' && canManage && (
            <div className="space-y-6">
              <div>
                <h2 className="text-base font-bold text-slate-800 mb-3">Academic Year Settings</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Active Session (YYYY-YYYY)</label>
                    <input
                      type="text"
                      value={ay.current_session || ''}
                      onChange={(e) => updateSection('academic_year', 'current_session', e.target.value)}
                      placeholder="2025-2026"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Session Start Date</label>
                    <input
                      type="date"
                      value={ay.session_start_date || ''}
                      onChange={(e) => updateSection('academic_year', 'session_start_date', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Session End Date</label>
                    <input
                      type="date"
                      value={ay.session_end_date || ''}
                      onChange={(e) => updateSection('academic_year', 'session_end_date', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-6 mt-4">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(ay.admissions_open)}
                      onChange={(e) => updateSection('academic_year', 'admissions_open', e.target.checked)}
                    />
                    Online Admissions Portal Open
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(ay.allow_mid_session_enrollment)}
                      onChange={(e) => updateSection('academic_year', 'allow_mid_session_enrollment', e.target.checked)}
                    />
                    Allow Mid-Session Student Transfers / Enrollment
                  </label>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-5">
                <h2 className="text-base font-bold text-slate-800 mb-3">Semester & Progression Rules</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Active Term</label>
                    <select
                      value={sem.active_term || 'Spring'}
                      onChange={(e) => updateSection('semester', 'active_term', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                    >
                      {TERMS.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Default Entry Semester</label>
                    <input
                      type="text"
                      value={sem.default_semester || ''}
                      onChange={(e) => updateSection('semester', 'default_semester', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Semester Duration (Weeks)</label>
                    <input
                      type="number"
                      min={8}
                      max={52}
                      value={sem.semester_duration_weeks ?? 18}
                      onChange={(e) => updateSection('semester', 'semester_duration_weeks', Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">BS Max Semesters</label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={sem.max_semesters_bs ?? 8}
                      onChange={(e) => updateSection('semester', 'max_semesters_bs', Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">ADP Max Semesters</label>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={sem.max_semesters_adp ?? 4}
                      onChange={(e) => updateSection('semester', 'max_semesters_adp', Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Min Promotion Percentage (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={sem.promotion_min_percentage ?? 40}
                      onChange={(e) => updateSection('semester', 'promotion_min_percentage', Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingKey === 'academic'}
                  onClick={saveAcademicAndSemester}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#061B35] text-white text-xs font-bold hover:bg-[#0E294D] disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingKey === 'academic' ? 'Saving...' : 'Save Academic & Semester Settings'}
                </button>
              </div>
            </div>
          )}

          {/* 3. GRADING CONFIGURATION */}
          {tab === 'grading' && canManage && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Default Passing Percentage (%)</label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={gr.default_passing_percentage ?? 40}
                    onChange={(e) => updateSection('grading', 'default_passing_percentage', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Default Max Marks</label>
                  <input
                    type="number"
                    min={10}
                    max={1000}
                    value={gr.default_total_marks ?? 100}
                    onChange={(e) => updateSection('grading', 'default_total_marks', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Late Assignment Penalty (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={gr.late_submission_penalty_pct ?? 10}
                    onChange={(e) => updateSection('grading', 'late_submission_penalty_pct', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(gr.absent_counts_as_fail)}
                  onChange={(e) => updateSection('grading', 'absent_counts_as_fail', e.target.checked)}
                />
                Automatically mark absent exam entries as Fail (Grade F)
              </label>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-slate-800">Grade Bands & GPA Scale</h3>
                  <button
                    type="button"
                    onClick={() => {
                      const next = [...(gr.scale || []), { grade: 'N', min_pct: 35, gpa: 0.5, remark: 'Custom' }]
                      updateSection('grading', 'scale', next)
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg border border-slate-300 hover:bg-slate-50"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Band
                  </button>
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-600">
                        <th className="py-2.5 px-3">Grade</th>
                        <th className="py-2.5 px-3">Min %</th>
                        <th className="py-2.5 px-3">GPA</th>
                        <th className="py-2.5 px-3">Remark</th>
                        <th className="py-2.5 px-3 text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(gr.scale || []).map((row, idx) => (
                        <tr key={idx}>
                          <td className="p-2 px-3">
                            <input
                              type="text"
                              value={row.grade}
                              onChange={(e) => {
                                const next = [...gr.scale]
                                next[idx] = { ...next[idx], grade: e.target.value }
                                updateSection('grading', 'scale', next)
                              }}
                              className="w-20 px-2 py-1 rounded border border-slate-300 text-sm font-bold"
                            />
                          </td>
                          <td className="p-2 px-3">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={row.min_pct}
                              onChange={(e) => {
                                const next = [...gr.scale]
                                next[idx] = { ...next[idx], min_pct: Number(e.target.value) }
                                updateSection('grading', 'scale', next)
                              }}
                              className="w-24 px-2 py-1 rounded border border-slate-300 text-sm"
                            />
                          </td>
                          <td className="p-2 px-3">
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              max={5}
                              value={row.gpa}
                              onChange={(e) => {
                                const next = [...gr.scale]
                                next[idx] = { ...next[idx], gpa: Number(e.target.value) }
                                updateSection('grading', 'scale', next)
                              }}
                              className="w-24 px-2 py-1 rounded border border-slate-300 text-sm"
                            />
                          </td>
                          <td className="p-2 px-3">
                            <input
                              type="text"
                              value={row.remark || ''}
                              onChange={(e) => {
                                const next = [...gr.scale]
                                next[idx] = { ...next[idx], remark: e.target.value }
                                updateSection('grading', 'scale', next)
                              }}
                              className="w-full min-w-[140px] px-2 py-1 rounded border border-slate-300 text-sm"
                            />
                          </td>
                          <td className="p-2 px-3 text-right">
                            <button
                              type="button"
                              disabled={(gr.scale || []).length <= 1}
                              onClick={() => {
                                const next = gr.scale.filter((_, i) => i !== idx)
                                updateSection('grading', 'scale', next)
                              }}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded disabled:opacity-30"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => handleResetCategory('grading')}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Reset Defaults
                </button>
                <button
                  type="button"
                  disabled={savingKey === 'grading'}
                  onClick={() => saveCategory('grading')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#061B35] text-white text-xs font-bold hover:bg-[#0E294D] disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingKey === 'grading' ? 'Saving...' : 'Save Grading Config'}
                </button>
              </div>
            </div>
          )}

          {/* 4. ATTENDANCE RULES */}
          {tab === 'attendance' && canManage && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Minimum Eligibility (%)</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={att.minimum_required_pct ?? 75}
                    onChange={(e) => updateSection('attendance', 'minimum_required_pct', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Low Attendance Alert (%)</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={att.low_attendance_alert_pct ?? 75}
                    onChange={(e) => updateSection('attendance', 'low_attendance_alert_pct', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Late Weight Factor (0–1)</label>
                  <input
                    type="number"
                    step="0.25"
                    min={0}
                    max={1}
                    value={att.late_weight_factor ?? 0.5}
                    onChange={(e) => updateSection('attendance', 'late_weight_factor', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Teacher Backdate Limit (Days)</label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={att.allow_teacher_backdate_days ?? 7}
                    onChange={(e) => updateSection('attendance', 'allow_teacher_backdate_days', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2">College Working Days</label>
                <div className="flex flex-wrap gap-3">
                  {WORKING_DAYS.map((day) => {
                    const checked = (att.working_days || []).includes(day)
                    return (
                      <label key={day} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const curDays = att.working_days || []
                            const next = e.target.checked ? [...curDays, day] : curDays.filter((d) => d !== day)
                            updateSection('attendance', 'working_days', next)
                          }}
                        />
                        {day}
                      </label>
                    )
                  })}
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(att.prevent_duplicate_daily)}
                  onChange={(e) => updateSection('attendance', 'prevent_duplicate_daily', e.target.checked)}
                />
                Enforce strict duplicate prevention per student, date, and subject
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={savingKey === 'attendance'}
                  onClick={() => saveCategory('attendance')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#061B35] text-white text-xs font-bold hover:bg-[#0E294D] disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingKey === 'attendance' ? 'Saving...' : 'Save Attendance Rules'}
                </button>
              </div>
            </div>
          )}

          {/* 5. FEE SETTINGS */}
          {tab === 'fees' && canManage && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Currency Label</label>
                  <input
                    type="text"
                    value={fee.currency_symbol || 'Rs.'}
                    onChange={(e) => updateSection('fees', 'currency_symbol', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Default Challan Due Window (Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={fee.default_due_days ?? 15}
                    onChange={(e) => updateSection('fees', 'default_due_days', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Late Fine Per Day</label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={fee.late_fee_fine_per_day ?? 50}
                    onChange={(e) => updateSection('fees', 'late_fee_fine_per_day', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Max Late Fine Cap</label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={fee.late_fee_max_cap ?? 1500}
                    onChange={(e) => updateSection('fees', 'late_fee_max_cap', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Printable Fee Challan Footer Note</label>
                <textarea
                  rows={2}
                  value={fee.challan_footer_note || ''}
                  onChange={(e) => updateSection('fees', 'challan_footer_note', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-6">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(fee.auto_mark_overdue)}
                    onChange={(e) => updateSection('fees', 'auto_mark_overdue', e.target.checked)}
                  />
                  Automatically flag unpaid challans past due date as Overdue
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(fee.allow_partial_payments)}
                    onChange={(e) => updateSection('fees', 'allow_partial_payments', e.target.checked)}
                  />
                  Allow partial installment fee payments
                </label>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={savingKey === 'fees'}
                  onClick={() => saveCategory('fees')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#061B35] text-white text-xs font-bold hover:bg-[#0E294D] disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingKey === 'fees' ? 'Saving...' : 'Save Fee Settings'}
                </button>
              </div>
            </div>
          )}

          {/* 6. SYSTEM NOTIFICATIONS */}
          {tab === 'notifications' && canManage && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Exam Reminder Lead (Days)</label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={sysNotif.exam_reminder_days_before ?? 3}
                    onChange={(e) => updateSection('notifications', 'exam_reminder_days_before', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Fee Due Reminder (Days)</label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={sysNotif.fee_due_reminder_days_before ?? 5}
                    onChange={(e) => updateSection('notifications', 'fee_due_reminder_days_before', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Assignment Reminder (Hours)</label>
                  <input
                    type="number"
                    min={1}
                    max={168}
                    value={sysNotif.assignment_deadline_hours_before ?? 24}
                    onChange={(e) => updateSection('notifications', 'assignment_deadline_hours_before', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Default Notice Expiry (Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={sysNotif.default_notice_expiry_days ?? 30}
                    onChange={(e) => updateSection('notifications', 'default_notice_expiry_days', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(sysNotif.enable_in_app_notifications)}
                    onChange={(e) => updateSection('notifications', 'enable_in_app_notifications', e.target.checked)}
                  />
                  Enable Portal Notification Center Globally
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(sysNotif.auto_notify_new_notices)}
                    onChange={(e) => updateSection('notifications', 'auto_notify_new_notices', e.target.checked)}
                  />
                  Automatically Notify Targeted Audiences on New Notices
                </label>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={savingKey === 'notifications'}
                  onClick={() => saveCategory('notifications')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#061B35] text-white text-xs font-bold hover:bg-[#0E294D] disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingKey === 'notifications' ? 'Saving...' : 'Save Notification Rules'}
                </button>
              </div>
            </div>
          )}

          {/* 7. BACKUP & DATA EXPORT */}
          {tab === 'backup' && canManage && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-bold text-slate-800">MySQL Database Backup Snapshot</div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {bkp.last_backup_at
                      ? `Last manual backup exported at ${String(bkp.last_backup_at).slice(0, 19)} by ${bkp.last_backup_by || 'Admin'}`
                      : 'No manual backup snapshot has been exported yet.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={exportingBackup}
                  onClick={handleDownloadBackup}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-sm disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  {exportingBackup ? 'Generating Snapshot...' : 'Export Sanitized Backup (.json)'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Scheduled Frequency</label>
                  <select
                    value={bkp.frequency || 'daily'}
                    onChange={(e) => updateSection('backup', 'frequency', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    {BACKUP_FREQS.map((f) => <option key={f} value={f}>{f.toUpperCase()}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Preferred Backup Time (24h)</label>
                  <input
                    type="text"
                    value={bkp.backup_time || '02:00'}
                    onChange={(e) => updateSection('backup', 'backup_time', e.target.value)}
                    placeholder="02:00"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Retention Window (Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={bkp.retention_days ?? 30}
                    onChange={(e) => updateSection('backup', 'retention_days', Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(bkp.auto_backup_enabled)}
                    onChange={(e) => updateSection('backup', 'auto_backup_enabled', e.target.checked)}
                  />
                  Enable Scheduled Backup Policy
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(bkp.include_uploaded_files)}
                    onChange={(e) => updateSection('backup', 'include_uploaded_files', e.target.checked)}
                  />
                  Include Uploaded Document Attachments in Full Archives
                </label>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingKey === 'backup'}
                  onClick={() => saveCategory('backup')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#061B35] text-white text-xs font-bold hover:bg-[#0E294D] disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingKey === 'backup' ? 'Saving...' : 'Save Backup Policy'}
                </button>
              </div>
            </div>
          )}

          {/* 8. MY NOTIFICATION PREFERENCES (All Users) */}
          {tab === 'my_notifications' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-800">Personal Notification Preferences</h2>
                <p className="text-xs text-slate-500 mt-0.5">Choose which alerts appear in your portal notification center.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { key: 'in_app_notices', label: 'Campus Notices & Announcements' },
                  { key: 'exam_reminders', label: 'Upcoming Examination Alerts' },
                  { key: 'fee_due_alerts', label: 'Fee Voucher & Due Date Reminders' },
                  { key: 'assignment_deadlines', label: 'Assignment Deadline Alerts' },
                  { key: 'attendance_alerts', label: 'Attendance Alerts & Updates' },
                ].map((item) => (
                  <label key={item.key} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/50 cursor-pointer">
                    <span className="text-sm font-medium text-slate-700">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(myNotif[item.key])}
                      onChange={(e) => setMyPrefs((prev) => ({
                        ...prev,
                        notification_prefs: { ...prev.notification_prefs, [item.key]: e.target.checked },
                      }))}
                    />
                  </label>
                ))}
              </div>
              <div className="max-w-xs">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Summary Digest Cadence</label>
                <select
                  value={myNotif.email_digest || 'daily'}
                  onChange={(e) => setMyPrefs((prev) => ({
                    ...prev,
                    notification_prefs: { ...prev.notification_prefs, email_digest: e.target.value },
                  }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="instant">Instant</option>
                  <option value="daily">Daily Summary</option>
                  <option value="weekly">Weekly Summary</option>
                  <option value="off">Off</option>
                </select>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingKey === 'my_preferences'}
                  onClick={saveMyPreferences}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#061B35] text-white text-xs font-bold hover:bg-[#0E294D] disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingKey === 'my_preferences' ? 'Saving...' : 'Save Notification Preferences'}
                </button>
              </div>
            </div>
          )}

          {/* 9. MY PROFILE SETTINGS (All Users) */}
          {tab === 'my_profile' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-800">Personal Profile & Display Settings</h2>
                <p className="text-xs text-slate-500 mt-0.5">Persisted to your account in MySQL across logins.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={userProfile.full_name || ''}
                    onChange={(e) => setUserProfile((p) => ({ ...p, full_name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Contact Phone</label>
                  <input
                    type="text"
                    value={userProfile.phone || ''}
                    onChange={(e) => setUserProfile((p) => ({ ...p, phone: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Default Landing Route</label>
                  <select
                    value={myProf.default_landing_page || '/app'}
                    onChange={(e) => setMyPrefs((prev) => ({
                      ...prev,
                      profile_prefs: { ...prev.profile_prefs, default_landing_page: e.target.value },
                    }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="/app">Dashboard (/app)</option>
                    <option value="/app/notices">Notices (/app/notices)</option>
                    <option value="/app/timetable">Timetable (/app/timetable)</option>
                    <option value="/app/profile">Profile (/app/profile)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Preferred Date Format</label>
                  <select
                    value={myProf.date_format || 'DD/MM/YYYY'}
                    onChange={(e) => setMyPrefs((prev) => ({
                      ...prev,
                      profile_prefs: { ...prev.profile_prefs, date_format: e.target.value },
                    }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Interface Density</label>
                  <select
                    value={myProf.density || 'comfortable'}
                    onChange={(e) => setMyPrefs((prev) => ({
                      ...prev,
                      profile_prefs: { ...prev.profile_prefs, density: e.target.value },
                    }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="comfortable">Comfortable</option>
                    <option value="compact">Compact</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Timezone</label>
                  <input
                    type="text"
                    value={myProf.timezone || 'Asia/Karachi'}
                    onChange={(e) => setMyPrefs((prev) => ({
                      ...prev,
                      profile_prefs: { ...prev.profile_prefs, timezone: e.target.value },
                    }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingKey === 'my_preferences'}
                  onClick={saveMyPreferences}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#061B35] text-white text-xs font-bold hover:bg-[#0E294D] disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingKey === 'my_preferences' ? 'Saving...' : 'Save Profile Preferences'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
