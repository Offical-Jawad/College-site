import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Loader2, Users } from 'lucide-react'
import './Students.css'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const EMP_STATUSES = ['active', 'on_leave', 'resigned', 'retired', 'inactive']
const EMP_TYPES = ['regular', 'visiting', 'contract']

function fmtDate(d) {
  if (!d) return '—'
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return String(d).slice(0, 10)
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function UsersPage() {
  const { user: currentUser } = useAuth()
  const toast = useToast()

  const [rows, setRows] = useState(null)
  const [summary, setSummary] = useState({ teachers: 0, staff: 0, admins: 0, active: 0 })
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 })

  // Filters & sorting
  const [role, setRole] = useState('teacher')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [deptFilter, setDeptFilter] = useState('')
  const [sortBy, setSortBy] = useState('id')
  const [sortDir, setSortDir] = useState('desc')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)
  const [exporting, setExporting] = useState(false)

  // Selected teacher lecture management
  const [selectedTeacherId, setSelectedTeacherId] = useState('')
  const [teacherLectures, setTeacherLectures] = useState([])
  const [loadingLectures, setLoadingLectures] = useState(false)
  const [addingLecture, setAddingLecture] = useState(false)
  const [classes, setClasses] = useState([])
  const [subjects, setSubjects] = useState([])
  const [lectureForm, setLectureForm] = useState({
    class_id: '',
    day_of_week: 'Monday',
    period: 1,
    subject_id: '',
    start_time: '08:30',
    end_time: '09:15',
    room: '',
  })

  // Modals
  const [modal, setModal] = useState(null)
  const [profileId, setProfileId] = useState(null)

  const buildParams = useCallback((includePaging = true) => {
    const q = new URLSearchParams()
    if (role) q.set('role', role)
    if (search.trim()) q.set('search', search.trim())
    if (statusFilter) q.set('status', statusFilter)
    if (deptFilter.trim()) q.set('department', deptFilter.trim())
    if (sortBy) q.set('sort_by', sortBy)
    if (sortDir) q.set('sort_dir', sortDir)
    if (includePaging) {
      q.set('page', String(page))
      q.set('limit', String(limit))
    }
    return q
  }, [role, search, statusFilter, deptFilter, sortBy, sortDir, page, limit])

  const load = useCallback(async () => {
    try {
      const q = buildParams(true)
      const { data } = await api.get(`/users?${q}`)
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
      toast.error('Failed to load employee records')
    }
  }, [buildParams, toast])

  const loadTeacherLectures = useCallback(async (tid) => {
    if (!tid) {
      setTeacherLectures([])
      return
    }
    setLoadingLectures(true)
    try {
      const { data } = await api.get(`/timetable?teacher_id=${tid}`)
      setTeacherLectures(data)
    } catch {
      setTeacherLectures([])
      toast.error('Failed to load teacher lectures')
    } finally {
      setLoadingLectures(false)
    }
  }, [toast])

  useEffect(() => {
    setSelectedTeacherId('')
    setTeacherLectures([])
    setAddingLecture(false)
    setPage(1)
  }, [role])

  useEffect(() => {
    const t = setTimeout(() => {
      load()
    }, search || deptFilter ? 280 : 0)
    return () => clearTimeout(t)
  }, [load, search, deptFilter])

  useEffect(() => {
    if ((role === 'teacher' || role === 'all') && selectedTeacherId) {
      loadTeacherLectures(selectedTeacherId)
    } else {
      setTeacherLectures([])
    }
  }, [selectedTeacherId, role, loadTeacherLectures])

  useEffect(() => {
    if (addingLecture && classes.length === 0) {
      api.get('/classes').then((r) => setClasses(r.data)).catch(() => {})
    }
  }, [addingLecture, classes.length])

  useEffect(() => {
    if (lectureForm.class_id) {
      api.get(`/classes/${lectureForm.class_id}/subjects`).then((r) => setSubjects(r.data)).catch(() => {})
    } else {
      setSubjects([])
    }
  }, [lectureForm.class_id])

  const selectedTeacher = useMemo(() => {
    if (!rows || !selectedTeacherId) return null
    return rows.find((r) => String(r.id) === String(selectedTeacherId)) || null
  }, [rows, selectedTeacherId])

  const visibleRows = useMemo(() => {
    if (!rows) return []
    if ((role === 'teacher' || role === 'all') && selectedTeacherId) {
      return rows.filter((r) => String(r.id) === String(selectedTeacherId))
    }
    return rows
  }, [rows, role, selectedTeacherId])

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
      let uid = modal.id
      if (modal.id) {
        await api.put(`/users/${modal.id}`, form)
      } else {
        const res = await api.post('/users', form)
        uid = res.data?.id
      }
      if (photoFile && uid) {
        const fd = new FormData()
        fd.append('photo', photoFile)
        await api.post(`/users/${uid}/photo`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      }
      toast.success(modal.id ? 'Employee record updated' : 'Employee registered successfully')
      setModal(null)
      await load()
      if ((form.role === 'teacher' || role === 'teacher') && uid) {
        setSelectedTeacherId(String(uid))
      }
    } catch (e) {
      toast.error(e.response?.data?.error || 'Save failed')
    }
  }

  async function changeStatus(emp, newStatus) {
    try {
      await api.patch(`/users/${emp.id}/status`, { employment_status: newStatus })
      toast.success(`Updated ${emp.full_name} status to ${newStatus.replace('_', ' ')}`)
      load()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Status update failed')
    }
  }

  async function addLectureForTeacher(e) {
    e.preventDefault()
    if (!selectedTeacherId) return
    try {
      await api.post('/timetable', {
        ...lectureForm,
        teacher_id: parseInt(selectedTeacherId, 10),
      })
      toast.success('Lecture added for teacher')
      setAddingLecture(false)
      setLectureForm({
        class_id: '',
        day_of_week: 'Monday',
        period: 1,
        subject_id: '',
        start_time: '08:30',
        end_time: '09:15',
        room: '',
      })
      await Promise.all([loadTeacherLectures(selectedTeacherId), load()])
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to add lecture')
    }
  }

  async function deleteLecture(id) {
    if (!confirm('Are you sure you want to delete this lecture?')) return
    try {
      await api.delete(`/timetable/${id}`)
      toast.success('Lecture deleted')
      await Promise.all([loadTeacherLectures(selectedTeacherId), load()])
    } catch {
      toast.error('Failed to delete lecture')
    }
  }

  async function del(id) {
    if (!confirm('Are you sure you want to delete this employee account?')) return
    try {
      await api.delete(`/users/${id}`)
      toast.success('Employee deleted')
      if (profileId === id) setProfileId(null)
      if (String(selectedTeacherId) === String(id)) setSelectedTeacherId('')
      load()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Delete failed')
    }
  }

  async function exportCsv() {
    setExporting(true)
    try {
      const q = buildParams(false)
      const res = await api.get(`/users/export?${q}`, { responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `ggcc-faculty-staff-${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast.success('Faculty & Staff report exported to CSV')
    } catch {
      toast.error('Failed to export employee report')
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
        <span>Administration</span>
        <span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Teacher &amp; Staff Management</span>
      </div>

      {/* Page Heading */}
      <div className="page-heading">
        <div>
          <h4>Teacher &amp; Staff Directory</h4>
          <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.8)', fontWeight: 400 }}>
            Employee profiles, qualifications, assigned subjects &amp; classes, status &amp; HR reports
          </span>
        </div>
        <div style={{ fontSize: '13px', color: '#E8B52D' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="students-kpi-grid">
        <div className="students-kpi-card">
          <div className="students-kpi-icon"><i className="fa-solid fa-chalkboard-user"></i></div>
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Faculty Teachers</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#061B35' }}>{summary.teachers}</div>
          </div>
        </div>
        <div className="students-kpi-card">
          <div className="students-kpi-icon"><i className="fa-solid fa-user-tie"></i></div>
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Staff Members</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#061B35' }}>{summary.staff}</div>
          </div>
        </div>
        <div className="students-kpi-card">
          <div className="students-kpi-icon"><i className="fa-solid fa-user-shield"></i></div>
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Administrators</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#061B35' }}>{summary.admins}</div>
          </div>
        </div>
        <div className="students-kpi-card">
          <div className="students-kpi-icon"><i className="fa-solid fa-circle-check"></i></div>
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Active Accounts</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#15803d' }}>{summary.active}</div>
          </div>
        </div>
      </div>

      {/* Filter Card */}
      <div className="filter-card">
        <h5>Search &amp; Filter Faculty / Staff</h5>
        <div className="students-filter-grid">
          <div className="form-group">
            <label>Search Employee</label>
            <input
              type="search"
              placeholder="Name, Emp ID, email, subject, qualification..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            />
          </div>

          <div className="form-group">
            <label>Select Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              data-testid="user-role-select"
            >
              <option value="teacher">Teachers / Faculty</option>
              <option value="staff">Staff Members</option>
              <option value="admin">Administrators</option>
              <option value="all">All Employees</option>
            </select>
          </div>

          <div className="form-group">
            <label>Employment Status</label>
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
            >
              <option value="">All Statuses</option>
              {EMP_STATUSES.map((st) => (
                <option key={st} value={st}>{st.replace('_', ' ').toUpperCase()}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Department</label>
            <input
              type="search"
              placeholder="e.g. Commerce, IT..."
              value={deptFilter}
              onChange={(e) => { setDeptFilter(e.target.value); setPage(1) }}
            />
          </div>

          {(role === 'teacher' || role === 'all') && (
            <div className="form-group">
              <label>Teacher Timetable Filter</label>
              <select
                value={selectedTeacherId}
                onChange={(e) => setSelectedTeacherId(e.target.value)}
                data-testid="teacher-lectures-filter"
              >
                <option value="">All Teachers ({rows ? rows.length : 0})</option>
                {(rows || []).filter((r) => r.role === 'teacher').map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name} ({t.lecture_count || 0} Lec/wk)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="students-filter-bar">
          <div className="filter-actions">
            <button type="button" className="btn-show" onClick={() => { load(); if (selectedTeacherId) loadTeacherLectures(selectedTeacherId) }}>
              <i className="fa-solid fa-magnifying-glass mr-1"></i> Show
            </button>
            <button
              type="button"
              className="btn-clear"
              onClick={() => { setSearch(''); setStatusFilter(''); setDeptFilter(''); setSelectedTeacherId(''); setPage(1) }}
            >
              Clear
            </button>
            <button type="button" className="btn-print" onClick={exportCsv} disabled={exporting}>
              <i className={`fa-solid ${exporting ? 'fa-spinner fa-spin' : 'fa-file-csv'} mr-1`}></i>
              {exporting ? 'Exporting...' : 'Export CSV'}
            </button>
            <button type="button" className="btn-print" onClick={() => window.print()}>
              <i className="fa-solid fa-print mr-1"></i> Print
            </button>
          </div>

          <button
            type="button"
            className="btn-create"
            onClick={() => setModal({ role: role === 'all' ? 'teacher' : role })}
            data-testid="user-add"
          >
            <i className="fa-solid fa-user-plus mr-1"></i> Add {role === 'all' ? 'Employee' : role}
          </button>
        </div>
      </div>

      {/* Selected Teacher All Lectures Panel (Preserved) */}
      {(role === 'teacher' || role === 'all') && selectedTeacherId && (
        <div className="table-card" style={{ marginBottom: '20px', borderTop: '3px solid #E8B52D' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px', paddingBottom: '12px', borderBottom: '1px solid #e2e5e9' }}>
            <div>
              <h5 style={{ margin: 0, color: '#061B35', fontWeight: 700, fontSize: '16px' }}>
                <i className="fa-solid fa-chalkboard-user mr-2" style={{ color: '#E8B52D' }}></i>
                {selectedTeacher?.full_name || 'Teacher'} — Assigned Lectures ({teacherLectures.length} Lectures/wk)
              </h5>
              {selectedTeacher?.subjects_list?.length > 0 && (
                <div style={{ fontSize: '12px', color: '#475569', marginTop: '4px' }}>
                  <b>Subjects:</b> {selectedTeacher.subjects_list.join(', ')}
                  {selectedTeacher.classes_list?.length > 0 && (
                    <> &nbsp;|&nbsp; <b>Classes:</b> {selectedTeacher.classes_list.join(', ')}</>
                  )}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className={addingLecture ? 'btn-clear' : 'btn-create'}
                onClick={() => setAddingLecture(!addingLecture)}
                style={{ minHeight: '34px', padding: '5px 14px', fontSize: '12.5px' }}
              >
                <i className={`fa-solid ${addingLecture ? 'fa-xmark' : 'fa-plus'} mr-1`}></i>
                {addingLecture ? 'Cancel' : 'Add Lecture'}
              </button>
              <Link
                to={`/app/timetable?teacher_id=${selectedTeacherId}`}
                className="btn-show"
                style={{ minHeight: '34px', padding: '5px 14px', fontSize: '12.5px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
              >
                <i className="fa-solid fa-calendar-days mr-1"></i> Full Timetable
              </Link>
              <button
                type="button"
                className="btn-clear"
                onClick={() => setSelectedTeacherId('')}
                style={{ minHeight: '34px', padding: '5px 14px', fontSize: '12.5px' }}
              >
                Show All
              </button>
            </div>
          </div>

          {addingLecture && (
            <form onSubmit={addLectureForTeacher} style={{ marginBottom: '18px', padding: '14px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))' }}>
                <div className="form-group">
                  <label>Program &amp; Semester *</label>
                  <select required value={lectureForm.class_id} onChange={(e) => setLectureForm({ ...lectureForm, class_id: e.target.value, subject_id: '' })}>
                    <option value="">- Select Program -</option>
                    {classes.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.semester || 'Semester 1'})</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Day *</label>
                  <select value={lectureForm.day_of_week} onChange={(e) => setLectureForm({ ...lectureForm, day_of_week: e.target.value })}>
                    {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Period (1-10) *</label>
                  <input type="number" required min={1} max={10} value={lectureForm.period} onChange={(e) => setLectureForm({ ...lectureForm, period: parseInt(e.target.value, 10) || 1 })} />
                </div>
                <div className="form-group">
                  <label>Subject *</label>
                  <select required value={lectureForm.subject_id} onChange={(e) => setLectureForm({ ...lectureForm, subject_id: e.target.value })}>
                    <option value="">- Select Subject -</option>
                    {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Start Time</label>
                  <input type="time" value={lectureForm.start_time} onChange={(e) => setLectureForm({ ...lectureForm, start_time: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>End Time</label>
                  <input type="time" value={lectureForm.end_time} onChange={(e) => setLectureForm({ ...lectureForm, end_time: e.target.value })} />
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
                    <button type="submit" className="btn-create">
                      <i className="fa-solid fa-floppy-disk mr-1"></i> Save Lecture
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}

          {loadingLectures ? (
            <div style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1 text-[#061B35]" />
              Loading lectures...
            </div>
          ) : teacherLectures.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
              No lectures assigned to this teacher yet. Click <b>Add Lecture</b> above to assign one.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '14px' }}>
              {DAYS.filter((d) => teacherLectures.some((l) => l.day_of_week === d)).map((day) => {
                const dayList = teacherLectures.filter((l) => l.day_of_week === day)
                return (
                  <div key={day} style={{ border: '1px solid rgba(6, 27, 53, 0.14)', borderRadius: '8px', overflow: 'hidden', background: '#fff' }}>
                    <div style={{ padding: '8px 12px', background: '#061B35', color: '#fff', borderBottom: '2px solid #E8B52D', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 700, fontSize: '13px' }}>
                      <span>{day}</span>
                      <span style={{ fontSize: '11px', background: '#E8B52D', color: '#061B35', padding: '1px 8px', borderRadius: '999px' }}>
                        {dayList.length} Lectures
                      </span>
                    </div>
                    <div style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '7px' }}>
                      {dayList.map((l) => (
                        <div key={l.id} style={{ padding: '8px 10px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '12.5px', color: '#061B35' }}>
                              P{l.period} • {l.subject_name || '—'}
                            </div>
                            <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>
                              <span style={{ fontWeight: 600 }}>{l.class_name} ({l.class_semester})</span>
                              {l.start_time && ` • ${l.start_time.slice(0, 5)} - ${l.end_time?.slice(0, 5)}`}
                            </div>
                          </div>
                          <button type="button" onClick={() => deleteLecture(l.id)} title="Delete lecture" style={{ background: 'transparent', border: 'none', color: '#dc2626', cursor: 'pointer', padding: '4px', minHeight: 'auto' }}>
                            <i className="fa-solid fa-trash"></i>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Table Card */}
      <div className="table-card" style={{ padding: '14px' }}>
        {!rows ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
            <span>Loading employee records...</span>
          </div>
        ) : visibleRows.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <Users className="w-10 h-10 mx-auto mb-2 opacity-40 text-slate-400" />
            <p style={{ fontWeight: 600, color: '#333' }}>No employees found</p>
            <span style={{ fontSize: '12px' }}>Try selecting a different role or adjusting your filters.</span>
          </div>
        ) : (
          <>
            <table className="compact-users-table">
              <thead>
                <tr>
                  <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('employee_id')}>
                    Emp ID {renderSortIcon('employee_id')}
                  </th>
                  <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('full_name')}>
                    Employee Profile {renderSortIcon('full_name')}
                  </th>
                  <th>Contact</th>
                  <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('department')}>
                    Dept &amp; Qualification {renderSortIcon('department')}
                  </th>
                  <th>Assigned Subjects &amp; Classes</th>
                  <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('joining_date')}>
                    Joined {renderSortIcon('joining_date')}
                  </th>
                  <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('employment_status')}>
                    Status {renderSortIcon('employment_status')}
                  </th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontFamily: 'monospace', fontWeight: 700, color: '#061B35', whiteSpace: 'nowrap' }}>
                      {r.employee_id || `EMP${String(r.id).padStart(4, '0')}`}
                      <div style={{ fontSize: '10px', color: '#64748b', textTransform: 'uppercase' }}>{r.role}</div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {r.photo_url ? (
                          <img src={r.photo_url} alt={r.full_name} className="student-avatar-thumb" style={{ width: '34px', height: '34px' }} />
                        ) : (
                          <div className="student-avatar-thumb" style={{ width: '34px', height: '34px', fontSize: '12px' }}>
                            {(r.full_name || 'E').charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <button
                            type="button"
                            onClick={() => setProfileId(r.id)}
                            style={{ background: 'transparent', border: 'none', padding: 0, minHeight: 'auto', fontWeight: 700, color: '#061B35', cursor: 'pointer', textAlign: 'left', fontSize: '12.5px' }}
                          >
                            {r.full_name}
                          </button>
                          <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                            {r.designation || (r.role === 'teacher' ? 'Lecturer' : r.role === 'admin' ? 'Administrator' : 'Office Staff')}
                            {r.employment_type ? ` • ${r.employment_type}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td style={{ fontSize: '11px' }}>
                      <div style={{ color: '#061B35', fontWeight: 500 }}>{r.email}</div>
                      <div style={{ fontFamily: 'monospace', color: '#64748b' }}>{r.phone || '—'}</div>
                    </td>
                    <td style={{ fontSize: '11px', maxWidth: '190px' }}>
                      <div style={{ fontWeight: 600, color: '#1e293b' }}>{r.department || '—'}</div>
                      <div style={{ color: '#64748b' }}>{r.qualification || '—'}</div>
                    </td>
                    <td style={{ maxWidth: '220px', fontSize: '11px' }}>
                      {r.role === 'teacher' ? (
                        <>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '2px' }}>
                            <button
                              type="button"
                              onClick={() => setSelectedTeacherId(String(selectedTeacherId) === String(r.id) ? '' : String(r.id))}
                              style={{
                                display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '2px 7px', borderRadius: '999px',
                                background: String(selectedTeacherId) === String(r.id) ? '#E8B52D' : '#061B35',
                                color: String(selectedTeacherId) === String(r.id) ? '#061B35' : '#E8B52D',
                                border: 'none', fontSize: '10.5px', fontWeight: 700, cursor: 'pointer', minHeight: 'auto',
                              }}
                            >
                              <i className="fa-solid fa-calendar-days"></i> {r.lecture_count || 0} Lec/wk
                            </button>
                            <Link to={`/app/timetable?teacher_id=${r.id}`} style={{ fontSize: '10.5px', color: '#061B35', fontWeight: 600, textDecoration: 'underline' }}>
                              Timetable
                            </Link>
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#475569', lineHeight: 1.25 }} title={r.subjects_list?.join(', ') || r.specialization || ''}>
                            {r.subjects_list?.length ? r.subjects_list.slice(0, 3).join(', ') + (r.subjects_list.length > 3 ? ` +${r.subjects_list.length - 3}` : '') : (r.specialization || '—')}
                          </div>
                          {r.classes_list?.length > 0 && (
                            <div style={{ fontSize: '10px', color: '#64748b', marginTop: '2px' }}>
                              <b>Classes:</b> {r.classes_list.slice(0, 2).join(', ')}{r.classes_list.length > 2 ? ` +${r.classes_list.length - 2}` : ''}
                            </div>
                          )}
                        </>
                      ) : (
                        <span style={{ color: '#64748b' }}>{r.specialization || 'Administrative Duties'}</span>
                      )}
                    </td>
                    <td style={{ fontFamily: 'monospace', fontSize: '11px', whiteSpace: 'nowrap' }}>
                      {fmtDate(r.joining_date)}
                    </td>
                    <td>
                      <select
                        aria-label={`Status for ${r.full_name}`}
                        value={r.employment_status || (r.is_active ? 'active' : 'inactive')}
                        disabled={r.id === currentUser?.id}
                        onChange={(e) => changeStatus(r, e.target.value)}
                        style={{ height: '30px', minWidth: '98px', fontSize: '11px', fontWeight: 700, padding: '2px 6px', textTransform: 'capitalize' }}
                      >
                        {EMP_STATUSES.map((st) => (
                          <option key={st} value={st}>{st.replace('_', ' ')}</option>
                        ))}
                      </select>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <div className="action-buttons" style={{ justifyContent: 'center' }}>
                        <button type="button" onClick={() => setProfileId(r.id)} title="View full profile" style={{ color: '#0284c7', cursor: 'pointer' }}>
                          <i className="fa-solid fa-id-card"></i>
                        </button>
                        <button type="button" onClick={() => setModal(r)} title="Edit employee" style={{ color: '#061B35', cursor: 'pointer' }}>
                          <i className="fa-solid fa-pen-to-square"></i>
                        </button>
                        {r.id !== currentUser?.id && (
                          <button type="button" onClick={() => del(r.id)} title="Delete employee" style={{ color: '#dc2626', cursor: 'pointer' }}>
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
                Showing <b>{((pagination.page - 1) * pagination.limit) + 1}</b>–<b>{Math.min(pagination.page * pagination.limit, pagination.total)}</b> of <b>{pagination.total}</b> employees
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
                <button type="button" className="btn-clear" disabled={pagination.page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} style={{ minHeight: '34px', padding: '4px 12px' }}>
                  Prev
                </button>
                <span style={{ fontWeight: 700, color: '#061B35' }}>Page {pagination.page} / {pagination.totalPages}</span>
                <button type="button" className="btn-clear" disabled={pagination.page >= pagination.totalPages} onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))} style={{ minHeight: '34px', padding: '4px 12px' }}>
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Add/Edit Modal */}
      {modal && (
        <UserModal
          defaultRole={modal.role || (role === 'all' ? 'teacher' : role)}
          initial={modal}
          onClose={() => setModal(null)}
          onSave={save}
        />
      )}

      {/* Full Employee Profile Modal */}
      {profileId && (
        <EmployeeProfileModal
          employeeId={profileId}
          onClose={() => setProfileId(null)}
          onEdit={(emp) => { setProfileId(null); setModal(emp) }}
          onRefreshList={load}
        />
      )}
    </div>
  )
}

