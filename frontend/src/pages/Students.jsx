import { useCallback, useEffect, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Loader2 } from 'lucide-react'
import './Students.css'

const SEMESTERS = [
  '1st Year', '2nd Year',
  'Semester 1', 'Semester 2', 'Semester 3', 'Semester 4',
  'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8',
  'Part 1 (Annual)', 'Part 2 (Annual)',
]

const STATUSES = ['active', 'inactive', 'graduated', 'suspended', 'transferred']
const SHIFTS = ['Morning', 'Evening']

function fmtDate(d) {
  if (!d) return '—'
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return String(d).slice(0, 10)
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function Students() {
  const { user } = useAuth()
  const toast = useToast()
  const canEdit = ['admin', 'staff'].includes(user.role)
  const canDelete = user.role === 'admin'

  const [rows, setRows] = useState(null)
  const [classes, setClasses] = useState([])
  const [summary, setSummary] = useState({ total: 0, active: 0, inactive: 0 })
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 })

  // Filters & sorting
  const [search, setSearch] = useState('')
  const [classFilter, setClassFilter] = useState('')
  const [semFilter, setSemFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [shiftFilter, setShiftFilter] = useState('')
  const [sortBy, setSortBy] = useState('id')
  const [sortDir, setSortDir] = useState('desc')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)
  const [exporting, setExporting] = useState(false)

  // Modals
  const [modal, setModal] = useState(null)
  const [profileId, setProfileId] = useState(null)

  const buildParams = useCallback((includePaging = true) => {
    const q = new URLSearchParams()
    if (search.trim()) q.set('search', search.trim())
    if (classFilter) q.set('class_id', classFilter)
    if (semFilter) q.set('semester', semFilter)
    if (statusFilter) q.set('status', statusFilter)
    if (shiftFilter) q.set('shift', shiftFilter)
    if (sortBy) q.set('sort_by', sortBy)
    if (sortDir) q.set('sort_dir', sortDir)
    if (includePaging) {
      q.set('page', String(page))
      q.set('limit', String(limit))
    }
    return q
  }, [search, classFilter, semFilter, statusFilter, shiftFilter, sortBy, sortDir, page, limit])

  const load = useCallback(async () => {
    try {
      const q = buildParams(true)
      const { data } = await api.get(`/students?${q}`)
      if (Array.isArray(data)) {
        setRows(data)
        setPagination({ total: data.length, page: 1, limit: data.length || 20, totalPages: 1 })
      } else {
        setRows(data.data || [])
        setPagination(data.pagination || { total: 0, page: 1, limit: 20, totalPages: 1 })
        if (data.summary) setSummary(data.summary)
      }
    } catch {
      setRows([])
      toast.error('Failed to load students directory')
    }
  }, [buildParams, toast])

  useEffect(() => {
    api.get('/classes').then((r) => setClasses(r.data)).catch(() => {})
  }, [])

  useEffect(() => {
    const t = setTimeout(() => {
      load()
    }, search ? 280 : 0)
    return () => clearTimeout(t)
  }, [load, search])

  function toggleSort(key) {
    setPage(1)
    if (sortBy === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(key)
      setSortDir('asc')
    }
  }

  function renderSortIcon(key) {
    if (sortBy !== key) return <i className="fa-solid fa-sort opacity-45 ml-1"></i>
    return <i className={`fa-solid ${sortDir === 'asc' ? 'fa-sort-up' : 'fa-sort-down'} text-[#E8B52D] ml-1`}></i>
  }

  async function save(form, photoFile) {
    try {
      let studentId = modal.id
      if (modal.id) {
        await api.put(`/students/${modal.id}`, form)
      } else {
        const res = await api.post('/students', form)
        studentId = res.data?.id
      }
      if (photoFile && studentId) {
        const fd = new FormData()
        fd.append('photo', photoFile)
        await api.post(`/students/${studentId}/photo`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      }
      toast.success(modal.id ? 'Student record updated successfully' : 'Student enrolled successfully')
      setModal(null)
      load()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Save failed')
    }
  }

  async function changeStatus(student, newStatus) {
    try {
      await api.patch(`/students/${student.id}/status`, { student_status: newStatus })
      toast.success(`Updated ${student.full_name} status to ${newStatus}`)
      load()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed to update status')
    }
  }

  async function del(id) {
    if (!confirm('Are you sure you want to permanently delete this student record?')) return
    try {
      await api.delete(`/students/${id}`)
      toast.success('Student record deleted')
      if (profileId === id) setProfileId(null)
      load()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Delete failed')
    }
  }

  async function exportCsv() {
    setExporting(true)
    try {
      const q = buildParams(false)
      const res = await api.get(`/students/export?${q}`, { responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `ggcc-students-${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast.success('Student records exported to CSV')
    } catch {
      toast.error('Failed to export student records')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="sale-invoices-page">
      {/* Breadcrumb */}
      <div className="breadcrumb">
        <span>Home</span>
        <span>/</span>
        <span>Students</span>
        <span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Directory &amp; Profiles</span>
      </div>

      {/* Page Heading */}
      <div className="page-heading">
        <div>
          <h4>Student Management &amp; Directory</h4>
          <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.8)', fontWeight: 400 }}>
            Complete enrollment, guardian records, academic history, status &amp; exports
          </span>
        </div>
        <div style={{ fontSize: '13px', color: '#E8B52D' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="students-kpi-grid">
        <div className="students-kpi-card">
          <div className="students-kpi-icon"><i className="fa-solid fa-user-graduate"></i></div>
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Total Enrolled</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#061B35' }}>{summary.total}</div>
          </div>
        </div>
        <div className="students-kpi-card">
          <div className="students-kpi-icon"><i className="fa-solid fa-circle-check"></i></div>
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Active Students</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#15803d' }}>{summary.active}</div>
          </div>
        </div>
        <div className="students-kpi-card">
          <div className="students-kpi-icon"><i className="fa-solid fa-user-clock"></i></div>
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Inactive / Alumni</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#475569' }}>{summary.inactive}</div>
          </div>
        </div>
        <div className="students-kpi-card">
          <div className="students-kpi-icon"><i className="fa-solid fa-filter"></i></div>
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Matching Filter</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#061B35' }}>{pagination.total}</div>
          </div>
        </div>
      </div>

      {/* Filter Card */}
      <div className="filter-card">
        <h5>Search &amp; Filter Students</h5>
        <div className="students-filter-grid">
          <div className="form-group">
            <label>Search Student</label>
            <input
              type="search"
              placeholder="Name, roll no, admission no, email, guardian..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }}
              data-testid="students-search"
            />
          </div>

          <div className="form-group">
            <label>Program / Degree</label>
            <select
              value={classFilter}
              onChange={(e) => { setClassFilter(e.target.value); setPage(1) }}
              data-testid="students-class-filter"
            >
              <option value="">All Programs</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.semester || 'Sem 1'})
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Semester / Term</label>
            <select
              value={semFilter}
              onChange={(e) => { setSemFilter(e.target.value); setPage(1) }}
            >
              <option value="">All Semesters</option>
              {SEMESTERS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Status</label>
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
            >
              <option value="">All Statuses</option>
              {STATUSES.map((st) => (
                <option key={st} value={st}>{st.charAt(0).toUpperCase() + st.slice(1)}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Shift</label>
            <select
              value={shiftFilter}
              onChange={(e) => { setShiftFilter(e.target.value); setPage(1) }}
            >
              <option value="">All Shifts</option>
              {SHIFTS.map((sh) => (
                <option key={sh} value={sh}>{sh}</option>
              ))}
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
              onClick={() => {
                setSearch('')
                setClassFilter('')
                setSemFilter('')
                setStatusFilter('')
                setShiftFilter('')
                setPage(1)
              }}
            >
              Clear
            </button>
            <button
              type="button"
              className="btn-print"
              onClick={exportCsv}
              disabled={exporting}
            >
              <i className={`fa-solid ${exporting ? 'fa-spinner fa-spin' : 'fa-file-csv'} mr-1`}></i>
              {exporting ? 'Exporting...' : 'Export CSV'}
            </button>
            <button
              type="button"
              className="btn-print"
              onClick={() => window.print()}
            >
              <i className="fa-solid fa-print mr-1"></i> Print
            </button>
          </div>

          {canEdit && (
            <button
              type="button"
              className="btn-create"
              onClick={() => setModal({})}
              data-testid="students-add"
            >
              <i className="fa-solid fa-user-plus mr-1"></i> Enroll Student
            </button>
          )}
        </div>
      </div>

      {/* Table Card */}
      <div className="table-card">
        {!rows ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
            <span>Loading student records...</span>
          </div>
        ) : rows.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <i className="fa-solid fa-user-slash text-3xl mb-2 opacity-40 block"></i>
            <p style={{ fontWeight: 600, color: '#333' }}>No student records found</p>
            <span style={{ fontSize: '12px' }}>Try clearing your filters or enrolling a new student.</span>
          </div>
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('roll_number')}>
                    Roll / Adm No. {renderSortIcon('roll_number')}
                  </th>
                  <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('full_name')}>
                    Student Profile {renderSortIcon('full_name')}
                  </th>
                  <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('class_name')}>
                    Program &amp; Section {renderSortIcon('class_name')}
                  </th>
                  <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('semester')}>
                    Semester &amp; Shift {renderSortIcon('semester')}
                  </th>
                  <th>Guardian &amp; Contact</th>
                  <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('student_status')}>
                    Status {renderSortIcon('student_status')}
                  </th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} data-testid={`student-row-${r.id}`}>
                    <td>
                      <div style={{ fontWeight: 700, color: '#061B35', fontFamily: 'monospace' }}>
                        {r.roll_number || '—'}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b', fontFamily: 'monospace' }}>
                        {r.admission_number || '—'}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        {r.photo_url ? (
                          <img src={r.photo_url} alt={r.full_name} className="student-avatar-thumb" />
                        ) : (
                          <div className="student-avatar-thumb">
                            {(r.full_name || 'S').charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <button
                            type="button"
                            onClick={() => setProfileId(r.id)}
                            style={{
                              padding: 0,
                              minHeight: 'auto',
                              background: 'transparent',
                              border: 'none',
                              fontWeight: 700,
                              color: '#061B35',
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            {r.full_name}
                          </button>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>{r.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: '#1e293b' }}>{r.class_name || 'Unassigned'}</div>
                      <div style={{ fontSize: '11.5px', color: '#64748b' }}>{r.section_name || 'No Section'}</div>
                    </td>
                    <td>
                      <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: '999px', background: 'rgba(6, 27, 53, 0.08)', color: '#061B35', border: '1px solid rgba(232, 181, 45, 0.5)', fontSize: '11px', fontWeight: 600 }}>
                        {r.semester || r.class_semester || 'Semester 1'}
                      </span>
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px' }}>
                        {r.shift || 'Morning'} Shift
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: '12.5px', color: '#1e293b' }}>
                        {r.guardian_name || r.father_name || '—'}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b', fontFamily: 'monospace' }}>
                        {r.phone || r.guardian_phone || '—'}
                      </div>
                    </td>
                    <td>
                      {canEdit ? (
                        <select
                          aria-label={`Status for ${r.full_name}`}
                          value={r.student_status || (r.is_active ? 'active' : 'inactive')}
                          onChange={(e) => changeStatus(r, e.target.value)}
                          style={{
                            height: '32px',
                            minWidth: '110px',
                            fontSize: '12px',
                            fontWeight: 700,
                            padding: '2px 8px',
                            textTransform: 'capitalize',
                          }}
                        >
                          {STATUSES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      ) : (
                        <span className={`student-status-pill ${r.student_status || 'active'}`}>
                          {r.student_status || 'active'}
                        </span>
                      )}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <div className="action-buttons" style={{ justifyContent: 'center' }}>
                        <button
                          type="button"
                          onClick={() => setProfileId(r.id)}
                          title="View full student profile"
                          style={{ color: '#0284c7', cursor: 'pointer' }}
                        >
                          <i className="fa-solid fa-id-card"></i>
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setModal(r)}
                            title="Edit student"
                            style={{ color: '#061B35', cursor: 'pointer' }}
                          >
                            <i className="fa-solid fa-pen-to-square"></i>
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => del(r.id)}
                            data-testid={`student-del-${r.id}`}
                            title="Delete student"
                            style={{ color: '#dc2626', cursor: 'pointer' }}
                          >
                            <i className="fa-solid fa-trash"></i>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Pagination Footer */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #e2e5e9', fontSize: '13px', color: '#475569', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                Showing <b>{((pagination.page - 1) * pagination.limit) + 1}</b>–<b>{Math.min(pagination.page * pagination.limit, pagination.total)}</b> of <b>{pagination.total}</b> students
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', margin: 0 }}>
                  Rows:
                  <select
                    value={limit}
                    onChange={(e) => { setLimit(Number(e.target.value)); setPage(1) }}
                    style={{ width: 'auto', height: '34px', padding: '2px 8px', fontSize: '12px' }}
                  >
                    {[15, 20, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>

                <button
                  type="button"
                  className="btn-clear"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  style={{ minHeight: '34px', padding: '4px 12px' }}
                >
                  <i className="fa-solid fa-chevron-left"></i> Prev
                </button>
                <span style={{ fontWeight: 700, color: '#061B35' }}>
                  Page {pagination.page} / {pagination.totalPages}
                </span>
                <button
                  type="button"
                  className="btn-clear"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  style={{ minHeight: '34px', padding: '4px 12px' }}
                >
                  Next <i className="fa-solid fa-chevron-right"></i>
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Add/Edit Modal */}
      {modal && (
        <StudentModal
          classes={classes}
          initial={modal}
          onClose={() => setModal(null)}
          onSave={save}
        />
      )}

      {/* Full Profile View Modal */}
      {profileId && (
        <StudentProfileModal
          studentId={profileId}
          canEdit={canEdit}
          canDelete={canDelete}
          onClose={() => setProfileId(null)}
          onEdit={(stu) => { setProfileId(null); setModal(stu) }}
          onRefreshList={load}
        />
      )}
    </div>
  )
}

function StudentProfileModal({ studentId, canEdit, canDelete, onClose, onEdit, onRefreshList }) {
  const toast = useToast()
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [addingHist, setAddingHist] = useState(false)
  const [histForm, setHistForm] = useState({
    academic_year: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
    program_name: '',
    semester: 'Semester 1',
    section_name: '',
    gpa_or_percentage: '',
    status: 'enrolled',
    remarks: '',
  })

  const loadProfile = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get(`/students/${studentId}`)
      setProfile(data)
      setHistForm((prev) => ({
        ...prev,
        program_name: data.class_name || data.program || '',
        semester: data.semester || data.class_semester || 'Semester 1',
        section_name: data.section_name || '',
      }))
    } catch {
      toast.error('Failed to load student profile')
      onClose()
    } finally {
      setLoading(false)
    }
  }, [studentId, toast, onClose])

  useEffect(() => {
    loadProfile()
  }, [loadProfile])

  async function handlePhotoUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('photo', file)
      await api.post(`/students/${studentId}/photo`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      toast.success('Student photo updated')
      await loadProfile()
      onRefreshList()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Photo upload failed')
    } finally {
      setUploading(false)
    }
  }

  async function addHistory(e) {
    e.preventDefault()
    try {
      await api.post(`/students/${studentId}/academic-history`, histForm)
      toast.success('Academic history record added')
      setAddingHist(false)
      await loadProfile()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to add history')
    }
  }

  async function delHistory(hid) {
    if (!confirm('Delete this academic history entry?')) return
    try {
      await api.delete(`/students/${studentId}/academic-history/${hid}`)
      toast.success('History entry deleted')
      await loadProfile()
    } catch {
      toast.error('Failed to delete history entry')
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" style={{ maxWidth: '880px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h4>
            <i className="fa-solid fa-id-card mr-2"></i>
            Student Complete Profile
          </h4>
          <button type="button" onClick={onClose} title="Close">
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        {loading || !profile ? (
          <div style={{ padding: '48px', textAlign: 'center', color: '#64748b' }}>
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
            Loading student profile...
          </div>
        ) : (
          <div style={{ padding: '20px', display: 'grid', gap: '18px' }}>
            {/* Top Identity Banner */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center', padding: '16px', borderRadius: '0.75rem', background: '#f8fafc', border: '1px solid rgba(6,27,53,0.12)' }}>
              <div style={{ position: 'relative' }}>
                {profile.photo_url ? (
                  <img
                    src={profile.photo_url}
                    alt={profile.full_name}
                    style={{ width: '88px', height: '88px', borderRadius: '14px', objectFit: 'cover', border: '3px solid #E8B52D' }}
                  />
                ) : (
                  <div style={{ width: '88px', height: '88px', borderRadius: '14px', background: '#061B35', color: '#E8B52D', border: '3px solid #E8B52D', display: 'grid', placeItems: 'center', fontSize: '30px', fontWeight: 800 }}>
                    {(profile.full_name || 'S').charAt(0).toUpperCase()}
                  </div>
                )}
                {canEdit && (
                  <label style={{ display: 'block', marginTop: '6px', textAlign: 'center', fontSize: '11px', color: '#061B35', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}>
                    {uploading ? 'Uploading...' : 'Change Photo'}
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoUpload} style={{ display: 'none' }} />
                  </label>
                )}
              </div>

              <div style={{ flex: 1, minWidth: '220px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                  <h4 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#061B35' }}>{profile.full_name}</h4>
                  <span className={`student-status-pill ${profile.student_status || 'active'}`}>
                    {profile.student_status || 'active'}
                  </span>
                </div>
                <div style={{ fontSize: '13px', color: '#475569', marginTop: '4px' }}>
                  <b>Roll No:</b> <span style={{ fontFamily: 'monospace', color: '#061B35' }}>{profile.roll_number}</span>
                  {' • '}
                  <b>Admission No:</b> <span style={{ fontFamily: 'monospace', color: '#061B35' }}>{profile.admission_number || '—'}</span>
                </div>
                <div style={{ fontSize: '13px', color: '#475569', marginTop: '2px' }}>
                  <b>Program:</b> {profile.class_name || '—'} ({profile.semester || '—'}) • <b>Section:</b> {profile.section_name || '—'} • <b>Shift:</b> {profile.shift || 'Morning'}
                </div>
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                  {profile.email} {profile.phone ? `• ${profile.phone}` : ''}
                </div>
              </div>

              {/* Attendance Donut/Summary Box */}
              <div style={{ padding: '12px 16px', borderRadius: '0.65rem', background: '#061B35', color: '#fff', minWidth: '175px', textAlign: 'center', border: '1px solid #E8B52D' }}>
                <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#E8B52D', fontWeight: 700 }}>Attendance Rate</div>
                <div style={{ fontSize: '26px', fontWeight: 800 }}>{profile.attendance_summary?.percentage ?? 0}%</div>
                <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.8)' }}>
                  {profile.attendance_summary?.present || 0} Present / {profile.attendance_summary?.total || 0} Days
                </div>
              </div>
            </div>

            {/* Info Grid: Personal, Guardian, Prior Education */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
              <div style={{ padding: '14px', borderRadius: '0.65rem', border: '1px solid rgba(6,27,53,0.12)' }}>
                <h5 style={{ margin: '0 0 10px', fontSize: '13.5px', fontWeight: 700, color: '#061B35', borderBottom: '1px solid #e2e8f0', paddingBottom: '6px' }}>
                  <i className="fa-solid fa-user mr-1 text-[#E8B52D]"></i> Personal &amp; Contact
                </h5>
                <div style={{ fontSize: '12.5px', display: 'grid', gap: '5px', color: '#334155' }}>
                  <div><b>Father Name:</b> {profile.father_name || '—'}</div>
                  <div><b>CNIC / B-Form:</b> {profile.cnic || '—'}</div>
                  <div><b>DOB:</b> {fmtDate(profile.dob)}</div>
                  <div><b>Gender / Blood:</b> {profile.gender || '—'} / {profile.blood_group || '—'}</div>
                  <div><b>City:</b> {profile.city || '—'}</div>
                  <div><b>Address:</b> {profile.address || '—'}</div>
                </div>
              </div>

              <div style={{ padding: '14px', borderRadius: '0.65rem', border: '1px solid rgba(6,27,53,0.12)' }}>
                <h5 style={{ margin: '0 0 10px', fontSize: '13.5px', fontWeight: 700, color: '#061B35', borderBottom: '1px solid #e2e8f0', paddingBottom: '6px' }}>
                  <i className="fa-solid fa-people-roof mr-1 text-[#E8B52D]"></i> Guardian Details
                </h5>
                <div style={{ fontSize: '12.5px', display: 'grid', gap: '5px', color: '#334155' }}>
                  <div><b>Guardian Name:</b> {profile.guardian_name || '—'}</div>
                  <div><b>Relation:</b> {profile.guardian_relation || '—'}</div>
                  <div><b>Guardian Phone:</b> {profile.guardian_phone || '—'}</div>
                  <div><b>Guardian Email:</b> {profile.guardian_email || '—'}</div>
                  <div><b>Admission Date:</b> {fmtDate(profile.admission_date)}</div>
                  <div><b>Scholarship:</b> {profile.scholarship || 'None'}</div>
                </div>
              </div>

              <div style={{ padding: '14px', borderRadius: '0.65rem', border: '1px solid rgba(6,27,53,0.12)' }}>
                <h5 style={{ margin: '0 0 10px', fontSize: '13.5px', fontWeight: 700, color: '#061B35', borderBottom: '1px solid #e2e8f0', paddingBottom: '6px' }}>
                  <i className="fa-solid fa-graduation-cap mr-1 text-[#E8B52D]"></i> Prior Qualification
                </h5>
                <div style={{ fontSize: '12.5px', display: 'grid', gap: '5px', color: '#334155' }}>
                  <div><b>Qualification:</b> {profile.previous_qualification || '—'}</div>
                  <div><b>Previous School:</b> {profile.previous_school || '—'}</div>
                  <div><b>Marks / Grade:</b> {profile.previous_marks || '—'}</div>
                  <div><b>Absent / Late / Leave:</b> {profile.attendance_summary?.absent || 0} / {profile.attendance_summary?.late || 0} / {profile.attendance_summary?.leave || 0}</div>
                </div>
              </div>
            </div>

            {/* Academic History Section */}
            <div style={{ padding: '14px', borderRadius: '0.65rem', border: '1px solid rgba(6,27,53,0.12)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                <h5 style={{ margin: 0, fontSize: '14px', fontWeight: 700, color: '#061B35' }}>
                  <i className="fa-solid fa-clock-rotate-left mr-1 text-[#E8B52D]"></i> Academic History
                </h5>
                {canEdit && (
                  <button
                    type="button"
                    className={addingHist ? 'btn-clear' : 'btn-create'}
                    onClick={() => setAddingHist(!addingHist)}
                    style={{ minHeight: '32px', padding: '4px 12px', fontSize: '12px' }}
                  >
                    <i className={`fa-solid ${addingHist ? 'fa-xmark' : 'fa-plus'} mr-1`}></i>
                    {addingHist ? 'Cancel' : 'Add Academic Record'}
                  </button>
                )}
              </div>

              {addingHist && (
                <form onSubmit={addHistory} style={{ padding: '12px', background: '#f8fafc', borderRadius: '8px', marginBottom: '12px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', alignItems: 'end' }}>
                  <div className="form-group">
                    <label>Academic Year *</label>
                    <input required value={histForm.academic_year} onChange={(e) => setHistForm({ ...histForm, academic_year: e.target.value })} placeholder="2026-2027" />
                  </div>
                  <div className="form-group">
                    <label>Program *</label>
                    <input required value={histForm.program_name} onChange={(e) => setHistForm({ ...histForm, program_name: e.target.value })} placeholder="BSIT" />
                  </div>
                  <div className="form-group">
                    <label>Semester *</label>
                    <input required value={histForm.semester} onChange={(e) => setHistForm({ ...histForm, semester: e.target.value })} placeholder="Semester 1" />
                  </div>
                  <div className="form-group">
                    <label>GPA / %</label>
                    <input value={histForm.gpa_or_percentage} onChange={(e) => setHistForm({ ...histForm, gpa_or_percentage: e.target.value })} placeholder="3.65 / 84%" />
                  </div>
                  <div className="form-group">
                    <label>Status</label>
                    <select value={histForm.status} onChange={(e) => setHistForm({ ...histForm, status: e.target.value })}>
                      <option value="enrolled">Enrolled</option>
                      <option value="promoted">Promoted</option>
                      <option value="completed">Completed</option>
                      <option value="withdrawn">Withdrawn</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Remarks</label>
                    <input value={histForm.remarks} onChange={(e) => setHistForm({ ...histForm, remarks: e.target.value })} placeholder="Optional notes" />
                  </div>
                  <button type="submit" className="btn-create" style={{ minHeight: '42px' }}>Save Record</button>
                </form>
              )}

              {(!profile.academic_history || profile.academic_history.length === 0) ? (
                <div style={{ padding: '16px', textAlign: 'center', fontSize: '12.5px', color: '#64748b' }}>
                  No academic history entries recorded yet.
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ minWidth: '580px' }}>
                    <thead>
                      <tr>
                        <th>Year</th>
                        <th>Program &amp; Semester</th>
                        <th>GPA / %</th>
                        <th>Status</th>
                        <th>Remarks</th>
                        {canDelete && <th style={{ textAlign: 'center' }}>Del</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {profile.academic_history.map((h) => (
                        <tr key={h.id}>
                          <td style={{ fontWeight: 700 }}>{h.academic_year}</td>
                          <td>{h.program_name} ({h.semester}) {h.section_name ? `• ${h.section_name}` : ''}</td>
                          <td style={{ fontFamily: 'monospace' }}>{h.gpa_or_percentage || '—'}</td>
                          <td style={{ textTransform: 'capitalize', fontWeight: 600 }}>{h.status}</td>
                          <td>{h.remarks || '—'}</td>
                          {canDelete && (
                            <td style={{ textAlign: 'center' }}>
                              <button type="button" onClick={() => delHistory(h.id)} style={{ color: '#dc2626', background: 'transparent', border: 'none', minHeight: 'auto', padding: 0 }}>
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

        <div className="modal-footer">
          <button type="button" className="btn-print" onClick={() => window.print()}>
            <i className="fa-solid fa-print mr-1"></i> Print Profile
          </button>
          {canEdit && profile && (
            <button type="button" className="btn-create" onClick={() => onEdit(profile)}>
              <i className="fa-solid fa-pen-to-square mr-1"></i> Edit Student
            </button>
          )}
          <button type="button" className="btn-clear" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}

function StudentModal({ classes, initial, onClose, onSave }) {
  const isEdit = !!initial.id
  const [tab, setTab] = useState('personal')
  const [photoFile, setPhotoFile] = useState(null)
  const [errMsg, setErrMsg] = useState('')
  const [f, setF] = useState({
    email: initial.email || '',
    password: '',
    full_name: initial.full_name || '',
    father_name: initial.father_name || '',
    cnic: initial.cnic || '',
    phone: initial.phone || '',
    roll_number: initial.roll_number || '',
    admission_number: initial.admission_number || '',
    class_id: initial.class_id || '',
    section_id: initial.section_id || '',
    semester: initial.semester || initial.class_semester || 'Semester 1',
    shift: initial.shift || 'Morning',
    scholarship: initial.scholarship || '',
    admission_date: initial.admission_date ? String(initial.admission_date).slice(0, 10) : new Date().toISOString().slice(0, 10),
    student_status: initial.student_status || (initial.is_active === 0 ? 'inactive' : 'active'),
    dob: initial.dob ? String(initial.dob).slice(0, 10) : '',
    gender: initial.gender || 'male',
    blood_group: initial.blood_group || '',
    address: initial.address || '',
    city: initial.city || 'Kamoke',
    guardian_name: initial.guardian_name || '',
    guardian_relation: initial.guardian_relation || 'Father',
    guardian_phone: initial.guardian_phone || '',
    guardian_email: initial.guardian_email || '',
    previous_school: initial.previous_school || '',
    previous_qualification: initial.previous_qualification || '',
    previous_marks: initial.previous_marks || '',
  })

  const selectedClass = classes.find((c) => c.id === parseInt(f.class_id, 10))
  const sections = selectedClass?.sections || []

  function handleClassChange(e) {
    const cid = e.target.value
    const cls = classes.find((c) => c.id === parseInt(cid, 10))
    setF({
      ...f,
      class_id: cid,
      semester: cls?.semester || f.semester,
      section_id: '',
    })
  }

  const upd = (k) => (e) => setF({ ...f, [k]: e.target.value })

  function submit(e) {
    e.preventDefault()
    setErrMsg('')
    if (!f.full_name.trim() || f.full_name.trim().length < 2) {
      setTab('personal')
      setErrMsg('Full name is required (at least 2 characters).')
      return
    }
    if (!isEdit) {
      if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) {
        setTab('personal')
        setErrMsg('A valid college email is required.')
        return
      }
      if (!f.password || f.password.length < 6) {
        setTab('personal')
        setErrMsg('Login password must be at least 6 characters.')
        return
      }
    }
    if (f.guardian_email && !/^\S+@\S+\.\S+$/.test(f.guardian_email.trim())) {
      setTab('guardian')
      setErrMsg('Guardian email format is invalid.')
      return
    }

    const data = { ...f }
    if (isEdit) {
      delete data.email
      delete data.password
    }
    if (!data.class_id) data.class_id = null
    if (!data.section_id) data.section_id = null
    if (!data.dob) data.dob = null
    onSave(data, photoFile)
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" style={{ maxWidth: '780px' }} onClick={(e) => e.stopPropagation()} data-testid="student-modal">
        <div className="modal-header">
          <h4>
            <i className="fa-solid fa-user-graduate mr-2"></i>
            {isEdit ? 'Edit Student Record' : 'Enroll New Student'}
          </h4>
          <button type="button" onClick={onClose} title="Close">
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        <div className="modal-tabs">
          <button type="button" className={`modal-tab-btn ${tab === 'personal' ? 'active' : ''}`} onClick={() => setTab('personal')}>
            <i className="fa-solid fa-user mr-1"></i> Personal &amp; Account
          </button>
          <button type="button" className={`modal-tab-btn ${tab === 'academic' ? 'active' : ''}`} onClick={() => setTab('academic')}>
            <i className="fa-solid fa-graduation-cap mr-1"></i> Academic &amp; Class
          </button>
          <button type="button" className={`modal-tab-btn ${tab === 'guardian' ? 'active' : ''}`} onClick={() => setTab('guardian')}>
            <i className="fa-solid fa-people-roof mr-1"></i> Guardian &amp; Contact
          </button>
        </div>

        <form onSubmit={submit}>
          {errMsg && (
            <div style={{ margin: '14px 20px 0', padding: '10px 14px', borderRadius: '8px', background: '#fef2f2', border: '1px solid #fca5a5', color: '#b91c1c', fontSize: '13px', fontWeight: 600 }}>
              <i className="fa-solid fa-circle-exclamation mr-1"></i> {errMsg}
            </div>
          )}

          {tab === 'personal' && (
            <div className="modal-body">
              <div className="form-group">
                <label>Full Name *</label>
                <input required placeholder="e.g. Muhammad Ali" value={f.full_name} onChange={upd('full_name')} />
              </div>

              <div className="form-group">
                <label>Father Name</label>
                <input placeholder="e.g. Muhammad Ahmad" value={f.father_name} onChange={upd('father_name')} />
              </div>

              <div className="form-group">
                <label>College Email *</label>
                <input type="email" required disabled={isEdit} placeholder="e.g. ali@ggcck.edu.pk" value={f.email} onChange={upd('email')} />
              </div>

              {!isEdit ? (
                <div className="form-group">
                  <label>Login Password *</label>
                  <input type="password" required minLength={6} placeholder="Min 6 characters" value={f.password} onChange={upd('password')} />
                </div>
              ) : (
                <div className="form-group">
                  <label>Student Status</label>
                  <select value={f.student_status} onChange={upd('student_status')}>
                    {STATUSES.map((st) => <option key={st} value={st}>{st.charAt(0).toUpperCase() + st.slice(1)}</option>)}
                  </select>
                </div>
              )}

              <div className="form-group">
                <label>Roll Number</label>
                <input placeholder="Auto-generated if blank" value={f.roll_number} onChange={upd('roll_number')} />
              </div>

              <div className="form-group">
                <label>Admission Number</label>
                <input placeholder="Auto-generated if blank" value={f.admission_number} onChange={upd('admission_number')} />
              </div>

              <div className="form-group">
                <label>CNIC / B-Form</label>
                <input placeholder="e.g. 34102-1234567-1" value={f.cnic} onChange={upd('cnic')} />
              </div>

              <div className="form-group">
                <label>Date of Birth</label>
                <input type="date" value={f.dob} onChange={upd('dob')} />
              </div>

              <div className="form-group">
                <label>Gender</label>
                <select value={f.gender} onChange={upd('gender')}>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>

              <div className="form-group">
                <label>Blood Group</label>
                <input placeholder="e.g. B+" value={f.blood_group} onChange={upd('blood_group')} />
              </div>

              <div className="form-group full-width">
                <label>Profile Photo (JPG / PNG / WebP, max 5MB)</label>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhotoFile(e.target.files?.[0] || null)} style={{ paddingTop: '7px' }} />
              </div>
            </div>
          )}

          {tab === 'academic' && (
            <div className="modal-body">
              <div className="form-group">
                <label>Program / Class</label>
                <select value={f.class_id} onChange={handleClassChange}>
                  <option value="">- Select Program -</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.semester || 'Sem 1'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Semester / Term</label>
                <select value={f.semester} onChange={upd('semester')}>
                  {SEMESTERS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label>Section</label>
                <select value={f.section_id} onChange={upd('section_id')}>
                  <option value="">- Select Section -</option>
                  {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label>Shift</label>
                <select value={f.shift} onChange={upd('shift')}>
                  {SHIFTS.map((sh) => <option key={sh} value={sh}>{sh}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label>Admission Date</label>
                <input type="date" value={f.admission_date} onChange={upd('admission_date')} />
              </div>

              <div className="form-group">
                <label>Scholarship / Quota</label>
                <input placeholder="e.g. Merit / PEEF / None" value={f.scholarship} onChange={upd('scholarship')} />
              </div>

              <div className="form-group">
                <label>Previous Qualification</label>
                <input placeholder="e.g. Matric / Intermediate" value={f.previous_qualification} onChange={upd('previous_qualification')} />
              </div>

              <div className="form-group">
                <label>Previous Marks / Grade</label>
                <input placeholder="e.g. 920 / 1100" value={f.previous_marks} onChange={upd('previous_marks')} />
              </div>

              <div className="form-group full-width">
                <label>Previous School / College</label>
                <input placeholder="e.g. Govt. High School Kamoke" value={f.previous_school} onChange={upd('previous_school')} />
              </div>
            </div>
          )}

          {tab === 'guardian' && (
            <div className="modal-body">
              <div className="form-group">
                <label>Student Mobile Phone</label>
                <input placeholder="e.g. 0300-1234567" value={f.phone} onChange={upd('phone')} />
              </div>

              <div className="form-group">
                <label>City</label>
                <input placeholder="e.g. Kamoke" value={f.city} onChange={upd('city')} />
              </div>

              <div className="form-group full-width">
                <label>Residential Address</label>
                <input placeholder="e.g. Mohallah Islamabad, Kamoke" value={f.address} onChange={upd('address')} />
              </div>

              <div className="form-group">
                <label>Guardian Name</label>
                <input placeholder="e.g. Muhammad Ahmad" value={f.guardian_name} onChange={upd('guardian_name')} />
              </div>

              <div className="form-group">
                <label>Guardian Relation</label>
                <input placeholder="e.g. Father / Brother" value={f.guardian_relation} onChange={upd('guardian_relation')} />
              </div>

              <div className="form-group">
                <label>Guardian Phone</label>
                <input placeholder="e.g. 0300-7654321" value={f.guardian_phone} onChange={upd('guardian_phone')} />
              </div>

              <div className="form-group">
                <label>Guardian Email</label>
                <input type="email" placeholder="Optional guardian email" value={f.guardian_email} onChange={upd('guardian_email')} />
              </div>
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn-clear" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-create" data-testid="student-save">
              <i className="fa-solid fa-floppy-disk mr-1"></i> {isEdit ? 'Save Changes' : 'Enroll Student'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
