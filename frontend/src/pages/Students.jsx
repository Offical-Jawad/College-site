import { useEffect, useState, useMemo } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Loader2 } from 'lucide-react'
import './Students.css'

const SEMESTERS = [
  '1st Year', '2nd Year',
  'Semester 1', 'Semester 2', 'Semester 3', 'Semester 4',
  'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8',
  'Part 1 (Annual)', 'Part 2 (Annual)'
]

export default function Students() {
  const { user } = useAuth()
  const toast = useToast()
  const canEdit = ['admin', 'staff'].includes(user.role)
  const canDelete = user.role === 'admin'

  const [rows, setRows] = useState(null)
  const [classes, setClasses] = useState([])
  const [search, setSearch] = useState('')
  const [classFilter, setClassFilter] = useState('')
  const [semFilter, setSemFilter] = useState('')
  const [modal, setModal] = useState(null)

  // Client-side sorting and pagination
  const [sortKey, setSortKey] = useState('roll_number')
  const [sortDir, setSortDir] = useState(1) // 1: asc, -1: desc
  const [page, setPage] = useState(1)
  const perPage = 15

  async function load() {
    const q = new URLSearchParams()
    if (search) q.set('search', search)
    if (classFilter) q.set('class_id', classFilter)
    if (semFilter) q.set('semester', semFilter)
    try {
      const { data } = await api.get(`/students?${q}`)
      setRows(data)
    } catch {
      setRows([])
      toast.error('Failed to load students directory')
    }
  }

  useEffect(() => {
    load()
    api.get('/classes')
      .then(r => setClasses(r.data))
      .catch(() => {})
  }, [])

  useEffect(() => {
    const t = setTimeout(() => {
      load()
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [search, classFilter, semFilter])

  function toggleSort(key) {
    if (sortKey === key) {
      setSortDir(d => (d === 1 ? -1 : 1))
    } else {
      setSortKey(key)
      setSortDir(1)
    }
  }

  const sortedRows = useMemo(() => {
    if (!rows) return []
    return [...rows].sort((a, b) => {
      let valA = a[sortKey] ?? ''
      let valB = b[sortKey] ?? ''
      if (typeof valA === 'string') valA = valA.toLowerCase()
      if (typeof valB === 'string') valB = valB.toLowerCase()
      if (valA < valB) return -1 * sortDir
      if (valA > valB) return 1 * sortDir
      return 0
    })
  }, [rows, sortKey, sortDir])

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / perPage))
  const paginatedRows = useMemo(() => {
    const start = (page - 1) * perPage
    return sortedRows.slice(start, start + perPage)
  }, [sortedRows, page, perPage])

  async function save(form) {
    try {
      if (modal.id) {
        await api.put(`/students/${modal.id}`, form)
      } else {
        await api.post('/students', form)
      }
      toast.success('Student record saved successfully')
      setModal(null)
      load()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Save failed')
    }
  }

  async function del(id) {
    if (!confirm('Are you sure you want to delete this student record?')) return
    try {
      await api.delete(`/students/${id}`)
      toast.success('Student record deleted')
      load()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Delete failed')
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
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Directory</span>
      </div>

      {/* Page Heading */}
      <div className="page-heading">
        <h4>Student Directory</h4>
        <div style={{ fontSize: '13px', color: '#666' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* Filter Card */}
      <div className="filter-card">
        <h5>Filter Students</h5>
        <div className="filter-grid">
          <div className="form-group">
            <label>Search Student</label>
            <input
              type="search"
              placeholder="Search name, roll, email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              data-testid="students-search"
            />
          </div>

          <div className="form-group">
            <label>Program / Degree</label>
            <select
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value)
                setPage(1)
              }}
              data-testid="students-class-filter"
            >
              <option value="">All Programs</option>
              {classes.map(c => (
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
              onChange={(e) => {
                setSemFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All Semesters</option>
              {SEMESTERS.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <div className="filter-actions">
              <button type="button" className="btn-show" onClick={load}>
                <i className="fa-solid fa-magnifying-glass mr-1"></i> Show
              </button>
              {canEdit && (
                <button
                  type="button"
                  className="btn-create"
                  onClick={() => setModal({})}
                  data-testid="students-add"
                >
                  <i className="fa-solid fa-plus mr-1"></i> Add Student
                </button>
              )}
              <button
                type="button"
                className="btn-clear"
                onClick={() => {
                  setSearch('')
                  setClassFilter('')
                  setSemFilter('')
                  setPage(1)
                }}
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Invoice Table Card */}
      <div className="table-card">
        {!rows ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#1685c5]" />
            <span>Loading student records...</span>
          </div>
        ) : rows.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <i className="fa-solid fa-user-slash text-3xl mb-2 opacity-40 block"></i>
            <p style={{ fontWeight: 600, color: '#333' }}>No student records found</p>
            <span style={{ fontSize: '12px' }}>Try clearing your filters or adding a new student.</span>
          </div>
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <th>Roll No.</th>
                  <th>Student Name</th>
                  <th>Program</th>
                  <th>Semester</th>
                  <th>Section</th>
                  <th>Guardian</th>
                  <th>Contact</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedRows.map(r => (
                  <tr key={r.id} data-testid={`student-row-${r.id}`}>
                    <td style={{ fontWeight: 600, color: '#1685c5', fontFamily: 'monospace' }}>
                      {r.roll_number || '—'}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: '#202020' }}>{r.full_name}</div>
                      <div style={{ fontSize: '11px', color: '#888' }}>{r.email}</div>
                    </td>
                    <td style={{ fontWeight: 500 }}>{r.class_name || '—'}</td>
                    <td>
                      <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: '3px', background: '#eaf3f9', color: '#1685c5', fontSize: '11px', fontWeight: 600 }}>
                        {r.semester || r.class_semester || 'Semester 1'}
                      </span>
                    </td>
                    <td>{r.section_name || '—'}</td>
                    <td>{r.guardian_name || '—'}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>{r.phone || r.guardian_phone || '—'}</td>
                    <td style={{ textAlign: 'center' }}>
                      <div className="action-buttons" style={{ justifyContent: 'center' }}>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setModal(r)}
                            title="Edit student"
                            style={{ color: '#1685c5', cursor: 'pointer' }}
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

            {/* Pagination Controls */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #e2e5e9', fontSize: '13px', color: '#666', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                Showing <b>{sortedRows.length > 0 ? (page - 1) * perPage + 1 : 0}</b> to <b>{Math.min(page * perPage, sortedRows.length)}</b> of <b>{sortedRows.length}</b> records
              </div>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  style={{ minHeight: '34px', padding: '4px 14px', background: page <= 1 ? '#e1e1e1' : '#1685c5', color: page <= 1 ? '#888' : '#fff', borderRadius: '2px', border: 'none', cursor: page <= 1 ? 'not-allowed' : 'pointer' }}
                >
                  <i className="fa-solid fa-chevron-left"></i>
                </button>
                <span style={{ padding: '0 8px', fontWeight: 600 }}>Page {page} of {totalPages}</span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  style={{ minHeight: '34px', padding: '4px 14px', background: page >= totalPages ? '#e1e1e1' : '#1685c5', color: page >= totalPages ? '#888' : '#fff', borderRadius: '2px', border: 'none', cursor: page >= totalPages ? 'not-allowed' : 'pointer' }}
                >
                  <i className="fa-solid fa-chevron-right"></i>
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Modal Dialog */}
      {modal && (
        <StudentModal
          classes={classes}
          initial={modal}
          onClose={() => setModal(null)}
          onSave={save}
        />
      )}
    </div>
  )
}

function StudentModal({ classes, initial, onClose, onSave }) {
  const isEdit = !!initial.id
  const [f, setF] = useState({
    email: initial.email || '',
    password: '',
    full_name: initial.full_name || '',
    phone: initial.phone || '',
    roll_number: initial.roll_number || '',
    class_id: initial.class_id || '',
    section_id: initial.section_id || '',
    semester: initial.semester || initial.class_semester || 'Semester 1',
    dob: initial.dob ? initial.dob.slice(0, 10) : '',
    gender: initial.gender || 'male',
    address: initial.address || '',
    guardian_name: initial.guardian_name || '',
    guardian_phone: initial.guardian_phone || '',
    guardian_email: initial.guardian_email || '',
    blood_group: initial.blood_group || ''
  })

  const selectedClass = classes.find(c => c.id === parseInt(f.class_id))
  const sections = selectedClass?.sections || []

  function handleClassChange(e) {
    const cid = e.target.value
    const cls = classes.find(c => c.id === parseInt(cid))
    setF({
      ...f,
      class_id: cid,
      semester: cls?.semester || f.semester,
      section_id: ''
    })
  }

  const upd = (k) => (e) => setF({ ...f, [k]: e.target.value })

  function submit(e) {
    e.preventDefault()
    const data = { ...f }
    if (isEdit) {
      delete data.email
      delete data.password
      delete data.roll_number
    }
    if (!data.class_id) delete data.class_id
    if (!data.section_id) delete data.section_id
    onSave(data)
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" onClick={(e) => e.stopPropagation()} data-testid="student-modal">
        <div className="modal-header">
          <h4>
            <i className="fa-solid fa-user-graduate mr-2"></i>
            {isEdit ? 'Edit Student Details' : 'Add New Student'}
          </h4>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            style={{ background: 'transparent', border: 'none', fontSize: '18px', color: '#888', cursor: 'pointer', padding: 0, minHeight: 'auto' }}
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        <form onSubmit={submit}>
          <div className="modal-body">
            <div className="form-group">
              <label>Full Name *</label>
              <input
                required
                placeholder="e.g. Muhammad Ali"
                value={f.full_name}
                onChange={upd('full_name')}
              />
            </div>

            <div className="form-group">
              <label>College Email *</label>
              <input
                type="email"
                required
                disabled={isEdit}
                placeholder="e.g. ali@ggcck.edu.pk"
                value={f.email}
                onChange={upd('email')}
              />
            </div>

            {!isEdit && (
              <div className="form-group">
                <label>Login Password *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="••••••••"
                  value={f.password}
                  onChange={upd('password')}
                />
              </div>
            )}

            {!isEdit && (
              <div className="form-group">
                <label>Roll Number</label>
                <input
                  placeholder="e.g. COM-2025-001"
                  value={f.roll_number}
                  onChange={upd('roll_number')}
                />
              </div>
            )}

            <div className="form-group">
              <label>Program / Degree</label>
              <select value={f.class_id} onChange={handleClassChange}>
                <option value="">- Select Program -</option>
                {classes.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.semester || 'Sem 1'})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Semester / Term</label>
              <select value={f.semester} onChange={upd('semester')}>
                {SEMESTERS.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Section</label>
              <select value={f.section_id} onChange={upd('section_id')}>
                <option value="">- Select Section -</option>
                {sections.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Mobile Phone</label>
              <input
                placeholder="e.g. 0300-1234567"
                value={f.phone}
                onChange={upd('phone')}
              />
            </div>

            <div className="form-group">
              <label>Date of Birth</label>
              <input
                type="date"
                value={f.dob}
                onChange={upd('dob')}
              />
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
              <input
                placeholder="e.g. B+"
                value={f.blood_group}
                onChange={upd('blood_group')}
              />
            </div>

            <div className="form-group full-width">
              <label>Residential Address</label>
              <input
                placeholder="e.g. Mohallah Islamabad, Kamoke"
                value={f.address}
                onChange={upd('address')}
              />
            </div>

            <div className="form-group">
              <label>Guardian / Father Name</label>
              <input
                placeholder="e.g. Muhammad Ahmad"
                value={f.guardian_name}
                onChange={upd('guardian_name')}
              />
            </div>

            <div className="form-group">
              <label>Guardian Phone</label>
              <input
                placeholder="e.g. 0300-7654321"
                value={f.guardian_phone}
                onChange={upd('guardian_phone')}
              />
            </div>
          </div>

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
