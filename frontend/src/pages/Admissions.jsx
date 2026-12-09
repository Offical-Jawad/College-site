import { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Loader2 } from 'lucide-react'
import './Students.css'

const STATUSES = ['pending', 'under_review', 'approved', 'rejected']

function fmtDate(d) {
  if (!d) return '—'
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return String(d).slice(0, 10)
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function Admissions() {
  const { user } = useAuth()
  const toast = useToast()
  const isAdmin = user?.role === 'admin'

  const [tab, setTab] = useState('pipeline')
  const [rows, setRows] = useState(null)
  const [classes, setClasses] = useState([])
  const [summary, setSummary] = useState({ total: 0, pending: 0, under_review: 0, approved: 0, rejected: 0, enrolled: 0 })
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 })

  // Filters
  const [search, setSearch] = useState('')
  const [programFilter, setProgramFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [shiftFilter, setShiftFilter] = useState('')
  const [page, setPage] = useState(1)

  // Merit list state
  const [meritProg, setMeritProg] = useState('')
  const [meritShift, setMeritShift] = useState('')
  const [meritRows, setMeritRows] = useState([])
  const [meritLoading, setMeritLoading] = useState(false)

  // Modals
  const [detailId, setDetailId] = useState(null)
  const [enrollTarget, setEnrollTarget] = useState(null)
  const [editTarget, setEditTarget] = useState(null)
  const [createOpen, setCreateOpen] = useState(false)

  useEffect(() => {
    api.get('/classes').then((r) => setClasses(r.data || [])).catch(() => {})
  }, [])

  const uniquePrograms = useMemo(() => {
    const names = Array.from(new Set(classes.map((c) => c.name)))
    return names.length ? names : ['BSIT', 'ADP Commerce', 'I.Com', 'D.Com', 'DIT']
  }, [classes])

  const load = useCallback(async () => {
    try {
      const q = new URLSearchParams({ page: String(page), limit: '20' })
      if (search.trim()) q.set('search', search.trim())
      if (programFilter) q.set('program_applied', programFilter)
      if (statusFilter) q.set('status', statusFilter)
      if (shiftFilter) q.set('shift', shiftFilter)

      const { data } = await api.get(`/admissions?${q}`)
      setRows(data.data || [])
      setPagination(data.pagination || { total: 0, page: 1, limit: 20, totalPages: 1 })
      if (data.summary) setSummary(data.summary)
    } catch {
      setRows([])
      toast.error('Failed to load admission applications')
    }
  }, [page, search, programFilter, statusFilter, shiftFilter, toast])

  useEffect(() => {
    const t = setTimeout(() => {
      load()
    }, search ? 260 : 0)
    return () => clearTimeout(t)
  }, [load, search])

  const loadMerit = useCallback(async () => {
    setMeritLoading(true)
    try {
      const q = new URLSearchParams()
      if (meritProg) q.set('program_applied', meritProg)
      if (meritShift) q.set('shift', meritShift)
      const { data } = await api.get(`/admissions/merit-list?${q}`)
      setMeritRows(data || [])
    } catch {
      setMeritRows([])
    } finally {
      setMeritLoading(false)
    }
  }, [meritProg, meritShift])

  useEffect(() => {
    if (tab === 'merit') loadMerit()
  }, [tab, loadMerit])

  async function quickReview(adm, status) {
    try {
      await api.patch(`/admissions/${adm.id}/review`, { status })
      toast.success(`Application ${adm.application_number} marked as ${status.replace('_', ' ')}`)
      load()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Review update failed')
    }
  }

  async function publishMerit(publish) {
    if (!meritProg) {
      toast.error('Please select a specific Program to publish its merit list.')
      return
    }
    try {
      const { data } = await api.post('/admissions/merit-list/publish', {
        program_applied: meritProg,
        shift: meritShift || undefined,
        publish,
      })
      toast.success(`${publish ? 'Published' : 'Unpublished'} merit list (${data.count} applicants)`)
      loadMerit()
      load()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed to update merit list status')
    }
  }

  async function delAdmission(id) {
    if (!confirm('Permanently delete this admission application and all stored documents?')) return
    try {
      await api.delete(`/admissions/${id}`)
      toast.success('Admission application deleted')
      if (detailId === id) setDetailId(null)
      load()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Delete failed')
    }
  }

  return (
    <div className="sale-invoices-page">
      <div className="breadcrumb">
        <span>Home</span><span>/</span><span>Admissions</span><span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Admission Management</span>
      </div>

      <div className="page-heading">
        <div>
          <h4>College Admission Management</h4>
          <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.8)', fontWeight: 400 }}>
            Online applications, secure documents, review workflow, merit lists &amp; student conversion
          </span>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setTab('pipeline')}
            className={tab === 'pipeline' ? 'btn-create' : 'btn-clear'}
            style={{ minHeight: '36px', padding: '5px 14px', fontSize: '12.5px' }}
          >
            <i className="fa-solid fa-list-check mr-1"></i> Applications
          </button>
          <button
            type="button"
            onClick={() => setTab('merit')}
            className={tab === 'merit' ? 'btn-create' : 'btn-clear'}
            style={{ minHeight: '36px', padding: '5px 14px', fontSize: '12.5px' }}
          >
            <i className="fa-solid fa-award mr-1"></i> Merit List
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="students-kpi-grid">
        <div className="students-kpi-card">
          <div className="students-kpi-icon"><i className="fa-solid fa-file-signature"></i></div>
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Total Applications</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#061B35' }}>{summary.total}</div>
          </div>
        </div>
        <div className="students-kpi-card">
          <div className="students-kpi-icon"><i className="fa-solid fa-hourglass-half"></i></div>
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Pending / Review</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#b45309' }}>{summary.pending + summary.under_review}</div>
          </div>
        </div>
        <div className="students-kpi-card">
          <div className="students-kpi-icon"><i className="fa-solid fa-circle-check"></i></div>
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Approved</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#15803d' }}>{summary.approved}</div>
          </div>
        </div>
        <div className="students-kpi-card">
          <div className="students-kpi-icon"><i className="fa-solid fa-user-graduate"></i></div>
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Enrolled Students</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#061B35' }}>{summary.enrolled}</div>
          </div>
        </div>
      </div>

      {tab === 'pipeline' ? (
        <>
          <div className="filter-card">
            <h5>Filter Admission Applications</h5>
            <div className="students-filter-grid">
              <div className="form-group">
                <label>Search Applicant</label>
                <input
                  type="search"
                  placeholder="App No, name, CNIC, email, phone..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                />
              </div>
              <div className="form-group">
                <label>Program</label>
                <select value={programFilter} onChange={(e) => { setProgramFilter(e.target.value); setPage(1) }}>
                  <option value="">All Programs</option>
                  {uniquePrograms.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Status</label>
                <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}>
                  <option value="">All Statuses</option>
                  {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ').toUpperCase()}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Shift</label>
                <select value={shiftFilter} onChange={(e) => { setShiftFilter(e.target.value); setPage(1) }}>
                  <option value="">All Shifts</option>
                  <option value="Morning">Morning</option>
                  <option value="Evening">Evening</option>
                </select>
              </div>
            </div>

            <div className="students-filter-bar">
              <div className="filter-actions">
                <button type="button" className="btn-show" onClick={load}>
                  <i className="fa-solid fa-magnifying-glass mr-1"></i> Show
                </button>
                <button
                  type="button"
                  className="btn-clear"
                  onClick={() => { setSearch(''); setProgramFilter(''); setStatusFilter(''); setShiftFilter(''); setPage(1) }}
                >
                  Clear
                </button>
              </div>
              <button type="button" className="btn-create" onClick={() => setCreateOpen(true)}>
                <i className="fa-solid fa-plus mr-1"></i> New Application
              </button>
            </div>
          </div>

          <div className="table-card">
            {!rows ? (
              <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
                Loading applications...
              </div>
            ) : rows.length === 0 ? (
              <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
                <i className="fa-solid fa-file-circle-question text-3xl mb-2 opacity-40 block"></i>
                <p style={{ fontWeight: 600, color: '#333' }}>No admission applications found</p>
                <span style={{ fontSize: '12px' }}>New online or office applications will appear here.</span>
              </div>
            ) : (
              <>
                <table>
                  <thead>
                    <tr>
                      <th>App No.</th>
                      <th>Applicant</th>
                      <th>Program &amp; Shift</th>
                      <th>Marks / Merit %</th>
                      <th>Docs</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'center' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <div style={{ fontFamily: 'monospace', fontWeight: 700, color: '#061B35' }}>{r.application_number}</div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>{fmtDate(r.created_at)}</div>
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() => setDetailId(r.id)}
                            style={{ background: 'transparent', border: 'none', padding: 0, minHeight: 'auto', fontWeight: 700, color: '#061B35', cursor: 'pointer', textAlign: 'left' }}
                          >
                            {r.applicant_name}
                          </button>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>{r.email} • {r.phone || '—'}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{r.program_applied}</div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>{r.semester_applied} • {r.shift}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, color: '#061B35' }}>
                            {r.percentage != null ? `${r.percentage}%` : '—'}
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>
                            {r.obtained_marks != null ? `${r.obtained_marks}/${r.total_marks}` : r.previous_qualification || '—'}
                          </div>
                        </td>
                        <td style={{ fontFamily: 'monospace', fontWeight: 700 }}>
                          {r.document_count}
                        </td>
                        <td>
                          {r.enrolled_student_id ? (
                            <span className="student-status-pill active">
                              Enrolled ({r.enrolled_roll_number})
                            </span>
                          ) : (
                            <select
                              value={r.status}
                              onChange={(e) => quickReview(r, e.target.value)}
                              style={{ height: '30px', minWidth: '115px', fontSize: '11px', fontWeight: 700, padding: '2px 6px', textTransform: 'capitalize' }}
                            >
                              {STATUSES.map((st) => <option key={st} value={st}>{st.replace('_', ' ')}</option>)}
                            </select>
                          )}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <div className="action-buttons" style={{ justifyContent: 'center' }}>
                            <button type="button" onClick={() => setDetailId(r.id)} title="Review & Documents" style={{ color: '#0284c7' }}>
                              <i className="fa-solid fa-folder-open"></i>
                            </button>
                            <button type="button" onClick={() => setEditTarget(r)} title="Edit Application" style={{ color: '#061B35' }}>
                              <i className="fa-solid fa-pen-to-square"></i>
                            </button>
                            {!r.enrolled_student_id && r.status !== 'rejected' && (
                              <button type="button" onClick={() => setEnrollTarget(r)} title="Convert to Student Record" style={{ color: '#15803d' }}>
                                <i className="fa-solid fa-user-check"></i>
                              </button>
                            )}
                            {isAdmin && (
                              <button type="button" onClick={() => delAdmission(r.id)} title="Delete application" style={{ color: '#dc2626' }}>
                                <i className="fa-solid fa-trash"></i>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #e2e5e9', fontSize: '13px', color: '#475569' }}>
                  <div>Showing page <b>{pagination.page}</b> of <b>{pagination.totalPages}</b> ({pagination.total} total)</div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" className="btn-clear" disabled={pagination.page <= 1} onClick={() => setPage((p) => p - 1)} style={{ minHeight: '34px', padding: '4px 12px' }}>Prev</button>
                    <button type="button" className="btn-clear" disabled={pagination.page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)} style={{ minHeight: '34px', padding: '4px 12px' }}>Next</button>
                  </div>
                </div>
              </>
            )}
          </div>
        </>
      ) : (
        /* Merit List Management Tab */
        <div className="table-card">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'end', gap: '12px', marginBottom: '16px', paddingBottom: '14px', borderBottom: '1px solid #e2e5e9' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'end' }}>
              <div className="form-group" style={{ minWidth: '180px' }}>
                <label>Program</label>
                <select value={meritProg} onChange={(e) => setMeritProg(e.target.value)}>
                  <option value="">All Programs</option>
                  {uniquePrograms.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div className="form-group" style={{ minWidth: '140px' }}>
                <label>Shift</label>
                <select value={meritShift} onChange={(e) => setMeritShift(e.target.value)}>
                  <option value="">All Shifts</option>
                  <option value="Morning">Morning</option>
                  <option value="Evening">Evening</option>
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="btn-create" onClick={() => publishMerit(true)}>
                <i className="fa-solid fa-bullhorn mr-1"></i> Publish Merit List
              </button>
              <button type="button" className="btn-clear" onClick={() => publishMerit(false)}>
                Unpublish
              </button>
            </div>
          </div>

          {meritLoading ? (
            <div style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>Loading merit rankings...</div>
          ) : meritRows.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>No eligible applicants for merit list.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>App No.</th>
                  <th>Applicant</th>
                  <th>Program</th>
                  <th>Marks</th>
                  <th>Merit %</th>
                  <th>Status</th>
                  <th>Published</th>
                </tr>
              </thead>
              <tbody>
                {meritRows.map((m) => (
                  <tr key={m.id}>
                    <td style={{ fontWeight: 800, color: '#061B35' }}>#{m.computed_rank}</td>
                    <td style={{ fontFamily: 'monospace', fontWeight: 700 }}>{m.application_number}</td>
                    <td><b>{m.applicant_name}</b><div style={{ fontSize: '11px', color: '#64748b' }}>S/D of {m.father_name || '—'}</div></td>
                    <td>{m.program_applied} ({m.shift})</td>
                    <td style={{ fontFamily: 'monospace' }}>{m.obtained_marks != null ? `${m.obtained_marks}/${m.total_marks}` : '—'}</td>
                    <td style={{ fontWeight: 800, color: '#15803d' }}>{m.percentage != null ? `${m.percentage}%` : '—'}</td>
                    <td style={{ textTransform: 'capitalize', fontWeight: 600 }}>{m.status.replace('_', ' ')}</td>
                    <td>
                      <span className={`student-status-pill ${m.merit_list_published ? 'active' : 'inactive'}`}>
                        {m.merit_list_published ? 'Published' : 'Draft'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Detail & Secure Documents Modal */}
      {detailId && (
        <AdmissionDetailModal
          admissionId={detailId}
          onClose={() => setDetailId(null)}
          onUpdated={load}
          onOpenEnroll={(adm) => { setDetailId(null); setEnrollTarget(adm) }}
        />
      )}

      {/* Convert to Student Modal */}
      {enrollTarget && (
        <EnrollApplicantModal
          admission={enrollTarget}
          classes={classes}
          onClose={() => setEnrollTarget(null)}
          onSuccess={() => { setEnrollTarget(null); load() }}
        />
      )}

      {/* Edit or Create Application Modal */}
      {(createOpen || editTarget) && (
        <ManualAdmissionModal
          initial={editTarget}
          programs={uniquePrograms}
          classes={classes}
          onClose={() => { setCreateOpen(false); setEditTarget(null) }}
          onCreated={() => { setCreateOpen(false); setEditTarget(null); load() }}
        />
      )}
    </div>
  )
}

function AdmissionDetailModal({ admissionId, onClose, onUpdated, onOpenEnroll }) {
  const toast = useToast()
  const [adm, setAdm] = useState(null)
  const [remarks, setRemarks] = useState('')
  const [loading, setLoading] = useState(true)
  const [uploadingDoc, setUploadingDoc] = useState(false)
  const [docType, setDocType] = useState('other')

  const loadDetail = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get(`/admissions/${admissionId}`)
      setAdm(data)
      setRemarks(data.remarks || '')
    } catch {
      toast.error('Failed to load application details')
      onClose()
    } finally {
      setLoading(false)
    }
  }, [admissionId, toast, onClose])

  useEffect(() => {
    loadDetail()
  }, [loadDetail])

  async function submitReview(status) {
    try {
      await api.patch(`/admissions/${admissionId}/review`, { status, remarks })
      toast.success(`Application marked as ${status.replace('_', ' ')}`)
      await loadDetail()
      onUpdated()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed to update review')
    }
  }

  async function handleAddDoc(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingDoc(true)
    try {
      const fd = new FormData()
      fd.append('doc_type', docType)
      fd.append('document', file)
      await api.post(`/admissions/${admissionId}/documents`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      toast.success('Document uploaded securely')
      await loadDetail()
      onUpdated()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Document upload failed')
    } finally {
      setUploadingDoc(false)
    }
  }

  async function viewDocument(doc) {
    try {
      const res = await api.get(`/admissions/${admissionId}/documents/${doc.id}`, { responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([res.data], { type: doc.mime_type }))
      window.open(url, '_blank', 'noopener,noreferrer')
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch {
      toast.error('Failed to open secure document')
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" style={{ maxWidth: '840px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h4><i className="fa-solid fa-folder-open mr-2"></i>Admission Application Review</h4>
          <button type="button" onClick={onClose} title="Close"><i className="fa-solid fa-xmark"></i></button>
        </div>

        {loading || !adm ? (
          <div style={{ padding: '48px', textAlign: 'center', color: '#64748b' }}>Loading application...</div>
        ) : (
          <div style={{ padding: '20px', display: 'grid', gap: '16px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: '14px', borderRadius: '0.65rem', background: '#f8fafc', border: '1px solid rgba(6,27,53,0.12)' }}>
              <div>
                <div style={{ fontFamily: 'monospace', fontSize: '12px', color: '#64748b' }}>{adm.application_number}</div>
                <h4 style={{ margin: '2px 0', fontSize: '19px', fontWeight: 800, color: '#061B35' }}>{adm.applicant_name}</h4>
                <div style={{ fontSize: '12.5px', color: '#475569' }}>
                  <b>Program:</b> {adm.program_applied} ({adm.semester_applied}) • <b>Shift:</b> {adm.shift} • <b>Merit:</b> {adm.percentage != null ? `${adm.percentage}%` : '—'}
                </div>
              </div>
              <span className={`student-status-pill ${adm.status === 'approved' ? 'active' : adm.status === 'rejected' ? 'suspended' : 'transferred'}`}>
                {adm.status.replace('_', ' ')}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px', fontSize: '12.5px' }}>
              <div style={{ padding: '12px', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'grid', gap: '4px' }}>
                <b style={{ color: '#061B35', marginBottom: '4px' }}>Personal &amp; Guardian</b>
                <div><b>Father:</b> {adm.father_name || '—'}</div>
                <div><b>CNIC:</b> {adm.cnic || '—'}</div>
                <div><b>Email:</b> {adm.email}</div>
                <div><b>Phone:</b> {adm.phone || '—'}</div>
                <div><b>City / Address:</b> {adm.city || '—'} — {adm.address || '—'}</div>
                <div><b>Guardian Phone:</b> {adm.guardian_phone || '—'}</div>
              </div>
              <div style={{ padding: '12px', border: '1px solid #e2e8f0', borderRadius: '8px', display: 'grid', gap: '4px' }}>
                <b style={{ color: '#061B35', marginBottom: '4px' }}>Academic Qualification</b>
                <div><b>Qualification:</b> {adm.previous_qualification || '—'}</div>
                <div><b>Institution:</b> {adm.previous_institution || '—'}</div>
                <div><b>Board:</b> {adm.board_name || '—'} ({adm.passing_year || '—'})</div>
                <div><b>Marks:</b> {adm.obtained_marks != null ? `${adm.obtained_marks} / ${adm.total_marks} (${adm.percentage}%)` : '—'}</div>
                <div><b>Enrolled Student:</b> {adm.enrolled_roll_number || 'Not enrolled yet'}</div>
              </div>
            </div>

            {/* Secure Stored Documents */}
            <div style={{ padding: '12px', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                <b style={{ color: '#061B35', fontSize: '13px' }}>
                  <i className="fa-solid fa-shield-halved mr-1 text-[#E8B52D]"></i> Stored Documents ({adm.documents?.length || 0})
                </b>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <select value={docType} onChange={(e) => setDocType(e.target.value)} style={{ height: '30px', width: 'auto', fontSize: '11px', padding: '2px 8px' }}>
                    <option value="cnic">CNIC</option>
                    <option value="matric_certificate">Matric Cert</option>
                    <option value="inter_certificate">Inter Cert</option>
                    <option value="character_certificate">Character Cert</option>
                    <option value="domicile">Domicile</option>
                    <option value="other">Other</option>
                  </select>
                  <label className="btn-create" style={{ minHeight: '30px', padding: '4px 10px', fontSize: '11.5px', cursor: 'pointer', margin: 0 }}>
                    <i className="fa-solid fa-upload mr-1"></i>{uploadingDoc ? 'Uploading...' : 'Add Doc'}
                    <input type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={handleAddDoc} style={{ display: 'none' }} />
                  </label>
                </div>
              </div>
              {(!adm.documents || adm.documents.length === 0) ? (
                <div style={{ fontSize: '12px', color: '#64748b' }}>No documents uploaded with this application.</div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {adm.documents.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => viewDocument(d)}
                      className="btn-clear"
                      style={{ minHeight: '34px', padding: '4px 12px', fontSize: '12px' }}
                    >
                      <i className="fa-solid fa-file-arrow-down mr-1 text-[#061B35]"></i>
                      {d.doc_type.replace('_', ' ')}: {d.original_name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Committee Review Controls */}
            {!adm.enrolled_student_id && (
              <div style={{ padding: '12px', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#f8fafc', display: 'grid', gap: '10px' }}>
                <div className="form-group">
                  <label>Committee Review Remarks</label>
                  <input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Add verification or rejection notes..." />
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  <button type="button" className="btn-clear" onClick={() => submitReview('under_review')} style={{ minHeight: '36px' }}>
                    Mark Under Review
                  </button>
                  <button type="button" className="btn-show" onClick={() => submitReview('approved')} style={{ minHeight: '36px', background: '#15803d', borderColor: '#15803d' }}>
                    <i className="fa-solid fa-check mr-1"></i> Approve Application
                  </button>
                  <button type="button" className="btn-danger" onClick={() => submitReview('rejected')} style={{ minHeight: '36px' }}>
                    <i className="fa-solid fa-xmark mr-1"></i> Reject Application
                  </button>
                  {adm.status === 'approved' && (
                    <button type="button" className="btn-create" onClick={() => onOpenEnroll(adm)} style={{ minHeight: '36px', marginLeft: 'auto' }}>
                      <i className="fa-solid fa-user-graduate mr-1"></i> Convert to Student Record
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="modal-footer">
          <button type="button" className="btn-clear" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}

function EnrollApplicantModal({ admission, classes, onClose, onSuccess }) {
  const toast = useToast()
  const matchedClass = classes.find(
    (c) => c.name.toLowerCase() === (admission.program_applied || '').toLowerCase() &&
      c.semester.toLowerCase() === (admission.semester_applied || '').toLowerCase()
  ) || classes.find((c) => c.name.toLowerCase() === (admission.program_applied || '').toLowerCase())

  const [classId, setClassId] = useState(matchedClass?.id ? String(matchedClass.id) : '')
  const [sectionId, setSectionId] = useState('')
  const [rollNo, setRollNo] = useState('')
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [enrolledReceipt, setEnrolledReceipt] = useState(null)

  const selectedCls = classes.find((c) => String(c.id) === String(classId))
  const sections = selectedCls?.sections || []

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    try {
      const { data } = await api.post(`/admissions/${admission.id}/enroll`, {
        class_id: classId ? parseInt(classId, 10) : undefined,
        section_id: sectionId ? parseInt(sectionId, 10) : undefined,
        roll_number: rollNo.trim() || undefined,
        password: password || undefined,
        approve_and_enroll: true,
      })
      setEnrolledReceipt(data)
      toast.success(`Applicant enrolled as Student (${data.roll_number})`)
    } catch (err) {
      toast.error(err.response?.data?.error || 'Enrollment conversion failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" style={{ maxWidth: '560px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h4><i className="fa-solid fa-user-graduate mr-2"></i>Convert Applicant to Student</h4>
          <button type="button" onClick={onClose} title="Close"><i className="fa-solid fa-xmark"></i></button>
        </div>

        {enrolledReceipt ? (
          <div style={{ padding: '24px', textAlign: 'center', display: 'grid', gap: '12px' }}>
            <div style={{ fontSize: '18px', fontWeight: 800, color: '#15803d' }}>
              <i className="fa-solid fa-circle-check mr-2"></i>Student Record Created!
            </div>
            <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #cbd5e1', textAlign: 'left', fontSize: '13px', display: 'grid', gap: '6px' }}>
              <div><b>Roll Number:</b> <span style={{ fontFamily: 'monospace' }}>{enrolledReceipt.roll_number}</span></div>
              <div><b>Admission Number:</b> <span style={{ fontFamily: 'monospace' }}>{enrolledReceipt.admission_number}</span></div>
              {enrolledReceipt.temporary_password && (
                <div><b>Temporary Login Password:</b> <span style={{ fontFamily: 'monospace', color: '#061B35' }}>{enrolledReceipt.temporary_password}</span></div>
              )}
            </div>
            <button type="button" className="btn-create" onClick={onSuccess}>Done</button>
          </div>
        ) : (
          <form onSubmit={submit}>
            <div className="modal-body" style={{ gridTemplateColumns: '1fr' }}>
              <div style={{ padding: '10px 12px', background: '#f8fafc', borderRadius: '8px', fontSize: '13px' }}>
                Converting <b>{admission.applicant_name}</b> ({admission.application_number}) into an active student account.
              </div>
              <div className="form-group">
                <label>Assign Class &amp; Semester</label>
                <select value={classId} onChange={(e) => { setClassId(e.target.value); setSectionId('') }}>
                  <option value="">- Auto Match ({admission.program_applied}) -</option>
                  {classes.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.semester})</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Assign Section</label>
                <select value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
                  <option value="">- Optional Section -</option>
                  {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Roll Number (optional)</label>
                <input value={rollNo} onChange={(e) => setRollNo(e.target.value)} placeholder="Auto-generated if left blank" />
              </div>
              <div className="form-group">
                <label>Initial Portal Password (optional)</label>
                <input type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Auto-generates secure password if blank" />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-clear" onClick={onClose}>Cancel</button>
              <button type="submit" disabled={saving} className="btn-create">
                {saving ? 'Enrolling...' : 'Approve & Enroll Student'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

function ManualAdmissionModal({ initial = null, programs, classes, onClose, onCreated }) {
  const isEdit = !!initial?.id
  const toast = useToast()
  const [saving, setSaving] = useState(false)
  const [f, setF] = useState({
    applicant_name: initial?.applicant_name || '',
    father_name: initial?.father_name || '',
    cnic: initial?.cnic || '',
    email: initial?.email || '',
    phone: initial?.phone || '',
    program_applied: initial?.program_applied || programs[0] || 'BSIT',
    semester_applied: initial?.semester_applied || 'Semester 1',
    shift: initial?.shift || 'Morning',
    previous_qualification: initial?.previous_qualification || 'Matric / Intermediate',
    obtained_marks: initial?.obtained_marks ?? '',
    total_marks: initial?.total_marks ?? '1100',
  })

  const upd = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    try {
      if (isEdit) {
        await api.put(`/admissions/${initial.id}`, f)
        toast.success(`Application ${initial.application_number} updated`)
      } else {
        const { data } = await api.post('/admissions', f)
        toast.success(`Application ${data.application_number} created`)
      }
      onCreated()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save application')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h4><i className="fa-solid fa-file-signature mr-2"></i>{isEdit ? `Edit Application: ${initial.application_number}` : 'New Office Admission Application'}</h4>
          <button type="button" onClick={onClose} title="Close"><i className="fa-solid fa-xmark"></i></button>
        </div>
        <form onSubmit={submit}>
          <div className="modal-body">
            <div className="form-group">
              <label>Applicant Name *</label>
              <input required value={f.applicant_name} onChange={upd('applicant_name')} placeholder="Full name" />
            </div>
            <div className="form-group">
              <label>Father Name *</label>
              <input required value={f.father_name} onChange={upd('father_name')} placeholder="Father name" />
            </div>
            <div className="form-group">
              <label>Email *</label>
              <input type="email" required value={f.email} onChange={upd('email')} placeholder="email@example.com" />
            </div>
            <div className="form-group">
              <label>Phone *</label>
              <input required value={f.phone} onChange={upd('phone')} placeholder="0300-1234567" />
            </div>
            <div className="form-group">
              <label>CNIC / B-Form</label>
              <input value={f.cnic} onChange={upd('cnic')} placeholder="34102-1234567-1" />
            </div>
            <div className="form-group">
              <label>Program *</label>
              <select value={f.program_applied} onChange={upd('program_applied')}>
                {programs.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Semester / Part</label>
              <select value={f.semester_applied} onChange={upd('semester_applied')}>
                {Array.from(new Set(classes.filter((c) => c.name === f.program_applied).map((c) => c.semester))).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
                <option value="Semester 1">Semester 1</option>
              </select>
            </div>
            <div className="form-group">
              <label>Shift</label>
              <select value={f.shift} onChange={upd('shift')}>
                <option value="Morning">Morning</option>
                <option value="Evening">Evening</option>
              </select>
            </div>
            <div className="form-group">
              <label>Previous Qualification</label>
              <input value={f.previous_qualification} onChange={upd('previous_qualification')} />
            </div>
            <div className="form-group">
              <label>Obtained / Total Marks</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input type="number" min="0" value={f.obtained_marks} onChange={upd('obtained_marks')} placeholder="Obtained" />
                <input type="number" min="1" value={f.total_marks} onChange={upd('total_marks')} placeholder="Total" />
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn-clear" onClick={onClose}>Cancel</button>
            <button type="submit" disabled={saving} className="btn-create">{saving ? 'Saving...' : 'Save Application'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}
