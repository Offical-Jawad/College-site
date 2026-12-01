import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { CollegeLogo, PrincipalPhoto, PRINCIPAL_INFO } from '../components/CollegeBrand'
import './Dashboard.css'

export default function Dashboard() {
  const { user } = useAuth()
  const [stats, setStats] = useState(null)

  // Attendance Viewer State
  const now = new Date()
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(now)
  const yesterdayDate = new Date(now.getTime() - 86400000)
  const yesterdayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(yesterdayDate)

  const [attDate, setAttDate] = useState(todayStr)
  const [attClass, setAttClass] = useState('')
  const [attStatus, setAttStatus] = useState('')
  const [attRows, setAttRows] = useState(null)
  const [attLoading, setAttLoading] = useState(false)
  const [classes, setClasses] = useState([])

  // Chart state
  const [hiddenSeries, setHiddenSeries] = useState(new Set())
  const [hoveredPoint, setHoveredPoint] = useState(null)

  useEffect(() => {
    api.get('/dashboard/stats').then(r => setStats(r.data)).catch(() => setStats({}))
    api.get('/classes').then(r => setClasses(r.data)).catch(() => { })
  }, [])

  async function loadDashboardAttendance() {
    setAttLoading(true)
    try {
      const q = new URLSearchParams()
      if (attDate) q.set('date', attDate)
      if (attClass) q.set('class_id', attClass)
      if (attStatus) q.set('status', attStatus)
      const { data } = await api.get(`/attendance?${q}`)
      setAttRows(data)
    } catch (e) {
      console.error(e)
      setAttRows([])
    } finally {
      setAttLoading(false)
    }
  }

  useEffect(() => {
    loadDashboardAttendance()
  }, [attDate, attClass, attStatus])

  const attSummary = useMemo(() => {
    if (!attRows) return { total: 0, present: 0, absent: 0, late: 0, leave: 0 }
    return {
      total: attRows.length,
      present: attRows.filter(r => r.status === 'present').length,
      absent: attRows.filter(r => r.status === 'absent').length,
      late: attRows.filter(r => r.status === 'late').length,
      leave: attRows.filter(r => r.status === 'leave').length,
    }
  }, [attRows])

  // Chart Data preparation
  const chartPoints = useMemo(() => {
    if (stats?.attendance_trend && stats.attendance_trend.length > 0) {
      return stats.attendance_trend.map(t => ({
        d: new Date(t.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        p: Number(t.present) || 0,
        a: Number(t.absent) || 0,
        l: Number(t.late) || 0,
      }))
    }
    // Default fallback sample points
    return [
      { d: 'Nov 16', p: 7, a: 2, l: 1 },
      { d: 'Nov 17', p: 7, a: 2, l: 2 },
      { d: 'Nov 18', p: 6, a: 0, l: 3 }
    ]
  }, [stats])

  const seriesMeta = [
    { k: 'p', name: 'Present', c: 'var(--ok)' },
    { k: 'a', name: 'Absent', c: 'var(--bad)' },
    { k: 'l', name: 'Late', c: 'var(--warn)' }
  ]

  const toggleSeries = (k) => {
    setHiddenSeries(prev => {
      const next = new Set(prev)
      if (next.has(k)) next.delete(k)
      else next.add(k)
      return next
    })
  }

  if (!stats) {
    return (
      <div className="flex items-center justify-center p-16 text-slate-400">
        <i className="fa-solid fa-circle-notch fa-spin text-2xl text-emerald-700 mr-3"></i>
        <span>Loading dashboard...</span>
      </div>
    )
  }

  // SVG Chart Calculations
  const W = 640
  const H = 270
  const L = 40
  const R = 24
  const T = 14
  const B = 40
  const maxVal = Math.max(8, ...chartPoints.flatMap(p => [p.p, p.a, p.l]))
  const ptCount = chartPoints.length
  const getX = (i) => L + ((W - L - R) * i) / (ptCount > 1 ? ptCount - 1 : 1)
  const getY = (val) => T + (H - T - B) * (1 - (val / (maxVal || 1)))

  const buildSmoothPath = (key) => {
    return chartPoints.map((pt, i) => {
      const cx = getX(i)
      const cy = getY(pt[key])
      if (i === 0) return `M${cx},${cy}`
      const prevX = getX(i - 1)
      const prevY = getY(chartPoints[i - 1][key])
      const mx = (prevX + cx) / 2
      return `C${mx},${prevY} ${mx},${cy} ${cx},${cy}`
    }).join(' ')
  }

  return (
    <div className="dashboard-content space-y-6">
      {/* Hero Banner */}
      <section className="hero">
        <i className="fa-solid fa-graduation-cap float-ico" style={{ fontSize: '5rem', inset: '12% 22% auto auto' }}></i>
        <i className="fa-solid fa-chart-pie float-ico" style={{ fontSize: '4rem', inset: 'auto 8% 8% auto', animationDelay: '1.5s' }}></i>
        <i className="fa-solid fa-book-open float-ico" style={{ fontSize: '3.5rem', inset: 'auto auto 10% 45%', animationDelay: '3s' }}></i>
        <div className="flex items-center gap-4 min-w-0">
          <CollegeLogo className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-white/40 shadow-lg" />
          <div className="min-w-0">
            <span className="tag">
              <i className="fa-solid fa-building-columns"></i>Higher Education Department, Punjab
            </span>
            <h2>Govt. Graduate College of Commerce, Kamoke</h2>
            <p>
              Official portal for BSIT &amp; ADP Commerce (UOG), I.Com (BISE Gujranwala), and D.Com &amp; DIT (PBTE Lahore) programs.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3.5 bg-black/20 border border-white/25 rounded-2xl px-4 py-3 backdrop-blur-sm">
          <PrincipalPhoto className="w-14 h-14 rounded-xl border-2 border-white/50 shadow" />
          <div>
            <small className="block text-[10px] uppercase tracking-wider text-white/75 font-semibold">
              {PRINCIPAL_INFO.designation}
            </small>
            <b className="block text-sm sm:text-base font-bold text-white leading-tight">
              {PRINCIPAL_INFO.name}
            </b>
            <span className="text-[11px] text-white/80 flex items-center gap-1 mt-0.5">
              <i className="fa-solid fa-location-dot"></i> Kamoke, Gujranwala
            </span>
          </div>
        </div>
      </section>

      {/* Role: Admin or Staff */}
      {(user.role === 'admin' || user.role === 'staff') && (
        <>
          {/* Stats Cards */}
          <section className="stats">
            <article className="stat" style={{ '--tint': 'var(--brand)' }}>
              <div className="stat-inner">
                <div className="tile"><i className="fa-solid fa-graduation-cap"></i></div>
                <div>
                  <div className="label">Students Enrolled</div>
                  <div className="value">{stats.total_students ?? 0}</div>
                </div>
              </div>
            </article>

            <article className="stat" style={{ '--tint': 'var(--teal)' }}>
              <div className="stat-inner">
                <div className="tile"><i className="fa-solid fa-users"></i></div>
                <div>
                  <div className="label">Faculty &amp; Teachers</div>
                  <div className="value">{stats.total_teachers ?? 0}</div>
                </div>
              </div>
            </article>

            <article className="stat" style={{ '--tint': 'var(--warn)' }}>
              <div className="stat-inner">
                <div className="tile"><i className="fa-solid fa-school"></i></div>
                <div>
                  <div className="label">Programs &amp; Years</div>
                  <div className="value">{stats.total_classes ?? 0}</div>
                </div>
              </div>
            </article>

            <article className="stat" style={{ '--tint': 'var(--info)' }}>
              <div className="stat-inner">
                <div className="tile"><i className="fa-solid fa-layer-group"></i></div>
                <div>
                  <div className="label">Active Sections</div>
                  <div className="value">{stats.total_sections ?? 0}</div>
                </div>
              </div>
            </article>

            <article className="stat" style={{ '--tint': 'var(--violet)' }}>
              <div className="stat-inner">
                <div className="tile"><i className="fa-solid fa-clipboard-check"></i></div>
                <div>
                  <div className="label">Today's Attendance</div>
                  <div className="value">{stats.today_attendance ?? 0}</div>
                </div>
              </div>
            </article>

            <article className="stat" style={{ '--tint': 'var(--sky)' }}>
              <div className="stat-inner">
                <div className="tile"><i className="fa-solid fa-bullhorn"></i></div>
                <div>
                  <div className="label">College Notices</div>
                  <div className="value">{stats.total_notices ?? 0}</div>
                </div>
              </div>
            </article>
          </section>

          {/* Bento: viewer + side column */}
          <section className="bento">
            {/* Left/Main Column: Live Attendance Viewer */}
            <div className="panel viewer">
              <div className="panel-head">
                <div>
                  <h3><span className="live-dot"></span>Live Attendance Viewer &amp; Saved Records</h3>
                  <p>Filter by date to view all students attendance across 1st Year, 2nd Year &amp; Degree classes.</p>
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
                    {classes.map(c => (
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
                    <i className="fa-solid fa-circle-notch fa-spin text-xl text-emerald-700 mb-2"></i>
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
                        <th>Roll No.</th>
                        <th>Student</th>
                        <th>Program</th>
                        <th>Section</th>
                        <th>Status</th>
                        <th>Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attRows.slice(0, 50).map((r, i) => (
                        <tr key={r.id || i} style={{ '--i': i }}>
                          <td className="mono">{r.roll_number}</td>
                          <td><b>{r.student_name}</b></td>
                          <td className="text-slate-500 dark:text-[#8da79c]">{r.class_name || '—'}</td>
                          <td className="text-slate-500 dark:text-[#8da79c]">{r.section_name || '—'}</td>
                          <td>
                            <span className="badge" data-s={r.status}>
                              <i className={`fa-solid ${r.status === 'present' ? 'fa-circle-check' :
                                  r.status === 'absent' ? 'fa-circle-xmark' :
                                    r.status === 'late' ? 'fa-clock' : 'fa-circle-exclamation'
                                }`}></i>
                              {r.status.charAt(0).toUpperCase() + r.status.slice(1)}
                            </span>
                          </td>
                          <td className="text-slate-500 dark:text-[#8da79c]">{r.remarks || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
              {attRows && attRows.length > 50 && (
                <div className="text-right text-xs text-slate-500 dark:text-[#8da79c] mt-2">
                  Showing first 50 records. <Link to="/app/attendance-records" className="text-emerald-700 dark:text-[#34d399] font-semibold hover:underline">View all {attRows.length} in Attendance Records →</Link>
                </div>
              )}
            </div>

            {/* Right/Aside Column: Chart + Notices */}
            <div className="aside">
              {/* Attendance Trend Chart */}
              <div className="panel">
                <div className="panel-title">
                  <i className="fa-solid fa-chart-line"></i>Attendance trend (recent days)
                </div>
                <div className="chart-wrap">
                  <svg viewBox="0 0 640 270" role="img" aria-label="Attendance trend chart">
                    <defs>
                      <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" style={{ stopColor: 'var(--ok)', stopOpacity: 0.28 }} />
                        <stop offset="1" style={{ stopColor: 'var(--ok)', stopOpacity: 0 }} />
                      </linearGradient>
                    </defs>

                    {/* Grid lines and Y labels */}
                    {[0, 2, 4, 6, 8].map(v => (
                      <g key={v}>
                        <line className="grid-line" x1={L} x2={W - R} y1={getY(v)} y2={getY(v)} />
                        <text className="axis-text" x={L - 10} y={getY(v) + 4} textAnchor="end">{v}</text>
                      </g>
                    ))}

                    {/* X Labels */}
                    {chartPoints.map((p, i) => (
                      <text key={i} className="axis-text" x={getX(i)} y={H - 14} textAnchor="middle">{p.d}</text>
                    ))}

                    {/* Area fill for Present */}
                    {!hiddenSeries.has('p') && (
                      <path
                        className="area"
                        d={`${buildSmoothPath('p')} L${getX(ptCount - 1)},${getY(0)} L${getX(0)},${getY(0)} Z`}
                        fill="url(#areaGrad)"
                        style={{ transition: 'opacity 0.3s' }}
                      />
                    )}

                    {/* Lines & Dots */}
                    {seriesMeta.map((se) => {
                      const isHidden = hiddenSeries.has(se.k)
                      if (isHidden) return null
                      return (
                        <g key={se.k}>
                          <path
                            className="series"
                            d={buildSmoothPath(se.k)}
                            stroke={se.c}
                          />
                          <g className="dots">
                            {chartPoints.map((pt, i) => (
                              <circle
                                key={i}
                                className="dot-pt"
                                cx={getX(i)}
                                cy={getY(pt[se.k])}
                                r={hoveredPoint === i ? 6 : 4}
                                stroke={se.c}
                              />
                            ))}
                          </g>
                        </g>
                      )
                    })}

                    {/* Hover Columns */}
                    {chartPoints.map((_, i) => {
                      const colW = (W - L - R) / (ptCount > 1 ? ptCount - 1 : 1)
                      return (
                        <g key={i}>
                          <line
                            className="hover-line"
                            x1={getX(i)}
                            x2={getX(i)}
                            y1={T}
                            y2={H - B}
                            style={{ opacity: hoveredPoint === i ? 1 : 0 }}
                          />
                          <rect
                            className="hover-col"
                            x={getX(i) - colW / 2}
                            y={T}
                            width={colW}
                            height={H - T - B}
                            onMouseEnter={() => setHoveredPoint(i)}
                            onMouseLeave={() => setHoveredPoint(null)}
                          />
                        </g>
                      )
                    })}
                  </svg>

                  {/* Tooltip */}
                  {hoveredPoint !== null && chartPoints[hoveredPoint] && (
                    <div
                      className="tip show"
                      style={{
                        left: `${Math.max(0, Math.min(getX(hoveredPoint) + 14, 480))}px`,
                        top: '40px'
                      }}
                    >
                      <b>{chartPoints[hoveredPoint].d}</b>
                      {seriesMeta
                        .filter(se => !hiddenSeries.has(se.k))
                        .map(se => (
                          <div key={se.k}>
                            <span style={{ color: se.c }}>● {se.name}</span>
                            <b>{chartPoints[hoveredPoint][se.k]}</b>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                {/* Legend with interactive toggles */}
                <div className="chart-legend">
                  {seriesMeta.map(se => (
                    <button
                      key={se.k}
                      style={{ '--c': se.c }}
                      aria-pressed={!hiddenSeries.has(se.k)}
                      onClick={() => toggleSeries(se.k)}
                    >
                      {se.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Recent Notices */}
              <div className="panel">
                <div className="panel-title">
                  <i className="fa-solid fa-bullhorn"></i>Recent Notices
                </div>
                <div className="notice-list">
                  {(stats.recent_notices && stats.recent_notices.length > 0) ? (
                    stats.recent_notices.map(n => (
                      <article key={n.id} className="notice" data-p={n.priority || 'normal'}>
                        <div className="n-ico">
                          <i className={`fa-solid ${n.priority === 'urgent' ? 'fa-door-open' :
                              n.priority === 'high' ? 'fa-user-check' : 'fa-champagne-glasses'
                            }`}></i>
                        </div>
                        <div>
                          <b>{n.title}</b>
                          <div className="meta">
                            <i className="fa-regular fa-calendar"></i>
                            {new Date(n.created_at).toLocaleDateString()}
                            <span className="badge" data-s={n.priority || 'normal'}>
                              {n.priority ? n.priority.charAt(0).toUpperCase() + n.priority.slice(1) : 'Normal'}
                            </span>
                          </div>
                        </div>
                      </article>
                    ))
                  ) : (
                    <>
                      <article className="notice" data-p="normal">
                        <div className="n-ico"><i className="fa-solid fa-champagne-glasses"></i></div>
                        <div>
                          <b>Orientation Ceremony for 1st Year Freshmen</b>
                          <div className="meta">
                            <i className="fa-regular fa-calendar"></i>Nov 18, 2026
                            <span className="badge" data-s="normal">Normal</span>
                          </div>
                        </div>
                      </article>
                      <article className="notice" data-p="high">
                        <div className="n-ico"><i className="fa-solid fa-user-check"></i></div>
                        <div>
                          <b>2nd Year Class Commencement &amp; Roll Call Schedule</b>
                          <div className="meta">
                            <i className="fa-regular fa-calendar"></i>Nov 18, 2026
                            <span className="badge" data-s="high"><i className="fa-solid fa-triangle-exclamation"></i>High</span>
                          </div>
                        </div>
                      </article>
                      <article className="notice" data-p="urgent">
                        <div className="n-ico"><i className="fa-solid fa-door-open"></i></div>
                        <div>
                          <b>Admissions Open: BSIT, ADP Commerce, I.Com, D.Com &amp; DIT</b>
                          <div className="meta">
                            <i className="fa-regular fa-calendar"></i>Nov 18, 2026
                            <span className="badge" data-s="urgent"><i className="fa-solid fa-circle-exclamation"></i>Urgent</span>
                          </div>
                        </div>
                      </article>
                    </>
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
        </>
      )}

      {/* Role: Teacher */}
      {user.role === 'teacher' && (
        <section className="stats">
          <article className="stat" style={{ '--tint': 'var(--brand)' }}>
            <div className="stat-inner">
              <div className="tile"><i className="fa-solid fa-school"></i></div>
              <div>
                <div className="label">Assigned Classes</div>
                <div className="value">{stats.my_classes || 0}</div>
              </div>
            </div>
          </article>
          <article className="stat" style={{ '--tint': 'var(--teal)' }}>
            <div className="stat-inner">
              <div className="tile"><i className="fa-solid fa-graduation-cap"></i></div>
              <div>
                <div className="label">My Students</div>
                <div className="value">{stats.my_students || 0}</div>
              </div>
            </div>
          </article>
          <article className="stat" style={{ '--tint': 'var(--violet)' }}>
            <div className="stat-inner">
              <div className="tile"><i className="fa-solid fa-bullhorn"></i></div>
              <div>
                <div className="label">Published Notices</div>
                <div className="value">{stats.my_notices || 0}</div>
              </div>
            </div>
          </article>
        </section>
      )}

      {/* Role: Student */}
      {user.role === 'student' && (
        <section className="stats">
          <article className="stat" style={{ '--tint': 'var(--brand)' }}>
            <div className="stat-inner">
              <div className="tile"><i className="fa-solid fa-clipboard-check"></i></div>
              <div>
                <div className="label">Attendance %</div>
                <div className="value">{stats.attendance_percentage || 0}%</div>
              </div>
            </div>
          </article>
          <article className="stat" style={{ '--tint': 'var(--sky)' }}>
            <div className="stat-inner">
              <div className="tile"><i className="fa-solid fa-bullhorn"></i></div>
              <div>
                <div className="label">Campus Notices</div>
                <div className="value">{stats.total_notices || 0}</div>
              </div>
            </div>
          </article>
        </section>
      )}
    </div>
  )
}
