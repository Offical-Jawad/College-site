import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Loader2, Calendar, FileText, AlertTriangle, Printer, Plus } from 'lucide-react'

const EXAM_TYPE_LABELS = {
  midterm: 'Midterm Exam',
  final: 'Final Term Exam',
  quiz: 'Quiz / Assessment',
  practical: 'Practical Exam',
  annual: 'Annual Exam',
  supplementary: 'Supplementary Exam',
}

const STATUS_STYLE = {
  upcoming: { bg: '#EFF6FF', color: '#1D4ED8', border: '#BFDBFE', label: 'Upcoming' },
  ongoing: { bg: '#FEF3C7', color: '#B45309', border: '#FDE68A', label: 'Ongoing' },
  completed: { bg: '#F1F5F9', color: '#334155', border: '#CBD5E1', label: 'Completed' },
  published: { bg: '#ECFDF5', color: '#065F46', border: '#A7F3D0', label: 'Published' },
  cancelled: { bg: '#FEF2F2', color: '#991B1B', border: '#FECACA', label: 'Cancelled' },
}

const EMPTY_EXAM_FORM = {
  title: '',
  exam_type: 'midterm',
  academic_year: '2025-2026',
  class_id: '',
  semester: '',
  start_date: '',
  end_date: '',
  status: 'upcoming',
  instructions: '',
}

const EMPTY_PAPER_FORM = {
  class_id: '',
  section_id: '',
  subject_id: '',
  exam_date: '',
  start_time: '09:00',
  end_time: '11:00',
  room: '',
  max_marks: '100',
  passing_marks: '40',
  invigilator_id: '',
  instructions: '',
}

