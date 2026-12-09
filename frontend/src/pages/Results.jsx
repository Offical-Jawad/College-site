import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { printStudentResultCard, printClassResultSheet } from '../lib/resultPrint'
import { Loader2, Award, Printer, CheckCircle2, AlertTriangle, History, Send } from 'lucide-react'

function calcPreview(obtainedRaw, totalRaw, passingRaw, isAbsent) {
  const total = Number(totalRaw) || 0
  const passing = Number(passingRaw) || 0
  if (isAbsent) {
    return { valid: true, percentage: 0, grade: 'AB', status: 'absent' }
  }
  if (obtainedRaw === '' || obtainedRaw === null || obtainedRaw === undefined) {
    return { valid: true, empty: true, percentage: null, grade: '—', status: 'pending' }
  }
  const obt = Number(obtainedRaw)
  if (!Number.isFinite(obt) || obt < 0 || total <= 0 || obt > total) {
    return { valid: false, error: `Marks must be between 0 and ${total}`, percentage: null, grade: 'ERR', status: 'invalid' }
  }
  const pct = Math.round((obt / total) * 10000) / 100
  const pass = obt >= passing
  let grade = 'F'
  if (pass) {
    if (pct >= 90) grade = 'A+'
    else if (pct >= 80) grade = 'A'
    else if (pct >= 70) grade = 'B'
    else if (pct >= 60) grade = 'C'
    else if (pct >= 50) grade = 'D'
    else grade = 'E'
  }
  return { valid: true, percentage: pct, grade, status: pass ? 'pass' : 'fail' }
}

const PASS_BADGE = {
  pass: { bg: '#ECFDF5', color: '#065F46', border: '#A7F3D0', label: 'PASS' },
  fail: { bg: '#FEF2F2', color: '#991B1B', border: '#FECACA', label: 'FAIL' },
  absent: { bg: '#FEF3C7', color: '#92400E', border: '#FDE68A', label: 'ABSENT' },
  invalid: { bg: '#FEE2E2', color: '#B91C1C', border: '#FCA5A5', label: 'INVALID' },
  pending: { bg: '#F1F5F9', color: '#64748B', border: '#CBD5E1', label: '—' },
}

