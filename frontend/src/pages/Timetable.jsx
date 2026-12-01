import { useEffect, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Loader2, Calendar } from 'lucide-react'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export default function Timetable() {
  const { user } = useAuth()
  const toast = useToast()
  const canEdit = ['admin', 'teacher'].includes(user.role)
  const [rows, setRows] = useState(null)
  const [classes, setClasses] = useState([])
  const [subjects, setSubjects] = useState([])
  const [teachers, setTeachers] = useState([])
  const [classId, setClassId] = useState('')
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({
    class_id: '',
    day_of_week: 'Monday',
    period: 1,
    subject_id: '',
    teacher_id: '',
    start_time: '08:30',
    end_time: '09:15',
    room: 'Commerce Hall 1'
  })

  async function load() {
    const q = classId ? `?class_id=${classId}` : ''
    try {
      const { data } = await api.get('/timetable' + q)
      setRows(data)
    } catch {
      setRows([])
      toast.error('Failed to load timetable')
    }
  }

  useEffect(() => {
    if (canEdit) {
      api.get('/classes').then(r => setClasses(r.data)).catch(() => {})
      api.get('/users?role=teacher').then(r => setTeachers(r.data)).catch(() => {})
    }
    load()
  }, [])

  useEffect(() => { load() }, [classId])

  useEffect(() => {
    if (form.class_id) {
      api.get(`/classes/${form.class_id}/subjects`).then(r => setSubjects(r.data)).catch(() => {})
    }
  }, [form.class_id])

  async function add(e) {
    e.preventDefault()
    try {
      await api.post('/timetable', form)
      toast.success('Lecture entry added')
      setAdding(false)
      load()
    } catch {
      toast.error('Failed to add timetable entry')
    }
  }

  async function del(id) {
    if (!confirm('Are you sure you want to delete this lecture?')) return
    try {
      await api.delete(`/timetable/${id}`)
      toast.success('Lecture deleted')
      load()
    } catch {
      toast.error('Delete failed')
    }
  }

  const grouped = {}
  ;(rows || []).forEach(r => {
    (grouped[r.day_of_week] = grouped[r.day_of_week] || []).push(r)
  })

  return (
    <div className="sale-invoices-page">
      {/* Breadcrumb */}
      <div className="breadcrumb">
        <span>Home</span>
        <span>/</span>
        <span>Academic</span>
        <span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Timetable Schedule</span>
      </div>

      {/* Page Heading */}
      <div className="page-heading">
        <h4>Academic Timetable & Lecture Schedule</h4>
        <div style={{ fontSize: '13px', color: '#666' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* Filter Card */}
      <div className="filter-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: adding ? '18px' : 0 }}>
          <h5>Filter & Manage Lectures</h5>
          {canEdit && (
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className={adding ? 'btn-clear' : 'btn-create'}
                onClick={() => setAdding(!adding)}
                style={{ minHeight: '38px', padding: '6px 18px' }}
              >
                <i className={`fa-solid ${adding ? 'fa-xmark' : 'fa-plus'} mr-1`}></i>
                {adding ? 'Cancel' : 'Add Lecture'}
              </button>
              <button
                type="button"
                className="btn-print"
                onClick={() => window.print()}
                style={{ minHeight: '38px', padding: '6px 18px' }}
              >
                <i className="fa-solid fa-print mr-1"></i> Print
              </button>
            </div>
          )}
        </div>

        <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', marginTop: '14px' }}>
          <div className="form-group">
            <label>Filter by Program & Semester</label>
            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
            >
              <option value="">All Programs & Semesters</option>
              {classes.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.semester || 'Semester 1'})
                </option>
              ))}
            </select>
          </div>
        </div>

        {adding && canEdit && (
          <form onSubmit={add} style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #e2e5e9' }}>
            <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
              <div className="form-group">
                <label>Program *</label>
                <select
                  required
                  value={form.class_id}
                  onChange={(e) => setForm({ ...form, class_id: e.target.value })}
                >
                  <option value="">- Select Program -</option>
                  {classes.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.semester || 'Semester 1'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Day of Week *</label>
                <select
                  value={form.day_of_week}
                  onChange={(e) => setForm({ ...form, day_of_week: e.target.value })}
                >
                  {DAYS.map(d => <option key={d}>{d}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label>Period No. (1-10) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={10}
                  value={form.period}
                  onChange={(e) => setForm({ ...form, period: parseInt(e.target.value) || 1 })}
                />
              </div>

              <div className="form-group">
                <label>Course Subject *</label>
                <select
                  required
                  value={form.subject_id}
                  onChange={(e) => setForm({ ...form, subject_id: e.target.value })}
                >
                  <option value="">- Select Subject -</option>
                  {subjects.map(s => <option key={s.id} value={s.id}>{s.name} {s.code && `(${s.code})`}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label>Faculty Teacher</label>
                <select
                  value={form.teacher_id}
                  onChange={(e) => setForm({ ...form, teacher_id: e.target.value })}
                >
                  <option value="">- Select Teacher -</option>
                  {teachers.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label>Start Time</label>
                <input
                  type="time"
                  value={form.start_time}
                  onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label>End Time</label>
                <input
                  type="time"
                  value={form.end_time}
                  onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label>Room / Hall</label>
                <input
                  placeholder="e.g. Commerce Hall 1"
                  value={form.room}
                  onChange={(e) => setForm({ ...form, room: e.target.value })}
                />
              </div>

              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="btn-clear" onClick={() => setAdding(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn-create">
                    <i className="fa-solid fa-floppy-disk mr-1"></i> Save Lecture
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Timetable Cards Grid */}
      <div className="table-card">
        {!rows ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#1685c5]" />
            <span>Loading timetable schedule...</span>
          </div>
        ) : rows.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <Calendar className="w-10 h-10 mx-auto mb-2 opacity-40 text-slate-400" />
            <p style={{ fontWeight: 600, color: '#333' }}>No timetable entries configured yet</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
            {DAYS.filter(d => grouped[d]?.length).map(day => (
              <div
                key={day}
                style={{
                  border: '1px solid #e2e5e9',
                  borderRadius: '3px',
                  background: '#fff',
                  overflow: 'hidden'
                }}
              >
                <div style={{
                  padding: '12px 16px',
                  background: '#f8fafc',
                  borderBottom: '1px solid #e2e5e9',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontWeight: 700,
                  color: '#263238'
                }}>
                  <span>{day}</span>
                  <span style={{ fontSize: '11px', color: '#1685c5', background: '#eaf3f9', padding: '2px 8px', borderRadius: '3px' }}>
                    {grouped[day].length} Lectures
                  </span>
                </div>

                <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {grouped[day].map(r => (
                    <div
                      key={r.id}
                      style={{
                        padding: '10px 12px',
                        background: '#f8fafc',
                        border: '1px solid #e2e5e9',
                        borderRadius: '3px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '3px',
                          background: '#1685c5',
                          color: '#fff',
                          fontWeight: 700,
                          fontSize: '12px',
                          display: 'grid',
                          placeItems: 'center'
                        }}>
                          P{r.period}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, color: '#202020', fontSize: '13px' }}>
                            {r.subject_name || '—'}
                          </div>
                          <div style={{ fontSize: '11px', color: '#666', marginTop: '2px' }}>
                            <span style={{ color: '#319b08', fontWeight: 600 }}>{r.teacher_name || 'Faculty Member'}</span>
                            {r.room && ` • ${r.room}`}
                            {r.start_time && ` • ${r.start_time.slice(0, 5)} - ${r.end_time?.slice(0, 5)}`}
                          </div>
                        </div>
                      </div>

                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => del(r.id)}
                          title="Delete lecture"
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: '#dc2626',
                            cursor: 'pointer',
                            padding: '4px'
                          }}
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