function fmtDate(d) {
  if (!d) return '—'
  const s = String(d).slice(0, 10)
  const dt = new Date(`${s}T00:00:00`)
  return Number.isNaN(dt.getTime()) ? s : dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function fmtTime12(t) {
  if (!t) return ''
  const [hStr, mStr] = String(t).slice(0, 5).split(':')
  const h = parseInt(hStr, 10)
  if (Number.isNaN(h)) return ''
  const ampm = h >= 12 ? 'PM' : 'AM'
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h
  return `${h12}:${mStr} ${ampm}`
}

function calcDuration(start, end) {
  if (!start || !end) return null
  const [sh, sm] = String(start).slice(0, 5).split(':').map(Number)
  const [eh, em] = String(end).slice(0, 5).split(':').map(Number)
  if ([sh, sm, eh, em].some(Number.isNaN)) return null
  const diff = eh * 60 + em - (sh * 60 + sm)
  return diff > 0 ? diff : null
}

export default function Exams() {
  const { user } = useAuth()
  const toast = useToast()
  const toastRef = useRef(toast)
  toastRef.current = toast
  const canManage = ['admin', 'teacher'].includes(user.role)
  const isAdmin = user.role === 'admin'
  const isStudent = user.role === 'student'

  const [activeTab, setActiveTab] = useState('exams')
  const [meta, setMeta] = useState({ exam_types: [], statuses: [], classes: [], teachers: [], rooms: [], academic_years: [] })
  const [examsData, setExamsData] = useState(null)
  const [timetableRows, setTimetableRows] = useState(null)
  const [reportSummary, setReportSummary] = useState(null)

  // Filters for Exams tab
  const [search, setSearch] = useState('')
  const [filterType, setFilterType] = useState('')
  const [filterYear, setFilterYear] = useState('')
  const [filterClassId, setFilterClassId] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)

  // Filters for Date Sheet tab
  const [ttExamId, setTtExamId] = useState('')
  const [ttClassId, setTtClassId] = useState('')
  const [ttDate, setTtDate] = useState('')

  // Create / Edit Exam Modal
  const [examModalOpen, setExamModalOpen] = useState(false)
  const [editingExam, setEditingExam] = useState(null)
  const [examForm, setExamForm] = useState(EMPTY_EXAM_FORM)
  const [savingExam, setSavingExam] = useState(false)

  // Exam Detail & Schedule Builder Modal
  const [selectedExam, setSelectedExam] = useState(null)
  const [selectedSchedules, setSelectedSchedules] = useState([])
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [editingPaperId, setEditingPaperId] = useState(null)
  const [paperForm, setPaperForm] = useState(EMPTY_PAPER_FORM)
  const [paperSubjects, setPaperSubjects] = useState([])
  const [savingPaper, setSavingPaper] = useState(false)
  const [paperConflicts, setPaperConflicts] = useState([])
  const [dateWarning, setDateWarning] = useState(null)
  const [checkingConflicts, setCheckingConflicts] = useState(false)

  // Exam Report Modal
  const [reportModalExam, setReportModalExam] = useState(null)
  const [examReportData, setExamReportData] = useState(null)
  const [loadingReport, setLoadingReport] = useState(false)

  const loadMeta = useCallback(async () => {
    try {
      const { data } = await api.get('/exams/meta')
      setMeta(data)
    } catch {
      // silent
    }
  }, [])

  const loadExams = useCallback(async () => {
    const params = new URLSearchParams()
    if (search.trim()) params.set('search', search.trim())
    if (filterType) params.set('exam_type', filterType)
    if (filterYear) params.set('academic_year', filterYear)
    if (filterClassId) params.set('class_id', filterClassId)
    if (filterStatus) params.set('status', filterStatus)
    params.set('page', String(page))
    params.set('limit', String(limit))
    try {
      const { data } = await api.get(`/exams?${params.toString()}`)
      setExamsData(data)
    } catch {
      setExamsData({
        exams: [],
        summary: { total: 0, upcoming: 0, ongoing: 0, completed: 0, published: 0, total_papers: 0 },
        pagination: { page: 1, limit, total: 0, total_pages: 1 },
      })
      toastRef.current.error('Failed to load examinations')
    }
  }, [search, filterType, filterYear, filterClassId, filterStatus, page, limit])

  const loadTimetable = useCallback(async () => {
    const params = new URLSearchParams()
    if (ttExamId) params.set('exam_id', ttExamId)
    if (ttClassId) params.set('class_id', ttClassId)
    if (ttDate) params.set('exam_date', ttDate)
    try {
      const { data } = await api.get(`/exams/timetable${params.toString() ? `?${params.toString()}` : ''}`)
      setTimetableRows(data)
    } catch {
      setTimetableRows([])
    }
  }, [ttExamId, ttClassId, ttDate])

  const loadReportsSummary = useCallback(async () => {
    if (isStudent) return
    try {
      const params = new URLSearchParams()
      if (filterYear) params.set('academic_year', filterYear)
      if (filterType) params.set('exam_type', filterType)
      const { data } = await api.get(`/exams/reports/summary${params.toString() ? `?${params.toString()}` : ''}`)
      setReportSummary(data)
    } catch {
      setReportSummary(null)
    }
  }, [isStudent, filterYear, filterType])

  useEffect(() => {
    loadMeta()
  }, [loadMeta])

  useEffect(() => {
    loadExams()
  }, [loadExams])

  useEffect(() => {
    if (activeTab === 'timetable') loadTimetable()
    if (activeTab === 'reports') loadReportsSummary()
  }, [activeTab, loadTimetable, loadReportsSummary])

  // Fetch subjects when paperForm.class_id changes
  useEffect(() => {
    if (paperForm.class_id) {
      api.get(`/classes/${paperForm.class_id}/subjects`)
        .then(r => setPaperSubjects(r.data || []))
        .catch(() => setPaperSubjects([]))
    } else {
      setPaperSubjects([])
    }
  }, [paperForm.class_id])

  // Debounced live conflict check for paper scheduling
  useEffect(() => {
    if (!selectedExam || !canManage || !paperForm.exam_date) {
      setPaperConflicts([])
      setDateWarning(null)
      return
    }
    const t = setTimeout(async () => {
      setCheckingConflicts(true)
      try {
        const { data } = await api.post(`/exams/${selectedExam.id}/schedules/check-conflicts`, {
          class_id: paperForm.class_id || null,
          section_id: paperForm.section_id || null,
          subject_id: paperForm.subject_id || null,
          exam_date: paperForm.exam_date,
          start_time: paperForm.start_time || null,
          end_time: paperForm.end_time || null,
          room: paperForm.room || null,
          invigilator_id: paperForm.invigilator_id || null,
          exclude_id: editingPaperId || null,
        })
        setPaperConflicts(data.conflicts || [])
        setDateWarning(data.date_warning || null)
      } catch {
        setPaperConflicts([])
      } finally {
        setCheckingConflicts(false)
      }
    }, 250)
    return () => clearTimeout(t)
  }, [
    selectedExam,
    canManage,
    editingPaperId,
    paperForm.class_id,
    paperForm.section_id,
    paperForm.subject_id,
    paperForm.exam_date,
    paperForm.start_time,
    paperForm.end_time,
    paperForm.room,
    paperForm.invigilator_id,
  ])

  const paperSections = useMemo(() => {
    if (!paperForm.class_id) return []
    return meta.classes.find(c => String(c.id) === String(paperForm.class_id))?.sections || []
  }, [meta.classes, paperForm.class_id])

  function openCreateExam() {
    setEditingExam(null)
    setExamForm({
      ...EMPTY_EXAM_FORM,
      academic_year: meta.academic_years[0] || '2025-2026',
    })
    setExamModalOpen(true)
  }

  function openEditExam(ex) {
    setEditingExam(ex)
    setExamForm({
      title: ex.title || '',
      exam_type: ex.exam_type || 'midterm',
      academic_year: ex.academic_year || '2025-2026',
      class_id: ex.class_id ? String(ex.class_id) : '',
      semester: ex.semester || '',
      start_date: ex.start_date ? String(ex.start_date).slice(0, 10) : '',
      end_date: ex.end_date ? String(ex.end_date).slice(0, 10) : '',
      status: ex.status || 'upcoming',
      instructions: ex.instructions || '',
    })
    setExamModalOpen(true)
  }

  async function submitExam(e) {
    e.preventDefault()
    if (examForm.end_date && examForm.end_date < examForm.start_date) {
      toast.error('End date must be on or after start date')
      return
    }
    setSavingExam(true)
    try {
      const payload = {
        ...examForm,
        class_id: examForm.class_id ? parseInt(examForm.class_id, 10) : null,
        end_date: examForm.end_date || null,
      }
      if (editingExam) {
        await api.put(`/exams/${editingExam.id}`, payload)
        toast.success('Examination updated')
      } else {
        await api.post('/exams', payload)
        toast.success('Examination created')
      }
      setExamModalOpen(false)
      loadExams()
      loadMeta()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save examination')
    } finally {
      setSavingExam(false)
    }
  }

  async function updateExamStatus(exam, nextStatus) {
    try {
      await api.patch(`/exams/${exam.id}/status`, { status: nextStatus })
      toast.success(`Status updated to ${nextStatus}`)
      loadExams()
      if (selectedExam?.id === exam.id) openExamDetail(exam)
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update status')
    }
  }

  async function deleteExam(exam) {
    if (!confirm(`Delete examination "${exam.title}" and all its scheduled papers?`)) return
    try {
      await api.delete(`/exams/${exam.id}`)
      toast.success('Examination deleted')
      if (selectedExam?.id === exam.id) setSelectedExam(null)
      loadExams()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Delete failed')
    }
  }

  async function openExamDetail(exam) {
    setSelectedExam(exam)
    setEditingPaperId(null)
    setPaperConflicts([])
    setDateWarning(null)
    setPaperForm({
      ...EMPTY_PAPER_FORM,
      class_id: exam.class_id ? String(exam.class_id) : '',
      exam_date: exam.start_date ? String(exam.start_date).slice(0, 10) : '',
    })
    setLoadingDetail(true)
    try {
      const { data } = await api.get(`/exams/${exam.id}`)
      setSelectedExam(data.exam)
      setSelectedSchedules(data.schedules || [])
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load exam schedule')
    } finally {
      setLoadingDetail(false)
    }
  }

  function startEditPaper(s) {
    setEditingPaperId(s.id)
    setPaperForm({
      class_id: String(s.class_id || ''),
      section_id: s.section_id ? String(s.section_id) : '',
      subject_id: String(s.subject_id || ''),
      exam_date: s.exam_date ? String(s.exam_date).slice(0, 10) : '',
      start_time: s.start_time ? String(s.start_time).slice(0, 5) : '09:00',
      end_time: s.end_time ? String(s.end_time).slice(0, 5) : '11:00',
      room: s.room || '',
      max_marks: String(s.max_marks ?? '100'),
      passing_marks: String(s.passing_marks ?? '40'),
      invigilator_id: s.invigilator_id ? String(s.invigilator_id) : '',
      instructions: s.instructions || '',
    })
  }

  async function submitPaper(e) {
    e.preventDefault()
    if (!selectedExam) return
    if (Number(paperForm.passing_marks) > Number(paperForm.max_marks)) {
      toast.error('Passing marks cannot exceed total marks')
      return
    }
    setSavingPaper(true)
    try {
      const payload = {
        class_id: parseInt(paperForm.class_id, 10),
        section_id: paperForm.section_id ? parseInt(paperForm.section_id, 10) : null,
        subject_id: parseInt(paperForm.subject_id, 10),
        exam_date: paperForm.exam_date,
        start_time: paperForm.start_time || null,
        end_time: paperForm.end_time || null,
        room: paperForm.room?.trim() || null,
        max_marks: Number(paperForm.max_marks),
        passing_marks: Number(paperForm.passing_marks),
        invigilator_id: paperForm.invigilator_id ? parseInt(paperForm.invigilator_id, 10) : null,
        instructions: paperForm.instructions?.trim() || null,
      }
      if (editingPaperId) {
        await api.put(`/exams/schedules/${editingPaperId}`, payload)
        toast.success('Exam paper updated')
        setEditingPaperId(null)
      } else {
        await api.post(`/exams/${selectedExam.id}/schedules`, payload)
        toast.success('Exam paper scheduled')
      }
      setPaperForm({
        ...EMPTY_PAPER_FORM,
        class_id: selectedExam.class_id ? String(selectedExam.class_id) : paperForm.class_id,
        exam_date: paperForm.exam_date,
      })
      openExamDetail(selectedExam)
      loadExams()
      if (activeTab === 'timetable') loadTimetable()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to schedule paper')
    } finally {
      setSavingPaper(false)
    }
  }

  async function deletePaper(scheduleId) {
    if (!confirm('Remove this scheduled paper from the date sheet?')) return
    try {
      await api.delete(`/exams/schedules/${scheduleId}`)
      toast.success('Paper removed')
      openExamDetail(selectedExam)
      loadExams()
      if (activeTab === 'timetable') loadTimetable()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Delete failed')
    }
  }

  async function openExamReport(exam) {
    setReportModalExam(exam)
    setLoadingReport(true)
    try {
      const { data } = await api.get(`/exams/${exam.id}/report`)
      setExamReportData(data)
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to generate report')
      setReportModalExam(null)
    } finally {
      setLoadingReport(false)
    }
  }

  const summary = examsData?.summary || { total: 0, upcoming: 0, ongoing: 0, completed: 0, published: 0, total_papers: 0 }
  const exams = examsData?.exams || []

  return (
    <div className="sale-invoices-page">
      <style>{`
        .ex-print-only { display: none; }
        @media print {
          .ex-no-print, .breadcrumb, .filter-card, .btn-create, .btn-clear, .btn-print { display: none !important; }
          .ex-print-only { display: block !important; }
          .table-card { border: none !important; box-shadow: none !important; padding: 0 !important; }
        }
      `}</style>

      {/* Print Header */}
      <div className="ex-print-only" style={{ textAlign: 'center', marginBottom: '16px', paddingBottom: '10px', borderBottom: '2px solid #061B35' }}>
        <h2 style={{ margin: 0, color: '#061B35', fontSize: '18px', fontWeight: 800 }}>
          Govt. Graduate College of Commerce, Kamoke
        </h2>
        <div style={{ fontSize: '13px', color: '#334155', marginTop: '3px', fontWeight: 600 }}>
          {reportModalExam
            ? `Official Examination Report — ${reportModalExam.title}`
            : selectedExam
              ? `Official Date Sheet — ${selectedExam.title}`
              : 'Official Examination Date Sheet & Schedule'}
        </div>
        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
          Generated on {new Date().toLocaleDateString()}
        </div>
      </div>

      {/* Breadcrumb */}
      <div className="breadcrumb ex-no-print">
        <span>Home</span>
        <span>/</span>
        <span>Academic</span>
        <span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Examination Management</span>
      </div>

      {/* Heading */}
      <div className="page-heading ex-no-print">
        <h4>{isStudent ? 'My Examinations & Date Sheet' : 'Examination Management & Date Sheets'}</h4>
        <div style={{ fontSize: '13px', color: '#666' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* KPI Cards */}
      <div className="ex-no-print" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', marginBottom: '16px' }}>
        <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Total Exams</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#061B35', marginTop: '2px' }}>{summary.total}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Upcoming</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#1D4ED8', marginTop: '2px' }}>{summary.upcoming}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Ongoing</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#B45309', marginTop: '2px' }}>{summary.ongoing}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Completed / Published</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#065F46', marginTop: '2px' }}>{summary.completed + summary.published}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Scheduled Papers</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#8A6300', marginTop: '2px' }}>{summary.total_papers}</div>
        </div>
      </div>

      {/* Navigation Tabs + Actions */}
      <div className="filter-card ex-no-print" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'inline-flex', border: '1px solid #d1d5db', borderRadius: '8px', overflow: 'hidden', background: '#f8fafc' }}>
            {[
              { id: 'exams', label: 'Examinations', icon: 'fa-file-pen' },
              { id: 'timetable', label: 'Exam Timetable / Date Sheet', icon: 'fa-calendar-days' },
              ...(!isStudent ? [{ id: 'reports', label: 'Examination Reports', icon: 'fa-chart-column' }] : []),
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: '8px 14px',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  border: 'none',
                  cursor: 'pointer',
                  background: activeTab === tab.id ? '#061B35' : 'transparent',
                  color: activeTab === tab.id ? '#E8B52D' : '#334155',
                }}
              >
                <i className={`fa-solid ${tab.icon} mr-1`}></i> {tab.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {canManage && (
              <button type="button" className="btn-create" onClick={openCreateExam} style={{ minHeight: '38px', padding: '6px 16px' }}>
                <Plus className="w-4 h-4 inline mr-1" /> Create Examination
              </button>
            )}
            <button type="button" className="btn-print" onClick={() => window.print()} style={{ minHeight: '38px', padding: '6px 16px' }}>
              <Printer className="w-4 h-4 inline mr-1" /> Print
            </button>
          </div>
        </div>

        {/* Tab-specific Filters */}
        {activeTab === 'exams' && (
          <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginTop: '14px' }}>
            <div className="form-group">
              <label>Search Exam</label>
              <input
                placeholder="Search title, session, or semester..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1) }}
              />
            </div>
            <div className="form-group">
              <label>Exam Type</label>
              <select value={filterType} onChange={(e) => { setFilterType(e.target.value); setPage(1) }}>
                <option value="">All Exam Types</option>
                {(meta.exam_types.length ? meta.exam_types : Object.keys(EXAM_TYPE_LABELS)).map(t => (
                  <option key={t} value={t}>{EXAM_TYPE_LABELS[t] || t}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Academic Session</label>
              <select value={filterYear} onChange={(e) => { setFilterYear(e.target.value); setPage(1) }}>
                <option value="">All Sessions</option>
                {meta.academic_years.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            {!isStudent && (
              <div className="form-group">
                <label>Program / Class</label>
                <select value={filterClassId} onChange={(e) => { setFilterClassId(e.target.value); setPage(1) }}>
                  <option value="">All Classes</option>
                  {meta.classes.map(c => (
                    <option key={c.id} value={c.id}>{c.name} ({c.semester})</option>
                  ))}
                </select>
              </div>
            )}
            <div className="form-group">
              <label>Status</label>
              <select value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setPage(1) }}>
                <option value="">All Statuses</option>
                {(meta.statuses.length ? meta.statuses : Object.keys(STATUS_STYLE)).map(s => (
                  <option key={s} value={s}>{STATUS_STYLE[s]?.label || s}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {activeTab === 'timetable' && (
          <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', marginTop: '14px' }}>
            <div className="form-group">
              <label>Filter by Examination</label>
              <select value={ttExamId} onChange={(e) => setTtExamId(e.target.value)}>
                <option value="">All Examinations</option>
                {exams.map(ex => (
                  <option key={ex.id} value={ex.id}>{ex.title} ({ex.academic_year})</option>
                ))}
              </select>
            </div>
            {!isStudent && (
              <div className="form-group">
                <label>Filter by Class</label>
                <select value={ttClassId} onChange={(e) => setTtClassId(e.target.value)}>
                  <option value="">All Classes</option>
                  {meta.classes.map(c => (
                    <option key={c.id} value={c.id}>{c.name} ({c.semester})</option>
                  ))}
                </select>
              </div>
            )}
            <div className="form-group">
              <label>Filter by Date</label>
              <input type="date" value={ttDate} onChange={(e) => setTtDate(e.target.value)} />
            </div>
            <div className="form-group" style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button
                type="button"
                className="btn-clear"
                onClick={() => { setTtExamId(''); setTtClassId(''); setTtDate('') }}
                style={{ width: '100%' }}
              >
                Reset Date Sheet Filters
              </button>
            </div>
          </div>
        )}
      </div>

      {/* TAB 1: EXAMINATIONS LIST */}
      {activeTab === 'exams' && (
        <div className="table-card">
          {!examsData ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
              <span>Loading examinations...</span>
            </div>
          ) : exams.length === 0 ? (
            <div style={{ padding: '44px', textAlign: 'center', color: '#64748b' }}>
              <Calendar className="w-10 h-10 mx-auto mb-2 opacity-40" />
              <p style={{ fontWeight: 700, color: '#061B35', marginBottom: '4px' }}>No examinations found</p>
              <span style={{ fontSize: '12.5px' }}>
                {canManage ? 'Click "Create Examination" to set up a new exam and build its date sheet.' : 'No exams have been scheduled for your class yet.'}
              </span>
            </div>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '820px' }}>
                <thead>
                  <tr style={{ background: '#061B35', color: '#fff', fontSize: '12px', textAlign: 'left' }}>
                    <th style={{ padding: '11px 12px' }}>Examination Title</th>
                    <th style={{ padding: '11px 12px' }}>Type</th>
                    <th style={{ padding: '11px 12px' }}>Session & Scope</th>
                    <th style={{ padding: '11px 12px' }}>Date Window</th>
                    <th style={{ padding: '11px 12px', textAlign: 'center' }}>Papers</th>
                    <th style={{ padding: '11px 12px' }}>Status</th>
                    <th style={{ padding: '11px 12px', textAlign: 'right' }} className="ex-no-print">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {exams.map((ex, i) => {
                    const st = STATUS_STYLE[ex.status] || STATUS_STYLE.upcoming
                    return (
                      <tr key={ex.id} style={{ borderBottom: '1px solid #e2e8f0', background: i % 2 === 0 ? '#fff' : '#FAFBFD' }}>
                        <td style={{ padding: '12px' }}>
                          <div style={{ fontWeight: 700, color: '#061B35', fontSize: '13.5px' }}>{ex.title}</div>
                          {ex.instructions && (
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px', maxWidth: '280px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {ex.instructions}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '12px' }}>
                          <span style={{
                            fontSize: '11px',
                            fontWeight: 700,
                            background: '#EEF2F6',
                            color: '#061B35',
                            padding: '3px 9px',
                            borderRadius: '999px',
                            textTransform: 'capitalize',
                          }}>
                            {EXAM_TYPE_LABELS[ex.exam_type] || ex.exam_type}
                          </span>
                        </td>
                        <td style={{ padding: '12px', fontSize: '12.5px' }}>
                          <div style={{ fontWeight: 700, color: '#0B2545' }}>{ex.academic_year}</div>
                          <div style={{ fontSize: '11.5px', color: '#526071' }}>
                            {ex.target_class_name
                              ? `${ex.target_class_name} (${ex.target_class_semester})`
                              : (ex.semester || 'All / Multiple Classes')}
                          </div>
                        </td>
                        <td style={{ padding: '12px', fontSize: '12px', fontFamily: 'monospace', color: '#334155' }}>
                          {fmtDate(ex.start_date)}
                          {ex.end_date ? ` → ${fmtDate(ex.end_date)}` : ''}
                        </td>
                        <td style={{ padding: '12px', textAlign: 'center' }}>
                          <span style={{
                            fontWeight: 800,
                            color: '#061B35',
                            background: '#FEF3C7',
                            padding: '3px 10px',
                            borderRadius: '999px',
                            fontSize: '12px',
                          }}>
                            {ex.papers_count} Papers
                          </span>
                        </td>
                        <td style={{ padding: '12px' }}>
                          {canManage ? (
                            <select
                              value={ex.status}
                              onChange={(e) => updateExamStatus(ex, e.target.value)}
                              style={{
                                background: st.bg,
                                color: st.color,
                                border: `1px solid ${st.border}`,
                                borderRadius: '999px',
                                padding: '3px 10px',
                                fontSize: '11.5px',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              {Object.keys(STATUS_STYLE).map(s => (
                                <option key={s} value={s}>{STATUS_STYLE[s].label}</option>
                              ))}
                            </select>
                          ) : (
                            <span style={{
                              background: st.bg,
                              color: st.color,
                              border: `1px solid ${st.border}`,
                              borderRadius: '999px',
                              padding: '3px 10px',
                              fontSize: '11.5px',
                              fontWeight: 700,
                            }}>
                              {st.label}
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '12px', textAlign: 'right' }} className="ex-no-print">
                          <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              onClick={() => openExamDetail(ex)}
                              className="btn-show"
                              style={{ minHeight: '30px', padding: '4px 10px', fontSize: '11.5px' }}
                            >
                              <i className="fa-solid fa-calendar-plus mr-1"></i>
                              {canManage ? 'Schedule / Papers' : 'View Date Sheet'}
                            </button>
                            {!isStudent && (
                              <button
                                type="button"
                                onClick={() => openExamReport(ex)}
                                className="btn-clear"
                                style={{ minHeight: '30px', padding: '4px 10px', fontSize: '11.5px' }}
                                title="View Examination Report"
                              >
                                <FileText className="w-3.5 h-3.5 inline mr-1" /> Report
                              </button>
                            )}
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => openEditExam(ex)}
                                title="Edit exam"
                                style={{ background: '#F1F5F9', border: 'none', borderRadius: '6px', padding: '5px 8px', color: '#061B35', cursor: 'pointer' }}
                              >
                                <i className="fa-solid fa-pen-to-square"></i>
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => deleteExam(ex)}
                                title="Delete exam"
                                style={{ background: '#FEF2F2', border: 'none', borderRadius: '6px', padding: '5px 8px', color: '#dc2626', cursor: 'pointer' }}
                              >
                                <i className="fa-solid fa-trash"></i>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {examsData.pagination && (
              <div
                className="ex-no-print"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px',
                  marginTop: '14px',
                  paddingTop: '12px',
                  borderTop: '1px solid #e2e8f0',
                  fontSize: '12.5px',
                  color: '#475569',
                }}
              >
                <div>
                  Showing <strong>{(examsData.pagination.page - 1) * examsData.pagination.limit + 1}</strong>–
                  <strong>{Math.min(examsData.pagination.page * examsData.pagination.limit, examsData.pagination.total)}</strong> of{' '}
                  <strong>{examsData.pagination.total}</strong> examinations
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <select
                    value={limit}
                    onChange={(e) => { setLimit(parseInt(e.target.value, 10) || 10); setPage(1) }}
                    aria-label="Rows per page"
                    style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                  >
                    {[10, 20, 50].map(n => <option key={n} value={n}>{n} / page</option>)}
                  </select>
                  <button
                    type="button"
                    className="btn-clear"
                    disabled={page <= 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    style={{ minHeight: '30px', padding: '4px 10px', fontSize: '12px', opacity: page <= 1 ? 0.5 : 1 }}
                  >
                    Prev
                  </button>
                  <span style={{ fontWeight: 700, color: '#061B35' }}>
                    Page {examsData.pagination.page} / {examsData.pagination.total_pages}
                  </span>
                  <button
                    type="button"
                    className="btn-clear"
                    disabled={page >= examsData.pagination.total_pages}
                    onClick={() => setPage(p => Math.min(examsData.pagination.total_pages, p + 1))}
                    style={{ minHeight: '30px', padding: '4px 10px', fontSize: '12px', opacity: page >= examsData.pagination.total_pages ? 0.5 : 1 }}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
            </>
          )}
        </div>
      )}

      {/* TAB 2: EXAM TIMETABLE / DATE SHEET */}
      {activeTab === 'timetable' && (
        <div className="table-card">
          {!timetableRows ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
              <span>Loading exam timetable...</span>
            </div>
          ) : timetableRows.length === 0 ? (
            <div style={{ padding: '44px', textAlign: 'center', color: '#64748b' }}>
              <Calendar className="w-10 h-10 mx-auto mb-2 opacity-40" />
              <p style={{ fontWeight: 700, color: '#061B35' }}>No exam papers scheduled matching your filters</p>
            </div>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '880px' }}>
                <thead>
                  <tr style={{ background: '#061B35', color: '#fff', fontSize: '12px', textAlign: 'left' }}>
                    <th style={{ padding: '10px 12px' }}>Date & Time</th>
                    <th style={{ padding: '10px 12px' }}>Examination</th>
                    <th style={{ padding: '10px 12px' }}>Class & Section</th>
                    <th style={{ padding: '10px 12px' }}>Subject</th>
                    <th style={{ padding: '10px 12px' }}>Room & Invigilator</th>
                    <th style={{ padding: '10px 12px', textAlign: 'center' }}>Marks (Total / Pass)</th>
                    <th style={{ padding: '10px 12px' }}>Instructions</th>
                  </tr>
                </thead>
                <tbody>
                  {timetableRows.map((row, idx) => {
                    const dur = row.duration_minutes || calcDuration(row.start_time, row.end_time)
                    return (
                      <tr key={row.id} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#fff' : '#FAFBFD' }}>
                        <td style={{ padding: '10px 12px', fontSize: '12px' }}>
                          <div style={{ fontWeight: 700, color: '#061B35' }}>{fmtDate(row.exam_date)}</div>
                          <div style={{ color: '#475569', fontSize: '11.5px' }}>
                            {row.start_time ? `${fmtTime12(row.start_time)} – ${fmtTime12(row.end_time)}` : 'Time TBA'}
                            {dur ? ` (${dur}m)` : ''}
                          </div>
                        </td>
                        <td style={{ padding: '10px 12px', fontSize: '12px' }}>
                          <div style={{ fontWeight: 700, color: '#0B2545' }}>{row.exam_title}</div>
                          <div style={{ fontSize: '11px', color: '#64748b', textTransform: 'capitalize' }}>
                            {row.exam_type} • {row.academic_year}
                          </div>
                        </td>
                        <td style={{ padding: '10px 12px', fontSize: '12px' }}>
                          <div style={{ fontWeight: 700, color: '#061B35' }}>{row.class_name} ({row.class_semester})</div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>
                            {row.section_name ? `Section ${row.section_name}` : 'All Sections'}
                          </div>
                        </td>
                        <td style={{ padding: '10px 12px', fontSize: '12.5px', fontWeight: 700, color: '#061B35' }}>
                          {row.subject_name}
                          {row.subject_code && <span style={{ fontWeight: 500, color: '#64748b', marginLeft: '4px' }}>({row.subject_code})</span>}
                        </td>
                        <td style={{ padding: '10px 12px', fontSize: '12px' }}>
                          <div style={{ fontWeight: 600, color: '#061B35' }}>{row.room || 'Room TBA'}</div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>{row.invigilator_name || 'Invigilator TBA'}</div>
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'center', fontFamily: 'monospace', fontWeight: 700, fontSize: '12.5px' }}>
                          {Number(row.max_marks)} / {Number(row.passing_marks)}
                        </td>
                        <td style={{ padding: '10px 12px', fontSize: '11.5px', color: '#475569' }}>
                          {row.instructions || row.exam_instructions || '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {examsData.pagination && (
              <div
                className="ex-no-print"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px',
                  marginTop: '14px',
                  paddingTop: '12px',
                  borderTop: '1px solid #e2e8f0',
                  fontSize: '12.5px',
                  color: '#475569',
                }}
              >
                <div>
                  Showing <strong>{(examsData.pagination.page - 1) * examsData.pagination.limit + 1}</strong>–
                  <strong>{Math.min(examsData.pagination.page * examsData.pagination.limit, examsData.pagination.total)}</strong> of{' '}
                  <strong>{examsData.pagination.total}</strong> examinations
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <select
                    value={limit}
                    onChange={(e) => { setLimit(parseInt(e.target.value, 10) || 10); setPage(1) }}
                    aria-label="Rows per page"
                    style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                  >
                    {[10, 20, 50].map(n => <option key={n} value={n}>{n} / page</option>)}
                  </select>
                  <button
                    type="button"
                    className="btn-clear"
                    disabled={page <= 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    style={{ minHeight: '30px', padding: '4px 10px', fontSize: '12px', opacity: page <= 1 ? 0.5 : 1 }}
                  >
                    Prev
                  </button>
                  <span style={{ fontWeight: 700, color: '#061B35' }}>
                    Page {examsData.pagination.page} / {examsData.pagination.total_pages}
                  </span>
                  <button
                    type="button"
                    className="btn-clear"
                    disabled={page >= examsData.pagination.total_pages}
                    onClick={() => setPage(p => Math.min(examsData.pagination.total_pages, p + 1))}
                    style={{ minHeight: '30px', padding: '4px 10px', fontSize: '12px', opacity: page >= examsData.pagination.total_pages ? 0.5 : 1 }}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: EXAMINATION REPORTS (Admin / Teacher / Staff) */}
      {activeTab === 'reports' && !isStudent && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {!reportSummary ? (
            <div className="table-card" style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
              <span>Loading examination reports...</span>
            </div>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
                <div className="table-card">
                  <h5 style={{ margin: '0 0 12px', color: '#061B35', fontWeight: 800 }}>Examinations by Status</h5>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {reportSummary.by_status.length === 0 ? (
                      <div style={{ color: '#64748b', fontSize: '13px' }}>No examination data yet.</div>
                    ) : reportSummary.by_status.map(item => {
                      const st = STATUS_STYLE[item.status] || STATUS_STYLE.upcoming
                      return (
                        <div key={item.status} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderRadius: '8px', background: st.bg, border: `1px solid ${st.border}` }}>
                          <span style={{ fontWeight: 700, color: st.color }}>{st.label}</span>
                          <span style={{ fontWeight: 800, color: st.color }}>{item.count}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>

                <div className="table-card">
                  <h5 style={{ margin: '0 0 12px', color: '#061B35', fontWeight: 800 }}>Examinations by Type</h5>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {reportSummary.by_type.length === 0 ? (
                      <div style={{ color: '#64748b', fontSize: '13px' }}>No examination types recorded yet.</div>
                    ) : reportSummary.by_type.map(item => (
                      <div key={item.exam_type} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderRadius: '8px', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                        <span style={{ fontWeight: 700, color: '#061B35' }}>{EXAM_TYPE_LABELS[item.exam_type] || item.exam_type}</span>
                        <span style={{ fontWeight: 800, color: '#8A6300' }}>{item.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="table-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
                  <h5 style={{ margin: 0, color: '#061B35', fontWeight: 800 }}>Class-wise Examination & Marks Coverage</h5>
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '640px' }}>
                    <thead>
                      <tr style={{ background: '#061B35', color: '#fff', fontSize: '12px', textAlign: 'left' }}>
                        <th style={{ padding: '10px 12px' }}>Program / Class</th>
                        <th style={{ padding: '10px 12px' }}>Semester</th>
                        <th style={{ padding: '10px 12px', textAlign: 'center' }}>Active Students</th>
                        <th style={{ padding: '10px 12px', textAlign: 'center' }}>Exams Scheduled</th>
                        <th style={{ padding: '10px 12px', textAlign: 'center' }}>Total Papers</th>
                        <th style={{ padding: '10px 12px', textAlign: 'center' }}>Aggregate Marks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reportSummary.by_class.map((c, idx) => (
                        <tr key={c.class_id} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#fff' : '#FAFBFD' }}>
                          <td style={{ padding: '10px 12px', fontWeight: 700, color: '#061B35' }}>{c.class_name}</td>
                          <td style={{ padding: '10px 12px', color: '#475569' }}>{c.semester}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: 700 }}>{c.enrolled_students}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'center' }}>{c.exams_count}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: 700, color: '#0B2545' }}>{c.papers_count}</td>
                          <td style={{ padding: '10px 12px', textAlign: 'center', fontFamily: 'monospace' }}>{c.total_marks}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* CREATE / EDIT EXAM MODAL */}
      {examModalOpen && canManage && (
        <div
          className="ex-no-print"
          style={{ position: 'fixed', inset: 0, background: 'rgba(6,27,53,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div style={{ background: '#fff', borderRadius: '12px', maxWidth: '720px', width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '22px', boxShadow: '0 20px 50px rgba(0,0,0,0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', marginBottom: '16px', borderBottom: '2px solid #E8B52D' }}>
              <h5 style={{ margin: 0, fontWeight: 800, color: '#061B35', fontSize: '16px' }}>
                {editingExam ? `Edit Examination — ${editingExam.title}` : 'Create New Examination'}
              </h5>
              <button type="button" onClick={() => setExamModalOpen(false)} style={{ border: 'none', background: 'transparent', fontSize: '18px', cursor: 'pointer', color: '#475569' }}>
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={submitExam}>
              <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Examination Title *</label>
                  <input
                    required
                    placeholder="e.g. Fall 2025 Midterm Examinations"
                    value={examForm.title}
                    onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Exam Type *</label>
                  <select value={examForm.exam_type} onChange={(e) => setExamForm({ ...examForm, exam_type: e.target.value })}>
                    {Object.entries(EXAM_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>

                <div className="form-group">
                  <label>Academic Session *</label>
                  <input
                    required
                    placeholder="e.g. 2025-2026"
                    value={examForm.academic_year}
                    onChange={(e) => setExamForm({ ...examForm, academic_year: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Target Class (optional)</label>
                  <select
                    value={examForm.class_id}
                    onChange={(e) => {
                      const cid = e.target.value
                      const cls = meta.classes.find(c => String(c.id) === cid)
                      setExamForm({
                        ...examForm,
                        class_id: cid,
                        semester: cls ? cls.semester : examForm.semester,
                      })
                    }}
                  >
                    <option value="">All / Multiple Classes</option>
                    {meta.classes.map(c => (
                      <option key={c.id} value={c.id}>{c.name} ({c.semester})</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Semester / Term</label>
                  <input
                    placeholder="e.g. Semester 1 / Annual"
                    value={examForm.semester}
                    onChange={(e) => setExamForm({ ...examForm, semester: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Start Date *</label>
                  <input
                    type="date"
                    required
                    value={examForm.start_date}
                    onChange={(e) => setExamForm({ ...examForm, start_date: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>End Date</label>
                  <input
                    type="date"
                    value={examForm.end_date}
                    onChange={(e) => setExamForm({ ...examForm, end_date: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Status</label>
                  <select value={examForm.status} onChange={(e) => setExamForm({ ...examForm, status: e.target.value })}>
                    {Object.entries(STATUS_STYLE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>

                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label>General Examination Instructions</label>
                  <textarea
                    rows={3}
                    placeholder="Reporting time, admit card / roll number slip requirement, prohibited items..."
                    value={examForm.instructions}
                    onChange={(e) => setExamForm({ ...examForm, instructions: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontFamily: 'inherit', fontSize: '13px' }}
                  />
                </div>

                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="btn-clear" onClick={() => setExamModalOpen(false)}>Cancel</button>
                    <button type="submit" className="btn-create" disabled={savingExam}>
                      {savingExam ? 'Saving...' : editingExam ? 'Save Changes' : 'Create Examination'}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EXAM SCHEDULE BUILDER / STUDENT DATE SHEET MODAL */}
      {selectedExam && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(6,27,53,0.6)', zIndex: 1020, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div style={{ background: '#fff', borderRadius: '12px', maxWidth: '1020px', width: '100%', maxHeight: '92vh', overflowY: 'auto', padding: '22px', boxShadow: '0 20px 50px rgba(0,0,0,0.28)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', paddingBottom: '12px', marginBottom: '14px', borderBottom: '2px solid #E8B52D', gap: '12px' }}>
              <div>
                <h5 style={{ margin: 0, fontWeight: 800, color: '#061B35', fontSize: '17px' }}>
                  {selectedExam.title} — Date Sheet & Schedule
                </h5>
                <div style={{ fontSize: '12px', color: '#475569', marginTop: '3px' }}>
                  {EXAM_TYPE_LABELS[selectedExam.exam_type] || selectedExam.exam_type} • Session {selectedExam.academic_year} • {fmtDate(selectedExam.start_date)}
                  {selectedExam.end_date ? ` to ${fmtDate(selectedExam.end_date)}` : ''}
                </div>
              </div>
              <div className="ex-no-print" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button type="button" className="btn-print" onClick={() => window.print()} style={{ minHeight: '34px', padding: '4px 12px', fontSize: '12px' }}>
                  <Printer className="w-3.5 h-3.5 inline mr-1" /> Print
                </button>
                <button type="button" onClick={() => setSelectedExam(null)} style={{ border: 'none', background: 'transparent', fontSize: '18px', cursor: 'pointer', color: '#475569' }}>
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>
            </div>

            {selectedExam.instructions && (
              <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '8px', padding: '10px 14px', marginBottom: '16px', fontSize: '12.5px', color: '#92400E' }}>
                <strong>Examination Instructions:</strong> {selectedExam.instructions}
              </div>
            )}

            {/* Paper Scheduler Form (Admin/Teacher) */}
            {canManage && selectedExam.status !== 'cancelled' && (
              <form onSubmit={submitPaper} className="ex-no-print" style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '10px', padding: '14px', marginBottom: '18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <h6 style={{ margin: 0, color: '#061B35', fontWeight: 800, fontSize: '13.5px' }}>
                    {editingPaperId ? `Edit Scheduled Paper #${editingPaperId}` : 'Schedule Subject Paper'}
                  </h6>
                  {editingPaperId && (
                    <button
                      type="button"
                      className="btn-clear"
                      style={{ minHeight: '28px', padding: '2px 10px', fontSize: '11.5px' }}
                      onClick={() => {
                        setEditingPaperId(null)
                        setPaperForm({ ...EMPTY_PAPER_FORM, exam_date: selectedExam.start_date ? String(selectedExam.start_date).slice(0, 10) : '' })
                      }}
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                {(checkingConflicts || paperConflicts.length > 0 || dateWarning) && (
                  <div style={{
                    marginBottom: '12px',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: paperConflicts.length ? '1px solid #FCA5A5' : '1px solid #FCD34D',
                    background: paperConflicts.length ? '#FEF2F2' : '#FFFBEB',
                    color: paperConflicts.length ? '#991B1B' : '#92400E',
                    fontSize: '12px',
                  }}>
                    {checkingConflicts ? (
                      <span><i className="fa-solid fa-spinner fa-spin mr-1"></i> Checking class, room, duplicate paper & invigilator conflicts...</span>
                    ) : (
                      <>
                        {dateWarning && <div style={{ fontWeight: 700, marginBottom: paperConflicts.length ? '4px' : 0 }}><AlertTriangle className="w-3.5 h-3.5 inline mr-1" /> {dateWarning}</div>}
                        {paperConflicts.length > 0 && (
                          <ul style={{ margin: 0, paddingLeft: '18px' }}>
                            {paperConflicts.map((c, idx) => <li key={idx}>{c.message}</li>)}
                          </ul>
                        )}
                      </>
                    )}
                  </div>
                )}

                <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
                  <div className="form-group">
                    <label>Class *</label>
                    <select
                      required
                      value={paperForm.class_id}
                      onChange={(e) => setPaperForm({ ...paperForm, class_id: e.target.value, section_id: '', subject_id: '' })}
                    >
                      <option value="">- Select Class -</option>
                      {meta.classes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.semester})</option>)}
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Section</label>
                    <select
                      value={paperForm.section_id}
                      onChange={(e) => setPaperForm({ ...paperForm, section_id: e.target.value })}
                      disabled={!paperForm.class_id || paperSections.length === 0}
                    >
                      <option value="">All Sections</option>
                      {paperSections.map(s => <option key={s.id} value={s.id}>Section {s.name}</option>)}
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Subject *</label>
                    <select
                      required
                      value={paperForm.subject_id}
                      onChange={(e) => setPaperForm({ ...paperForm, subject_id: e.target.value })}
                    >
                      <option value="">- Select Subject -</option>
                      {paperSubjects.map(s => <option key={s.id} value={s.id}>{s.name} {s.code ? `(${s.code})` : ''}</option>)}
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Exam Date *</label>
                    <input
                      type="date"
                      required
                      value={paperForm.exam_date}
                      onChange={(e) => setPaperForm({ ...paperForm, exam_date: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Start Time</label>
                    <input type="time" value={paperForm.start_time} onChange={(e) => setPaperForm({ ...paperForm, start_time: e.target.value })} />
                  </div>

                  <div className="form-group">
                    <label>End Time</label>
                    <input type="time" value={paperForm.end_time} onChange={(e) => setPaperForm({ ...paperForm, end_time: e.target.value })} />
                  </div>

                  <div className="form-group">
                    <label>Room / Exam Hall</label>
                    <input
                      list="exam-rooms-list"
                      placeholder="e.g. Exam Hall A / Room 2"
                      value={paperForm.room}
                      onChange={(e) => setPaperForm({ ...paperForm, room: e.target.value })}
                    />
                    <datalist id="exam-rooms-list">
                      {meta.rooms.map(r => <option key={r} value={r} />)}
                    </datalist>
                  </div>

                  <div className="form-group">
                    <label>Total Marks *</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={1000}
                      value={paperForm.max_marks}
                      onChange={(e) => setPaperForm({ ...paperForm, max_marks: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Passing Marks *</label>
                    <input
                      type="number"
                      required
                      min={0}
                      max={1000}
                      value={paperForm.passing_marks}
                      onChange={(e) => setPaperForm({ ...paperForm, passing_marks: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Invigilator</label>
                    <select value={paperForm.invigilator_id} onChange={(e) => setPaperForm({ ...paperForm, invigilator_id: e.target.value })}>
                      <option value="">- Select Invigilator -</option>
                      {meta.teachers.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                    </select>
                  </div>

                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label>Paper Instructions (optional)</label>
                    <input
                      placeholder="e.g. Bring scientific calculator / practical notebook"
                      value={paperForm.instructions}
                      onChange={(e) => setPaperForm({ ...paperForm, instructions: e.target.value })}
                    />
                  </div>

                  <div className="form-group" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end' }}>
                    <button
                      type="submit"
                      className="btn-create"
                      disabled={savingPaper || paperConflicts.length > 0 || Boolean(dateWarning)}
                      style={{ opacity: (savingPaper || paperConflicts.length > 0 || dateWarning) ? 0.65 : 1 }}
                    >
                      {savingPaper ? 'Saving...' : editingPaperId ? 'Update Paper' : 'Add to Date Sheet'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Scheduled Papers Table */}
            {loadingDetail ? (
              <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
                Loading scheduled papers...
              </div>
            ) : selectedSchedules.length === 0 ? (
              <div style={{ padding: '30px', textAlign: 'center', color: '#64748b', border: '1px dashed #CBD5E1', borderRadius: '8px' }}>
                No papers scheduled yet for this examination.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '760px' }}>
                  <thead>
                    <tr style={{ background: '#061B35', color: '#fff', fontSize: '12px', textAlign: 'left' }}>
                      <th style={{ padding: '9px 10px' }}>Date & Time</th>
                      <th style={{ padding: '9px 10px' }}>Class / Section</th>
                      <th style={{ padding: '9px 10px' }}>Subject</th>
                      <th style={{ padding: '9px 10px' }}>Room</th>
                      <th style={{ padding: '9px 10px' }}>Invigilator</th>
                      <th style={{ padding: '9px 10px', textAlign: 'center' }}>Total / Pass</th>
                      {canManage && <th style={{ padding: '9px 10px', textAlign: 'right' }} className="ex-no-print">Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {selectedSchedules.map((s, idx) => (
                      <tr key={s.id} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#fff' : '#FAFBFD' }}>
                        <td style={{ padding: '9px 10px', fontSize: '12px' }}>
                          <div style={{ fontWeight: 700, color: '#061B35' }}>{fmtDate(s.exam_date)}</div>
                          <div style={{ color: '#64748b', fontSize: '11px' }}>
                            {s.start_time ? `${fmtTime12(s.start_time)} – ${fmtTime12(s.end_time)}` : 'TBA'}
                          </div>
                        </td>
                        <td style={{ padding: '9px 10px', fontSize: '12px' }}>
                          <div style={{ fontWeight: 700, color: '#061B35' }}>{s.class_name} ({s.class_semester})</div>
                          {s.section_name && <div style={{ fontSize: '11px', color: '#64748b' }}>Section {s.section_name}</div>}
                        </td>
                        <td style={{ padding: '9px 10px', fontSize: '12.5px', fontWeight: 700, color: '#0B2545' }}>
                          {s.subject_name}
                          {s.instructions && <div style={{ fontWeight: 400, fontSize: '11px', color: '#64748b' }}>{s.instructions}</div>}
                        </td>
                        <td style={{ padding: '9px 10px', fontSize: '12px' }}>{s.room || '—'}</td>
                        <td style={{ padding: '9px 10px', fontSize: '12px' }}>{s.invigilator_name || '—'}</td>
                        <td style={{ padding: '9px 10px', textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}>
                          {Number(s.max_marks)} / {Number(s.passing_marks)}
                        </td>
                        {canManage && (
                          <td style={{ padding: '9px 10px', textAlign: 'right' }} className="ex-no-print">
                            <button
                              type="button"
                              onClick={() => startEditPaper(s)}
                              style={{ border: 'none', background: 'transparent', color: '#061B35', cursor: 'pointer', marginRight: '8px' }}
                              title="Edit paper"
                            >
                              <i className="fa-solid fa-pen-to-square"></i>
                            </button>
                            <button
                              type="button"
                              onClick={() => deletePaper(s.id)}
                              style={{ border: 'none', background: 'transparent', color: '#dc2626', cursor: 'pointer' }}
                              title="Remove paper"
                            >
                              <i className="fa-solid fa-trash"></i>
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SINGLE EXAMINATION REPORT MODAL */}
      {reportModalExam && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(6,27,53,0.6)', zIndex: 1030, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div style={{ background: '#fff', borderRadius: '12px', maxWidth: '880px', width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '22px', boxShadow: '0 20px 50px rgba(0,0,0,0.28)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', marginBottom: '14px', borderBottom: '2px solid #E8B52D' }}>
              <div>
                <h5 style={{ margin: 0, fontWeight: 800, color: '#061B35', fontSize: '16px' }}>
                  Examination Report — {reportModalExam.title}
                </h5>
                <div style={{ fontSize: '12px', color: '#64748b' }}>
                  Govt. Graduate College of Commerce, Kamoke • {reportModalExam.academic_year}
                </div>
              </div>
              <div className="ex-no-print" style={{ display: 'flex', gap: '8px' }}>
                <button type="button" className="btn-print" onClick={() => window.print()} style={{ minHeight: '34px', padding: '4px 12px', fontSize: '12px' }}>
                  <Printer className="w-3.5 h-3.5 inline mr-1" /> Print Report
                </button>
                <button type="button" onClick={() => setReportModalExam(null)} style={{ border: 'none', background: 'transparent', fontSize: '18px', cursor: 'pointer', color: '#475569' }}>
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>
            </div>

            {loadingReport || !examReportData ? (
              <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
                Generating examination report...
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
                  <div style={{ background: '#F8FAFC', borderRadius: '8px', padding: '10px 12px', border: '1px solid #E2E8F0' }}>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>Scheduled Papers</div>
                    <div style={{ fontSize: '18px', fontWeight: 800, color: '#061B35' }}>{examReportData.metrics.papers_count}</div>
                  </div>
                  <div style={{ background: '#F8FAFC', borderRadius: '8px', padding: '10px 12px', border: '1px solid #E2E8F0' }}>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>Classes Covered</div>
                    <div style={{ fontSize: '18px', fontWeight: 800, color: '#061B35' }}>{examReportData.metrics.classes_count}</div>
                  </div>
                  <div style={{ background: '#F8FAFC', borderRadius: '8px', padding: '10px 12px', border: '1px solid #E2E8F0' }}>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>Enrolled Candidates</div>
                    <div style={{ fontSize: '18px', fontWeight: 800, color: '#065F46' }}>{examReportData.metrics.enrolled_students_impacted}</div>
                  </div>
                  <div style={{ background: '#F8FAFC', borderRadius: '8px', padding: '10px 12px', border: '1px solid #E2E8F0' }}>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>Exam Days</div>
                    <div style={{ fontSize: '18px', fontWeight: 800, color: '#8A6300' }}>{examReportData.metrics.exam_days_count}</div>
                  </div>
                </div>

                <div>
                  <h6 style={{ margin: '0 0 8px', color: '#061B35', fontWeight: 800 }}>Class-wise Summary</h6>
                  {examReportData.class_breakdown.length === 0 ? (
                    <div style={{ color: '#64748b', fontSize: '12.5px' }}>No papers scheduled for this examination yet.</div>
                  ) : (
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ background: '#061B35', color: '#fff', fontSize: '12px', textAlign: 'left' }}>
                          <th style={{ padding: '8px 10px' }}>Class</th>
                          <th style={{ padding: '8px 10px' }}>Semester</th>
                          <th style={{ padding: '8px 10px', textAlign: 'center' }}>Candidates</th>
                          <th style={{ padding: '8px 10px', textAlign: 'center' }}>Papers</th>
                          <th style={{ padding: '8px 10px', textAlign: 'center' }}>Total Marks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {examReportData.class_breakdown.map((cb) => (
                          <tr key={cb.class_id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                            <td style={{ padding: '8px 10px', fontWeight: 700, color: '#061B35' }}>{cb.class_name}</td>
                            <td style={{ padding: '8px 10px' }}>{cb.semester}</td>
                            <td style={{ padding: '8px 10px', textAlign: 'center', fontWeight: 700 }}>{cb.enrolled_students}</td>
                            <td style={{ padding: '8px 10px', textAlign: 'center' }}>{cb.papers_count}</td>
                            <td style={{ padding: '8px 10px', textAlign: 'center', fontFamily: 'monospace' }}>{cb.total_max_marks}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px', fontSize: '12.5px' }}>
                  <div style={{ padding: '10px 12px', background: '#F8FAFC', borderRadius: '8px' }}>
                    <strong style={{ color: '#061B35' }}>Allocated Rooms:</strong>{' '}
                    {examReportData.metrics.rooms_used.length ? examReportData.metrics.rooms_used.join(', ') : 'None assigned yet'}
                  </div>
                  <div style={{ padding: '10px 12px', background: '#F8FAFC', borderRadius: '8px' }}>
                    <strong style={{ color: '#061B35' }}>Assigned Invigilators:</strong>{' '}
                    {examReportData.metrics.invigilators.length ? examReportData.metrics.invigilators.join(', ') : 'None assigned yet'}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