export default function Results() {
  const { user } = useAuth()
  const toast = useToast()
  const toastRef = useRef(toast)
  toastRef.current = toast

  const canEnterMarks = ['admin', 'teacher'].includes(user.role)
  const isAdmin = user.role === 'admin'
  const isStudent = user.role === 'student'

  const [activeTab, setActiveTab] = useState(() => (isStudent ? 'cards' : (canEnterMarks ? 'entry' : 'sheet')))
  const [exams, setExams] = useState([])
  const [classes, setClasses] = useState([])

  // Tab 1: Marks Entry state
  const [entryExamId, setEntryExamId] = useState('')
  const [entryClassId, setEntryClassId] = useState('')
  const [entrySectionId, setEntrySectionId] = useState('')
  const [entrySubjectId, setEntrySubjectId] = useState('')
  const [entrySubjects, setEntrySubjects] = useState([])
  const [entrySheet, setEntrySheet] = useState(null)
  const [loadingEntry, setLoadingEntry] = useState(false)
  const [totalMarks, setTotalMarks] = useState('100')
  const [passingMarks, setPassingMarks] = useState('40')
  const [bulkReason, setBulkReason] = useState('')
  const [draftMarks, setDraftMarks] = useState({})
  const [savingMarks, setSavingMarks] = useState(false)

  // Correction Modal state
  const [corrModal, setCorrModal] = useState(null)
  const [corrForm, setCorrForm] = useState({ obtained_marks: '', total_marks: '100', passing_marks: '40', is_absent: false, remarks: '', reason: '' })
  const [corrHistory, setCorrHistory] = useState([])
  const [savingCorr, setSavingCorr] = useState(false)

  // Tab 2: Class Result Sheet & Merit List state
  const [sheetExamId, setSheetExamId] = useState('')
  const [sheetClassId, setSheetClassId] = useState('')
  const [sheetSectionId, setSheetSectionId] = useState('')
  const [sheetSearch, setSheetSearch] = useState('')
  const [sheetStatus, setSheetStatus] = useState('all')
  const [summaryData, setSummaryData] = useState(null)
  const [loadingSheet, setLoadingSheet] = useState(false)
  const [publishing, setPublishing] = useState(false)

  // Tab 3: Individual Student Result Card state
  const [cardStudentList, setCardStudentList] = useState([])
  const [cardStudentId, setCardStudentId] = useState(() => (isStudent ? 'me' : ''))
  const [cardExamId, setCardExamId] = useState('')
  const [studentCardData, setStudentCardData] = useState(null)
  const [loadingCard, setLoadingCard] = useState(false)

  // Tab 4: Audit Logs state
  const [auditExamId, setAuditExamId] = useState('')
  const [auditAction, setAuditAction] = useState('')
  const [auditRows, setAuditRows] = useState(null)
  const [loadingAudit, setLoadingAudit] = useState(false)

  // Initial load: exams & classes
  useEffect(() => {
    api.get('/exams?limit=100')
      .then(r => {
        const list = r.data?.exams || []
        setExams(list)
        if (list.length) {
          setEntryExamId(prev => prev || String(list[0].id))
          setSheetExamId(prev => prev || String(list[0].id))
        }
      })
      .catch(() => {})

    if (!isStudent) {
      api.get('/exams/meta')
        .then(r => {
          const cls = r.data?.classes || []
          setClasses(cls)
          if (cls.length) {
            setEntryClassId(prev => prev || String(cls[0].id))
            setSheetClassId(prev => prev || String(cls[0].id))
          }
        })
        .catch(() => {})
      api.get('/students')
        .then(r => setCardStudentList(Array.isArray(r.data) ? r.data : (r.data?.data || r.data?.students || [])))
        .catch(() => {})
    }
  }, [isStudent])

  // Load subjects for Entry tab class
  useEffect(() => {
    if (!entryClassId) {
      setEntrySubjects([])
      return
    }
    api.get(`/classes/${entryClassId}/subjects`)
      .then(r => {
        const list = r.data || []
        setEntrySubjects(list)
        setEntrySubjectId(list.length ? String(list[0].id) : '')
      })
      .catch(() => setEntrySubjects([]))
  }, [entryClassId])

  const entrySections = useMemo(() => {
    return classes.find(c => String(c.id) === String(entryClassId))?.sections || []
  }, [classes, entryClassId])

  const sheetSections = useMemo(() => {
    return classes.find(c => String(c.id) === String(sheetClassId))?.sections || []
  }, [classes, sheetClassId])

  const loadEntrySheet = useCallback(async () => {
    if (!canEnterMarks || !entryExamId || !entryClassId || !entrySubjectId) {
      setEntrySheet(null)
      return
    }
    setLoadingEntry(true)
    try {
      const params = new URLSearchParams({
        exam_id: entryExamId,
        class_id: entryClassId,
        subject_id: entrySubjectId,
      })
      if (entrySectionId) params.set('section_id', entrySectionId)
      const { data } = await api.get(`/results/entry-sheet?${params.toString()}`)
      setEntrySheet(data)
      setTotalMarks(String(data.defaults?.total_marks ?? 100))
      setPassingMarks(String(data.defaults?.passing_marks ?? 40))

      const init = {}
      for (const st of (data.students || [])) {
        init[st.student_id] = {
          obtained_marks: st.is_absent ? '' : (st.obtained_marks !== null ? String(st.obtained_marks) : ''),
          is_absent: Boolean(st.is_absent),
          remarks: st.remarks || '',
        }
      }
      setDraftMarks(init)
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Failed to load marks entry sheet')
      setEntrySheet(null)
    } finally {
      setLoadingEntry(false)
    }
  }, [canEnterMarks, entryExamId, entryClassId, entrySectionId, entrySubjectId])

  useEffect(() => {
    if (activeTab === 'entry') loadEntrySheet()
  }, [activeTab, loadEntrySheet])

  const loadClassSummary = useCallback(async () => {
    if (!sheetExamId || (!isStudent && !sheetClassId)) {
      setSummaryData(null)
      return
    }
    setLoadingSheet(true)
    try {
      const params = new URLSearchParams({ exam_id: sheetExamId })
      if (!isStudent && sheetClassId) params.set('class_id', sheetClassId)
      if (sheetSectionId) params.set('section_id', sheetSectionId)
      if (sheetSearch.trim()) params.set('search', sheetSearch.trim())
      if (sheetStatus && sheetStatus !== 'all') params.set('pass_status', sheetStatus)
      const { data } = await api.get(`/results/summary?${params.toString()}`)
      setSummaryData(data)
    } catch (err) {
      setSummaryData(null)
      if (err.response?.status !== 400) {
        toastRef.current.error(err.response?.data?.error || 'Failed to load result sheet')
      }
    } finally {
      setLoadingSheet(false)
    }
  }, [sheetExamId, sheetClassId, sheetSectionId, sheetSearch, sheetStatus, isStudent])

  useEffect(() => {
    if (activeTab === 'sheet') loadClassSummary()
  }, [activeTab, loadClassSummary])

  const loadStudentCards = useCallback(async () => {
    const target = isStudent ? 'me' : cardStudentId
    if (!target) {
      setStudentCardData(null)
      return
    }
    setLoadingCard(true)
    try {
      const q = cardExamId ? `?exam_id=${cardExamId}` : ''
      const { data } = await api.get(`/results/student/${target}${q}`)
      setStudentCardData(data)
    } catch (err) {
      setStudentCardData(null)
      toastRef.current.error(err.response?.data?.error || 'Failed to load student result card')
    } finally {
      setLoadingCard(false)
    }
  }, [isStudent, cardStudentId, cardExamId])

  useEffect(() => {
    if (activeTab === 'cards') loadStudentCards()
  }, [activeTab, loadStudentCards])

  const loadAuditLogs = useCallback(async () => {
    if (isStudent) return
    setLoadingAudit(true)
    try {
      const params = new URLSearchParams({ limit: '100' })
      if (auditExamId) params.set('exam_id', auditExamId)
      if (auditAction) params.set('action', auditAction)
      const { data } = await api.get(`/results/audit?${params.toString()}`)
      setAuditRows(data)
    } catch {
      setAuditRows([])
    } finally {
      setLoadingAudit(false)
    }
  }, [isStudent, auditExamId, auditAction])

  useEffect(() => {
    if (activeTab === 'audit') loadAuditLogs()
  }, [activeTab, loadAuditLogs])

  const entryValidation = useMemo(() => {
    const t = Number(totalMarks)
    const p = Number(passingMarks)
    if (!Number.isFinite(t) || t <= 0 || t > 1000) return { valid: false, error: 'Total marks must be between 1 and 1000' }
    if (!Number.isFinite(p) || p < 0 || p > t) return { valid: false, error: `Passing marks must be between 0 and ${t}` }
    const rows = entrySheet?.students || []
    let badCount = 0
    let filledCount = 0
    for (const st of rows) {
      const d = draftMarks[st.student_id] || {}
      const prev = calcPreview(d.obtained_marks, totalMarks, passingMarks, d.is_absent)
      if (!prev.valid) badCount += 1
      else if (!prev.empty) filledCount += 1
    }
    if (badCount > 0) return { valid: false, error: `${badCount} student entry(ies) exceed maximum marks or are negative`, filledCount }
    return { valid: true, filledCount }
  }, [entrySheet, draftMarks, totalMarks, passingMarks])

  async function saveBulkMarks(e) {
    e.preventDefault()
    if (!entryValidation.valid || !entrySheet?.students?.length) return
    const entries = []
    for (const st of entrySheet.students) {
      const d = draftMarks[st.student_id] || {}
      if (!d.is_absent && (d.obtained_marks === '' || d.obtained_marks === undefined || d.obtained_marks === null)) {
        continue
      }
      entries.push({
        student_id: st.student_id,
        obtained_marks: d.is_absent ? null : Number(d.obtained_marks),
        is_absent: Boolean(d.is_absent),
        remarks: d.remarks || '',
      })
    }
    if (!entries.length) {
      toastRef.current.error('Enter marks (or mark absent) for at least one student')
      return
    }
    setSavingMarks(true)
    try {
      const { data } = await api.post('/results/marks/bulk', {
        exam_id: parseInt(entryExamId, 10),
        class_id: parseInt(entryClassId, 10),
        section_id: entrySectionId ? parseInt(entrySectionId, 10) : null,
        subject_id: parseInt(entrySubjectId, 10),
        total_marks: Number(totalMarks),
        passing_marks: Number(passingMarks),
        reason: bulkReason.trim() || undefined,
        entries,
      })
      toastRef.current.success(`Saved ${data.saved_count} new and updated ${data.updated_count} marks`)
      setBulkReason('')
      loadEntrySheet()
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Failed to save marks')
    } finally {
      setSavingMarks(false)
    }
  }

  async function openCorrectionModal(st) {
    if (!st.mark_id) return
    setCorrModal(st)
    setCorrForm({
      obtained_marks: st.is_absent ? '' : String(st.obtained_marks ?? ''),
      total_marks: String(st.total_marks ?? totalMarks),
      passing_marks: String(st.passing_marks ?? passingMarks),
      is_absent: Boolean(st.is_absent),
      remarks: st.remarks || '',
      reason: '',
    })
    try {
      const { data } = await api.get(`/results/marks/${st.mark_id}/history`)
      setCorrHistory(data || [])
    } catch {
      setCorrHistory([])
    }
  }

  async function submitCorrection(e) {
    e.preventDefault()
    if (!corrModal?.mark_id) return
    setSavingCorr(true)
    try {
      await api.put(`/results/marks/${corrModal.mark_id}`, {
        obtained_marks: corrForm.is_absent ? null : Number(corrForm.obtained_marks),
        total_marks: Number(corrForm.total_marks),
        passing_marks: Number(corrForm.passing_marks),
        is_absent: Boolean(corrForm.is_absent),
        remarks: corrForm.remarks,
        reason: corrForm.reason,
      })
      toastRef.current.success('Result corrected and logged to audit trail')
      setCorrModal(null)
      loadEntrySheet()
      if (activeTab === 'audit') loadAuditLogs()
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Correction failed')
    } finally {
      setSavingCorr(false)
    }
  }

  async function togglePublish(publish) {
    if (!sheetExamId) return
    setPublishing(true)
    try {
      const { data } = await api.post('/results/publish', {
        exam_id: parseInt(sheetExamId, 10),
        class_id: sheetClassId ? parseInt(sheetClassId, 10) : null,
        publish,
      })
      toastRef.current.success(`${publish ? 'Published' : 'Unpublished'} ${data.affected_marks} mark record(s)`)
      loadClassSummary()
      api.get('/exams?limit=100').then(r => setExams(r.data?.exams || [])).catch(() => {})
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Publish action failed')
    } finally {
      setPublishing(false)
    }
  }

  function viewStudentCardFromSheet(studentId) {
    setCardStudentId(String(studentId))
    setCardExamId(sheetExamId)
    setActiveTab('cards')
  }

  return (
    <div className="sale-invoices-page">
      <div className="breadcrumb">
        <span>Home</span>
        <span>/</span>
        <span>Academic</span>
        <span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Results &amp; Marks</span>
      </div>

      <div className="page-heading">
        <h4>{isStudent ? 'My Examination Results & Transcripts' : 'Results, Marks Entry & Merit Sheets'}</h4>
        <div style={{ fontSize: '13px', color: '#666' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="filter-card" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'inline-flex', flexWrap: 'wrap', border: '1px solid #d1d5db', borderRadius: '8px', overflow: 'hidden', background: '#f8fafc' }}>
            {[
              ...(canEnterMarks ? [{ id: 'entry', label: 'Marks Entry & Corrections', icon: 'fa-pen-to-square' }] : []),
              ...(!isStudent ? [{ id: 'sheet', label: 'Class Result Sheet & Merit List', icon: 'fa-ranking-star' }] : []),
              { id: 'cards', label: isStudent ? 'My Result Cards (PDF)' : 'Student Result Cards (PDF)', icon: 'fa-id-card' },
              ...(!isStudent ? [{ id: 'audit', label: 'Correction Audit Logs', icon: 'fa-clock-rotate-left' }] : []),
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
        </div>

        {/* TAB 1 FILTERS: MARKS ENTRY */}
        {activeTab === 'entry' && canEnterMarks && (
          <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', marginTop: '14px' }}>
            <div className="form-group">
              <label>Examination *</label>
              <select value={entryExamId} onChange={(e) => setEntryExamId(e.target.value)}>
                <option value="">- Select Exam -</option>
                {exams.map(ex => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title} ({ex.academic_year}) [{ex.status}]
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Program / Class *</label>
              <select value={entryClassId} onChange={(e) => { setEntryClassId(e.target.value); setEntrySectionId('') }}>
                <option value="">- Select Class -</option>
                {classes.map(c => (
                  <option key={c.id} value={c.id}>{c.name} ({c.semester})</option>
                ))}
              </select>
            </div>
            {entrySections.length > 0 && (
              <div className="form-group">
                <label>Section</label>
                <select value={entrySectionId} onChange={(e) => setEntrySectionId(e.target.value)}>
                  <option value="">All Sections</option>
                  {entrySections.map(s => <option key={s.id} value={s.id}>Section {s.name}</option>)}
                </select>
              </div>
            )}
            <div className="form-group">
              <label>Subject *</label>
              <select value={entrySubjectId} onChange={(e) => setEntrySubjectId(e.target.value)}>
                <option value="">- Select Subject -</option>
                {entrySubjects.map(s => (
                  <option key={s.id} value={s.id}>{s.name} {s.code ? `(${s.code})` : ''}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Max / Total Marks *</label>
              <input
                type="number"
                min={1}
                max={1000}
                value={totalMarks}
                onChange={(e) => setTotalMarks(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Passing Marks *</label>
              <input
                type="number"
                min={0}
                max={1000}
                value={passingMarks}
                onChange={(e) => setPassingMarks(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* TAB 2 FILTERS: CLASS RESULT SHEET */}
        {activeTab === 'sheet' && !isStudent && (
          <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', marginTop: '14px' }}>
            <div className="form-group">
              <label>Examination *</label>
              <select value={sheetExamId} onChange={(e) => setSheetExamId(e.target.value)}>
                <option value="">- Select Exam -</option>
                {exams.map(ex => (
                  <option key={ex.id} value={ex.id}>{ex.title} ({ex.academic_year})</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Program / Class *</label>
              <select value={sheetClassId} onChange={(e) => { setSheetClassId(e.target.value); setSheetSectionId('') }}>
                <option value="">- Select Class -</option>
                {classes.map(c => (
                  <option key={c.id} value={c.id}>{c.name} ({c.semester})</option>
                ))}
              </select>
            </div>
            {sheetSections.length > 0 && (
              <div className="form-group">
                <label>Section</label>
                <select value={sheetSectionId} onChange={(e) => setSheetSectionId(e.target.value)}>
                  <option value="">All Sections</option>
                  {sheetSections.map(s => <option key={s.id} value={s.id}>Section {s.name}</option>)}
                </select>
              </div>
            )}
            <div className="form-group">
              <label>Search Student</label>
              <input placeholder="Name or Roll No..." value={sheetSearch} onChange={(e) => setSheetSearch(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Result Status</label>
              <select value={sheetStatus} onChange={(e) => setSheetStatus(e.target.value)}>
                <option value="all">All Students</option>
                <option value="pass">Passed Only</option>
                <option value="fail">Failed Only</option>
              </select>
            </div>
          </div>
        )}

        {/* TAB 3 FILTERS: STUDENT RESULT CARDS */}
        {activeTab === 'cards' && (
          <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', marginTop: '14px' }}>
            {!isStudent && (
              <div className="form-group">
                <label>Select Student *</label>
                <select value={cardStudentId} onChange={(e) => setCardStudentId(e.target.value)}>
                  <option value="">- Choose Student -</option>
                  {cardStudentList.map(st => (
                    <option key={st.id} value={st.id}>
                      {st.roll_number || `#${st.id}`} — {st.full_name} ({st.class_name || ''})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="form-group">
              <label>Filter by Examination</label>
              <select value={cardExamId} onChange={(e) => setCardExamId(e.target.value)}>
                <option value="">All Examinations</option>
                {exams.map(ex => (
                  <option key={ex.id} value={ex.id}>{ex.title} ({ex.academic_year})</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* TAB 4 FILTERS: AUDIT LOGS */}
        {activeTab === 'audit' && !isStudent && (
          <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', marginTop: '14px' }}>
            <div className="form-group">
              <label>Examination</label>
              <select value={auditExamId} onChange={(e) => setAuditExamId(e.target.value)}>
                <option value="">All Examinations</option>
                {exams.map(ex => <option key={ex.id} value={ex.id}>{ex.title}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Action Type</label>
              <select value={auditAction} onChange={(e) => setAuditAction(e.target.value)}>
                <option value="">All Actions</option>
                <option value="enter">Initial Entry</option>
                <option value="correction">Result Correction</option>
                <option value="publish">Published</option>
                <option value="unpublish">Unpublished</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* TAB 1 CONTENT: BULK MARKS ENTRY */}
      {activeTab === 'entry' && canEnterMarks && (
        <div className="table-card">
          {!entryExamId || !entryClassId || !entrySubjectId ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              <Award className="w-10 h-10 mx-auto mb-2 opacity-40" />
              <p style={{ fontWeight: 700, color: '#061B35' }}>Select an Examination, Class, and Subject to enter or correct marks</p>
            </div>
          ) : loadingEntry ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
              Loading students mark sheet...
            </div>
          ) : !entrySheet?.students?.length ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              <p style={{ fontWeight: 700, color: '#061B35' }}>No active students enrolled in this class/section</p>
            </div>
          ) : (
            <form onSubmit={saveBulkMarks}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                <div>
                  <h5 style={{ margin: 0, color: '#061B35', fontWeight: 800 }}>
                    {entrySheet.exam?.title} — {entrySheet.class?.name} ({entrySheet.class?.semester}) • {entrySheet.subject?.name}
                  </h5>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                    Max Marks: <strong>{totalMarks}</strong> • Passing Marks: <strong>{passingMarks}</strong> • Students: <strong>{entrySheet.students.length}</strong>
                  </div>
                </div>
                {!entryValidation.valid && (
                  <div style={{ background: '#FEF2F2', border: '1px solid #FCA5A5', color: '#991B1B', padding: '6px 12px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 700 }}>
                    <AlertTriangle className="w-4 h-4 inline mr-1" /> {entryValidation.error}
                  </div>
                )}
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '880px' }}>
                  <thead>
                    <tr style={{ background: '#061B35', color: '#fff', fontSize: '12px', textAlign: 'left' }}>
                      <th style={{ padding: '10px' }}>Roll No.</th>
                      <th style={{ padding: '10px' }}>Student Name</th>
                      <th style={{ padding: '10px', width: '125px' }}>Obtained / {totalMarks}</th>
                      <th style={{ padding: '10px', textAlign: 'center', width: '75px' }}>Absent</th>
                      <th style={{ padding: '10px', textAlign: 'center' }}>%</th>
                      <th style={{ padding: '10px', textAlign: 'center' }}>Grade</th>
                      <th style={{ padding: '10px', textAlign: 'center' }}>Status</th>
                      <th style={{ padding: '10px' }}>Remarks</th>
                      <th style={{ padding: '10px', textAlign: 'right' }}>Correction / Log</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entrySheet.students.map((st, idx) => {
                      const d = draftMarks[st.student_id] || { obtained_marks: '', is_absent: false, remarks: '' }
                      const prev = calcPreview(d.obtained_marks, totalMarks, passingMarks, d.is_absent)
                      const badge = PASS_BADGE[prev.status] || PASS_BADGE.pending
                      const lockedPublished = st.is_published && !isAdmin

                      return (
                        <tr key={st.student_id} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#fff' : '#FAFBFD' }}>
                          <td style={{ padding: '8px 10px', fontFamily: 'monospace', fontWeight: 700, color: '#061B35' }}>{st.roll_number || '—'}</td>
                          <td style={{ padding: '8px 10px' }}>
                            <div style={{ fontWeight: 700, color: '#061B35' }}>{st.full_name}</div>
                            {st.section_name && <div style={{ fontSize: '11px', color: '#64748b' }}>Sec {st.section_name}</div>}
                          </td>
                          <td style={{ padding: '8px 10px' }}>
                            <input
                              type="number"
                              step="0.5"
                              min={0}
                              max={totalMarks}
                              disabled={d.is_absent || lockedPublished}
                              placeholder={d.is_absent ? 'AB' : '0'}
                              value={d.is_absent ? '' : d.obtained_marks}
                              onChange={(e) => setDraftMarks(m => ({ ...m, [st.student_id]: { ...d, obtained_marks: e.target.value } }))}
                              style={{
                                width: '100px',
                                padding: '5px 8px',
                                borderRadius: '6px',
                                border: !prev.valid ? '2px solid #DC2626' : '1px solid #cbd5e1',
                                background: !prev.valid ? '#FEF2F2' : '#fff',
                              }}
                            />
                          </td>
                          <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              disabled={lockedPublished}
                              checked={Boolean(d.is_absent)}
                              onChange={(e) => setDraftMarks(m => ({ ...m, [st.student_id]: { ...d, is_absent: e.target.checked } }))}
                            />
                          </td>
                          <td style={{ padding: '8px 10px', textAlign: 'center', fontWeight: 700 }}>
                            {prev.percentage !== null ? `${prev.percentage}%` : '—'}
                          </td>
                          <td style={{ padding: '8px 10px', textAlign: 'center', fontWeight: 800, color: '#061B35' }}>{prev.grade}</td>
                          <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                            <span style={{
                              background: badge.bg,
                              color: badge.color,
                              border: `1px solid ${badge.border}`,
                              borderRadius: '999px',
                              padding: '2px 8px',
                              fontSize: '10.5px',
                              fontWeight: 800,
                            }}>
                              {badge.label}
                            </span>
                          </td>
                          <td style={{ padding: '8px 10px' }}>
                            <input
                              disabled={lockedPublished}
                              placeholder="Auto / custom remark"
                              value={d.remarks}
                              onChange={(e) => setDraftMarks(m => ({ ...m, [st.student_id]: { ...d, remarks: e.target.value } }))}
                              style={{ width: '150px', padding: '5px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                            />
                          </td>
                          <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                            {st.mark_id ? (
                              <button
                                type="button"
                                className="btn-clear"
                                onClick={() => openCorrectionModal(st)}
                                style={{ minHeight: '28px', padding: '3px 9px', fontSize: '11px' }}
                              >
                                <History className="w-3.5 h-3.5 inline mr-1" /> Correct / Log
                              </button>
                            ) : (
                              <span style={{ fontSize: '11px', color: '#94a3b8' }}>Not saved</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
                <input
                  placeholder="Optional reason / note (recommended when updating existing marks)"
                  value={bulkReason}
                  onChange={(e) => setBulkReason(e.target.value)}
                  style={{ flex: 1, minWidth: '240px', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                />
                <button
                  type="submit"
                  className="btn-create"
                  disabled={savingMarks || !entryValidation.valid || !entryValidation.filledCount}
                  style={{ opacity: (savingMarks || !entryValidation.valid || !entryValidation.filledCount) ? 0.65 : 1 }}
                >
                  {savingMarks ? 'Saving...' : `Save Marks Sheet (${entryValidation.filledCount || 0})`}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* TAB 2 CONTENT: CLASS RESULT SHEET & MERIT LIST */}
      {activeTab === 'sheet' && !isStudent && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {loadingSheet ? (
            <div className="table-card" style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
              Calculating class merit sheet...
            </div>
          ) : !summaryData ? (
            <div className="table-card" style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              Select an Examination and Class above to generate the class-wise result sheet and merit list.
            </div>
          ) : (
            <>
              {/* Stats & Publish Controls */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '12px' }}>
                <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
                  <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Evaluated Students</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#061B35' }}>{summaryData.class_stats?.total_students || 0}</div>
                </div>
                <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
                  <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Passed / Failed</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#065F46' }}>
                    {summaryData.class_stats?.passed_count || 0} <span style={{ fontSize: '13px', color: '#991B1B' }}>/ {summaryData.class_stats?.failed_count || 0}</span>
                  </div>
                </div>
                <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
                  <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Pass Rate</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#0B2545' }}>{summaryData.class_stats?.pass_percentage || 0}%</div>
                </div>
                <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
                  <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Class Average / High</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#8A6300' }}>
                    {summaryData.class_stats?.average_percentage || 0}% <span style={{ fontSize: '13px', color: '#061B35' }}>/ {summaryData.class_stats?.highest_percentage || 0}%</span>
                  </div>
                </div>
              </div>

              {/* Merit Position Toppers Podium */}
              {summaryData.class_stats?.toppers?.length > 0 && (
                <div className="table-card" style={{ background: 'linear-gradient(120deg, #061B35, #13315C)', color: '#fff' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '10px' }}>
                    <h5 style={{ margin: 0, color: '#E8B52D', fontWeight: 800 }}>
                      <Award className="w-5 h-5 inline mr-1" /> Merit Position Holders
                    </h5>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {canEnterMarks && summaryData.students?.length > 0 && (
                        <>
                          <button
                            type="button"
                            className="btn-create"
                            disabled={publishing}
                            onClick={() => togglePublish(true)}
                            style={{ background: '#E8B52D', color: '#061B35', minHeight: '34px', padding: '5px 14px', fontSize: '12px' }}
                          >
                            <Send className="w-3.5 h-3.5 inline mr-1" /> Publish Class Results
                          </button>
                          {isAdmin && summaryData.class_stats?.published_students > 0 && (
                            <button
                              type="button"
                              className="btn-clear"
                              disabled={publishing}
                              onClick={() => togglePublish(false)}
                              style={{ minHeight: '34px', padding: '5px 12px', fontSize: '12px' }}
                            >
                              Unpublish
                            </button>
                          )}
                        </>
                      )}
                      <button
                        type="button"
                        className="btn-print"
                        onClick={() => printClassResultSheet({
                          exam: summaryData.exam,
                          cls: summaryData.class,
                          subjects_list: summaryData.subjects_list,
                          students: summaryData.students,
                          class_stats: summaryData.class_stats,
                        })}
                        style={{ minHeight: '34px', padding: '5px 14px', fontSize: '12px' }}
                      >
                        <Printer className="w-3.5 h-3.5 inline mr-1" /> Print Result Sheet (PDF)
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                    {summaryData.class_stats.toppers.map(t => (
                      <div key={t.student_id} style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(232,181,45,0.45)', borderRadius: '8px', padding: '10px 12px' }}>
                        <div style={{ fontSize: '11px', color: '#E8B52D', fontWeight: 800 }}>POSITION #{t.merit_position}</div>
                        <div style={{ fontWeight: 700, fontSize: '14px', marginTop: '2px' }}>{t.student_name}</div>
                        <div style={{ fontSize: '12px', color: '#E2E8F0' }}>
                          {t.roll_number} &bull; {t.obtained_marks}/{t.total_marks} ({t.percentage}% • {t.grade})
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Full Class Result Table */}
              <div className="table-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                  <h5 style={{ margin: 0, color: '#061B35', fontWeight: 800 }}>
                    Class Result Sheet — {summaryData.class?.name} ({summaryData.class?.semester})
                  </h5>
                  {!summaryData.class_stats?.toppers?.length && summaryData.students?.length > 0 && (
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {canEnterMarks && (
                        <button type="button" className="btn-create" onClick={() => togglePublish(true)} disabled={publishing}>
                          Publish Results
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-print"
                        onClick={() => printClassResultSheet({
                          exam: summaryData.exam,
                          cls: summaryData.class,
                          subjects_list: summaryData.subjects_list,
                          students: summaryData.students,
                          class_stats: summaryData.class_stats,
                        })}
                      >
                        <Printer className="w-4 h-4 inline mr-1" /> Print Result Sheet (PDF)
                      </button>
                    </div>
                  )}
                </div>

                {summaryData.students.length === 0 ? (
                  <div style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>
                    No marks entered yet for this exam &amp; class.
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '820px' }}>
                      <thead>
                        <tr style={{ background: '#061B35', color: '#fff', fontSize: '12px', textAlign: 'left' }}>
                          <th style={{ padding: '10px', textAlign: 'center' }}>Merit Pos.</th>
                          <th style={{ padding: '10px' }}>Roll No.</th>
                          <th style={{ padding: '10px' }}>Student Name</th>
                          {summaryData.subjects_list.map(s => (
                            <th key={s.subject_id} style={{ padding: '10px', textAlign: 'center' }}>
                              {s.subject_code || s.subject_name}
                              <div style={{ fontSize: '10px', opacity: 0.75 }}>/{s.total_marks}</div>
                            </th>
                          ))}
                          <th style={{ padding: '10px', textAlign: 'center' }}>Total</th>
                          <th style={{ padding: '10px', textAlign: 'center' }}>%</th>
                          <th style={{ padding: '10px', textAlign: 'center' }}>Grade</th>
                          <th style={{ padding: '10px', textAlign: 'center' }}>Result</th>
                          <th style={{ padding: '10px', textAlign: 'right' }}>Result Card</th>
                        </tr>
                      </thead>
                      <tbody>
                        {summaryData.students.map((st, idx) => (
                          <tr key={st.student_id} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#fff' : '#FAFBFD' }}>
                            <td style={{ padding: '10px', textAlign: 'center' }}>
                              {st.merit_position ? (
                                <span style={{
                                  display: 'inline-block',
                                  padding: '2px 9px',
                                  borderRadius: '999px',
                                  fontWeight: 800,
                                  fontSize: '12px',
                                  background: st.merit_position <= 3 ? '#FEF3C7' : '#EEF2F6',
                                  color: st.merit_position <= 3 ? '#92400E' : '#061B35',
                                }}>
                                  #{st.merit_position}
                                </span>
                              ) : '—'}
                            </td>
                            <td style={{ padding: '10px', fontFamily: 'monospace', fontWeight: 700, color: '#061B35' }}>{st.roll_number}</td>
                            <td style={{ padding: '10px' }}>
                              <div style={{ fontWeight: 700, color: '#061B35' }}>{st.student_name}</div>
                              <div style={{ fontSize: '11px', color: st.all_published ? '#065F46' : '#B45309' }}>
                                {st.all_published ? 'Published' : 'Draft / Unpublished'}
                              </div>
                            </td>
                            {summaryData.subjects_list.map(sub => {
                              const m = st.subjects.find(x => Number(x.subject_id) === Number(sub.subject_id))
                              return (
                                <td key={sub.subject_id} style={{ padding: '10px', textAlign: 'center', fontSize: '12px' }}>
                                  {!m ? '—' : (
                                    <span style={{ color: m.pass_status === 'pass' ? '#061B35' : '#DC2626', fontWeight: 700 }}>
                                      {m.is_absent ? 'AB' : m.obtained_marks} <span style={{ fontWeight: 500, fontSize: '10.5px' }}>({m.grade})</span>
                                    </span>
                                  )}
                                </td>
                              )
                            })}
                            <td style={{ padding: '10px', textAlign: 'center', fontWeight: 700 }}>{st.obtained_marks} / {st.total_marks}</td>
                            <td style={{ padding: '10px', textAlign: 'center', fontWeight: 800 }}>{st.percentage}%</td>
                            <td style={{ padding: '10px', textAlign: 'center', fontWeight: 800, color: '#061B35' }}>{st.grade}</td>
                            <td style={{ padding: '10px', textAlign: 'center' }}>
                              <span style={{
                                background: PASS_BADGE[st.overall_status].bg,
                                color: PASS_BADGE[st.overall_status].color,
                                border: `1px solid ${PASS_BADGE[st.overall_status].border}`,
                                borderRadius: '999px',
                                padding: '2px 9px',
                                fontSize: '11px',
                                fontWeight: 800,
                              }}>
                                {PASS_BADGE[st.overall_status].label}
                              </span>
                            </td>
                            <td style={{ padding: '10px', textAlign: 'right' }}>
                              <button
                                type="button"
                                className="btn-show"
                                onClick={() => viewStudentCardFromSheet(st.student_id)}
                                style={{ minHeight: '30px', padding: '4px 10px', fontSize: '11.5px' }}
                              >
                                <Printer className="w-3.5 h-3.5 inline mr-1" /> Card
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3 CONTENT: INDIVIDUAL STUDENT RESULT CARDS */}
      {activeTab === 'cards' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {loadingCard ? (
            <div className="table-card" style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
              Loading student result cards...
            </div>
          ) : !studentCardData ? (
            <div className="table-card" style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              {isStudent ? 'No published result cards available yet.' : 'Select a student above to view and print their official Result Card.'}
            </div>
          ) : studentCardData.cards.length === 0 ? (
            <div className="table-card" style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              <CheckCircle2 className="w-10 h-10 mx-auto mb-2 opacity-40" />
              <p style={{ fontWeight: 700, color: '#061B35' }}>
                {isStudent ? 'Your examination results have not been published yet.' : 'No marks recorded for this student yet.'}
              </p>
            </div>
          ) : (
            studentCardData.cards.map(card => {
              const r = card.result
              const ex = card.exam
              const st = PASS_BADGE[r.overall_status] || PASS_BADGE.fail
              return (
                <div key={ex.id} className="table-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', paddingBottom: '12px', marginBottom: '14px', borderBottom: '2px solid #E8B52D' }}>
                    <div>
                      <div style={{ fontSize: '11px', color: '#8A6300', fontWeight: 800, textTransform: 'uppercase' }}>
                        Govt. Graduate College of Commerce, Kamoke &bull; Official Result Card
                      </div>
                      <h5 style={{ margin: '2px 0 0', color: '#061B35', fontWeight: 800, fontSize: '16px' }}>
                        {ex.title} ({ex.academic_year})
                      </h5>
                      <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '2px' }}>
                        <strong>{studentCardData.student.full_name}</strong> ({studentCardData.student.roll_number}) &bull; {studentCardData.student.class_name} ({studentCardData.student.class_semester})
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn-print"
                      onClick={() => printStudentResultCard({ student: studentCardData.student, card })}
                      style={{ minHeight: '36px', padding: '6px 16px' }}
                    >
                      <Printer className="w-4 h-4 inline mr-1" /> Print / Save Result Card PDF
                    </button>
                  </div>

                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '680px' }}>
                      <thead>
                        <tr style={{ background: '#061B35', color: '#fff', fontSize: '12px', textAlign: 'left' }}>
                          <th style={{ padding: '9px 10px' }}>Subject</th>
                          <th style={{ padding: '9px 10px', textAlign: 'center' }}>Total</th>
                          <th style={{ padding: '9px 10px', textAlign: 'center' }}>Passing</th>
                          <th style={{ padding: '9px 10px', textAlign: 'center' }}>Obtained</th>
                          <th style={{ padding: '9px 10px', textAlign: 'center' }}>%</th>
                          <th style={{ padding: '9px 10px', textAlign: 'center' }}>Grade</th>
                          <th style={{ padding: '9px 10px', textAlign: 'center' }}>Status</th>
                          <th style={{ padding: '9px 10px' }}>Remarks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {r.subjects.map((sub, i) => {
                          const sb = PASS_BADGE[sub.pass_status] || PASS_BADGE.fail
                          return (
                            <tr key={sub.mark_id} style={{ borderBottom: '1px solid #e2e8f0', background: i % 2 === 0 ? '#fff' : '#FAFBFD' }}>
                              <td style={{ padding: '9px 10px', fontWeight: 700, color: '#061B35' }}>{sub.subject_name}</td>
                              <td style={{ padding: '9px 10px', textAlign: 'center' }}>{sub.total_marks}</td>
                              <td style={{ padding: '9px 10px', textAlign: 'center' }}>{sub.passing_marks}</td>
                              <td style={{ padding: '9px 10px', textAlign: 'center', fontWeight: 800 }}>{sub.is_absent ? 'AB' : sub.obtained_marks}</td>
                              <td style={{ padding: '9px 10px', textAlign: 'center' }}>{sub.percentage}%</td>
                              <td style={{ padding: '9px 10px', textAlign: 'center', fontWeight: 800, color: '#061B35' }}>{sub.grade}</td>
                              <td style={{ padding: '9px 10px', textAlign: 'center' }}>
                                <span style={{ background: sb.bg, color: sb.color, border: `1px solid ${sb.border}`, borderRadius: '999px', padding: '2px 8px', fontSize: '10.5px', fontWeight: 800 }}>
                                  {sb.label}
                                </span>
                              </td>
                              <td style={{ padding: '9px 10px', fontSize: '12px', color: '#475569' }}>{sub.remarks || '—'}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px', marginTop: '14px' }}>
                    <div style={{ background: '#F8FAFC', borderRadius: '8px', padding: '10px 12px', border: '1px solid #E2E8F0' }}>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>Grand Total</div>
                      <div style={{ fontSize: '17px', fontWeight: 800, color: '#061B35' }}>{r.obtained_marks} / {r.total_marks}</div>
                    </div>
                    <div style={{ background: '#F8FAFC', borderRadius: '8px', padding: '10px 12px', border: '1px solid #E2E8F0' }}>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>Percentage</div>
                      <div style={{ fontSize: '17px', fontWeight: 800, color: '#061B35' }}>{r.percentage}%</div>
                    </div>
                    <div style={{ background: '#F8FAFC', borderRadius: '8px', padding: '10px 12px', border: '1px solid #E2E8F0' }}>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>Grade &amp; Result</div>
                      <div style={{ fontSize: '17px', fontWeight: 800, color: st.color }}>{r.grade} ({st.label})</div>
                    </div>
                    <div style={{ background: '#FFFBEB', borderRadius: '8px', padding: '10px 12px', border: '1px solid #FDE68A' }}>
                      <div style={{ fontSize: '11px', color: '#92400E' }}>Class Merit Position</div>
                      <div style={{ fontSize: '17px', fontWeight: 800, color: '#92400E' }}>
                        {r.merit_position ? `#${r.merit_position} of ${card.class_size}` : '—'}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}

      {/* TAB 4 CONTENT: AUDIT LOGS */}
      {activeTab === 'audit' && !isStudent && (
        <div className="table-card">
          <h5 style={{ margin: '0 0 12px', color: '#061B35', fontWeight: 800 }}>Result Entry, Correction &amp; Publishing Audit Trail</h5>
          {loadingAudit ? (
            <div style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
              Loading audit trail...
            </div>
          ) : !auditRows?.length ? (
            <div style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>No audit records recorded yet.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '820px' }}>
                <thead>
                  <tr style={{ background: '#061B35', color: '#fff', fontSize: '12px', textAlign: 'left' }}>
                    <th style={{ padding: '9px 10px' }}>Timestamp</th>
                    <th style={{ padding: '9px 10px' }}>Action</th>
                    <th style={{ padding: '9px 10px' }}>Examination</th>
                    <th style={{ padding: '9px 10px' }}>Student &amp; Subject</th>
                    <th style={{ padding: '9px 10px' }}>Old → New Marks</th>
                    <th style={{ padding: '9px 10px' }}>Reason</th>
                    <th style={{ padding: '9px 10px' }}>Updated By</th>
                  </tr>
                </thead>
                <tbody>
                  {auditRows.map((a, idx) => (
                    <tr key={a.id} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#fff' : '#FAFBFD', fontSize: '12px' }}>
                      <td style={{ padding: '9px 10px', fontFamily: 'monospace', color: '#475569' }}>
                        {String(a.changed_at).replace('T', ' ').slice(0, 16)}
                      </td>
                      <td style={{ padding: '9px 10px' }}>
                        <span style={{
                          padding: '2px 8px',
                          borderRadius: '999px',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          fontSize: '10.5px',
                          background: a.action === 'correction' ? '#FEF3C7' : a.action === 'publish' ? '#ECFDF5' : '#EFF6FF',
                          color: a.action === 'correction' ? '#92400E' : a.action === 'publish' ? '#065F46' : '#1D4ED8',
                        }}>
                          {a.action}
                        </span>
                      </td>
                      <td style={{ padding: '9px 10px', fontWeight: 600 }}>{a.exam_title}</td>
                      <td style={{ padding: '9px 10px' }}>
                        <div style={{ fontWeight: 700, color: '#061B35' }}>{a.student_name} ({a.roll_number})</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>{a.subject_name}</div>
                      </td>
                      <td style={{ padding: '9px 10px', fontFamily: 'monospace' }}>
                        {a.old_obtained_marks !== null ? `${a.old_obtained_marks} (${a.old_grade})` : '—'} →{' '}
                        <strong>{a.new_obtained_marks !== null ? `${a.new_obtained_marks} (${a.new_grade})` : 'AB'}</strong>
                      </td>
                      <td style={{ padding: '9px 10px', color: '#475569' }}>{a.reason || '—'}</td>
                      <td style={{ padding: '9px 10px', fontWeight: 600 }}>{a.changed_by_name || 'System'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* RESULT CORRECTION & AUDIT MODAL */}
      {corrModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(6,27,53,0.6)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: '#fff', borderRadius: '12px', maxWidth: '720px', width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '22px', boxShadow: '0 20px 50px rgba(0,0,0,0.28)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', marginBottom: '14px', borderBottom: '2px solid #E8B52D' }}>
              <div>
                <h5 style={{ margin: 0, color: '#061B35', fontWeight: 800 }}>
                  Correct Marks — {corrModal.full_name} ({corrModal.roll_number})
                </h5>
                <div style={{ fontSize: '12px', color: '#64748b' }}>Every correction is permanently logged with reason &amp; timestamp</div>
              </div>
              <button type="button" onClick={() => setCorrModal(null)} style={{ border: 'none', background: 'transparent', fontSize: '18px', cursor: 'pointer' }}>
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={submitCorrection}>
              <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
                <div className="form-group">
                  <label>Total Marks *</label>
                  <input type="number" required min={1} max={1000} value={corrForm.total_marks} onChange={(e) => setCorrForm({ ...corrForm, total_marks: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Passing Marks *</label>
                  <input type="number" required min={0} max={1000} value={corrForm.passing_marks} onChange={(e) => setCorrForm({ ...corrForm, passing_marks: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Obtained Marks</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={corrForm.total_marks}
                    disabled={corrForm.is_absent}
                    required={!corrForm.is_absent}
                    value={corrForm.is_absent ? '' : corrForm.obtained_marks}
                    onChange={(e) => setCorrForm({ ...corrForm, obtained_marks: e.target.value })}
                  />
                </div>
                <div className="form-group" style={{ justifyContent: 'center' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginTop: '14px' }}>
                    <input type="checkbox" checked={corrForm.is_absent} onChange={(e) => setCorrForm({ ...corrForm, is_absent: e.target.checked })} />
                    <span>Mark Student Absent</span>
                  </label>
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Remarks</label>
                  <input value={corrForm.remarks} onChange={(e) => setCorrForm({ ...corrForm, remarks: e.target.value })} />
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Correction Reason (required for audit log) *</label>
                  <input
                    required
                    placeholder="e.g. Rechecking / totaling correction approved by HoD"
                    value={corrForm.reason}
                    onChange={(e) => setCorrForm({ ...corrForm, reason: e.target.value })}
                  />
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="btn-clear" onClick={() => setCorrModal(null)}>Cancel</button>
                    <button type="submit" className="btn-create" disabled={savingCorr}>
                      {savingCorr ? 'Saving...' : 'Save Correction'}
                    </button>
                  </div>
                </div>
              </div>
            </form>

            {corrHistory.length > 0 && (
              <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
                <h6 style={{ margin: '0 0 8px', color: '#061B35', fontWeight: 800 }}>Audit History for This Mark</h6>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '180px', overflowY: 'auto' }}>
                  {corrHistory.map(h => (
                    <div key={h.id} style={{ padding: '7px 10px', borderRadius: '6px', background: '#F8FAFC', fontSize: '12px', border: '1px solid #E2E8F0' }}>
                      <strong>{String(h.action).toUpperCase()}</strong>: {h.old_obtained_marks ?? '—'} → {h.new_obtained_marks ?? 'AB'} ({h.new_grade})
                      <span style={{ color: '#64748b' }}> • {h.reason || '—'} • by {h.changed_by_name || 'System'} ({String(h.changed_at).slice(0, 16)})</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