function EmployeeProfileModal({ employeeId, onClose, onEdit, onRefreshList }) {
  const toast = useToast()
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)

  const loadProfile = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get(`/users/${employeeId}`)
      setProfile(data)
    } catch {
      toast.error('Failed to load employee profile')
      onClose()
    } finally {
      setLoading(false)
    }
  }, [employeeId, toast, onClose])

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
      await api.post(`/users/${employeeId}/photo`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      toast.success('Profile photo updated')
      await loadProfile()
      onRefreshList()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Photo upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" style={{ maxWidth: '880px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h4><i className="fa-solid fa-id-badge mr-2"></i>Employee Complete Profile</h4>
          <button type="button" onClick={onClose} title="Close"><i className="fa-solid fa-xmark"></i></button>
        </div>

        {loading || !profile ? (
          <div style={{ padding: '48px', textAlign: 'center', color: '#64748b' }}>
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
            Loading employee profile...
          </div>
        ) : (
          <div style={{ padding: '20px', display: 'grid', gap: '16px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center', padding: '16px', borderRadius: '0.75rem', background: '#f8fafc', border: '1px solid rgba(6,27,53,0.12)' }}>
              <div>
                {profile.photo_url ? (
                  <img src={profile.photo_url} alt={profile.full_name} style={{ width: '86px', height: '86px', borderRadius: '14px', objectFit: 'cover', border: '3px solid #E8B52D' }} />
                ) : (
                  <div style={{ width: '86px', height: '86px', borderRadius: '14px', background: '#061B35', color: '#E8B52D', border: '3px solid #E8B52D', display: 'grid', placeItems: 'center', fontSize: '28px', fontWeight: 800 }}>
                    {(profile.full_name || 'E').charAt(0).toUpperCase()}
                  </div>
                )}
                <label style={{ display: 'block', marginTop: '6px', textAlign: 'center', fontSize: '11px', color: '#061B35', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}>
                  {uploading ? 'Uploading...' : 'Change Photo'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoUpload} style={{ display: 'none' }} />
                </label>
              </div>

              <div style={{ flex: 1, minWidth: '220px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <h4 style={{ margin: 0, fontSize: '20px', fontWeight: 800, color: '#061B35' }}>{profile.full_name}</h4>
                  <span className={`student-status-pill ${profile.employment_status === 'active' ? 'active' : 'inactive'}`}>
                    {(profile.employment_status || 'active').replace('_', ' ')}
                  </span>
                </div>
                <div style={{ fontSize: '13px', color: '#475569', marginTop: '4px' }}>
                  <b>Employee ID:</b> <span style={{ fontFamily: 'monospace', color: '#061B35' }}>{profile.employee_id}</span>
                  {' • '}
                  <b>Role:</b> <span style={{ textTransform: 'capitalize' }}>{profile.role}</span>
                  {' • '}
                  <b>Type:</b> <span style={{ textTransform: 'capitalize' }}>{profile.employment_type || 'regular'}</span>
                </div>
                <div style={{ fontSize: '13px', color: '#475569', marginTop: '2px' }}>
                  <b>Designation:</b> {profile.designation || '—'} • <b>Department:</b> {profile.department || '—'}
                </div>
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                  {profile.email} {profile.phone ? `• ${profile.phone}` : ''}
                </div>
              </div>

              <div style={{ padding: '12px 16px', borderRadius: '0.65rem', background: '#061B35', color: '#fff', minWidth: '160px', textAlign: 'center', border: '1px solid #E8B52D' }}>
                <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#E8B52D', fontWeight: 700 }}>Weekly Load</div>
                <div style={{ fontSize: '26px', fontWeight: 800 }}>{profile.lecture_count || 0}</div>
                <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.8)' }}>
                  {profile.assigned_classes?.length || 0} Classes • {profile.assigned_subjects?.length || 0} Subjects
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '14px' }}>
              <div style={{ padding: '14px', borderRadius: '0.65rem', border: '1px solid rgba(6,27,53,0.12)' }}>
                <h5 style={{ margin: '0 0 10px', fontSize: '13.5px', fontWeight: 700, color: '#061B35', borderBottom: '1px solid #e2e8f0', paddingBottom: '6px' }}>
                  HR &amp; Qualification
                </h5>
                <div style={{ fontSize: '12.5px', display: 'grid', gap: '5px', color: '#334155' }}>
                  <div><b>Qualification:</b> {profile.qualification || '—'}</div>
                  <div><b>Specialization:</b> {profile.specialization || '—'}</div>
                  <div><b>Joining Date:</b> {fmtDate(profile.joining_date)}</div>
                  <div><b>Salary:</b> {profile.salary ? `PKR ${Number(profile.salary).toLocaleString()}` : '—'}</div>
                </div>
              </div>

              <div style={{ padding: '14px', borderRadius: '0.65rem', border: '1px solid rgba(6,27,53,0.12)' }}>
                <h5 style={{ margin: '0 0 10px', fontSize: '13.5px', fontWeight: 700, color: '#061B35', borderBottom: '1px solid #e2e8f0', paddingBottom: '6px' }}>
                  Personal &amp; Contact
                </h5>
                <div style={{ fontSize: '12.5px', display: 'grid', gap: '5px', color: '#334155' }}>
                  <div><b>CNIC:</b> {profile.cnic || '—'}</div>
                  <div><b>DOB / Gender:</b> {fmtDate(profile.dob)} / {profile.gender || '—'}</div>
                  <div><b>City:</b> {profile.city || '—'}</div>
                  <div><b>Address:</b> {profile.address || '—'}</div>
                </div>
              </div>
            </div>

            {/* Assigned Classes & Subjects */}
            {(profile.assigned_classes?.length > 0 || profile.assigned_subjects?.length > 0) && (
              <div style={{ padding: '14px', borderRadius: '0.65rem', border: '1px solid rgba(6,27,53,0.12)' }}>
                <h5 style={{ margin: '0 0 10px', fontSize: '13.5px', fontWeight: 700, color: '#061B35' }}>
                  Assigned Classes &amp; Subjects
                </h5>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
                  {(profile.assigned_classes || []).map((c) => (
                    <span key={c.id} style={{ padding: '3px 10px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 700, background: '#061B35', color: '#E8B52D' }}>
                      {c.name} ({c.semester}) — {c.role}
                    </span>
                  ))}
                </div>
                <div style={{ fontSize: '12.5px', color: '#334155' }}>
                  <b>Subjects:</b> {profile.assigned_subjects?.join(', ') || '—'}
                </div>
              </div>
            )}

            {/* Weekly Timetable */}
            {profile.timetable_schedule?.length > 0 && (
              <div style={{ padding: '14px', borderRadius: '0.65rem', border: '1px solid rgba(6,27,53,0.12)', overflowX: 'auto' }}>
                <h5 style={{ margin: '0 0 10px', fontSize: '13.5px', fontWeight: 700, color: '#061B35' }}>
                  Weekly Lecture Schedule ({profile.timetable_schedule.length} Periods)
                </h5>
                <table style={{ minWidth: '580px' }}>
                  <thead>
                    <tr>
                      <th>Day</th>
                      <th>Period</th>
                      <th>Time</th>
                      <th>Class &amp; Semester</th>
                      <th>Subject</th>
                      <th>Room</th>
                    </tr>
                  </thead>
                  <tbody>
                    {profile.timetable_schedule.map((l) => (
                      <tr key={l.id}>
                        <td style={{ fontWeight: 700 }}>{l.day_of_week}</td>
                        <td>P{l.period}</td>
                        <td style={{ fontFamily: 'monospace' }}>{l.start_time ? `${l.start_time.slice(0, 5)} - ${l.end_time?.slice(0, 5)}` : '—'}</td>
                        <td>{l.class_name} ({l.class_semester})</td>
                        <td style={{ fontWeight: 600 }}>{l.subject_name || '—'}</td>
                        <td>{l.room || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        <div className="modal-footer">
          <button type="button" className="btn-print" onClick={() => window.print()}>
            <i className="fa-solid fa-print mr-1"></i> Print Profile
          </button>
          {profile && (
            <button type="button" className="btn-create" onClick={() => onEdit(profile)}>
              <i className="fa-solid fa-pen-to-square mr-1"></i> Edit Employee
            </button>
          )}
          <button type="button" className="btn-clear" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}

function UserModal({ defaultRole, initial, onClose, onSave }) {
  const isEdit = !!initial.id
  const [tab, setTab] = useState('account')
  const [photoFile, setPhotoFile] = useState(null)
  const [errMsg, setErrMsg] = useState('')
  const [f, setF] = useState({
    role: initial.role || defaultRole || 'teacher',
    email: initial.email || '',
    password: '',
    full_name: initial.full_name || '',
    phone: initial.phone || '',
    employee_id: initial.employee_id || '',
    designation: initial.designation || ((initial.role || defaultRole) === 'teacher' ? 'Lecturer' : (initial.role || defaultRole) === 'admin' ? 'Administrator' : 'Office Staff'),
    department: initial.department || ((initial.role || defaultRole) === 'teacher' ? 'Commerce & IT' : 'Administration'),
    qualification: initial.qualification || '',
    specialization: initial.specialization || '',
    joining_date: initial.joining_date ? String(initial.joining_date).slice(0, 10) : '',
    salary: initial.salary ?? '',
    employment_type: initial.employment_type || 'regular',
    employment_status: initial.employment_status || (initial.is_active === 0 ? 'inactive' : 'active'),
    cnic: initial.cnic || '',
    dob: initial.dob ? String(initial.dob).slice(0, 10) : '',
    gender: initial.gender || 'male',
    city: initial.city || 'Kamoke',
    address: initial.address || '',
  })

  const upd = (k) => (e) => setF({ ...f, [k]: e.target.value })

  function submit(e) {
    e.preventDefault()
    setErrMsg('')
    if (!f.full_name.trim() || f.full_name.trim().length < 2) {
      setTab('account')
      setErrMsg('Full name is required (at least 2 characters).')
      return
    }
    if (!isEdit && !/^\S+@\S+\.\S+$/.test(f.email.trim())) {
      setTab('account')
      setErrMsg('A valid college email is required.')
      return
    }
    if (!isEdit && (!f.password || f.password.length < 6)) {
      setTab('account')
      setErrMsg('Password must be at least 6 characters.')
      return
    }
    if (isEdit && f.password && f.password.length < 6) {
      setTab('account')
      setErrMsg('New password must be at least 6 characters.')
      return
    }

    const d = { ...f }
    if (isEdit) {
      delete d.email
      delete d.role
      if (!d.password) delete d.password
    }
    if (!d.dob) d.dob = null
    if (!d.joining_date) d.joining_date = null
    onSave(d, photoFile)
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" style={{ maxWidth: '760px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h4>
            <i className="fa-solid fa-user-shield mr-2"></i>
            {isEdit ? `Edit Employee: ${initial.full_name}` : `Register New ${f.role}`}
          </h4>
          <button type="button" onClick={onClose} title="Close"><i className="fa-solid fa-xmark"></i></button>
        </div>

        <div className="modal-tabs">
          <button type="button" className={`modal-tab-btn ${tab === 'account' ? 'active' : ''}`} onClick={() => setTab('account')}>
            <i className="fa-solid fa-user-lock mr-1"></i> Account &amp; Employment
          </button>
          <button type="button" className={`modal-tab-btn ${tab === 'hr' ? 'active' : ''}`} onClick={() => setTab('hr')}>
            <i className="fa-solid fa-briefcase mr-1"></i> Qualification &amp; Contact
          </button>
        </div>

        <form onSubmit={submit}>
          {errMsg && (
            <div style={{ margin: '14px 20px 0', padding: '10px 14px', borderRadius: '8px', background: '#fef2f2', border: '1px solid #fca5a5', color: '#b91c1c', fontSize: '13px', fontWeight: 600 }}>
              <i className="fa-solid fa-circle-exclamation mr-1"></i> {errMsg}
            </div>
          )}

          {tab === 'account' && (
            <div className="modal-body">
              <div className="form-group">
                <label>Full Name *</label>
                <input required placeholder="e.g. Prof. Tariq Mahmood" value={f.full_name} onChange={upd('full_name')} />
              </div>

              <div className="form-group">
                <label>College Email (Login ID) *</label>
                <input type="email" required disabled={isEdit} placeholder="e.g. tariq@ggcck.edu.pk" value={f.email} onChange={upd('email')} />
              </div>

              {!isEdit && (
                <div className="form-group">
                  <label>Employee Role *</label>
                  <select value={f.role} onChange={upd('role')}>
                    <option value="teacher">Teacher / Faculty</option>
                    <option value="staff">Staff Member</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
              )}

              <div className="form-group">
                <label>Employee ID</label>
                <input placeholder="Auto-generated if blank (e.g. EMP0020)" value={f.employee_id} onChange={upd('employee_id')} />
              </div>

              <div className="form-group">
                <label>{isEdit ? 'Reset Password (optional)' : 'Login Password *'}</label>
                <input type="password" minLength={isEdit ? 0 : 6} required={!isEdit} placeholder={isEdit ? 'Leave blank to keep current password' : 'Min 6 characters'} value={f.password} onChange={upd('password')} />
              </div>

              <div className="form-group">
                <label>Employment Type</label>
                <select value={f.employment_type} onChange={upd('employment_type')}>
                  {EMP_TYPES.map((t) => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label>Employment Status</label>
                <select value={f.employment_status} onChange={upd('employment_status')}>
                  {EMP_STATUSES.map((st) => <option key={st} value={st}>{st.replace('_', ' ').toUpperCase()}</option>)}
                </select>
              </div>

              <div className="form-group full-width">
                <label>Profile Photo (JPG / PNG / WebP, max 5MB)</label>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhotoFile(e.target.files?.[0] || null)} style={{ paddingTop: '7px' }} />
              </div>
            </div>
          )}

          {tab === 'hr' && (
            <div className="modal-body">
              <div className="form-group">
                <label>Designation</label>
                <input placeholder="e.g. Assistant Professor / Clerk" value={f.designation} onChange={upd('designation')} />
              </div>

              <div className="form-group">
                <label>Department</label>
                <input placeholder="e.g. Commerce & IT" value={f.department} onChange={upd('department')} />
              </div>

              <div className="form-group">
                <label>Qualification</label>
                <input placeholder="e.g. MSCS / M.Com / M.Phil" value={f.qualification} onChange={upd('qualification')} />
              </div>

              <div className="form-group">
                <label>Specialization / Subjects</label>
                <input placeholder="e.g. Accounting, Database Systems" value={f.specialization} onChange={upd('specialization')} />
              </div>

              <div className="form-group">
                <label>Joining Date</label>
                <input type="date" value={f.joining_date} onChange={upd('joining_date')} />
              </div>

              <div className="form-group">
                <label>Monthly Salary (PKR)</label>
                <input type="number" min="0" step="100" placeholder="Optional" value={f.salary} onChange={upd('salary')} />
              </div>

              <div className="form-group">
                <label>Mobile Phone</label>
                <input placeholder="e.g. 0300-1234567" value={f.phone} onChange={upd('phone')} />
              </div>

              <div className="form-group">
                <label>CNIC</label>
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
                <label>City</label>
                <input placeholder="e.g. Kamoke" value={f.city} onChange={upd('city')} />
              </div>

              <div className="form-group full-width">
                <label>Residential Address</label>
                <input placeholder="Residential address" value={f.address} onChange={upd('address')} />
              </div>
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn-clear" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-create">
              <i className="fa-solid fa-floppy-disk mr-1"></i> {isEdit ? 'Save Changes' : `Register ${f.role}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
