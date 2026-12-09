import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Loader2, BookOpen, Plus, Download, Upload, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react'

const ASSIGN_STATUS = {
  published: { bg: '#ECFDF5', color: '#065F46', border: '#A7F3D0', label: 'Published' },
  draft: { bg: '#F1F5F9', color: '#475569', border: '#CBD5E1', label: 'Draft' },
  closed: { bg: '#FEF2F2', color: '#991B1B', border: '#FECACA', label: 'Closed' },
}

const SUB_STATUS = {
  not_submitted: { bg: '#F8FAFC', color: '#64748B', border: '#CBD5E1', label: 'Not Submitted' },
  submitted: { bg: '#EFF6FF', color: '#1D4ED8', border: '#BFDBFE', label: 'Submitted' },
  late: { bg: '#FEF3C7', color: '#B45309', border: '#FDE68A', label: 'Late Submission' },
  reviewed: { bg: '#ECFDF5', color: '#065F46', border: '#A7F3D0', label: 'Graded' },
  resubmit_requested: { bg: '#FFF7ED', color: '#C2410C', border: '#FED7AA', label: 'Resubmit Requested' },
}

function fmtDateTime(dt) {
  if (!dt) return '—'
  const clean = String(dt).replace(' ', 'T').slice(0, 16)
  const d = new Date(clean)
  return Number.isNaN(d.getTime())
    ? String(dt)
    : d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function toDatetimeLocal(dt) {
  if (!dt) return ''
  return String(dt).replace(' ', 'T').slice(0, 16)
}

function fmtBytes(b) {
  const n = Number(b) || 0
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(2)} MB`
}

async function downloadWithAuth(url, fallbackName, toastRef) {
  try {
    const res = await api.get(url, { responseType: 'blob' })
    const disp = res.headers?.['content-disposition'] || ''
    const match = disp.match(/filename="?([^"]+)"?/i)
    const filename = match ? match[1] : fallbackName
    const blobUrl = URL.createObjectURL(res.data)
    const a = document.createElement('a')
    a.href = blobUrl
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(blobUrl), 2000)
  } catch (err) {
    toastRef.current.error(err.response?.data?.error || 'Download failed')
  }
}

const EMPTY_FORM = {
  title: '',
  description: '',
  class_id: '',
  section_id: '',
  subject_id: '',
  due_date: '',
  max_marks: '100',
  allow_late_submission: true,
  status: 'published',
  remove_attachment: false,
}

export default function Assignments() {
  const { user } = useAuth()
  const toast = useToast()
  const toastRef = useRef(toast)
  toastRef.current = toast

  const canManage = ['admin', 'teacher'].includes(user.role)
  const isStudent = user.role === 'student'

  const [meta, setMeta] = useState({ classes: [], statuses: [] })
  const [data, setData] = useState(null)
  const [search, setSearch] = useState('')
  const [filterClassId, setFilterClassId] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [mineOnly, setMineOnly] = useState(false)
  const [page, setPage] = useState(1)

  // Create / Edit Assignment Modal
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formSubjects, setFormSubjects] = useState([])
  const [attachmentFile, setAttachmentFile] = useState(null)
  const [savingForm, setSavingForm] = useState(false)

  // Student Submission Modal
  const [submitTarget, setSubmitTarget] = useState(null)
  const [subFile, setSubFile] = useState(null)
  const [subNotes, setSubNotes] = useState('')
  const [submittingWork, setSubmittingWork] = useState(false)

  // Teacher Review Roster Modal
  const [reviewDetail, setReviewDetail] = useState(null)
  const [loadingReview, setLoadingReview] = useState(false)
  const [activeReviewSub, setActiveReviewSub] = useState(null)
  const [reviewForm, setReviewForm] = useState({ marks_obtained: '', feedback: '' })
  const [savingReview, setSavingReview] = useState(false)

  useEffect(() => {
    api.get('/assignments/meta').then(r => setMeta(r.data)).catch(() => {})
  }, [])

  const load = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page), limit: '15' })
    if (search.trim()) params.set('search', search.trim())
    if (filterClassId) params.set('class_id', filterClassId)
    if (filterStatus) params.set('status', filterStatus)
    if (mineOnly) params.set('mine', '1')
    try {
      const res = await api.get(`/assignments?${params.toString()}`)
      setData(res.data)
    } catch {
      setData({ rows: [], pagination: { page: 1, limit: 15, total: 0, total_pages: 1 } })
      toastRef.current.error('Failed to load assignments')
    }
  }, [page, search, filterClassId, filterStatus, mineOnly])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!form.class_id) {
      setFormSubjects([])
      return
    }
    api.get(`/classes/${form.class_id}/subjects`)
      .then(r => setFormSubjects(r.data || []))
      .catch(() => setFormSubjects([]))
  }, [form.class_id])

  const formSections = useMemo(() => {
    return meta.classes.find(c => String(c.id) === String(form.class_id))?.sections || []
  }, [meta.classes, form.class_id])

  const kpis = useMemo(() => {
    const rows = data?.rows || []
    if (isStudent) {
      return {
        a: rows.length,
        b: rows.filter(r => r.my_submission).length,
        c: rows.filter(r => r.my_submission?.status === 'reviewed').length,
        d: rows.filter(r => r.my_submission?.status === 'resubmit_requested').length,
      }
    }
    return {
      a: data?.pagination?.total || rows.length,
      b: rows.filter(r => r.status === 'published').length,
      c: rows.reduce((s, r) => s + (r.submissions_count || 0), 0),
      d: rows.reduce((s, r) => s + (r.late_count || 0), 0),
    }
  }, [data, isStudent])

  function openCreate() {
    setEditing(null)
    setAttachmentFile(null)
    const d = new Date()
    d.setDate(d.getDate() + 7)
    d.setHours(23, 59, 0, 0)
    setForm({ ...EMPTY_FORM, due_date: d.toISOString().slice(0, 16) })
    setFormOpen(true)
  }

  function openEdit(a) {
    setEditing(a)
    setAttachmentFile(null)
    setForm({
      title: a.title || '',
      description: a.description || '',
      class_id: String(a.class_id || ''),
      section_id: a.section_id ? String(a.section_id) : '',
      subject_id: String(a.subject_id || ''),
      due_date: toDatetimeLocal(a.due_date),
      max_marks: String(a.max_marks ?? 100),
      allow_late_submission: Boolean(a.allow_late_submission),
      status: a.status || 'published',
      remove_attachment: false,
    })
    setFormOpen(true)
  }

  async function submitAssignment(e) {
    e.preventDefault()
    setSavingForm(true)
    try {
      const fd = new FormData()
      fd.append('title', form.title)
      fd.append('description', form.description)
      fd.append('class_id', form.class_id)
      if (form.section_id) fd.append('section_id', form.section_id)
      fd.append('subject_id', form.subject_id)
      fd.append('due_date', form.due_date)
      fd.append('max_marks', form.max_marks)
      fd.append('allow_late_submission', form.allow_late_submission ? '1' : '0')
      fd.append('status', form.status)
      if (form.remove_attachment) fd.append('remove_attachment', '1')
      if (attachmentFile) fd.append('attachment', attachmentFile)

      if (editing) {
        await api.put(`/assignments/${editing.id}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
        toastRef.current.success('Assignment updated')
      } else {
        await api.post('/assignments', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
        toastRef.current.success('Assignment created')
      }
      setFormOpen(false)
      load()
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Failed to save assignment')
    } finally {
      setSavingForm(false)
    }
  }

  async function deleteAssignment(a) {
    if (!confirm(`Delete assignment "${a.title}" and all student submissions?`)) return
    try {
      await api.delete(`/assignments/${a.id}`)
      toastRef.current.success('Assignment deleted')
      load()
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Delete failed')
    }
  }

  function openSubmitModal(a) {
    setSubmitTarget(a)
    setSubFile(null)
    setSubNotes('')
  }

  async function submitStudentWork(e) {
    e.preventDefault()
    if (!submitTarget || !subFile) return
    const name = subFile.name.toLowerCase()
    if (!name.endsWith('.pdf') && !name.endsWith('.docx')) {
      toastRef.current.error('Only .pdf or .docx files are allowed')
      return
    }
    if (subFile.size > 10 * 1024 * 1024) {
      toastRef.current.error('Maximum submission file size is 10 MB')
      return
    }
    setSubmittingWork(true)
    try {
      const fd = new FormData()
      fd.append('file', subFile)
      if (subNotes.trim()) fd.append('submission_notes', subNotes.trim())
      const { data: res } = await api.post(`/assignments/${submitTarget.id}/submit`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      toastRef.current.success(res.is_late ? 'Submitted (marked as late submission)' : 'Assignment submitted successfully')
      setSubmitTarget(null)
      load()
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Submission failed')
    } finally {
      setSubmittingWork(false)
    }
  }

  async function openReviewModal(a) {
    setLoadingReview(true)
    setActiveReviewSub(null)
    try {
      const { data: d } = await api.get(`/assignments/${a.id}`)
      setReviewDetail(d)
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Failed to load submissions')
      setReviewDetail(null)
    } finally {
      setLoadingReview(false)
    }
  }

  async function submitReview(action) {
    if (!activeReviewSub) return
    setSavingReview(true)
    try {
      await api.patch(`/assignments/submissions/${activeReviewSub.submission_id}/review`, {
        action,
        marks_obtained: action === 'grade' ? Number(reviewForm.marks_obtained) : undefined,
        feedback: reviewForm.feedback,
      })
      toastRef.current.success(action === 'resubmit_requested' ? 'Resubmission requested' : 'Marks & feedback saved')
      setActiveReviewSub(null)
      openReviewModal(reviewDetail.assignment)
      load()
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Review action failed')
    } finally {
      setSavingReview(false)
    }
  }

  const rows = data?.rows || []

  return (
    <div className="sale-invoices-page">
      <div className="breadcrumb">
        <span>Home</span>
        <span>/</span>
        <span>Academic</span>
        <span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Assignments</span>
      </div>

      <div className="page-heading">
        <h4>{isStudent ? 'My Assignments & Submissions' : 'Assignments & Submission Review'}</h4>
        <div style={{ fontSize: '13px', color: '#666' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', marginBottom: '16px' }}>
        <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>{isStudent ? 'Assigned Tasks' : 'Total Assignments'}</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#061B35' }}>{kpis.a}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>{isStudent ? 'Submitted' : 'Published'}</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#1D4ED8' }}>{kpis.b}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>{isStudent ? 'Graded' : 'Submissions In'}</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#065F46' }}>{kpis.c}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>{isStudent ? 'Resubmit Requested' : 'Late Submissions'}</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#B45309' }}>{kpis.d}</div>
        </div>
      </div>

      {/* Filter & Actions */}
      <div className="filter-card" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <h5>{isStudent ? 'Filter Class Assignments' : 'Manage Assignments'}</h5>
          {canManage && (
            <button type="button" className="btn-create" onClick={openCreate}>
              <Plus className="w-4 h-4 inline mr-1" /> Create Assignment
            </button>
          )}
        </div>

        <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', marginTop: '14px' }}>
          <div className="form-group">
            <label>Search</label>
            <input placeholder="Title, subject, or class..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
          </div>
          {!isStudent && (
            <div className="form-group">
              <label>Class</label>
              <select value={filterClassId} onChange={(e) => { setFilterClassId(e.target.value); setPage(1) }}>
                <option value="">All Classes</option>
                {meta.classes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.semester})</option>)}
              </select>
            </div>
          )}
          {!isStudent && (
            <div className="form-group">
              <label>Status</label>
              <select value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setPage(1) }}>
                <option value="">All Statuses</option>
                {Object.entries(ASSIGN_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
          )}
          {user.role === 'teacher' && (
            <div className="form-group" style={{ justifyContent: 'flex-end' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', paddingBottom: '8px' }}>
                <input type="checkbox" checked={mineOnly} onChange={(e) => { setMineOnly(e.target.checked); setPage(1) }} />
                <span>My Assignments Only</span>
              </label>
            </div>
          )}
        </div>
      </div>

      {/* Assignments List */}
      <div className="table-card">
        {!data ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
            Loading assignments...
          </div>
        ) : rows.length === 0 ? (
          <div style={{ padding: '44px', textAlign: 'center', color: '#64748b' }}>
            <BookOpen className="w-10 h-10 mx-auto mb-2 opacity-40" />
            <p style={{ fontWeight: 700, color: '#061B35' }}>No assignments found</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {rows.map(a => {
              const ast = ASSIGN_STATUS[a.status] || ASSIGN_STATUS.published
              const mySub = a.my_submission
              const mySt = mySub ? (SUB_STATUS[mySub.status] || SUB_STATUS.submitted) : SUB_STATUS.not_submitted
              const canStudentSubmit =
                isStudent &&
                a.status === 'published' &&
                (!a.is_past_due || a.allow_late_submission) &&
                (!mySub || mySub.status !== 'reviewed')

              return (
                <div
                  key={a.id}
                  style={{
                    border: '1px solid rgba(6,27,53,0.12)',
                    borderRadius: '10px',
                    padding: '14px 16px',
                    background: '#fff',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                    <div style={{ flex: 1, minWidth: '240px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <h5 style={{ margin: 0, color: '#061B35', fontWeight: 800, fontSize: '15px' }}>{a.title}</h5>
                        <span style={{ background: '#EEF2F6', color: '#061B35', padding: '2px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: 700 }}>
                          {a.class_name} ({a.class_semester}){a.section_name ? ` • Sec ${a.section_name}` : ''}
                        </span>
                        <span style={{ background: '#FEF3C7', color: '#92400E', padding: '2px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: 700 }}>
                          {a.subject_name}
                        </span>
                        {!isStudent && (
                          <span style={{ background: ast.bg, color: ast.color, border: `1px solid ${ast.border}`, padding: '2px 9px', borderRadius: '999px', fontSize: '10.5px', fontWeight: 800 }}>
                            {ast.label}
                          </span>
                        )}
                      </div>

                      {a.description && (
                        <p style={{ margin: '6px 0', fontSize: '13px', color: '#475569', lineHeight: 1.45 }}>{a.description}</p>
                      )}

                      <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', fontSize: '12px', color: '#475569', marginTop: '6px' }}>
                        <span>
                          <strong>Deadline:</strong>{' '}
                          <span style={{ color: a.is_past_due ? '#DC2626' : '#061B35', fontWeight: 700 }}>
                            {fmtDateTime(a.due_date)}{a.is_past_due ? ' (Past Due)' : ''}
                          </span>
                        </span>
                        <span><strong>Max Marks:</strong> {a.max_marks}</span>
                        <span><strong>Late Policy:</strong> {a.allow_late_submission ? 'Allowed (marked late)' : 'Strict deadline'}</span>
                        <span><strong>Teacher:</strong> {a.teacher_name || 'Faculty'}</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                      {a.has_attachment && (
                        <button
                          type="button"
                          className="btn-clear"
                          onClick={() => downloadWithAuth(`/assignments/${a.id}/attachment`, a.attachment_original_name || 'attachment', toastRef)}
                          style={{ minHeight: '32px', padding: '5px 12px', fontSize: '12px' }}
                        >
                          <Download className="w-3.5 h-3.5 inline mr-1" /> {a.attachment_original_name || 'Brief'}
                        </button>
                      )}

                      {canManage && (
                        <>
                          <button type="button" className="btn-show" onClick={() => openReviewModal(a)} style={{ minHeight: '32px', padding: '5px 12px', fontSize: '12px' }}>
                            Submissions ({a.submissions_count}/{a.total_students})
                          </button>
                          <button type="button" onClick={() => openEdit(a)} style={{ background: '#F1F5F9', border: 'none', borderRadius: '6px', padding: '6px 9px', color: '#061B35', cursor: 'pointer' }} title="Edit assignment">
                            <i className="fa-solid fa-pen-to-square"></i>
                          </button>
                          {(user.role === 'admin' || Number(a.teacher_id) === Number(user.id)) && (
                            <button type="button" onClick={() => deleteAssignment(a)} style={{ background: '#FEF2F2', border: 'none', borderRadius: '6px', padding: '6px 9px', color: '#dc2626', cursor: 'pointer' }} title="Delete assignment">
                              <i className="fa-solid fa-trash"></i>
                            </button>
                          )}
                        </>
                      )}

                      {isStudent && (
                        <>
                          {mySub && (
                            <button
                              type="button"
                              className="btn-clear"
                              onClick={() => downloadWithAuth(`/assignments/submissions/${mySub.id}/download`, mySub.file_original_name, toastRef)}
                              style={{ minHeight: '32px', padding: '5px 12px', fontSize: '12px' }}
                            >
                              <Download className="w-3.5 h-3.5 inline mr-1" /> My File
                            </button>
                          )}
                          {canStudentSubmit && (
                            <button type="button" className="btn-create" onClick={() => openSubmitModal(a)} style={{ minHeight: '32px', padding: '5px 14px', fontSize: '12px' }}>
                              <Upload className="w-3.5 h-3.5 inline mr-1" />
                              {mySub ? 'Resubmit (PDF/DOCX)' : 'Submit (PDF/DOCX)'}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Student Submission Status Strip */}
                  {isStudent && (
                    <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', fontSize: '12.5px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ background: mySt.bg, color: mySt.color, border: `1px solid ${mySt.border}`, borderRadius: '999px', padding: '2px 10px', fontSize: '11px', fontWeight: 800 }}>
                          {mySt.label}
                        </span>
                        {mySub && (
                          <span style={{ color: '#475569' }}>
                            Submitted: {fmtDateTime(mySub.submitted_at)} • Attempt #{mySub.attempt_count}
                            {mySub.is_late && <strong style={{ color: '#B45309' }}> (Late)</strong>}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                        {mySub?.marks_obtained !== null && mySub?.marks_obtained !== undefined && (
                          <span style={{ fontWeight: 800, color: '#065F46' }}>
                            <CheckCircle2 className="w-4 h-4 inline mr-1" /> Score: {mySub.marks_obtained} / {a.max_marks}
                          </span>
                        )}
                        {mySub?.feedback && (
                          <span style={{ color: '#334155', background: '#F8FAFC', padding: '3px 8px', borderRadius: '6px', border: '1px solid #E2E8F0' }}>
                            <strong>Feedback:</strong> {mySub.feedback}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {data?.pagination && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #e2e8f0', fontSize: '12.5px', color: '#475569' }}>
            <div>Page <strong>{data.pagination.page}</strong> of <strong>{data.pagination.total_pages}</strong> ({data.pagination.total} assignments)</div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" className="btn-clear" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</button>
              <button type="button" className="btn-clear" disabled={page >= data.pagination.total_pages} onClick={() => setPage(p => Math.min(data.pagination.total_pages, p + 1))}>Next</button>
            </div>
          </div>
        )}
      </div>

      {/* CREATE / EDIT ASSIGNMENT MODAL */}
      {formOpen && canManage && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(6,27,53,0.6)', zIndex: 1020, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: '#fff', borderRadius: '12px', maxWidth: '720px', width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '22px', boxShadow: '0 20px 50px rgba(0,0,0,0.28)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', marginBottom: '14px', borderBottom: '2px solid #E8B52D' }}>
              <h5 style={{ margin: 0, fontWeight: 800, color: '#061B35' }}>{editing ? 'Edit Assignment' : 'Create New Assignment'}</h5>
              <button type="button" onClick={() => setFormOpen(false)} style={{ border: 'none', background: 'transparent', fontSize: '18px', cursor: 'pointer' }}>
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={submitAssignment}>
              <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))' }}>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Assignment Title *</label>
                  <input required placeholder="e.g. Financial Accounting Case Study #1" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Class *</label>
                  <select required value={form.class_id} onChange={(e) => setForm({ ...form, class_id: e.target.value, section_id: '', subject_id: '' })}>
                    <option value="">- Select Class -</option>
                    {meta.classes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.semester})</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Section</label>
                  <select value={form.section_id} onChange={(e) => setForm({ ...form, section_id: e.target.value })} disabled={!form.class_id || formSections.length === 0}>
                    <option value="">All Sections</option>
                    {formSections.map(s => <option key={s.id} value={s.id}>Section {s.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Subject *</label>
                  <select required value={form.subject_id} onChange={(e) => setForm({ ...form, subject_id: e.target.value })}>
                    <option value="">- Select Subject -</option>
                    {formSubjects.map(s => <option key={s.id} value={s.id}>{s.name} {s.code ? `(${s.code})` : ''}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Submission Deadline *</label>
                  <input type="datetime-local" required value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Max Marks *</label>
                  <input type="number" required min={1} max={1000} value={form.max_marks} onChange={(e) => setForm({ ...form, max_marks: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    {Object.entries(ASSIGN_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Instructions / Description</label>
                  <textarea
                    rows={3}
                    placeholder="Detailed instructions, formatting rules, and deliverables..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontFamily: 'inherit', fontSize: '13px' }}
                  />
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Attachment (PDF, DOCX, PPTX, TXT, PNG, JPG — max 10 MB)</label>
                  <input type="file" accept=".pdf,.docx,.doc,.pptx,.txt,.png,.jpg,.jpeg" onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)} />
                  {editing?.has_attachment && !attachmentFile && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px', fontSize: '12px', color: '#DC2626', cursor: 'pointer' }}>
                      <input type="checkbox" checked={form.remove_attachment} onChange={(e) => setForm({ ...form, remove_attachment: e.target.checked })} />
                      <span>Remove existing attachment ({editing.attachment_original_name})</span>
                    </label>
                  )}
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.allow_late_submission} onChange={(e) => setForm({ ...form, allow_late_submission: e.target.checked })} />
                    <span>Allow late submissions after deadline (flagged as Late)</span>
                  </label>
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="btn-clear" onClick={() => setFormOpen(false)}>Cancel</button>
                    <button type="submit" className="btn-create" disabled={savingForm}>{savingForm ? 'Saving...' : editing ? 'Update Assignment' : 'Publish Assignment'}</button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* STUDENT SUBMIT WORK MODAL */}
      {submitTarget && isStudent && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(6,27,53,0.6)', zIndex: 1030, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: '#fff', borderRadius: '12px', maxWidth: '520px', width: '100%', padding: '22px', boxShadow: '0 20px 50px rgba(0,0,0,0.28)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', marginBottom: '14px', borderBottom: '2px solid #E8B52D' }}>
              <div>
                <h5 style={{ margin: 0, fontWeight: 800, color: '#061B35' }}>Submit Work — {submitTarget.title}</h5>
                <div style={{ fontSize: '12px', color: '#64748b' }}>Accepted formats: PDF (.pdf) or Word (.docx), max 10 MB</div>
              </div>
              <button type="button" onClick={() => setSubmitTarget(null)} style={{ border: 'none', background: 'transparent', fontSize: '18px', cursor: 'pointer' }}>
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            {submitTarget.is_past_due && (
              <div style={{ background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: '8px', padding: '8px 12px', marginBottom: '12px', fontSize: '12px', color: '#92400E', fontWeight: 700 }}>
                <AlertTriangle className="w-4 h-4 inline mr-1" /> Deadline ({fmtDateTime(submitTarget.due_date)}) has passed. This upload will be flagged as Late.
              </div>
            )}

            <form onSubmit={submitStudentWork}>
              <div className="filter-grid" style={{ gridTemplateColumns: '1fr' }}>
                <div className="form-group">
                  <label>Upload PDF or DOCX File *</label>
                  <input type="file" required accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => setSubFile(e.target.files?.[0] || null)} />
                </div>
                <div className="form-group">
                  <label>Submission Notes (optional)</label>
                  <textarea rows={3} placeholder="Notes for your teacher..." value={subNotes} onChange={(e) => setSubNotes(e.target.value)} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontFamily: 'inherit', fontSize: '13px' }} />
                </div>
                <div className="form-group">
                  <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="btn-clear" onClick={() => setSubmitTarget(null)}>Cancel</button>
                    <button type="submit" className="btn-create" disabled={submittingWork}>{submittingWork ? 'Uploading...' : 'Submit Assignment'}</button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TEACHER SUBMISSION REVIEW ROSTER MODAL */}
      {(loadingReview || reviewDetail) && canManage && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(6,27,53,0.6)', zIndex: 1040, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: '#fff', borderRadius: '12px', maxWidth: '980px', width: '100%', maxHeight: '92vh', overflowY: 'auto', padding: '22px', boxShadow: '0 20px 50px rgba(0,0,0,0.28)' }}>
            {loadingReview && !reviewDetail ? (
              <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
                Loading student submissions...
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', marginBottom: '14px', borderBottom: '2px solid #E8B52D' }}>
                  <div>
                    <h5 style={{ margin: 0, fontWeight: 800, color: '#061B35' }}>{reviewDetail.assignment.title} — Submissions</h5>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>
                      {reviewDetail.assignment.class_name} • {reviewDetail.assignment.subject_name} • Max Marks: {reviewDetail.assignment.max_marks}
                    </div>
                  </div>
                  <button type="button" onClick={() => { setReviewDetail(null); setActiveReviewSub(null) }} style={{ border: 'none', background: 'transparent', fontSize: '18px', cursor: 'pointer' }}>
                    <i className="fa-solid fa-xmark"></i>
                  </button>
                </div>

                {activeReviewSub && (
                  <div style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '10px', padding: '14px', marginBottom: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <strong style={{ color: '#061B35' }}>
                        Reviewing: {activeReviewSub.student_name} ({activeReviewSub.roll_number})
                      </strong>
                      <button type="button" className="btn-clear" onClick={() => setActiveReviewSub(null)} style={{ minHeight: '26px', padding: '2px 8px', fontSize: '11px' }}>
                        Close
                      </button>
                    </div>
                    <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
                      <div className="form-group">
                        <label>Marks (0 – {reviewDetail.assignment.max_marks})</label>
                        <input
                          type="number"
                          min={0}
                          max={reviewDetail.assignment.max_marks}
                          step="0.5"
                          value={reviewForm.marks_obtained}
                          onChange={(e) => setReviewForm({ ...reviewForm, marks_obtained: e.target.value })}
                        />
                      </div>
                      <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                        <label>Teacher Feedback (required if requesting resubmission)</label>
                        <input
                          placeholder="Feedback on submission..."
                          value={reviewForm.feedback}
                          onChange={(e) => setReviewForm({ ...reviewForm, feedback: e.target.value })}
                        />
                      </div>
                      <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                        <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn-clear"
                            disabled={savingReview}
                            onClick={() => submitReview('resubmit_requested')}
                            style={{ color: '#C2410C', borderColor: '#FDBA74' }}
                          >
                            <RotateCcw className="w-3.5 h-3.5 inline mr-1" /> Request Resubmission
                          </button>
                          <button
                            type="button"
                            className="btn-create"
                            disabled={savingReview}
                            onClick={() => submitReview('grade')}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" /> Save Grade
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '760px' }}>
                    <thead>
                      <tr style={{ background: '#061B35', color: '#fff', fontSize: '12px', textAlign: 'left' }}>
                        <th style={{ padding: '9px 10px' }}>Roll No.</th>
                        <th style={{ padding: '9px 10px' }}>Student</th>
                        <th style={{ padding: '9px 10px' }}>Submitted File</th>
                        <th style={{ padding: '9px 10px' }}>Submitted At</th>
                        <th style={{ padding: '9px 10px', textAlign: 'center' }}>Status</th>
                        <th style={{ padding: '9px 10px', textAlign: 'center' }}>Marks</th>
                        <th style={{ padding: '9px 10px', textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reviewDetail.roster.map((r, idx) => {
                        const st = SUB_STATUS[r.submission_status] || SUB_STATUS.not_submitted
                        return (
                          <tr key={r.student_id} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#fff' : '#FAFBFD', fontSize: '12px' }}>
                            <td style={{ padding: '9px 10px', fontFamily: 'monospace', fontWeight: 700, color: '#061B35' }}>{r.roll_number}</td>
                            <td style={{ padding: '9px 10px', fontWeight: 700 }}>{r.student_name}</td>
                            <td style={{ padding: '9px 10px' }}>
                              {r.submission_id ? (
                                <button
                                  type="button"
                                  onClick={() => downloadWithAuth(`/assignments/submissions/${r.submission_id}/download`, r.file_original_name, toastRef)}
                                  style={{ border: 'none', background: 'transparent', color: '#1D4ED8', textDecoration: 'underline', cursor: 'pointer', padding: 0, fontWeight: 600 }}
                                >
                                  <Download className="w-3.5 h-3.5 inline mr-1" /> {r.file_original_name} ({fmtBytes(r.file_size)})
                                </button>
                              ) : '—'}
                            </td>
                            <td style={{ padding: '9px 10px' }}>
                              {r.submitted_at ? (
                                <span>
                                  {fmtDateTime(r.submitted_at)}
                                  {r.is_late && <span style={{ color: '#B45309', fontWeight: 700 }}> (Late)</span>}
                                </span>
                              ) : '—'}
                            </td>
                            <td style={{ padding: '9px 10px', textAlign: 'center' }}>
                              <span style={{ background: st.bg, color: st.color, border: `1px solid ${st.border}`, padding: '2px 8px', borderRadius: '999px', fontSize: '10.5px', fontWeight: 800 }}>
                                {st.label}
                              </span>
                            </td>
                            <td style={{ padding: '9px 10px', textAlign: 'center', fontWeight: 800 }}>
                              {r.marks_obtained !== null ? `${r.marks_obtained} / ${reviewDetail.assignment.max_marks}` : '—'}
                            </td>
                            <td style={{ padding: '9px 10px', textAlign: 'right' }}>
                              {r.submission_id ? (
                                <button
                                  type="button"
                                  className="btn-show"
                                  onClick={() => {
                                    setActiveReviewSub(r)
                                    setReviewForm({
                                      marks_obtained: r.marks_obtained !== null ? String(r.marks_obtained) : '',
                                      feedback: r.feedback || '',
                                    })
                                  }}
                                  style={{ minHeight: '28px', padding: '4px 10px', fontSize: '11.5px' }}
                                >
                                  Review / Grade
                                </button>
                              ) : (
                                <span style={{ color: '#94a3b8' }}>Waiting</span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
