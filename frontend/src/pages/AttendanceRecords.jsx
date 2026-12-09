import { useEffect, useMemo, useState, useRef, useCallback } from 'react'
import { Link } from 'react-router-dom'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Loader2, ClipboardCheck } from 'lucide-react'
import { buildAttendanceSheetHTML, printAttendanceSheet } from '../lib/printSheet'

const SEMESTERS = [
  '1st Year', '2nd Year',
  'Semester 1', 'Semester 2', 'Semester 3', 'Semester 4',
  'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8',
]

export default function AttendanceRecords() {
  const { user } = useAuth()
  const toast = useToast()
  const todayStr = new Date().toISOString().slice(0, 10)
  const currentMonth = todayStr.slice(0, 7)

  const [tab, setTab] = useState('records') // 'records' | 'monthly' | 'alerts'

  // Records filters & pagination
  const [date, setDate] = useState(todayStr)
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [classFilter, setClassFilter] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('')
  const [semFilter, setSemFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)

  const [classes, setClasses] = useState([])
  const [classSubjects, setClassSubjects] = useState([])
  const [rows, setRows] = useState(null)
  const [summary, setSummary] = useState({ total: 0, present: 0, absent: 0, late: 0, leave: 0 })
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 25, totalPages: 1 })
  const [loading, setLoading] = useState(true)

  // Edit & Audit modals
  const [editModal, setEditModal] = useState(null)
  const [historyTarget, setHistoryTarget] = useState(null)
  const [historyRows, setHistoryRows] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)

  // Monthly report state
  const [repMonth, setRepMonth] = useState(currentMonth)
  const [repClass, setRepClass] = useState('')
  const [repThreshold, setRepThreshold] = useState(75)
  const [repData, setRepData] = useState(null)
  const [repLoading, setRepLoading] = useState(false)

  // Low-attendance alerts state
  const [alertThreshold, setAlertThreshold] = useState(75)
  const [alertClass, setAlertClass] = useState('')
  const [alertData, setAlertData] = useState(null)
  const [alertLoading, setAlertLoading] = useState(false)

  const isAdmin = user?.role === 'admin'
  const canEdit = ['admin', 'teacher', 'staff'].includes(user?.role)
  const canDelete = isAdmin

  // Print Dialog State
  const [printOpen, setPrintOpen] = useState(false)
  const [teacher, setTeacher] = useState(() => {
    try {
      const saved = localStorage.getItem('ggcc-teacher')
      if (saved && saved !== 'Prof. Muhammad Tariq') return saved
      return user?.name || 'Principal / Admin GGCC Kamoke'
    } catch {
      return user?.name || 'Principal / Admin GGCC Kamoke'
    }
  })
  const [otherTeacher, setOtherTeacher] = useState('')
  const [subject, setSubject] = useState('')
  const [orientation, setOrientation] = useState('landscape')
  const [showSignatures, setShowSignatures] = useState(true)

  const pframeRef = useRef(null)
  const iframeRef = useRef(null)

  useEffect(() => {
    api.get('/classes').then((r) => setClasses(r.data || [])).catch(() => setClasses([]))
  }, [])

  useEffect(() => {
    if (classFilter) {
      api.get(`/classes/${classFilter}/subjects`).then((r) => setClassSubjects(r.data || [])).catch(() => setClassSubjects([]))
    } else {
      setClassSubjects([])
      setSubjectFilter('')
    }
  }, [classFilter])

  const loadRecords = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams({ page: String(page), limit: String(limit) })
      if (date) q.set('date', date)
      if (fromDate) q.set('from', fromDate)
      if (toDate) q.set('to', toDate)
      if (classFilter) q.set('class_id', classFilter)
      if (subjectFilter) q.set('subject_id', subjectFilter)
      if (semFilter) q.set('semester', semFilter)
      if (statusFilter) q.set('status', statusFilter)
      if (search.trim()) q.set('search', search.trim())

      const { data } = await api.get(`/attendance?${q}`)
      if (Array.isArray(data)) {
        setRows(data)
      } else {
        setRows(data.data || [])
        setPagination(data.pagination || { total: 0, page: 1, limit: 25, totalPages: 1 })
        if (data.summary) setSummary(data.summary)
      }
    } catch {
      setRows([])
      toast.error('Failed to load attendance records')
    } finally {
      setLoading(false)
    }
  }, [page, limit, date, fromDate, toDate, classFilter, subjectFilter, semFilter, statusFilter, search, toast])

  useEffect(() => {
    if (tab !== 'records') return
    const t = setTimeout(loadRecords, search ? 280 : 0)
    return () => clearTimeout(t)
  }, [tab, loadRecords, search])

  const loadMonthlyReport = useCallback(async () => {
    setRepLoading(true)
    try {
      const q = new URLSearchParams({ month: repMonth, threshold: String(repThreshold) })
      if (repClass) q.set('class_id', repClass)
      const { data } = await api.get(`/attendance/reports/monthly?${q}`)
      setRepData(data)
    } catch {
      toast.error('Failed to load monthly attendance report')
    } finally {
      setRepLoading(false)
    }
  }, [repMonth, repClass, repThreshold, toast])

  useEffect(() => {
    if (tab === 'monthly' && canEdit) loadMonthlyReport()
  }, [tab, canEdit, loadMonthlyReport])

  const loadAlerts = useCallback(async () => {
    setAlertLoading(true)
    try {
      const q = new URLSearchParams({ threshold: String(alertThreshold) })
      if (alertClass) q.set('class_id', alertClass)
      const { data } = await api.get(`/attendance/alerts/low?${q}`)
      setAlertData(data)
    } catch {
      toast.error('Failed to load low-attendance alerts')
    } finally {
      setAlertLoading(false)
    }
  }, [alertThreshold, alertClass, toast])

  useEffect(() => {
    if (tab === 'alerts' && canEdit) loadAlerts()
  }, [tab, canEdit, loadAlerts])

  async function openHistory(rec) {
    setHistoryTarget(rec)
    setHistoryLoading(true)
    try {
      const { data } = await api.get(`/attendance/${rec.id}/history`)
      setHistoryRows(data || [])
    } catch {
      setHistoryRows([])
      toast.error('Failed to load audit history')
    } finally {
      setHistoryLoading(false)
    }
  }

  async function exportMonthlyCsv() {
    try {
      const q = new URLSearchParams({ month: repMonth, threshold: String(repThreshold), format: 'csv' })
      if (repClass) q.set('class_id', repClass)
      const res = await api.get(`/attendance/reports/monthly?${q}`, { responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `ggcc-attendance-${repMonth}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast.success('Monthly attendance report exported')
    } catch {
      toast.error('Failed to export monthly report')
    }
  }

  function clearAllFilters() {
    setDate('')
    setFromDate('')
    setToDate('')
    setClassFilter('')
    setSubjectFilter('')
    setSemFilter('')
    setStatusFilter('')
    setSearch('')
    setPage(1)
  }

  const effectiveTeacher = teacher === '__other' ? otherTeacher.trim() : teacher

  const selectedClassName = useMemo(() => {
    if (!classFilter) return ''
    const cls = classes.find((c) => String(c.id) === String(classFilter))
    return cls ? cls.name : ''
  }, [classes, classFilter])

  const getSheetOptions = useCallback((preview = false) => {
    const printRows = (rows || []).map((r) => ({
      date: r.date,
      roll: r.roll_number || '—',
      name: r.student_name || '—',
      program: r.class_name || '—',
      semester: r.semester || r.class_semester || '—',
      section: r.section_name || '—',
      status: r.status || 'present',
      remarks: r.remarks || '—',
    }))

    return {
      college: 'Govt. Graduate College of Commerce, Kamoke',
      dept: 'Higher Education Department, Punjab',
      place: 'Kamoke, Gujranwala',
      title: 'Attendance Sheet',
      logoText: 'GGCC',
      orientation,
      showRemarks: true,
      showSignatures,
      teacher: effectiveTeacher,
      subject: subject.trim(),
      program: selectedClassName,
      semester: semFilter,
      date,
      rows: printRows,
      preview,
    }
  }, [rows, orientation, showSignatures, effectiveTeacher, subject, selectedClassName, semFilter, date])

  const fitPreview = useCallback(() => {
    if (!pframeRef.current || !iframeRef.current) return
    const land = orientation === 'landscape'
    const W = land ? 1123 : 794
    const H = land ? 794 : 1123
    const box = pframeRef.current
    const f = iframeRef.current
    const sc = box.clientWidth / W
    f.style.width = W + 'px'
    f.style.height = H + 'px'
    f.style.transform = `scale(${sc})`
    box.style.height = (H * sc) + 'px'
  }, [orientation])

  const updatePreview = useCallback(() => {
    if (!iframeRef.current) return
    iframeRef.current.srcdoc = buildAttendanceSheetHTML(getSheetOptions(true))
    fitPreview()
  }, [getSheetOptions, fitPreview])

  useEffect(() => {
    if (printOpen) updatePreview()
  }, [printOpen, updatePreview])

  useEffect(() => {
    if (!printOpen) return
    const handleResize = () => fitPreview()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [printOpen, fitPreview])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        if (rows && rows.length > 0) setPrintOpen(true)
        else toast.error('No records to print. Change your filters first.')
      } else if (e.key === 'Escape') {
        setPrintOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [rows, toast])

  function handleOpenPrint() {
    if (!rows || rows.length === 0) {
      toast.error('No attendance records to print. Please adjust your filters first.')
      return
    }
    setPrintOpen(true)
  }

  function handleExecutePrint() {
    if (!effectiveTeacher) {
      toast.error('Please enter or select a teacher name.')
      return
    }
    try { localStorage.setItem('ggcc-teacher', teacher) } catch {}
    printAttendanceSheet(getSheetOptions(false))
    setPrintOpen(false)
    toast.success('Attendance sheet sent to printer')
  }

  async function del(id) {
    if (!confirm('Are you sure you want to delete this attendance record?')) return
    try {
      await api.delete(`/attendance/${id}`)
      toast.success('Attendance record deleted successfully')
      loadRecords()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Only Admin can delete saved attendance')
    }
  }

  async function saveEdit(e) {
    e.preventDefault()
    if (!editModal) return
    const cleanDate = editModal.date ? String(editModal.date).slice(0, 10) : undefined
    try {
      await api.put(`/attendance/${editModal.id}`, {
        date: cleanDate,
        status: editModal.status,
        remarks: editModal.remarks ?? '',
        reason: editModal.reason || 'Manual record edit',
      })
      toast.success('Attendance updated and recorded in audit history')
      setEditModal(null)
      loadRecords()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed to update attendance record')
    }
  }

  function printSingleRowPDF(row) {
    printAttendanceSheet({
      college: 'Govt. Graduate College of Commerce, Kamoke',
      dept: 'Higher Education Department, Punjab',
      place: 'Kamoke, Gujranwala',
      title: 'Student Attendance Slip',
      logoText: 'GGCC',
      orientation: 'portrait',
      teacher: effectiveTeacher || 'Class Incharge',
      subject: subject || row.subject_name || row.class_name || 'General',
      program: row.class_name || '—',
      semester: row.semester || row.class_semester || '—',
      section: row.section_name || '—',
      date: row.date,
      showRemarks: false,
      showSignatures: true,
      rows: [{
        date: row.date,
        roll: row.roll_number || '—',
        name: row.student_name || '—',
        program: row.class_name || '—',
        semester: row.semester || row.class_semester || '—',
        section: row.section_name || '—',
        status: row.status || 'present',
        remarks: row.remarks || '—',
      }],
    })
    toast.success(`PDF slip generated for ${row.student_name}`)
  }

  return (
    <div className="sale-invoices-page">
      <div className="breadcrumb">
        <span>Home</span><span>/</span><span>Attendance</span><span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Records, Reports &amp; Alerts</span>
      </div>

      <div className="page-heading">
        <div>
          <h4>Attendance Records, Monthly Reports &amp; Alerts</h4>
          <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.8)', fontWeight: 400 }}>
            Daily &amp; subject-wise records, edit audit history, monthly percentages &amp; low-attendance tracking
          </span>
        </div>
        {canEdit && (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" onClick={() => setTab('records')} className={tab === 'records' ? 'btn-create' : 'btn-clear'} style={{ minHeight: '36px', padding: '5px 14px', fontSize: '12px' }}>
              <i className="fa-solid fa-table-list mr-1"></i> Records
            </button>
            <button type="button" onClick={() => setTab('monthly')} className={tab === 'monthly' ? 'btn-create' : 'btn-clear'} style={{ minHeight: '36px', padding: '5px 14px', fontSize: '12px' }}>
              <i className="fa-solid fa-calendar-days mr-1"></i> Monthly Report
            </button>
            <button type="button" onClick={() => setTab('alerts')} className={tab === 'alerts' ? 'btn-create' : 'btn-clear'} style={{ minHeight: '36px', padding: '5px 14px', fontSize: '12px' }}>
              <i className="fa-solid fa-triangle-exclamation mr-1"></i> Low-Attendance Alerts
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: DAILY & SUBJECT RECORDS */}
      {tab === 'records' && (
        <>
          <div className="filter-card">
            <h5>Filter Attendance Records</h5>
            <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '14px' }}>
              <div className="form-group">
                <label>Exact Date</label>
                <input type="date" value={date} onChange={(e) => { setDate(e.target.value); setPage(1) }} />
              </div>
              <div className="form-group">
                <label>From Date</label>
                <input type="date" value={fromDate} onChange={(e) => { setFromDate(e.target.value); setDate(''); setPage(1) }} />
              </div>
              <div className="form-group">
                <label>To Date</label>
                <input type="date" value={toDate} onChange={(e) => { setToDate(e.target.value); setDate(''); setPage(1) }} />
              </div>
              <div className="form-group">
                <label>Class / Program</label>
                <select value={classFilter} onChange={(e) => { setClassFilter(e.target.value); setPage(1) }}>
                  <option value="">All Programs &amp; Classes</option>
                  {classes.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.semester || 'Sem 1'})</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Subject / Type</label>
                <select value={subjectFilter} onChange={(e) => { setSubjectFilter(e.target.value); setPage(1) }}>
                  <option value="">All (Daily &amp; Subject-wise)</option>
                  <option value="daily">Daily General Attendance Only</option>
                  {classSubjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Semester / Year</label>
                <select value={semFilter} onChange={(e) => { setSemFilter(e.target.value); setPage(1) }}>
                  <option value="">All Semesters</option>
                  {SEMESTERS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Status</label>
                <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}>
                  <option value="">All Statuses</option>
                  <option value="present">Present Only</option>
                  <option value="absent">Absent Only</option>
                  <option value="late">Late Only</option>
                  <option value="leave">On Leave Only</option>
                </select>
              </div>
              <div className="form-group">
                <label>Search Student</label>
                <input placeholder="Name or roll number..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
              </div>
            </div>

            <div className="filter-bar">
              <div className="filter-actions">
                <button type="button" className="btn-show" onClick={loadRecords}>
                  <i className="fa-solid fa-magnifying-glass mr-1"></i> Show
                </button>
                <button type="button" className="btn-clear" onClick={clearAllFilters}>Clear</button>
                <span style={{ fontSize: '12px', color: '#475569', marginLeft: '6px' }}>
                  Total: <b>{summary.total}</b> • Present: <b style={{ color: '#15803d' }}>{summary.present}</b> • Absent: <b style={{ color: '#dc2626' }}>{summary.absent}</b> • Late: <b style={{ color: '#d97706' }}>{summary.late}</b> • Leave: <b>{summary.leave}</b>
                </span>
              </div>

              <div className="filter-actions">
                {canEdit && (
                  <Link to="/app/attendance" style={{ textDecoration: 'none' }}>
                    <button type="button" className="btn-create">
                      <i className="fa-solid fa-clipboard-check mr-1"></i> Mark Attendance
                    </button>
                  </Link>
                )}
                <button type="button" className="btn-print" onClick={handleOpenPrint}>
                  <i className="fa-solid fa-print mr-1"></i> Print Sheet
                </button>
              </div>
            </div>
          </div>

          <div className="table-card">
            {loading ? (
              <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
                <span>Loading attendance records...</span>
              </div>
            ) : !rows || rows.length === 0 ? (
              <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
                <ClipboardCheck className="w-10 h-10 mx-auto mb-2 opacity-40 text-slate-400" />
                <p style={{ fontWeight: 600, color: '#333' }}>No Attendance Records Found</p>
                <span style={{ fontSize: '12px' }}>Try picking another date or adjusting your filters.</span>
              </div>
            ) : (
              <>
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Roll No.</th>
                      <th>Student Name</th>
                      <th>Program &amp; Sem</th>
                      <th>Subject / Type</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'center', width: '150px' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td style={{ fontWeight: 600 }}>{new Date(r.date).toLocaleDateString()}</td>
                        <td style={{ fontWeight: 700, color: '#061B35', fontFamily: 'monospace' }}>{r.roll_number}</td>
                        <td>
                          <div style={{ fontWeight: 600, color: '#202020' }}>{r.student_name}</div>
                          {r.remarks && <div style={{ fontSize: '11px', color: '#64748b' }}>{r.remarks}</div>}
                        </td>
                        <td>
                          {r.class_name || '—'}
                          <div style={{ fontSize: '11px', color: '#64748b' }}>{r.semester || r.class_semester || '—'}</div>
                        </td>
                        <td style={{ fontSize: '12px' }}>{r.subject_name || 'Daily Class'}</td>
                        <td>
                          <span style={{
                            display: 'inline-block', padding: '3px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 600, textTransform: 'capitalize',
                            background: r.status === 'present' ? '#ecfdf5' : r.status === 'absent' ? '#fde8e8' : '#fef3c7',
                            color: r.status === 'present' ? '#15803d' : r.status === 'absent' ? '#dc2626' : '#d97706',
                          }}>
                            {r.status}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <div className="action-buttons" style={{ justifyContent: 'center', display: 'flex', gap: '10px', alignItems: 'center' }}>
                            {canEdit && (
                              <>
                                <button type="button" onClick={() => setEditModal({ ...r, reason: '' })} title="Edit Attendance" style={{ color: '#061B35' }}>
                                  <i className="fa-solid fa-pen-to-square"></i>
                                </button>
                                <button type="button" onClick={() => openHistory(r)} title="Audit Edit History" style={{ color: '#0284c7', position: 'relative' }}>
                                  <i className="fa-solid fa-clock-rotate-left"></i>
                                  {r.edit_count > 0 && (
                                    <span style={{ fontSize: '9px', fontWeight: 800, marginLeft: '2px', color: '#b45309' }}>({r.edit_count})</span>
                                  )}
                                </button>
                              </>
                            )}
                            {canDelete && (
                              <button type="button" onClick={() => del(r.id)} title="Delete Record" style={{ color: '#dc2626' }}>
                                <i className="fa-solid fa-trash"></i>
                              </button>
                            )}
                            <button type="button" onClick={() => printSingleRowPDF(r)} title="Print PDF Slip" style={{ color: '#d97706' }}>
                              <i className="fa-solid fa-file-pdf"></i>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #e2e5e9', fontSize: '13px', color: '#475569', flexWrap: 'wrap', gap: '10px' }}>
                  <div>Showing page <b>{pagination.page}</b> of <b>{pagination.totalPages}</b> ({pagination.total} records)</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <select value={limit} onChange={(e) => { setLimit(Number(e.target.value)); setPage(1) }} style={{ width: 'auto', height: '34px', padding: '2px 8px', fontSize: '12px' }}>
                      {[25, 50, 100].map((n) => <option key={n} value={n}>{n} / page</option>)}
                    </select>
                    <button type="button" className="btn-clear" disabled={pagination.page <= 1} onClick={() => setPage((p) => p - 1)} style={{ minHeight: '34px', padding: '4px 12px' }}>Prev</button>
                    <button type="button" className="btn-clear" disabled={pagination.page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)} style={{ minHeight: '34px', padding: '4px 12px' }}>Next</button>
                  </div>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* TAB 2: MONTHLY REPORT */}
      {tab === 'monthly' && canEdit && (
        <>
          <div className="filter-card">
            <h5>Monthly Attendance Report</h5>
            <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
              <div className="form-group">
                <label>Month *</label>
                <input type="month" value={repMonth} onChange={(e) => setRepMonth(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Class / Program</label>
                <select value={repClass} onChange={(e) => setRepClass(e.target.value)}>
                  <option value="">All Programs</option>
                  {classes.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.semester})</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Alert Threshold (%)</label>
                <select value={repThreshold} onChange={(e) => setRepThreshold(Number(e.target.value))}>
                  {[65, 70, 75, 80, 85].map((t) => <option key={t} value={t}>Below {t}%</option>)}
                </select>
              </div>
            </div>
            <div className="filter-bar">
              <div style={{ fontSize: '13px', color: '#475569' }}>
                {repData?.summary && (
                  <>
                    Students: <b>{repData.summary.total_students}</b> • Avg Rate: <b>{repData.summary.avg_percentage}%</b> • Low Attendance (&lt;{repThreshold}%): <b style={{ color: '#dc2626' }}>{repData.summary.low_attendance_count}</b>
                  </>
                )}
              </div>
              <div className="filter-actions">
                <button type="button" className="btn-print" onClick={exportMonthlyCsv}>
                  <i className="fa-solid fa-file-csv mr-1"></i> Export Monthly CSV
                </button>
                <button type="button" className="btn-print" onClick={() => window.print()}>
                  <i className="fa-solid fa-print mr-1"></i> Print
                </button>
              </div>
            </div>
          </div>

          <div className="table-card">
            {repLoading ? (
              <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading monthly report...</div>
            ) : !repData?.rows?.length ? (
              <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>No attendance marked for {repMonth}.</div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Roll No.</th>
                    <th>Student</th>
                    <th>Program &amp; Sem</th>
                    <th>Total Days</th>
                    <th>Present</th>
                    <th>Absent</th>
                    <th>Late</th>
                    <th>Leave</th>
                    <th>Attendance %</th>
                  </tr>
                </thead>
                <tbody>
                  {repData.rows.map((r) => (
                    <tr key={r.student_id}>
                      <td style={{ fontFamily: 'monospace', fontWeight: 700, color: '#061B35' }}>{r.roll_number}</td>
                      <td><b>{r.student_name}</b></td>
                      <td>{r.class_name} ({r.semester})</td>
                      <td>{r.total_days}</td>
                      <td style={{ color: '#15803d', fontWeight: 700 }}>{r.present}</td>
                      <td style={{ color: '#dc2626', fontWeight: 700 }}>{r.absent}</td>
                      <td>{r.late}</td>
                      <td>{r.leave}</td>
                      <td>
                        <span className={`student-status-pill ${r.is_low_attendance ? 'suspended' : 'active'}`}>
                          {r.percentage}% {r.is_low_attendance ? '⚠ Low' : ''}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {/* TAB 3: LOW-ATTENDANCE ALERTS */}
      {tab === 'alerts' && canEdit && (
        <>
          <div className="filter-card">
            <h5>Low-Attendance Alerts</h5>
            <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
              <div className="form-group">
                <label>Threshold Percentage</label>
                <select value={alertThreshold} onChange={(e) => setAlertThreshold(Number(e.target.value))}>
                  {[65, 70, 75, 80, 85].map((t) => <option key={t} value={t}>Below {t}%</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Class / Program</label>
                <select value={alertClass} onChange={(e) => setAlertClass(e.target.value)}>
                  <option value="">All Programs</option>
                  {classes.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.semester})</option>)}
                </select>
              </div>
            </div>
          </div>

          <div className="table-card">
            {alertLoading ? (
              <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Checking attendance thresholds...</div>
            ) : !alertData?.alerts?.length ? (
              <div style={{ padding: '40px', textAlign: 'center', color: '#15803d', fontWeight: 600 }}>
                <i className="fa-solid fa-circle-check text-2xl mb-2 block"></i>
                No students are currently below {alertThreshold}% attendance!
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Roll No.</th>
                    <th>Student</th>
                    <th>Program</th>
                    <th>Student / Guardian Phone</th>
                    <th>Present / Total</th>
                    <th>Absent</th>
                    <th>Attendance %</th>
                  </tr>
                </thead>
                <tbody>
                  {alertData.alerts.map((a) => (
                    <tr key={a.student_id}>
                      <td style={{ fontFamily: 'monospace', fontWeight: 700, color: '#061B35' }}>{a.roll_number}</td>
                      <td><b>{a.student_name}</b></td>
                      <td>{a.class_name} ({a.semester})</td>
                      <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>{a.phone || '—'} / {a.guardian_phone || '—'}</td>
                      <td>{a.present} / {a.total}</td>
                      <td style={{ color: '#dc2626', fontWeight: 700 }}>{a.absent}</td>
                      <td><span className="student-status-pill suspended">{a.percentage}%</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {/* ============ AUDIT HISTORY MODAL ============ */}
      {historyTarget && (
        <div className="modal-overlay" onClick={() => setHistoryTarget(null)}>
          <div className="modal-container" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h4><i className="fa-solid fa-clock-rotate-left mr-2"></i>Attendance Edit Audit History</h4>
              <button type="button" onClick={() => setHistoryTarget(null)}>✕</button>
            </div>
            <div style={{ padding: '18px 20px' }}>
              <div style={{ marginBottom: '12px', fontSize: '13px', color: '#475569' }}>
                <b>{historyTarget.student_name}</b> ({historyTarget.roll_number}) — {new Date(historyTarget.date).toLocaleDateString()}
              </div>
              {historyLoading ? (
                <div style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>Loading audit trail...</div>
              ) : historyRows.length === 0 ? (
                <div style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>No edits recorded for this attendance entry.</div>
              ) : (
                <div style={{ display: 'grid', gap: '8px', maxHeight: '320px', overflowY: 'auto' }}>
                  {historyRows.map((h) => (
                    <div key={h.id} style={{ padding: '10px 12px', borderRadius: '8px', background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: '12.5px' }}>
                      <div style={{ fontWeight: 700, color: '#061B35' }}>
                        {h.old_status} → {h.new_status}
                        {h.old_date !== h.new_date && ` (Date: ${String(h.old_date).slice(0, 10)} → ${String(h.new_date).slice(0, 10)})`}
                      </div>
                      {(h.old_remarks || h.new_remarks) && (
                        <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '2px' }}>
                          Remarks: &ldquo;{h.old_remarks || '—'}&rdquo; → &ldquo;{h.new_remarks || '—'}&rdquo;
                        </div>
                      )}
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px' }}>
                        By <b>{h.changed_by_name || 'System'}</b> ({h.changed_by_role || ''}) • {new Date(h.changed_at).toLocaleString()} {h.reason ? `• ${h.reason}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-clear" onClick={() => setHistoryTarget(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ============ PRINT DIALOG MODAL ============ */}
      {printOpen && (
        <div className="print-modal" onClick={() => setPrintOpen(false)}>
          <div className="mbox" role="dialog" aria-label="Print attendance sheet" onClick={(e) => e.stopPropagation()}>
            <div className="mhead">
              <div><i className="fa-solid fa-print"></i> Print Attendance Sheet</div>
              <button type="button" onClick={() => setPrintOpen(false)} aria-label="Close" style={{ background: 'transparent', border: 'none', fontSize: '18px', color: '#888', cursor: 'pointer', padding: 0 }}>
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
            <div className="mbody">
              <div className="mform">
                <div className="info">
                  <div><b>College:</b> Govt. Graduate College of Commerce, Kamoke</div>
                  <div><b>Records:</b> {rows ? rows.length : 0} student(s)</div>
                  <div><b>Date:</b> {date || 'Filtered range'}</div>
                </div>
                <div className="form-group">
                  <label>Class / Subject Teacher</label>
                  <select value={teacher} onChange={(e) => setTeacher(e.target.value)}>
                    {user?.name && <option value={user.name}>{user.name}</option>}
                    <option value="Principal / Admin GGCC Kamoke">Principal / Admin GGCC Kamoke</option>
                    <option value="__other">Other (type custom name)...</option>
                  </select>
                </div>
                {teacher === '__other' && (
                  <div className="form-group"><label>Teacher Name</label><input value={otherTeacher} onChange={(e) => setOtherTeacher(e.target.value)} /></div>
                )}
                <div className="form-group"><label>Course Subject (Optional)</label><input value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
                <div className="form-group">
                  <label>Paper Orientation</label>
                  <div className="seg">
                    <button type="button" className={orientation === 'landscape' ? 'active' : ''} onClick={() => setOrientation('landscape')}>A4 Landscape</button>
                    <button type="button" className={orientation === 'portrait' ? 'active' : ''} onClick={() => setOrientation('portrait')}>A4 Portrait</button>
                  </div>
                </div>
                <label className="chk"><input type="checkbox" checked={showSignatures} onChange={(e) => setShowSignatures(e.target.checked)} /> Include signature lines</label>
              </div>
              <div>
                <div className="plabel">Preview</div>
                <div className="pframe" ref={pframeRef}><iframe ref={iframeRef} title="Print preview" /></div>
              </div>
            </div>
            <div className="mfoot">
              <button type="button" className="btn-clear" onClick={() => setPrintOpen(false)} style={{ minHeight: '36px', padding: '6px 18px' }}>Cancel</button>
              <button type="button" className="btn-create" onClick={handleExecutePrint} style={{ minHeight: '36px', padding: '6px 18px' }}>Print / Save as PDF</button>
            </div>
          </div>
        </div>
      )}

      {/* ============ EDIT ATTENDANCE MODAL ============ */}
      {editModal && (
        <div className="modal-overlay" onClick={() => setEditModal(null)}>
          <div className="modal-container" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
            <div className="modal-header">
              <h4>Edit Attendance Record</h4>
              <button type="button" onClick={() => setEditModal(null)} style={{ background: 'transparent', border: 'none', fontSize: '18px', color: '#888', cursor: 'pointer' }}>✕</button>
            </div>
            <form onSubmit={saveEdit}>
              <div className="modal-body" style={{ gridTemplateColumns: '1fr' }}>
                <div>
                  <div style={{ fontWeight: 600, color: '#202020', fontSize: '14px' }}>
                    {editModal.student_name} <span style={{ color: '#061B35', fontFamily: 'monospace' }}>({editModal.roll_number})</span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#666', marginTop: '2px' }}>
                    {editModal.class_name || '—'} {editModal.subject_name ? `• ${editModal.subject_name}` : '• Daily Class Attendance'}
                  </div>
                </div>
                <div className="form-group">
                  <label>Attendance Date *</label>
                  <input type="date" required value={editModal.date ? String(editModal.date).slice(0, 10) : ''} onChange={(e) => setEditModal({ ...editModal, date: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Attendance Status *</label>
                  <select required value={editModal.status || 'present'} onChange={(e) => setEditModal({ ...editModal, status: e.target.value })}>
                    <option value="present">Present</option>
                    <option value="absent">Absent</option>
                    <option value="late">Late</option>
                    <option value="leave">On Leave</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Remarks</label>
                  <input placeholder="e.g. Medical leave..." value={editModal.remarks || ''} onChange={(e) => setEditModal({ ...editModal, remarks: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Edit Reason (Audit History)</label>
                  <input placeholder="e.g. Student arrived late with pass" value={editModal.reason || ''} onChange={(e) => setEditModal({ ...editModal, reason: e.target.value })} />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-clear" onClick={() => setEditModal(null)}>Cancel</button>
                <button type="submit" className="btn-create"><i className="fa-solid fa-check mr-1"></i> Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
