import { useEffect, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Loader2, School, BookOpen, Layers } from 'lucide-react'

const SEMESTERS = [
  '1st Year', '2nd Year',
  'Semester 1', 'Semester 2', 'Semester 3', 'Semester 4',
  'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8',
  'Part 1 (Annual)', 'Part 2 (Annual)'
]

export default function Classes() {
  const { user } = useAuth()
  const toast = useToast()
  const isAdmin = user.role === 'admin'
  const [rows, setRows] = useState(null)
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({
    name: 'BSIT',
    semester: 'Semester 1',
    academic_year: new Date().getFullYear() + '-' + (new Date().getFullYear() + 4)
  })
  const [selected, setSelected] = useState(null)
  const [subjects, setSubjects] = useState([])
  const [secName, setSecName] = useState('')
  const [subName, setSubName] = useState('')
  const [subCode, setSubCode] = useState('')

  async function load() {
    try {
      const { data } = await api.get('/classes')
      setRows(data)
      if (selected) {
        const refreshed = data.find(c => c.id === selected.id)
        if (refreshed) setSelected(refreshed)
      } else if (data.length > 0) {
        setSelected(data[0])
      }
    } catch {
      setRows([])
      toast.error('Failed to load classes')
    }
  }

  useEffect(() => { load() }, [])
  useEffect(() => {
    if (selected) api.get(`/classes/${selected.id}/subjects`).then(r => setSubjects(r.data)).catch(() => { })
  }, [selected])

  async function add(e) {
    e.preventDefault()
    try {
      await api.post('/classes', form)
      toast.success('Program & Semester created!')
      setForm({ name: '', semester: 'Semester 1', academic_year: form.academic_year })
      setAdding(false)
      load()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed to create class')
    }
  }

  async function delClass(id) {
    if (!confirm('Are you sure you want to delete this class & semester?')) return
    try {
      await api.delete(`/classes/${id}`)
      toast.success('Class deleted')
      load()
      setSelected(null)
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed to delete class')
    }
  }

  async function addSection() {
    if (!secName.trim()) return
    try {
      await api.post(`/classes/${selected.id}/sections`, { name: secName.trim() })
      setSecName('')
      toast.success('Section added')
      load()
    } catch (e) {
      toast.error('Failed to add section')
    }
  }

  async function delSection(id) {
    try {
      await api.delete(`/classes/sections/${id}`)
      toast.success('Section removed')
      load()
    } catch (e) {
      toast.error('Failed to remove section')
    }
  }

  async function addSubject() {
    if (!subName.trim()) return
    try {
      await api.post(`/classes/${selected.id}/subjects`, { name: subName.trim(), code: subCode.trim() })
      setSubName('')
      setSubCode('')
      toast.success('Subject added')
      api.get(`/classes/${selected.id}/subjects`).then(r => setSubjects(r.data))
    } catch (e) {
      toast.error('Failed to add subject')
    }
  }

  async function delSubject(id) {
    try {
      await api.delete(`/classes/subjects/${id}`)
      toast.success('Subject removed')
      api.get(`/classes/${selected.id}/subjects`).then(r => setSubjects(r.data))
    } catch (e) {
      toast.error('Failed to remove subject')
    }
  }

  return (
    <div className="sale-invoices-page">
      {/* Breadcrumb */}
      <div className="breadcrumb">
        <span>Home</span>
        <span>/</span>
        <span>Academic</span>
        <span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Programs & Semesters</span>
      </div>

      {/* Page Heading */}
      <div className="page-heading">
        <h4>Academic Programs, Semesters & Sections</h4>
        <div style={{ fontSize: '13px', color: '#666' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* Filter / Quick Add Card */}
      <div className="filter-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h5>{adding ? 'Create New Program & Semester' : 'Programs Overview'}</h5>
          {isAdmin && (
            <button
              type="button"
              className={adding ? 'btn-clear' : 'btn-create'}
              onClick={() => setAdding(!adding)}
              data-testid="class-add"
              style={{ minHeight: '38px', padding: '6px 18px' }}
            >
              <i className={`fa-solid ${adding ? 'fa-xmark' : 'fa-plus'} mr-1`}></i>
              {adding ? 'Cancel' : 'Add Program & Semester'}
            </button>
          )}
        </div>

        {adding && (
          <form onSubmit={add}>
            <div className="filter-grid">
              <div className="form-group">
                <label>Program / Degree Title *</label>
                <input
                  required
                  list="ggcc-programs"
                  placeholder="e.g. BSIT, ADP Commerce, I.Com, D.Com, DIT"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
                <datalist id="ggcc-programs">
                  <option value="BSIT" />
                  <option value="ADP Commerce" />
                  <option value="I.Com" />
                  <option value="D.Com" />
                  <option value="DIT" />
                </datalist>
              </div>

              <div className="form-group">
                <label>Semester / Term *</label>
                <select
                  required
                  value={form.semester}
                  onChange={(e) => setForm({ ...form, semester: e.target.value })}
                >
                  {SEMESTERS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label>Academic Session / Years *</label>
                <input
                  required
                  placeholder="e.g. 2025-2029"
                  value={form.academic_year}
                  onChange={(e) => setForm({ ...form, academic_year: e.target.value })}
                />
              </div>

              <div className="form-group">
                <div className="filter-actions">
                  <button type="submit" className="btn-create">
                    <i className="fa-solid fa-floppy-disk mr-1"></i> Save Class
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px', alignItems: 'start' }}>
        {/* Left Column: Programs List */}
        <div className="table-card" style={{ padding: '16px' }}>
          <div style={{ fontSize: '13px', fontWeight: 700, color: '#202020', marginBottom: '12px', paddingBottom: '8px', borderBottom: '1px solid #e2e5e9', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <School className="w-4 h-4 text-[#1685c5]" />
            All Academic Programs ({rows ? rows.length : 0})
          </div>

          {!rows ? (
            <div style={{ padding: '30px', textAlign: 'center', color: '#888' }}>
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#1685c5]" />
              <span>Loading programs...</span>
            </div>
          ) : rows.length === 0 ? (
            <div style={{ padding: '30px', textAlign: 'center', color: '#888' }}>
              <School className="w-8 h-8 mx-auto mb-2 opacity-40 text-slate-400" />
              <p>No programs created yet</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {rows.map(c => {
                const isSel = selected?.id === c.id
                return (
                  <div
                    key={c.id}
                    onClick={() => setSelected(c)}
                    style={{
                      padding: '12px 14px',
                      borderRadius: '3px',
                      border: isSel ? '1px solid #1685c5' : '1px solid #e2e5e9',
                      background: isSel ? '#f0f7fc' : '#fff',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, color: isSel ? '#1685c5' : '#222' }}>
                        {c.name}
                      </div>
                      <div style={{ fontSize: '11px', color: '#777', display: 'flex', gap: '6px', alignItems: 'center', marginTop: '2px' }}>
                        <span style={{ padding: '1px 6px', background: '#e2e5e9', borderRadius: '2px', fontWeight: 600 }}>
                          {c.semester || 'Semester 1'}
                        </span>
                        <span>Session: {c.academic_year}</span>
                      </div>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); delClass(c.id) }}
                        title="Delete class"
                        style={{ background: 'transparent', border: 'none', color: '#dc2626', cursor: 'pointer', padding: '4px', minHeight: 'auto' }}
                      >
                        <i className="fa-solid fa-trash"></i>
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Right Column: Sections & Subjects for selected Class */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {!selected ? (
            <div className="table-card" style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
              <BookOpen className="w-10 h-10 mx-auto mb-2 opacity-40 text-slate-400" />
              Select a program from the left to view sections and subjects.
            </div>
          ) : (
            <>
              {/* Selected Program Header */}
              <div className="filter-card" style={{ padding: '16px', background: '#fff' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <h5 style={{ margin: 0, color: '#1685c5', fontSize: '16px' }}>
                      {selected.name}
                    </h5>
                    <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
                      <span style={{ padding: '2px 8px', background: '#eaf3f9', color: '#1685c5', borderRadius: '3px', fontWeight: 600, marginRight: '8px' }}>
                        {selected.semester || 'Semester 1'}
                      </span>
                      <span>Academic Session: <b>{selected.academic_year}</b></span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sections Card */}
              <div className="filter-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
                  <div style={{ fontWeight: 600, color: '#222', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Layers className="w-4 h-4 text-[#1685c5]" />
                    Program Sections
                  </div>
                  {isAdmin && (
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <input
                        placeholder="e.g. Section A (Morning)"
                        value={secName}
                        onChange={(e) => setSecName(e.target.value)}
                        style={{ height: '36px', width: '180px', fontSize: '13px' }}
                      />
                      <button
                        type="button"
                        className="btn-create"
                        onClick={addSection}
                        style={{ minHeight: '36px', padding: '0 16px', fontSize: '13px' }}
                      >
                        Add Section
                      </button>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {(selected.sections || []).filter(s => s.id).map(s => (
                    <span
                      key={s.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '4px 10px',
                        background: '#eaf3f9',
                        color: '#1685c5',
                        border: '1px solid #ced2d6',
                        borderRadius: '3px',
                        fontSize: '12px',
                        fontWeight: 600
                      }}
                    >
                      {s.name}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => delSection(s.id)}
                          style={{ background: 'transparent', border: 'none', color: '#dc2626', cursor: 'pointer', padding: 0, minHeight: 'auto', fontWeight: 'bold' }}
                        >
                          ×
                        </button>
                      )}
                    </span>
                  ))}
                  {!(selected.sections || []).filter(s => s.id).length && (
                    <span style={{ fontSize: '12px', color: '#888' }}>No sections added yet.</span>
                  )}
                </div>
              </div>

              {/* Subjects Card */}
              <div className="filter-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
                  <div style={{ fontWeight: 600, color: '#222', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <BookOpen className="w-4 h-4 text-[#1685c5]" />
                    Course Subjects
                  </div>
                  {isAdmin && (
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <input
                        placeholder="Subject title"
                        value={subName}
                        onChange={(e) => setSubName(e.target.value)}
                        style={{ height: '36px', width: '150px', fontSize: '13px' }}
                      />
                      <input
                        placeholder="Code (opt)"
                        value={subCode}
                        onChange={(e) => setSubCode(e.target.value)}
                        style={{ height: '36px', width: '90px', fontSize: '13px' }}
                      />
                      <button
                        type="button"
                        className="btn-create"
                        onClick={addSubject}
                        style={{ minHeight: '36px', padding: '0 16px', fontSize: '13px' }}
                      >
                        Add Subject
                      </button>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {subjects.map(s => (
                    <span
                      key={s.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '4px 10px',
                        background: '#f1f4f6',
                        color: '#263238',
                        border: '1px solid #ced2d6',
                        borderRadius: '3px',
                        fontSize: '12px',
                        fontWeight: 500
                      }}
                    >
                      {s.name} {s.code && <span style={{ color: '#1685c5', fontFamily: 'monospace' }}>({s.code})</span>}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => delSubject(s.id)}
                          style={{ background: 'transparent', border: 'none', color: '#dc2626', cursor: 'pointer', padding: 0, minHeight: 'auto', fontWeight: 'bold' }}
                        >
                          ×
                        </button>
                      )}
                    </span>
                  ))}
                  {!subjects.length && (
                    <span style={{ fontSize: '12px', color: '#888' }}>No subjects added for this semester yet.</span>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
