import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BookOpen,
  Clock,
  NotebookPen,
  CheckCircle2,
  Calendar,
  Plus,
  ArrowRight,
} from 'lucide-react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { CollegeLogo, PrincipalPhoto, PRINCIPAL_INFO } from '../components/CollegeBrand'
import './Dashboard.css'

function formatPKR(val) {
  const n = Number(val) || 0
  return new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 }).format(n)
}

function formatShortDate(d) {
  if (!d) return '—'
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return String(d)
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function formatDateTime(d) {
  if (!d) return '—'
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return String(d)
  return dt.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

const ACTIVITY_ICON = {
  auth: 'fa-right-to-bracket',
  attendance: 'fa-clipboard-check',
  notices: 'fa-bullhorn',
  students: 'fa-user-graduate',
  admissions: 'fa-file-signature',
  fees: 'fa-sack-dollar',
  exams: 'fa-file-pen',
  system: 'fa-bolt',
}

export default function Dashboard() {
  const { user } = useAuth()
  const [stats, setStats] = useState(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [statsError, setStatsError] = useState('')

  // Global Dashboard Date & Program Filters (Admin/Staff)
  const now = new Date()
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(now)
  const yesterdayDate = new Date(now.getTime() - 86400000)
  const yesterdayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(yesterdayDate)

  const [range, setRange] = useState('7d')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState(todayStr)
  const [dashClassFilter, setDashClassFilter] = useState('')

  // Live Attendance Viewer State
  const [attDate, setAttDate] = useState(todayStr)
  const [attClass, setAttClass] = useState('')
  const [attStatus, setAttStatus] = useState('')
  const [attSearch, setAttSearch] = useState('')
  const [attRows, setAttRows] = useState(null)
  const [attLoading, setAttLoading] = useState(false)
  const [attPage, setAttPage] = useState(1)
  const [classes, setClasses] = useState([])

  // Interactive Chart & Panel State
  const [hiddenSeries, setHiddenSeries] = useState(new Set())
  const [periodFilter, setPeriodFilter] = useState('')
  const [recentTab, setRecentTab] = useState('students')

  const isAdminOrStaff = user?.role === 'admin' || user?.role === 'staff'

  const loadStats = useCallback(async () => {
    setStatsLoading(true)
    setStatsError('')
    try {
      const q = new URLSearchParams()
      if (isAdminOrStaff) {
        q.set('range', range)
        if (fromDate) q.set('from', fromDate)
        if (toDate) q.set('to', toDate)
        if (dashClassFilter) q.set('class_id', dashClassFilter)
      }
      const { data } = await api.get(`/dashboard/stats${q.toString() ? `?${q}` : ''}`)
      setStats(data)
    } catch (e) {
      setStatsError(e.response?.data?.error || 'Failed to load dashboard statistics from MySQL')
      setStats((prev) => prev || {})
    } finally {
      setStatsLoading(false)
    }
  }, [isAdminOrStaff, range, fromDate, toDate, dashClassFilter])

  useEffect(() => {
    loadStats()
  }, [loadStats])

  useEffect(() => {
    if (isAdminOrStaff) {
      api.get('/classes').then((r) => setClasses(r.data)).catch(() => {})
    }
  }, [isAdminOrStaff])

  const loadDashboardAttendance = useCallback(async () => {
    if (!isAdminOrStaff) return
    setAttLoading(true)
    try {
      const q = new URLSearchParams()
      if (attDate) q.set('date', attDate)
      if (attClass) q.set('class_id', attClass)
      if (attStatus) q.set('status', attStatus)
      if (attSearch.trim()) q.set('search', attSearch.trim())
      const { data } = await api.get(`/attendance?${q}`)
      setAttRows(data)
      setAttPage(1)
    } catch {
      setAttRows([])
    } finally {
      setAttLoading(false)
    }
  }, [isAdminOrStaff, attDate, attClass, attStatus, attSearch])

  useEffect(() => {
    const timer = setTimeout(() => {
      loadDashboardAttendance()
    }, attSearch ? 250 : 0)
    return () => clearTimeout(timer)
  }, [loadDashboardAttendance, attSearch])

  const attSummary = useMemo(() => {
    if (!attRows) return { total: 0, present: 0, absent: 0, late: 0, leave: 0 }
    return {
      total: attRows.length,
      present: attRows.filter((r) => r.status === 'present').length,
      absent: attRows.filter((r) => r.status === 'absent').length,
      late: attRows.filter((r) => r.status === 'late').length,
      leave: attRows.filter((r) => r.status === 'leave').length,
    }
  }, [attRows])

  const ATT_PAGE_SIZE = 15
  const totalAttPages = Math.max(1, Math.ceil((attRows?.length || 0) / ATT_PAGE_SIZE))
  const pagedAttRows = useMemo(() => {
    if (!attRows) return []
    const start = (attPage - 1) * ATT_PAGE_SIZE
    return attRows.slice(start, start + ATT_PAGE_SIZE)
  }, [attRows, attPage])

  const chartPoints = useMemo(() => {
    if (!stats?.attendance_trend?.length) return []
    return stats.attendance_trend.map((t) => ({
      date: t.date,
      label: new Date(`${t.date}T00:00:00`).toLocaleDateString('en-GB', { month: 'short', day: 'numeric' }),
      present: Number(t.present) || 0,
      absent: Number(t.absent) || 0,
      late: Number(t.late) || 0,
      leave: Number(t.leave) || 0,
    }))
  }, [stats])

  const seriesMeta = [
    { k: 'present', name: 'Present', c: '#10b981' },
    { k: 'absent', name: 'Absent', c: '#ef4444' },
    { k: 'late', name: 'Late', c: '#E8B52D' },
    { k: 'leave', name: 'Leave', c: '#3b82f6' },
  ]

  const toggleSeries = (k) => {
    setHiddenSeries((prev) => {
      const next = new Set(prev)
      if (next.has(k)) next.delete(k)
      else next.add(k)
      return next
    })
  }

  const handleRangePreset = (preset) => {
    setRange(preset)
    setFromDate('')
    setToDate(preset === 'all' ? '' : todayStr)
  }

  if (!stats && statsLoading) {
    return (
      <div className="flex items-center justify-center p-16 text-slate-500">
        <i className="fa-solid fa-circle-notch fa-spin text-2xl text-[#061B35] mr-3"></i>
        <span>Loading real-time dashboard statistics...</span>
      </div>
    )
  }

  const admissions = stats?.admissions || { total: 0, pending: 0, under_review: 0, approved: 0, rejected: 0 }
  const fees = stats?.fees || { total_billed: 0, total_collected: 0, total_pending: 0, overdue_count: 0, unpaid_count: 0, partial_count: 0, paid_count: 0 }
  const examinations = stats?.examinations || { total: 0, upcoming_count: 0, ongoing_count: 0 }
  const rangeAtt = stats?.range_attendance || { total: 0, present: 0, absent: 0, late: 0, leave: 0, rate: 0 }

  return (
    <div className="dashboard-content space-y-6">
      {/* Preserved Hero Banner */}
      <section className="hero">
        <i className="fa-solid fa-graduation-cap float-ico" style={{ fontSize: '5rem', inset: '12% 22% auto auto' }}></i>
        <i className="fa-solid fa-chart-pie float-ico" style={{ fontSize: '4rem', inset: 'auto 8% 8% auto', animationDelay: '1.5s' }}></i>
        <i className="fa-solid fa-book-open float-ico" style={{ fontSize: '3.5rem', inset: 'auto auto 10% 45%', animationDelay: '3s' }}></i>
        <div className="flex items-center gap-4 min-w-0">
          <CollegeLogo className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-secondary/60 shadow-lg stitch-gold-pulse" />
          <div className="min-w-0">
            <span className="tag">
              <i className="fa-solid fa-building-columns"></i>Higher Education Department, Punjab
            </span>
            <h2>Govt. Graduate College of Commerce, <span className="stitch-text-gold-shimmer">Kamoke</span></h2>
            <p>
              Official portal for BSIT &amp; ADP Commerce (UOG), I.Com (BISE Gujranwala), and D.Com &amp; DIT (PBTE Lahore) programs.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3.5 bg-black/25 border border-secondary/40 rounded-2xl px-4 py-3 backdrop-blur-sm">
          <PrincipalPhoto className="w-14 h-14 rounded-xl border-2 border-secondary/60 shadow" />
          <div>
            <small className="block text-[10px] uppercase tracking-wider text-secondary font-semibold">
              {PRINCIPAL_INFO.designation}
            </small>
            <b className="block text-sm sm:text-base font-bold text-white leading-tight">
              {PRINCIPAL_INFO.name}
            </b>
            <span className="text-[11px] text-white/80 flex items-center gap-1 mt-0.5">
              <i className="fa-solid fa-location-dot text-secondary"></i> Kamoke, Gujranwala
            </span>
          </div>
        </div>
      </section>

      {statsError && (
        <div className="panel border-red-300 bg-red-50 text-red-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <i className="fa-solid fa-triangle-exclamation text-red-600"></i>
            <span>{statsError}</span>
          </div>
          <button type="button" onClick={loadStats} className="btn btn-primary btn-sm">
            <i className="fa-solid fa-rotate"></i> Retry
          </button>
        </div>
      )}

      {/* Role: Admin or Staff */}
      {isAdminOrStaff && (
        <>
          {/* Global Dashboard Date & Program Filters */}
          <div className="panel">
            <div className="panel-head" style={{ marginBottom: '0.75rem', paddingBottom: '0.75rem' }}>
              <div>
                <h3><i className="fa-solid fa-sliders text-[#E8B52D]"></i>Analytics &amp; Date Range Filter</h3>
                <p>
                  Showing live MySQL metrics{stats?.filters?.from ? ` from ${stats.filters.from} to ${stats.filters.to}` : ' across all recorded dates'}
                  {rangeAtt.total > 0 && ` • Range Attendance Rate: ${rangeAtt.rate}% (${rangeAtt.present}/${rangeAtt.total})`}
                </p>
              </div>
              <div className="btns">
                <button
                  type="button"
                  onClick={() => { loadStats(); loadDashboardAttendance() }}
                  className="btn btn-outline btn-sm"
                  disabled={statsLoading}
                >
                  <i className={`fa-solid fa-arrows-rotate ${statsLoading ? 'fa-spin' : ''}`}></i>
                  {statsLoading ? 'Refreshing...' : 'Refresh Data'}
                </button>
              </div>
            </div>

            <div className="filters">
              <div className="field">
                <label>Quick Range</label>
                <div className="seg">
                  {[
                    { k: 'today', l: 'Today' },
                    { k: '7d', l: '7D' },
                    { k: '14d', l: '14D' },
                    { k: '30d', l: '30D' },
                    { k: 'all', l: 'All' },
                  ].map((item) => (
                    <button
                      key={item.k}
                      type="button"
                      aria-pressed={!fromDate && range === item.k}
                      onClick={() => handleRangePreset(item.k)}
                    >
                      {item.l}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label htmlFor="dashFrom">From Date</label>
                <input
                  id="dashFrom"
                  type="date"
                  className="control"
                  value={fromDate || stats?.filters?.from || ''}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="dashTo">To Date</label>
                <input
                  id="dashTo"
                  type="date"
                  className="control"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="dashProg">Filter by Program / Class</label>
                <select
                  id="dashProg"
                  className="control"
                  value={dashClassFilter}
                  onChange={(e) => setDashClassFilter(e.target.value)}
                >
                  <option value="">All Programs &amp; Semesters</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.semester || 'Sem 1'})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 10 Real-Time MySQL KPI Cards */}
          <section className="stats-grid-adv">
            <article className="stat">
              <div className="stat-inner">
                <div className="tile"><i className="fa-solid fa-user-graduate"></i></div>
                <div className="min-w-0">
                  <div className="label">Total Students</div>
                  <div className="value">{stats?.total_students ?? 0}</div>
                  <div className="sub"><span>{stats?.active_students ?? 0} active accounts</span></div>
                </div>
              </div>
            </article>

            <article className="stat">
              <div className="stat-inner">
                <div className="tile"><i className="fa-solid fa-chalkboard-user"></i></div>
                <div className="min-w-0">
                  <div className="label">Faculty Teachers</div>
                  <div className="value">{stats?.total_teachers ?? 0}</div>
                  <div className="sub"><span>{stats?.total_lectures ?? 0} weekly lectures</span></div>
                </div>
              </div>
            </article>

            <article className="stat">
              <div className="stat-inner">
                <div className="tile"><i className="fa-solid fa-user-tie"></i></div>
                <div className="min-w-0">
                  <div className="label">Staff Members</div>
                  <div className="value">{stats?.total_staff ?? 0}</div>
                  <div className="sub"><span>{stats?.total_admins ?? 0} administrators</span></div>
                </div>
              </div>
            </article>

            <article className="stat">
              <div className="stat-inner">
                <div className="tile"><i className="fa-solid fa-school"></i></div>
                <div className="min-w-0">
                  <div className="label">Classes &amp; Terms</div>
                  <div className="value">{stats?.total_classes ?? 0}</div>
                  <div className="sub"><span>{stats?.total_sections ?? 0} sections • {stats?.total_subjects ?? 0} subjects</span></div>
                </div>
              </div>
            </article>

            <article className="stat">
              <div className="stat-inner">
                <div className="tile"><i className="fa-solid fa-clipboard-check"></i></div>
                <div className="min-w-0">
                  <div className="label">Today&apos;s Attendance</div>
                  <div className="value">{stats?.today_attendance ?? 0}</div>
                  <div className="sub">
                    <span>{stats?.today_present ?? 0} present ({stats?.today_attendance_rate ?? 0}%)</span>
                  </div>
                </div>
              </div>
            </article>

            <article className="stat">
              <div className="stat-inner">
                <div className="tile"><i className="fa-solid fa-file-signature"></i></div>
                <div className="min-w-0">
                  <div className="label">Admissions</div>
                  <div className="value">{admissions.total}</div>
                  <div className="sub"><span>{admissions.pending} pending • {admissions.approved} approved</span></div>
                </div>
              </div>
            </article>

            <article className="stat">
              <div className="stat-inner">
                <div className="tile"><i className="fa-solid fa-sack-dollar"></i></div>
                <div className="min-w-0">
                  <div className="label">Fee Collections</div>
                  <div className="value" style={{ fontSize: 'clamp(1.1rem, 1.5vw, 1.55rem)' }}>
                    PKR {formatPKR(fees.total_collected)}
                  </div>
                  <div className="sub"><span>{fees.paid_count} paid invoices</span></div>
                </div>
              </div>
            </article>

            <article className="stat">
              <div className="stat-inner">
                <div className="tile"><i className="fa-solid fa-hourglass-half"></i></div>
                <div className="min-w-0">
                  <div className="label">Pending Fees</div>
                  <div className="value" style={{ fontSize: 'clamp(1.1rem, 1.5vw, 1.55rem)' }}>
                    PKR {formatPKR(fees.total_pending)}
                  </div>
                  <div className="sub">
                    <span>{fees.unpaid_count + fees.partial_count} unpaid/partial • {fees.overdue_count} overdue</span>
                  </div>
                </div>
              </div>
            </article>

            <article className="stat">
              <div className="stat-inner">
                <div className="tile"><i className="fa-solid fa-file-pen"></i></div>
                <div className="min-w-0">
                  <div className="label">Upcoming Exams</div>
                  <div className="value">{examinations.upcoming_count}</div>
                  <div className="sub"><span>{examinations.ongoing_count} ongoing • {examinations.total} total</span></div>
                </div>
              </div>
            </article>

            <article className="stat">
              <div className="stat-inner">
                <div className="tile"><i className="fa-solid fa-bullhorn"></i></div>
                <div className="min-w-0">
                  <div className="label">College Notices</div>
                  <div className="value">{stats?.total_notices ?? 0}</div>
                  <div className="sub"><span>Active campus circulars</span></div>
                </div>
              </div>
            </article>
          </section>

          {/* Academic Quick Summary & Quick Actions */}
          <div className="panel quick-bar">
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem', fontSize: 'var(--fs-xs)' }}>
              <span className="badge" style={{ '--c': '#061B35' }}>
                <i className="fa-solid fa-book-open"></i> Course Subjects: <b>{stats?.total_subjects ?? 0}</b>
              </span>
              <span className="badge" style={{ '--c': '#b45309' }}>
                <i className="fa-solid fa-calendar-days"></i> Weekly Lectures: <b>{stats?.total_lectures ?? 0}</b>
              </span>
              <span className="badge" data-s="present">
                <i className="fa-solid fa-circle-check"></i> Today Present: <b>{stats?.today_present ?? 0}</b>
              </span>
              <span className="badge" data-s="absent">
                <i className="fa-solid fa-circle-xmark"></i> Today Absent: <b>{stats?.today_absent ?? 0}</b>
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
              <Link className="btn btn-primary btn-sm" to="/app/attendance"><i className="fa-solid fa-clipboard-check"></i> Mark Attendance</Link>
              <Link className="btn btn-outline btn-sm" to="/app/students"><i className="fa-solid fa-user-plus"></i> Students</Link>
              <Link className="btn btn-outline btn-sm" to="/app/admissions"><i className="fa-solid fa-file-signature"></i> Admissions</Link>
              {user.role === 'admin' && (
                <Link className="btn btn-outline btn-sm" to="/app/users"><i className="fa-solid fa-users"></i> Faculty &amp; Staff</Link>
              )}
              <Link className="btn btn-outline btn-sm" to="/app/classes"><i className="fa-solid fa-school"></i> Classes</Link>
              <Link className="btn btn-outline btn-sm" to="/app/timetable"><i className="fa-solid fa-calendar-days"></i> Timetable</Link>
              <Link className="btn btn-outline btn-sm" to="/app/notices"><i className="fa-solid fa-bullhorn"></i> Post Notice</Link>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => window.print()}>
                <i className="fa-solid fa-print"></i> Print
              </button>
            </div>
          </div>

          {/* Interactive Recharts Analytics Section */}
          <section className="charts-grid">
            {/* 1. Interactive Attendance Trend AreaChart */}
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h3><i className="fa-solid fa-chart-area text-[#E8B52D]"></i>Attendance Trend</h3>
                  <p>Daily student attendance breakdown over selected period ({chartPoints.length} active days).</p>
                </div>
                <div className="chart-legend" style={{ marginTop: 0 }}>
                  {seriesMeta.map((se) => (
                    <button
                      key={se.k}
                      type="button"
                      style={{ '--c': se.c }}
                      aria-pressed={!hiddenSeries.has(se.k)}
                      onClick={() => toggleSeries(se.k)}
                    >
                      {se.name}
                    </button>
                  ))}
                </div>
              </div>

              {chartPoints.length === 0 ? (
                <div className="empty py-10">
                  <i className="fa-solid fa-chart-line"></i>
                  <p><b>No attendance records found for this date range.</b></p>
                  <div className="mt-2">
                    <button type="button" onClick={() => handleRangePreset('all')}>
                      Show all recorded dates
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ width: '100%', height: 275 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartPoints} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="gradPresent" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="gradAbsent" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#ef4444" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(6,27,53,0.1)" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#061B35',
                          borderColor: '#E8B52D',
                          borderRadius: '8px',
                          color: '#fff',
                          fontSize: '12px',
                        }}
                      />
                      {!hiddenSeries.has('present') && (
                        <Area type="monotone" dataKey="present" name="Present" stroke="#10b981" strokeWidth={2.5} fill="url(#gradPresent)" />
                      )}
                      {!hiddenSeries.has('absent') && (
                        <Area type="monotone" dataKey="absent" name="Absent" stroke="#ef4444" strokeWidth={2} fill="url(#gradAbsent)" />
                      )}
                      {!hiddenSeries.has('late') && (
                        <Area type="monotone" dataKey="late" name="Late" stroke="#E8B52D" strokeWidth={2} fillOpacity={0} />
                      )}
                      {!hiddenSeries.has('leave') && (
                        <Area type="monotone" dataKey="leave" name="Leave" stroke="#3b82f6" strokeWidth={2} fillOpacity={0} />
                      )}
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* 2. Program Enrollment & Today's Attendance BarChart */}
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h3><i className="fa-solid fa-chart-column text-[#E8B52D]"></i>Enrollment by Program</h3>
                  <p>Real student distribution and weekly lecture counts across college programs.</p>
                </div>
                <Link className="btn btn-outline btn-sm" to="/app/classes">Programs</Link>
              </div>

              {!stats?.program_chart_data?.length ? (
                <div className="empty py-10">
                  <i className="fa-solid fa-school"></i>
                  <p><b>No programs configured yet.</b></p>
                </div>
              ) : (
                <div style={{ width: '100%', height: 275 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.program_chart_data} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(6,27,53,0.1)" />
                      <XAxis dataKey="program" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#061B35',
                          borderColor: '#E8B52D',
                          borderRadius: '8px',
                          color: '#fff',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="students" name="Enrolled Students" fill="#061B35" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="lectures" name="Weekly Lectures" fill="#E8B52D" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="today_present" name="Today Present" fill="#10b981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* 3. Fee Collection Overview */}
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h3><i className="fa-solid fa-coins text-[#E8B52D]"></i>Fee Collection Analytics</h3>
                  <p>Real-time billed, collected, and pending fee summary from MySQL.</p>
                </div>
                <span className="badge" style={{ '--c': '#061B35' }}>
                  {fees.total_invoices || 0} Invoices
                </span>
              </div>

              {(stats?.monthly_fee_collections?.length || 0) > 0 ? (
                <div style={{ width: '100%', height: 275 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.monthly_fee_collections} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(6,27,53,0.1)" />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip
                        formatter={(value) => [`PKR ${formatPKR(value)}`, 'Collected']}
                        contentStyle={{
                          backgroundColor: '#061B35',
                          borderColor: '#E8B52D',
                          borderRadius: '8px',
                          color: '#fff',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="collected" name="Fee Collected (PKR)" fill="#E8B52D" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="empty py-8">
                  <i className="fa-solid fa-receipt"></i>
                  <p><b>No fee collections recorded yet.</b></p>
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-center text-xs">
                    <div className="p-2.5 rounded-lg border" style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}>
                      <span className="block" style={{ color: 'var(--muted)' }}>Billed</span>
                      <b style={{ color: 'var(--text)' }}>PKR {formatPKR(fees.total_billed)}</b>
                    </div>
                    <div className="p-2.5 rounded-lg border" style={{ background: 'color-mix(in srgb, var(--ok) 12%, transparent)', borderColor: 'color-mix(in srgb, var(--ok) 35%, transparent)' }}>
                      <span className="block" style={{ color: 'var(--ok)' }}>Collected</span>
                      <b style={{ color: 'var(--ok)' }}>PKR {formatPKR(fees.total_collected)}</b>
                    </div>
                    <div className="p-2.5 rounded-lg border" style={{ background: 'color-mix(in srgb, var(--warn) 14%, transparent)', borderColor: 'color-mix(in srgb, var(--warn) 40%, transparent)' }}>
                      <span className="block" style={{ color: '#b45309' }}>Pending</span>
                      <b style={{ color: '#b45309' }}>PKR {formatPKR(fees.total_pending)}</b>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Bento: Live Attendance Viewer + Aside (Recent Activities & Notices) */}
          <section className="bento">
            {/* Left/Main Column: Live Attendance Viewer (Preserved + Search + Pagination) */}
            <div className="panel viewer">
              <div className="panel-head">
                <div>
                  <h3><span className="live-dot"></span>Live Attendance Viewer &amp; Saved Records</h3>
                  <p>Filter by date, program, status, or student to inspect attendance records in real time.</p>
                </div>
                <div className="btns">
                  <Link className="btn btn-outline btn-sm" to="/app/attendance-records">
                    Open Full Attendance Sheet <i className="fa-solid fa-arrow-right"></i>
                  </Link>
                  <Link className="btn btn-primary btn-sm" to="/app/attendance">
                    <i className="fa-solid fa-clipboard-check"></i>Mark Today
                  </Link>
                </div>
              </div>

              {/* Filters */}
              <div className="filters">
                <div className="field">
                  <label htmlFor="fDate">Filter by Date</label>
                  <div className="row">
                    <input
                      id="fDate"
                      type="date"
                      className="control"
                      value={attDate}
                      onChange={(e) => setAttDate(e.target.value)}
                    />
                    {attDate && (
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => setAttDate('')}
                        title="Show all dates"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="field">
                  <label>Quick Date</label>
                  <div className="seg">
                    <button
                      type="button"
                      aria-pressed={attDate === todayStr}
                      onClick={() => setAttDate(todayStr)}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      aria-pressed={attDate === yesterdayStr}
                      onClick={() => setAttDate(yesterdayStr)}
                    >
                      Yesterday
                    </button>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="fProg">Program / Class</label>
                  <select
                    id="fProg"
                    className="control"
                    value={attClass}
                    onChange={(e) => setAttClass(e.target.value)}
                  >
                    <option value="">All Programs &amp; Years</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.semester || 'Sem 1'})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="fStatus">Status</label>
                  <select
                    id="fStatus"
                    className="control"
                    value={attStatus}
                    onChange={(e) => setAttStatus(e.target.value)}
                  >
                    <option value="">All Statuses</option>
                    <option value="present">Present Only</option>
                    <option value="absent">Absent Only</option>
                    <option value="late">Late Only</option>
                    <option value="leave">Leave Only</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="fSearch">Search Student</label>
                  <input
                    id="fSearch"
                    type="search"
                    className="control"
                    placeholder="Name or Roll No..."
                    value={attSearch}
                    onChange={(e) => setAttSearch(e.target.value)}
                  />
                </div>
              </div>

              {/* Summary Badges */}
              <div className="summary">
                <b>Selected Summary:</b>
                <span className="badge">Total: {attSummary.total}</span>
                <span className="badge" data-s="present">
                  <i className="fa-solid fa-circle-check"></i>
                  Present: {attSummary.present} ({attSummary.total > 0 ? Math.round((attSummary.present / attSummary.total) * 100) : 0}%)
                </span>
                <span className="badge" data-s="absent">
                  <i className="fa-solid fa-circle-xmark"></i>
                  Absent: {attSummary.absent}
                </span>
                <span className="badge" data-s="late">
                  <i className="fa-solid fa-clock"></i>
                  Late: {attSummary.late}
                </span>
                <span className="badge" data-s="leave">
                  <i className="fa-solid fa-circle-exclamation"></i>
                  Leave: {attSummary.leave}
                </span>
              </div>

              {/* Attendance Table */}
              <div className="table-wrap">
                {attLoading ? (
                  <div className="p-8 text-center text-slate-400">
                    <i className="fa-solid fa-circle-notch fa-spin text-xl text-[#061B35] mb-2"></i>
                    <p className="text-xs">Loading attendance records...</p>
                  </div>
                ) : !attRows || attRows.length === 0 ? (
                  <div className="empty">
                    <i className="fa-solid fa-clipboard-check"></i>
                    <p><b>{attDate ? `No attendance marked for date ${attDate}.` : 'No attendance records match these filters.'}</b></p>
                    <div className="mt-2">
                      <Link to="/app/attendance">Click here to mark attendance now</Link>
                    </div>
                  </div>
                ) : (
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Roll No.</th>
                        <th>Student</th>
                        <th>Program</th>
                        <th>Section</th>
                        <th>Status</th>
                        <th>Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedAttRows.map((r, i) => (
                        <tr key={r.id || i}>
                          <td className="mono">{r.date}</td>
                          <td className="mono">{r.roll_number}</td>
                          <td><b>{r.student_name}</b></td>
                          <td className="text-slate-500">{r.class_name || '—'}</td>
                          <td className="text-slate-500">{r.section_name || '—'}</td>
                          <td>
                            <span className="badge" data-s={r.status}>
                              <i className={`fa-solid ${
                                r.status === 'present' ? 'fa-circle-check' :
                                  r.status === 'absent' ? 'fa-circle-xmark' :
                                    r.status === 'late' ? 'fa-clock' : 'fa-circle-exclamation'
                              }`}></i>
                              {r.status.charAt(0).toUpperCase() + r.status.slice(1)}
                            </span>
                          </td>
                          <td className="text-slate-500">{r.remarks || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {attRows && attRows.length > ATT_PAGE_SIZE && (
                <div className="flex flex-wrap items-center justify-between gap-2 mt-3 text-xs text-slate-500">
                  <span>
                    Showing {(attPage - 1) * ATT_PAGE_SIZE + 1}–{Math.min(attPage * ATT_PAGE_SIZE, attRows.length)} of <b>{attRows.length}</b> records
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={attPage <= 1}
                      onClick={() => setAttPage((p) => Math.max(1, p - 1))}
                      className="btn btn-outline btn-sm disabled:opacity-40"
                    >
                      Prev
                    </button>
                    <span className="px-2 font-semibold text-[#061B35]">
                      Page {attPage} / {totalAttPages}
                    </span>
                    <button
                      type="button"
                      disabled={attPage >= totalAttPages}
                      onClick={() => setAttPage((p) => Math.min(totalAttPages, p + 1))}
                      className="btn btn-outline btn-sm disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Right/Aside Column: Recent Activities & Recent Notices */}
            <div className="aside">
              {/* Recent Activities Timeline */}
              <div className="panel">
                <div className="panel-title">
                  <i className="fa-solid fa-clock-rotate-left"></i>Recent Activities
                </div>
                {(!stats?.recent_activities || stats.recent_activities.length === 0) ? (
                  <div className="empty py-6">
                    <i className="fa-solid fa-clock-rotate-left"></i>
                    <p><b>No recent activities logged yet.</b></p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-0.5">
                    {stats.recent_activities.map((act) => (
                      <div key={act.id} className="activity-item">
                        <div className="activity-ico">
                          <i className={`fa-solid ${ACTIVITY_ICON[act.type] || 'fa-circle-dot'}`}></i>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold leading-snug" style={{ color: 'var(--text)' }}>
                            {act.title}
                          </div>
                          <div className="text-[11px] mt-0.5 flex flex-wrap items-center gap-2" style={{ color: 'var(--muted)' }}>
                            <span><i className="fa-regular fa-user mr-1"></i>{act.actor}</span>
                            <span>•</span>
                            <span>{formatDateTime(act.created_at)}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Notices */}
              <div className="panel">
                <div className="panel-title">
                  <i className="fa-solid fa-bullhorn"></i>Recent Notices
                </div>
                <div className="notice-list">
                  {(stats?.recent_notices && stats.recent_notices.length > 0) ? (
                    stats.recent_notices.map((n) => (
                      <article key={n.id} className="notice" data-p={n.priority || 'normal'}>
                        <div className="n-ico">
                          <i className={`fa-solid ${
                            n.priority === 'urgent' ? 'fa-triangle-exclamation' :
                              n.priority === 'high' ? 'fa-circle-exclamation' : 'fa-bullhorn'
                          }`}></i>
                        </div>
                        <div className="min-w-0 flex-1">
                          <b>{n.title}</b>
                          {n.description && (
                            <p style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '3px', lineHeight: 1.4 }}>
                              {n.description}
                            </p>
                          )}
                          <div className="meta">
                            <i className="fa-regular fa-calendar"></i>
                            {formatShortDate(n.created_at)}
                            <span className="badge" data-s={n.priority || 'normal'}>
                              {n.priority ? n.priority.charAt(0).toUpperCase() + n.priority.slice(1) : 'Normal'}
                            </span>
                            {n.target_role && (
                              <span className="badge" style={{ '--c': '#1E314C', textTransform: 'capitalize' }}>
                                {n.target_role === 'all' ? 'All Campus' : n.target_role}
                              </span>
                            )}
                          </div>
                        </div>
                      </article>
                    ))
                  ) : (
                    <div className="empty py-6">
                      <i className="fa-solid fa-bullhorn"></i>
                      <p><b>No notices posted yet.</b></p>
                    </div>
                  )}
                </div>
                <div className="panel-foot">
                  <Link className="btn btn-outline btn-sm" to="/app/notices">
                    View all notices <i className="fa-solid fa-arrow-right"></i>
                  </Link>
                </div>
              </div>
            </div>
          </section>

          {/* Upcoming Examinations + Recent Students / Admissions */}
          <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(340px, 100%), 1fr))', gap: 'var(--gap)', alignItems: 'start' }}>
            {/* Upcoming Examinations Panel */}
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h3><i className="fa-solid fa-file-pen text-[#E8B52D]"></i>Upcoming Examinations</h3>
                  <p>Scheduled midterms, finals, practicals, and annual board examinations.</p>
                </div>
                <span className="badge" style={{ '--c': '#061B35' }}>
                  {examinations.upcoming_count} Upcoming
                </span>
              </div>

              {(!stats?.upcoming_exams || stats.upcoming_exams.length === 0) ? (
                <div className="empty py-8">
                  <i className="fa-solid fa-calendar-check"></i>
                  <p><b>No upcoming examinations scheduled yet.</b></p>
                  <span className="text-xs text-slate-500 block mt-1">
                    Examinations created in the Examination module will appear here automatically.
                  </span>
                </div>
              ) : (
                <div className="table-wrap" style={{ maxBlockSize: '20rem' }}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Exam Title</th>
                        <th>Type</th>
                        <th>Start Date</th>
                        <th>Papers</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.upcoming_exams.map((ex) => (
                        <tr key={ex.id}>
                          <td>
                            <b>{ex.title}</b>
                            <div className="text-[11px] text-slate-500">{ex.semester || ex.academic_year}</div>
                          </td>
                          <td className="capitalize">{ex.exam_type}</td>
                          <td className="mono">{formatShortDate(ex.start_date)}</td>
                          <td className="mono">{ex.papers_count}</td>
                          <td>
                            <span className="badge" data-s={ex.status === 'ongoing' ? 'high' : 'leave'}>
                              {ex.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Recent Students & Recent Admissions Tabbed Panel */}
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h3><i className="fa-solid fa-users-viewfinder text-[#E8B52D]"></i>Recent Records</h3>
                  <p>Latest enrolled students and incoming admission applications from MySQL.</p>
                </div>
                <div className="seg">
                  <button
                    type="button"
                    aria-pressed={recentTab === 'students'}
                    onClick={() => setRecentTab('students')}
                  >
                    Students ({stats?.recent_students?.length || 0})
                  </button>
                  <button
                    type="button"
                    aria-pressed={recentTab === 'admissions'}
                    onClick={() => setRecentTab('admissions')}
                  >
                    Admissions ({admissions.total})
                  </button>
                </div>
              </div>

              {recentTab === 'students' ? (
                (!stats?.recent_students || stats.recent_students.length === 0) ? (
                  <div className="empty py-8">
                    <i className="fa-solid fa-user-graduate"></i>
                    <p><b>No student records found.</b></p>
                  </div>
                ) : (
                  <div className="table-wrap" style={{ maxBlockSize: '20rem' }}>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Roll No.</th>
                          <th>Student</th>
                          <th>Program</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.recent_students.map((st) => (
                          <tr key={st.id}>
                            <td className="mono">{st.roll_number}</td>
                            <td>
                              <b>{st.full_name}</b>
                              <div className="text-[11px] text-slate-500">{st.email}</div>
                            </td>
                            <td>
                              {st.class_name || '—'}
                              <div className="text-[11px] text-slate-500">{st.semester || ''}</div>
                            </td>
                            <td>
                              <span className="badge" data-s={st.is_active ? 'present' : 'absent'}>
                                {st.is_active ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : (
                (!stats?.recent_admissions || stats.recent_admissions.length === 0) ? (
                  <div className="empty py-8">
                    <i className="fa-solid fa-file-signature"></i>
                    <p><b>No admission applications submitted yet.</b></p>
                    <span className="text-xs text-slate-500 block mt-1">
                      Applications submitted through the Admission pipeline will appear here.
                    </span>
                  </div>
                ) : (
                  <div className="table-wrap" style={{ maxBlockSize: '20rem' }}>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Applicant</th>
                          <th>Program</th>
                          <th>Status</th>
                          <th>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.recent_admissions.map((ad) => (
                          <tr key={ad.id}>
                            <td>
                              <b>{ad.applicant_name}</b>
                              <div className="text-[11px] text-slate-500">{ad.email}</div>
                            </td>
                            <td>{ad.program_applied} ({ad.semester_applied})</td>
                            <td>
                              <span
                                className="badge"
                                data-s={ad.status === 'approved' ? 'present' : ad.status === 'rejected' ? 'absent' : 'high'}
                              >
                                {ad.status}
                              </span>
                            </td>
                            <td className="mono">{formatShortDate(ad.created_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              )}

              <div className="panel-foot">
                <Link className="btn btn-outline btn-sm" to="/app/students">
                  Open Student Directory <i className="fa-solid fa-arrow-right"></i>
                </Link>
              </div>
            </div>
          </section>

          {/* Program-wise Enrollment & Curriculum + Faculty Teaching Load (Preserved) */}
          <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(360px, 100%), 1fr))', gap: 'var(--gap)', alignItems: 'start' }}>
            {/* Program Breakdown Panel */}
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h3><i className="fa-solid fa-school text-[#E8B52D]"></i>Programs, Enrollment &amp; Curriculum</h3>
                  <p>Students, subjects, weekly lectures, and today&apos;s attendance across all programs.</p>
                </div>
                <div className="btns">
                  <Link className="btn btn-outline btn-sm" to="/app/classes">Manage Classes</Link>
                </div>
              </div>
              <div className="table-wrap" style={{ maxBlockSize: '24rem' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Program</th>
                      <th>Semester / Year</th>
                      <th>Students</th>
                      <th>Subjects</th>
                      <th>Lectures/wk</th>
                      <th>Today Att.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(stats?.program_breakdown || []).map((p) => (
                      <tr key={p.id}>
                        <td><b>{p.name}</b><div style={{ fontSize: '10.5px', color: 'var(--muted)' }}>{p.academic_year}</div></td>
                        <td><span className="badge" style={{ '--c': '#061B35' }}>{p.semester}</span></td>
                        <td className="mono">{p.student_count}</td>
                        <td className="mono">{p.subject_count}</td>
                        <td className="mono">{p.lecture_count}</td>
                        <td>
                          {p.today_marked > 0 ? (
                            <span className="badge" data-s="present">{p.today_present}/{p.today_marked} Present</span>
                          ) : (
                            <span className="badge" style={{ '--c': '#64748b' }}>Pending</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Faculty Teaching Load Panel */}
            <div className="panel">
              <div className="panel-head">
                <div>
                  <h3><i className="fa-solid fa-chalkboard-user text-[#E8B52D]"></i>Faculty Teaching Load</h3>
                  <p>Weekly lectures and assigned subjects for all {stats?.total_teachers ?? 0} faculty members.</p>
                </div>
                <div className="btns">
                  <Link className="btn btn-outline btn-sm" to="/app/users">Faculty Directory</Link>
                </div>
              </div>
              <div className="table-wrap" style={{ maxBlockSize: '24rem' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Teacher</th>
                      <th>Lectures/wk</th>
                      <th>Classes</th>
                      <th>Subjects Taught</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(stats?.faculty_workload || []).map((t) => (
                      <tr key={t.id}>
                        <td>
                          <Link to={`/app/timetable?teacher_id=${t.id}`} style={{ fontWeight: 700, color: '#061B35', textDecoration: 'underline' }}>
                            {t.full_name}
                          </Link>
                        </td>
                        <td><span className="badge" style={{ '--c': '#061B35' }}>{t.lectures} Lec/wk</span></td>
                        <td className="mono">{t.classes_count}</td>
                        <td style={{ whiteSpace: 'normal', minWidth: '200px', fontSize: '11.5px', color: 'var(--muted)' }}>
                          {t.subjects.length ? t.subjects.join(', ') : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Today's Lecture Schedule Panel (Preserved) */}
          <div className="panel">
            <div className="panel-head">
              <div>
                <h3><i className="fa-solid fa-calendar-day text-[#E8B52D]"></i>Today&apos;s Lecture Schedule ({stats?.today_day || 'Today'})</h3>
                <p>Live classes scheduled for {stats?.today_date || 'today'} across all programs and semesters.</p>
              </div>
              <div className="btns" style={{ alignItems: 'center' }}>
                <select
                  className="control"
                  style={{ width: 'auto', minWidth: '140px' }}
                  value={periodFilter}
                  onChange={(e) => setPeriodFilter(e.target.value)}
                >
                  <option value="">All Periods (P1–P6)</option>
                  {[1, 2, 3, 4, 5, 6].map((p) => (
                    <option key={p} value={String(p)}>Period {p}</option>
                  ))}
                </select>
                <Link className="btn btn-primary btn-sm" to="/app/timetable">
                  Full Timetable <i className="fa-solid fa-arrow-right"></i>
                </Link>
              </div>
            </div>

            {(!stats?.today_lectures || stats.today_lectures.length === 0) ? (
              <div className="empty py-6">
                <i className="fa-solid fa-calendar-xmark"></i>
                <p><b>No regular lectures scheduled for {stats?.today_day || 'today'}.</b></p>
              </div>
            ) : (
              <div className="table-wrap" style={{ maxBlockSize: '22rem' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Period</th>
                      <th>Time</th>
                      <th>Program &amp; Semester</th>
                      <th>Subject</th>
                      <th>Faculty Teacher</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.today_lectures
                      .filter((l) => !periodFilter || String(l.period) === periodFilter)
                      .map((l) => (
                        <tr key={l.id}>
                          <td><span className="badge" style={{ '--c': '#061B35' }}>P{l.period}</span></td>
                          <td className="mono">{l.start_time ? `${l.start_time.slice(0, 5)} – ${l.end_time?.slice(0, 5)}` : '—'}</td>
                          <td><b>{l.class_name}</b> ({l.class_semester})</td>
                          <td style={{ fontWeight: 600 }}>{l.subject_name || '—'}</td>
                          <td>{l.teacher_name || '—'}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Role: Teacher (j.html Faculty Workspace Dashboard) */}
      {user.role === 'teacher' && (() => {
        const classCards = stats?.my_class_cards || []
        const allSchedule = stats?.my_schedule || []
        const todayDay = stats?.today_day || new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'Asia/Karachi' }).format(new Date())
        const todayLectures = allSchedule.filter((l) => l.day_of_week === todayDay)
        const perfRows = stats?.student_performance || []

        // Compute current HH:MM in Asia/Karachi to tag Completed / Up Next / Scheduled
        const karachiTime = new Intl.DateTimeFormat('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'Asia/Karachi',
        }).format(new Date())

        let upNextAssigned = false
        const taggedTodayLectures = todayLectures.map((l) => {
          const start = l.start_time ? l.start_time.slice(0, 5) : ''
          const end = l.end_time ? l.end_time.slice(0, 5) : ''
          let status = 'Scheduled'
          if (end && end <= karachiTime) {
            status = 'Completed'
          } else if (!upNextAssigned) {
            status = 'Up Next'
            upNextAssigned = true
          }
          return { ...l, status }
        })

        return (
          <div className="space-y-6">
            {/* Faculty Workspace Header Bar */}
            <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-[16px] font-bold text-[#0B1C30] truncate">
                  Faculty Workspace — Govt. Graduate College of Commerce, Kamoke
                </h2>
                <p className="text-[13px] text-slate-600 mt-0.5 truncate">
                  {user.full_name} • Teacher Portal • Department of Information Technology &amp; Commerce
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-[13px] font-mono">
                  <Calendar className="w-4 h-4 text-[#061B35]" />
                  <span>{formatShortDate(stats?.today_date || todayStr)}</span>
                </div>
                <Link
                  to="/app/assignments"
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#061B35] text-white hover:bg-[#1E314C] transition-colors text-[13px] font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Assignment</span>
                </Link>
              </div>
            </div>

            {/* Faculty KPI Row */}
            <section aria-label="Faculty Metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <article className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-2">
                <header className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[12px] font-semibold text-slate-500">Assigned Classes</h3>
                    <p className="text-[28px] font-bold text-[#0B1C30] tabular-nums mt-1 leading-tight">
                      {stats?.my_classes ?? 0}
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-[#061B35]">
                    <BookOpen className="w-5 h-5" />
                  </div>
                </header>
                <p className="text-[13px] text-slate-500">
                  {stats?.my_students ?? 0} total students enrolled
                </p>
              </article>

              <article className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-2">
                <header className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[12px] font-semibold text-slate-500">Weekly Lectures</h3>
                    <p className="text-[28px] font-bold text-[#0B1C30] tabular-nums mt-1 leading-tight">
                      {stats?.my_lectures ?? 0}
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-[#061B35]">
                    <Clock className="w-5 h-5" />
                  </div>
                </header>
                <p className="text-[13px] text-slate-500">
                  {stats?.today_lectures ?? todayLectures.length} lectures scheduled today
                </p>
              </article>

              <article className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-2">
                <header className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[12px] font-semibold text-slate-500">Pending Grading</h3>
                    <p className="text-[28px] font-bold text-[#0B1C30] tabular-nums mt-1 leading-tight">
                      {stats?.pending_grading ?? 0}
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-[#061B35]">
                    <NotebookPen className="w-5 h-5" />
                  </div>
                </header>
                <p className="text-[13px] text-[#B45309] font-medium truncate">
                  {stats?.pending_assignment_title
                    ? `${stats.pending_assignment_title} due`
                    : `${stats?.upcoming_exams?.length || 0} upcoming exams`}
                </p>
              </article>

              <article className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-2">
                <header className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[12px] font-semibold text-slate-500">Class Attendance Avg</h3>
                    <p className="text-[28px] font-bold text-[#0B1C30] tabular-nums mt-1 leading-tight">
                      {stats?.class_attendance_avg ?? 0}%
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-[#061B35]">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                </header>
                <p className="text-[13px] text-[#047857] font-medium">
                  {stats?.my_notices ?? 0} published campus notices
                </p>
              </article>
            </section>

            {/* My Active Classes & Today's Schedule */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[18px] font-semibold text-[#0B1C30]">My Active Classes</h2>
                  <Link to="/app/classes" className="text-[12px] font-semibold text-[#061B35] hover:underline">
                    View All Classes
                  </Link>
                </div>

                {classCards.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500">
                    <i className="fa-solid fa-school text-2xl mb-2 text-slate-400"></i>
                    <p className="font-semibold text-slate-700">No classes assigned yet.</p>
                    <p className="text-xs mt-1">Classes assigned to you as class teacher or in the timetable will appear here.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
                    {classCards.map((c) => (
                      <article
                        key={c.id}
                        className="h-full bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4 hover:border-[#E8B52D] transition-colors"
                      >
                        <header>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="font-mono text-[11px] font-medium text-[#061B35]">
                              {c.code}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] text-[12px] font-semibold">
                              {c.attendance_rate}% Att.
                            </span>
                          </div>
                          <h3 className="text-[15px] font-semibold text-[#0B1C30]">{c.subject_summary}</h3>
                          <p className="text-[13px] text-slate-500 mt-1">
                            {c.name}{c.semester ? ` • ${c.semester}` : ''}{c.room && c.room !== '—' ? ` • ${c.room}` : ''}
                          </p>
                        </header>
                        <footer className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                          <span className="font-mono text-[12px] text-slate-500">
                            {c.student_count} students
                          </span>
                          <Link
                            to={`/app/attendance?class_id=${c.id}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#061B35] text-white hover:bg-[#1E314C] transition-colors text-[12px] font-semibold"
                          >
                            <span>Mark Attendance</span>
                          </Link>
                        </footer>
                      </article>
                    ))}
                  </div>
                )}
              </div>

              {/* Today's Timetable */}
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[18px] font-semibold text-[#0B1C30]">Today&apos;s Timetable</h2>
                  <div className="flex items-center gap-3">
                    <span className="text-[12px] font-semibold text-[#061B35]">{todayDay}</span>
                    <Link
                      to={`/app/timetable?teacher_id=${user.id}`}
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#B45309] hover:underline"
                    >
                      <span>Full Week</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>

                {taggedTodayLectures.length === 0 ? (
                  <div className="p-6 rounded-lg bg-slate-50 border border-slate-200 text-center text-slate-500">
                    <p className="text-[13px] font-semibold text-slate-700">No lectures scheduled for {todayDay}.</p>
                    <p className="text-[12px] mt-1">
                      You have {allSchedule.length} total weekly lectures.{' '}
                      <Link to={`/app/timetable?teacher_id=${user.id}`} className="text-[#061B35] font-semibold underline">
                        View Weekly Timetable
                      </Link>
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {taggedTodayLectures.map((l) => {
                      const isUpNext = l.status === 'Up Next'
                      const pillClass =
                        l.status === 'Completed'
                          ? 'bg-[#D1FAE5] text-[#065F46]'
                          : isUpNext
                            ? 'bg-[#FEF3C7] text-[#78350F]'
                            : 'bg-[#DBEAFE] text-[#1E40AF]'
                      return (
                        <div
                          key={l.id}
                          className={`p-3.5 rounded-lg bg-slate-50 border flex items-center justify-between gap-3 ${
                            isUpNext ? 'border-[#E8B52D]' : 'border-slate-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-[13px] font-medium text-[#061B35] tabular-nums">
                              {l.start_time && l.end_time
                                ? `${l.start_time.slice(0, 5)} – ${l.end_time.slice(0, 5)}`
                                : `Period ${l.period}`}
                            </div>
                            <div className="text-[14px] font-semibold text-[#0B1C30] truncate">
                              {l.subject_name || 'Lecture'} ({l.class_name}{l.class_semester ? ` • ${l.class_semester}` : ''})
                            </div>
                            <div className="text-[13px] text-slate-500">
                              {l.room ? `Room ${l.room}` : 'Assigned Room'}
                            </div>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full text-[12px] font-semibold shrink-0 ${pillClass}`}>
                            {l.status}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* Student Performance & Marks Entry Table */}
            <section className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[18px] font-semibold text-[#0B1C30]">
                    Student Performance &amp; Marks Entry
                  </h2>
                  <p className="text-[13px] text-slate-500">
                    Continuous assessment, attendance &amp; exam marks ledger across your assigned classes.
                  </p>
                </div>
                <Link
                  to="/app/results"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#061B35] text-white hover:bg-[#1E314C] transition-colors text-[12px] font-semibold"
                >
                  <span>Publish Marks</span>
                </Link>
              </div>
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 text-[12px] font-semibold text-slate-500">Roll No.</th>
                      <th scope="col" className="px-4 py-2.5 text-[12px] font-semibold text-slate-500">Student Name</th>
                      <th scope="col" className="px-4 py-2.5 text-[12px] font-semibold text-slate-500">Class</th>
                      <th scope="col" className="px-4 py-2.5 text-[12px] font-semibold text-slate-500">Attendance</th>
                      <th scope="col" className="px-4 py-2.5 text-[12px] font-semibold text-slate-500">Assignment Avg</th>
                      <th scope="col" className="px-4 py-2.5 text-[12px] font-semibold text-slate-500">Exam Avg</th>
                      <th scope="col" className="px-4 py-2.5 text-[12px] font-semibold text-slate-500">Standing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {perfRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">
                          No student records found for your assigned classes yet.
                        </td>
                      </tr>
                    ) : (
                      perfRows.map((s) => {
                        const badgeClass =
                          s.standing === 'Excellent'
                            ? 'bg-[#D1FAE5] text-[#065F46]'
                            : s.standing === 'At Risk'
                              ? 'bg-[#FEF3C7] text-[#78350F]'
                              : 'bg-[#DBEAFE] text-[#1E40AF]'
                        return (
                          <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                            <td className="px-4 py-2.5 font-mono text-[13px] tabular-nums text-[#0B1C30]">
                              {s.roll_number}
                            </td>
                            <td className="px-4 py-2.5 text-[14px] font-medium text-[#0B1C30]">
                              {s.full_name}
                            </td>
                            <td className="px-4 py-2.5 text-[13px] text-slate-600">
                              {s.class_name || '—'}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[13px] tabular-nums text-[#0B1C30]">
                              {s.attendance_pct}%
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[13px] tabular-nums text-[#0B1C30]">
                              {s.assignment_avg !== null ? s.assignment_avg : '—'}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[13px] tabular-nums text-[#0B1C30]">
                              {s.exam_avg !== null ? s.exam_avg : '—'}
                            </td>
                            <td className="px-4 py-2.5">
                              <span className={`px-2.5 py-0.5 rounded-full text-[12px] font-semibold ${badgeClass}`}>
                                {s.standing}
                              </span>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )
      })()}

      {/* Role: Student (j.html Student Workspace Dashboard) */}
      {user.role === 'student' && (() => {
        const subjects = stats?.my_subjects || []
        const allSchedule = stats?.my_schedule || []
        const todayDay = stats?.today_day || new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'Asia/Karachi' }).format(new Date())
        const todayLectures = allSchedule.filter((l) => l.day_of_week === todayDay)
        const resultRows = stats?.my_results || []

        const karachiTime = new Intl.DateTimeFormat('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'Asia/Karachi',
        }).format(new Date())

        let upNextAssigned = false
        const taggedTodayLectures = todayLectures.map((l) => {
          const end = l.end_time ? l.end_time.slice(0, 5) : ''
          let status = 'Scheduled'
          if (end && end <= karachiTime) {
            status = 'Completed'
          } else if (!upNextAssigned) {
            status = 'Up Next'
            upNextAssigned = true
          }
          return { ...l, status }
        })

        return (
          <div className="space-y-6">
            {/* Student Workspace Header Bar */}
            <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-[16px] font-bold text-[#0B1C30] truncate">
                  Student Workspace — Govt. Graduate College of Commerce, Kamoke
                </h2>
                <p className="text-[13px] text-slate-600 mt-0.5 truncate">
                  {user.full_name} • Roll No: {stats?.roll_number || '—'} • {stats?.class_name || 'Student Portal'}
                  {stats?.class_semester ? ` (${stats.class_semester})` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-[13px] font-mono">
                  <Calendar className="w-4 h-4 text-[#061B35]" />
                  <span>{formatShortDate(stats?.today_date || todayStr)}</span>
                </div>
                <Link
                  to="/app/assignments"
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#061B35] text-white hover:bg-[#1E314C] transition-colors text-[13px] font-semibold"
                >
                  <NotebookPen className="w-4 h-4" />
                  <span>My Assignments</span>
                </Link>
              </div>
            </div>

            {/* Student KPI Row */}
            <section aria-label="Student Metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <article className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-2">
                <header className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[12px] font-semibold text-slate-500">Attendance %</h3>
                    <p className="text-[28px] font-bold text-[#0B1C30] tabular-nums mt-1 leading-tight">
                      {stats?.attendance_percentage || 0}%
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-[#061B35]">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                </header>
                <p className="text-[13px] text-[#047857] font-medium">
                  {stats?.attendance_present || 0} of {stats?.attendance_total || 0} classes attended
                </p>
              </article>

              <article className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-2">
                <header className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[12px] font-semibold text-slate-500">Pending Assignments</h3>
                    <p className="text-[28px] font-bold text-[#0B1C30] tabular-nums mt-1 leading-tight">
                      {stats?.pending_assignments || 0}
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-[#061B35]">
                    <NotebookPen className="w-5 h-5" />
                  </div>
                </header>
                <p className="text-[13px] text-[#B45309] font-medium">
                  {stats?.total_assignments || 0} published assignments
                </p>
              </article>

              <article className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-2">
                <header className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[12px] font-semibold text-slate-500">Pending Fees</h3>
                    <p className="text-[24px] font-bold text-[#0B1C30] tabular-nums mt-1 leading-tight">
                      PKR {formatPKR(stats?.pending_fees || 0)}
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-[#061B35]">
                    <i className="fa-solid fa-file-invoice-dollar text-[18px]"></i>
                  </div>
                </header>
                <Link to="/app/fees" className="text-[13px] text-[#061B35] font-semibold hover:underline">
                  View Fee Vouchers →
                </Link>
              </article>

              <article className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-2">
                <header className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[12px] font-semibold text-slate-500">Upcoming Exams</h3>
                    <p className="text-[28px] font-bold text-[#0B1C30] tabular-nums mt-1 leading-tight">
                      {stats?.upcoming_exams?.length || 0}
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-[#061B35]">
                    <BookOpen className="w-5 h-5" />
                  </div>
                </header>
                <p className="text-[13px] text-slate-500">
                  {stats?.total_notices || 0} campus notices active
                </p>
              </article>
            </section>

            {/* My Enrolled Subjects & Today's Schedule */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[18px] font-semibold text-[#0B1C30]">My Enrolled Subjects</h2>
                  <span className="text-[12px] font-semibold text-slate-500">
                    {stats?.class_name || 'Current Semester'}
                  </span>
                </div>

                {subjects.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500">
                    <i className="fa-solid fa-book-open text-2xl mb-2 text-slate-400"></i>
                    <p className="font-semibold text-slate-700">No subjects assigned to your class yet.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
                    {subjects.map((sub) => (
                      <article
                        key={sub.id}
                        className="h-full bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4 hover:border-[#E8B52D] transition-colors"
                      >
                        <header>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="font-mono text-[11px] font-medium text-[#061B35]">
                              {sub.code || `SUB-${sub.id}`}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-[#DBEAFE] text-[#1E40AF] text-[11px] font-semibold capitalize">
                              {sub.subject_type || 'core'}
                            </span>
                          </div>
                          <h3 className="text-[15px] font-semibold text-[#0B1C30]">{sub.name}</h3>
                          <p className="text-[13px] text-slate-500 mt-1">
                            {sub.teacher_name ? `Instructor: ${sub.teacher_name}` : 'Department Faculty'}
                          </p>
                        </header>
                        <footer className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                          <span className="font-mono text-[12px] text-slate-500">
                            {sub.credit_hours || 3} Credit Hrs
                          </span>
                          <Link
                            to="/app/attendance-records"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#061B35] text-white hover:bg-[#1E314C] transition-colors text-[12px] font-semibold"
                          >
                            <span>Attendance</span>
                          </Link>
                        </footer>
                      </article>
                    ))}
                  </div>
                )}
              </div>

              {/* Today's Timetable */}
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[18px] font-semibold text-[#0B1C30]">Today&apos;s Timetable</h2>
                  <div className="flex items-center gap-3">
                    <span className="text-[12px] font-semibold text-[#061B35]">{todayDay}</span>
                    <Link
                      to="/app/timetable"
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#B45309] hover:underline"
                    >
                      <span>Full Week</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>

                {taggedTodayLectures.length === 0 ? (
                  <div className="p-6 rounded-lg bg-slate-50 border border-slate-200 text-center text-slate-500">
                    <p className="text-[13px] font-semibold text-slate-700">No lectures scheduled for {todayDay}.</p>
                    <p className="text-[12px] mt-1">
                      <Link to="/app/timetable" className="text-[#061B35] font-semibold underline">
                        View Weekly Timetable
                      </Link>
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {taggedTodayLectures.map((l) => {
                      const isUpNext = l.status === 'Up Next'
                      const pillClass =
                        l.status === 'Completed'
                          ? 'bg-[#D1FAE5] text-[#065F46]'
                          : isUpNext
                            ? 'bg-[#FEF3C7] text-[#78350F]'
                            : 'bg-[#DBEAFE] text-[#1E40AF]'
                      return (
                        <div
                          key={l.id}
                          className={`p-3.5 rounded-lg bg-slate-50 border flex items-center justify-between gap-3 ${
                            isUpNext ? 'border-[#E8B52D]' : 'border-slate-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-[13px] font-medium text-[#061B35] tabular-nums">
                              {l.start_time && l.end_time
                                ? `${l.start_time.slice(0, 5)} – ${l.end_time.slice(0, 5)}`
                                : `Period ${l.period}`}
                            </div>
                            <div className="text-[14px] font-semibold text-[#0B1C30] truncate">
                              {l.subject_name || 'Lecture'}
                            </div>
                            <div className="text-[13px] text-slate-500 truncate">
                              {l.teacher_name || 'Faculty'}{l.room ? ` • Room ${l.room}` : ''}
                            </div>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full text-[12px] font-semibold shrink-0 ${pillClass}`}>
                            {l.status}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* Published Results & Exam Performance Table */}
            <section className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[18px] font-semibold text-[#0B1C30]">
                    Published Results &amp; Exam Performance
                  </h2>
                  <p className="text-[13px] text-slate-500">
                    Your latest published subject marks, grades, and pass standing.
                  </p>
                </div>
                <Link
                  to="/app/results"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#061B35] text-white hover:bg-[#1E314C] transition-colors text-[12px] font-semibold"
                >
                  <span>View All Results</span>
                </Link>
              </div>
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 text-[12px] font-semibold text-slate-500">Code</th>
                      <th scope="col" className="px-4 py-2.5 text-[12px] font-semibold text-slate-500">Subject</th>
                      <th scope="col" className="px-4 py-2.5 text-[12px] font-semibold text-slate-500">Exam</th>
                      <th scope="col" className="px-4 py-2.5 text-[12px] font-semibold text-slate-500">Marks</th>
                      <th scope="col" className="px-4 py-2.5 text-[12px] font-semibold text-slate-500">Percentage</th>
                      <th scope="col" className="px-4 py-2.5 text-[12px] font-semibold text-slate-500">Grade</th>
                      <th scope="col" className="px-4 py-2.5 text-[12px] font-semibold text-slate-500">Standing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {resultRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">
                          No published exam results yet.
                        </td>
                      </tr>
                    ) : (
                      resultRows.map((r) => {
                        const badgeClass =
                          r.pass_status === 'pass'
                            ? 'bg-[#D1FAE5] text-[#065F46]'
                            : 'bg-[#FEF3C7] text-[#78350F]'
                        return (
                          <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                            <td className="px-4 py-2.5 font-mono text-[13px] tabular-nums text-[#0B1C30]">
                              {r.subject_code || '—'}
                            </td>
                            <td className="px-4 py-2.5 text-[14px] font-medium text-[#0B1C30]">
                              {r.subject_name}
                            </td>
                            <td className="px-4 py-2.5 text-[13px] text-slate-600">
                              {r.exam_title}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[13px] tabular-nums text-[#0B1C30]">
                              {r.obtained_marks ?? 0} / {r.total_marks}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[13px] tabular-nums text-[#0B1C30]">
                              {r.percentage}%
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[13px] font-semibold text-[#061B35]">
                              {r.grade}
                            </td>
                            <td className="px-4 py-2.5">
                              <span className={`px-2.5 py-0.5 rounded-full text-[12px] font-semibold capitalize ${badgeClass}`}>
                                {r.pass_status}
                              </span>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )
      })()}
    </div>
  )
}
