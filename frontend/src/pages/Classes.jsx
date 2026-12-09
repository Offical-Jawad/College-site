import { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Loader2, School, BookOpen, Layers, Users } from 'lucide-react'
import './Students.css'

const PROGRAMS = [
  { value: 'BSIT', label: 'BSIT (BS Information Technology — UOG)', defaultSem: 'Semester 1', years: 4, type: 'degree' },
  { value: 'ADP Commerce', label: 'ADP Commerce (Associate Degree — UOG)', defaultSem: 'Semester 1', years: 2, type: 'degree' },
  { value: 'I.Com', label: 'I.Com (Intermediate in Commerce — BISE)', defaultSem: '1st Year', years: 2, type: 'intermediate' },
  { value: 'D.Com', label: 'D.Com (Diploma in Commerce — PBTE)', defaultSem: 'Part 1 (Annual)', years: 2, type: 'diploma' },
  { value: 'DIT', label: 'DIT (Diploma in IT — PBTE)', defaultSem: 'Semester 1', years: 1, type: 'diploma' },
]

const SECTION_PRESETS = [
  'Section A (Morning)',
  'Section B (Morning)',
  'Section A (Evening)',
  'Section B (Evening)',
]

const SEMESTERS = [
  '1st Year', '2nd Year',
  'Semester 1', 'Semester 2', 'Semester 3', 'Semester 4',
  'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8',
  'Part 1 (Annual)', 'Part 2 (Annual)',
]

export default function Classes() {
  const { user } = useAuth()
  const toast = useToast()
  const isAdmin = user.role === 'admin'
  const canEnroll = ['admin', 'staff'].includes(user.role)

  const [rows, setRows] = useState(null)
  const [teachers, setTeachers] = useState([])
  const [adding, setAdding] = useState(false)
  const [customProgram, setCustomProgram] = useState('')
  const [search, setSearch] = useState('')
  const [semFilter, setSemFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const [form, setForm] = useState({
    name: 'BSIT',
    semester: 'Semester 1',
    academic_year: new Date().getFullYear() + '-' + (new Date().getFullYear() + 4),
    program_type: 'degree',
    shift: 'Morning',
    capacity: 60,
    room: '',
    class_teacher_id: '',
  })

  const [selected, setSelected] = useState(null)
  const [rightTab, setRightTab] = useState('sections')

  // Section creation state
  const [secName, setSecName] = useState('')
  const [secCap, setSecCap] = useState(50)
  const [secRoom, setSecRoom] = useState('')
  const [secShift, setSecShift] = useState('Morning')

  // Subject creation state
  const [subjects, setSubjects] = useState([])
  const [subName, setSubName] = useState('')
  const [subCode, setSubCode] = useState('')
  const [subCredits, setSubCredits] = useState(3)
  const [subType, setSubType] = useState('core')
  const [subTeacherId, setSubTeacherId] = useState('')

  // Pending sections/subjects during class creation
  const [newSecInput, setNewSecInput] = useState('')
  const [pendingSections, setPendingSections] = useState([])
  const [newSubName, setNewSubName] = useState('')
  const [newSubCode, setNewSubCode] = useState('')
  const [pendingSubjects, setPendingSubjects] = useState([])

  // Class student roster state
  const [classStudents, setClassStudents] = useState([])
  const [loadingRoster, setLoadingRoster] = useState(false)
  const [rosterSecFilter, setRosterSecFilter] = useState('')
  const [rosterSearch, setRosterSearch] = useState('')

  // Modals
  const [editClassModal, setEditClassModal] = useState(null)
  const [editSubjectModal, setEditSubjectModal] = useState(null)
  const [editSectionModal, setEditSectionModal] = useState(null)
  const [enrollModalOpen, setEnrollModalOpen] = useState(false)
  const [promoteModalOpen, setPromoteModalOpen] = useState(false)

  function handleProgramChange(val) {
    if (val === '__other') {
      setForm({ ...form, name: '__other' })
      return
    }
    const meta = PROGRAMS.find((p) => p.value === val)
    const yr = new Date().getFullYear()
    setForm({
      ...form,
      name: val,
      semester: meta ? meta.defaultSem : form.semester,
      academic_year: meta ? `${yr}-${yr + meta.years}` : form.academic_year,
      program_type: meta ? meta.type : form.program_type,
    })
  }

  const load = useCallback(async (selectId = null) => {
    try {
      const q = new URLSearchParams()
      if (search.trim()) q.set('search', search.trim())
      if (semFilter) q.set('semester', semFilter)
      if (statusFilter) q.set('status', statusFilter)
      const { data } = await api.get(`/classes?${q}`)
      setRows(data)
      setSelected((prev) => {
        if (selectId) return data.find((c) => c.id === selectId) || data[0] || null
        if (prev) return data.find((c) => c.id === prev.id) || data[0] || null
        return data[0] || null
      })
    } catch {
      setRows([])
      toast.error('Failed to load classes')
    }
  }, [search, semFilter, statusFilter, toast])

  useEffect(() => {
    api.get('/classes/teachers').then((r) => setTeachers(r.data || [])).catch(() => {})
  }, [])

  useEffect(() => {
    const t = setTimeout(() => {
      load()
    }, search ? 250 : 0)
    return () => clearTimeout(t)
  }, [load, search])

  const loadSelectedDetails = useCallback(async () => {
    if (!selected?.id) {
      setSubjects([])
      setClassStudents([])
      return
    }
    api.get(`/classes/${selected.id}/subjects`).then((r) => setSubjects(r.data || [])).catch(() => setSubjects([]))

    setLoadingRoster(true)
    try {
      const q = new URLSearchParams()
      if (rosterSecFilter) q.set('section_id', rosterSecFilter)
      if (rosterSearch.trim()) q.set('search', rosterSearch.trim())
      const { data } = await api.get(`/classes/${selected.id}/students?${q}`)
      setClassStudents(data || [])
    } catch {
      setClassStudents([])
    } finally {
      setLoadingRoster(false)
    }
  }, [selected?.id, rosterSecFilter, rosterSearch])

  useEffect(() => {
    loadSelectedDetails()
  }, [loadSelectedDetails])

  const kpi = useMemo(() => {
    const list = rows || []
    const totalCap = list.reduce((s, c) => s + (Number(c.capacity) || 0), 0)
    const totalEnrolled = list.reduce((s, c) => s + (Number(c.student_count) || 0), 0)
    const totalSections = list.reduce((s, c) => s + (c.sections?.length || 0), 0)
    const totalSubjects = list.reduce((s, c) => s + (Number(c.subject_count) || 0), 0)
    return {
      classes: list.length,
      sections: totalSections,
      subjects: totalSubjects,
      enrolled: totalEnrolled,
      capacity: totalCap,
      pct: totalCap > 0 ? Math.round((totalEnrolled / totalCap) * 100) : 0,
    }
  }, [rows])

  function addPendingSection() {
    const val = newSecInput.trim()
    if (!val) return
    if (!pendingSections.includes(val)) setPendingSections([...pendingSections, val])
    setNewSecInput('')
  }

  function addPendingSubject() {
    const name = newSubName.trim()
    if (!name) return
    setPendingSubjects([...pendingSubjects, { name, code: newSubCode.trim() }])
    setNewSubName('')
    setNewSubCode('')
  }

  async function add(e) {
    e.preventDefault()
    const finalName = form.name === '__other' ? customProgram.trim() : form.name
    if (!finalName) {
      toast.error('Please enter a program or degree title')
      return
    }
    const sectionsToSave = [...pendingSections]
    if (newSecInput.trim() && !sectionsToSave.includes(newSecInput.trim())) sectionsToSave.push(newSecInput.trim())
    const subjectsToSave = [...pendingSubjects]
    if (newSubName.trim()) subjectsToSave.push({ name: newSubName.trim(), code: newSubCode.trim() })

    try {
      const { data: created } = await api.post('/classes', {
        ...form,
        name: finalName,
        class_teacher_id: form.class_teacher_id || null,
      })
      for (const sName of sectionsToSave) {
        await api.post(`/classes/${created.id}/sections`, { name: sName })
      }
      for (const sub of subjectsToSave) {
        await api.post(`/classes/${created.id}/subjects`, sub)
      }
      toast.success('Program, Sections & Subjects saved!')
      setCustomProgram('')
      setNewSecInput('')
      setPendingSections([])
      setNewSubName('')
      setNewSubCode('')
      setPendingSubjects([])
      setAdding(false)
      await load(created.id)
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to create class')
    }
  }

  async function delClass(id) {
    if (!confirm('Are you sure you want to delete this class & semester?')) return
    try {
      await api.delete(`/classes/${id}`)
      toast.success('Class deleted')
      load()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete class')
    }
  }

  async function addSection() {
    if (!secName.trim()) return
    try {
      await api.post(`/classes/${selected.id}/sections`, {
        name: secName.trim(),
        capacity: secCap,
        room: secRoom.trim() || null,
        shift: secShift,
      })
      setSecName('')
      setSecRoom('')
      toast.success('Section added')
      load()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to add section')
    }
  }

  async function delSection(id) {
    if (!confirm('Remove this section?')) return
    try {
      await api.delete(`/classes/sections/${id}`)
      toast.success('Section removed')
      load()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to remove section')
    }
  }

  async function addSubject() {
    if (!subName.trim()) return
    try {
      await api.post(`/classes/${selected.id}/subjects`, {
        name: subName.trim(),
        code: subCode.trim() || null,
        credit_hours: subCredits,
        subject_type: subType,
        teacher_id: subTeacherId || null,
      })
      setSubName('')
      setSubCode('')
      setSubTeacherId('')
      toast.success('Subject mapped to class')
      await Promise.all([load(), loadSelectedDetails()])
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to add subject')
    }
  }

  async function delSubject(id) {
    if (!confirm('Remove this subject?')) return
    try {
      await api.delete(`/classes/subjects/${id}`)
      toast.success('Subject removed')
      await Promise.all([load(), loadSelectedDetails()])
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to remove subject')
    }
  }

  return (
    <div className="sale-invoices-page">
      <div className="breadcrumb">
        <span>Home</span><span>/</span><span>Academic</span><span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Classes &amp; Semesters</span>
      </div>

      <div className="page-heading">
        <div>
          <h4>Class, Semester &amp; Curriculum Management</h4>
          <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.8)', fontWeight: 400 }}>
            Programs, academic sessions, sections, capacity, class teachers, subject mapping &amp; student rosters
          </span>
        </div>
        <div style={{ fontSize: '13px', color: '#E8B52D' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="students-kpi-grid">
        <div className="students-kpi-card">
          <div className="students-kpi-icon"><i className="fa-solid fa-school"></i></div>
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Programs / Classes</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#061B35' }}>{kpi.classes}</div>
          </div>
        </div>
        <div className="students-kpi-card">
          <div className="students-kpi-icon"><i className="fa-solid fa-layer-group"></i></div>
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Total Sections</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#061B35' }}>{kpi.sections}</div>
          </div>
        </div>
        <div className="students-kpi-card">
          <div className="students-kpi-icon"><i className="fa-solid fa-book-open"></i></div>
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Mapped Subjects</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#061B35' }}>{kpi.subjects}</div>
          </div>
        </div>
        <div className="students-kpi-card">
          <div className="students-kpi-icon"><i className="fa-solid fa-users"></i></div>
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>Seat Utilization</div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#061B35' }}>{kpi.enrolled} / {kpi.capacity} ({kpi.pct}%)</div>
          </div>
        </div>
      </div>

      {/* Filter & Create Card */}
      <div className="filter-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
          <h5 style={{ margin: 0 }}>{adding ? 'Create New Program & Semester' : 'Search & Filter Programs'}</h5>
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

        {!adding ? (
          <div className="students-filter-grid" style={{ gridTemplateColumns: 'minmax(200px, 1.4fr) repeat(2, minmax(160px, 1fr)) auto' }}>
            <div className="form-group">
              <label>Search Program / Session / Teacher</label>
              <input type="search" placeholder="e.g. BSIT, 2026, Ali..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Semester / Term</label>
              <select value={semFilter} onChange={(e) => setSemFilter(e.target.value)}>
                <option value="">All Semesters</option>
                {SEMESTERS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Status</label>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All Statuses</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <button type="button" className="btn-clear" onClick={() => { setSearch(''); setSemFilter(''); setStatusFilter('') }}>
              Clear
            </button>
          </div>
        ) : (
          <form onSubmit={add}>
            <div className="filter-grid">
              <div className="form-group">
                <label>Program / Degree Title *</label>
                <select required value={form.name} onChange={(e) => handleProgramChange(e.target.value)}>
                  {PROGRAMS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                  <option value="__other">Other (Custom Program)...</option>
                </select>
                {form.name === '__other' && (
                  <input required style={{ marginTop: '8px' }} placeholder="Enter custom program title" value={customProgram} onChange={(e) => setCustomProgram(e.target.value)} />
                )}
              </div>

              <div className="form-group">
                <label>Semester / Term *</label>
                <select required value={form.semester} onChange={(e) => setForm({ ...form, semester: e.target.value })}>
                  {SEMESTERS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label>Academic Session *</label>
                <input required placeholder="e.g. 2026-2030" value={form.academic_year} onChange={(e) => setForm({ ...form, academic_year: e.target.value })} />
              </div>

              <div className="form-group">
                <label>Class Teacher</label>
                <select value={form.class_teacher_id} onChange={(e) => setForm({ ...form, class_teacher_id: e.target.value })}>
                  <option value="">- Optional Class Teacher -</option>
                  {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label>Program Type</label>
                <select value={form.program_type} onChange={(e) => setForm({ ...form, program_type: e.target.value })}>
                  <option value="degree">Degree (BS / ADP)</option>
                  <option value="intermediate">Intermediate (I.Com)</option>
                  <option value="diploma">Diploma (D.Com / DIT)</option>
                  <option value="certificate">Certificate</option>
                </select>
              </div>

              <div className="form-group">
                <label>Shift</label>
                <select value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value })}>
                  <option value="Morning">Morning</option>
                  <option value="Evening">Evening</option>
                  <option value="Both">Both Shifts</option>
                </select>
              </div>

              <div className="form-group">
                <label>Max Seat Capacity *</label>
                <input type="number" min="1" max="2000" required value={form.capacity} onChange={(e) => setForm({ ...form, capacity: parseInt(e.target.value, 10) || 60 })} />
              </div>

              <div className="form-group">
                <label>Default Room</label>
                <input placeholder="e.g. Room 104 / Lab 1" value={form.room} onChange={(e) => setForm({ ...form, room: e.target.value })} />
              </div>
            </div>

            {/* Optional Sections & Subjects during Creation */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '18px', marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #e2e5e9' }}>
              <div className="form-group">
                <label>Initial Sections (Optional)</label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input list="ggcc-sections" placeholder="e.g. Section A (Morning)" value={newSecInput} onChange={(e) => setNewSecInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addPendingSection() } }} />
                  <button type="button" className="btn-clear" onClick={addPendingSection} style={{ whiteSpace: 'nowrap', minHeight: '38px' }}>+ Add</button>
                </div>
                {pendingSections.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                    {pendingSections.map((sec, idx) => (
                      <span key={idx} className="student-status-pill active">
                        {sec}
                        <button type="button" onClick={() => setPendingSections(pendingSections.filter((_, i) => i !== idx))} style={{ background: 'transparent', border: 'none', color: '#dc2626', cursor: 'pointer', padding: 0, minHeight: 'auto' }}>×</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="form-group">
                <label>Initial Subjects (Optional)</label>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <input placeholder="Subject title" value={newSubName} onChange={(e) => setNewSubName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addPendingSubject() } }} style={{ flex: '1 1 140px' }} />
                  <input placeholder="Code" value={newSubCode} onChange={(e) => setNewSubCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addPendingSubject() } }} style={{ width: '90px' }} />
                  <button type="button" className="btn-clear" onClick={addPendingSubject} style={{ whiteSpace: 'nowrap', minHeight: '38px' }}>+ Add</button>
                </div>
                {pendingSubjects.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                    {pendingSubjects.map((sub, idx) => (
                      <span key={idx} className="student-status-pill transferred">
                        {sub.name}{sub.code ? ` (${sub.code})` : ''}
                        <button type="button" onClick={() => setPendingSubjects(pendingSubjects.filter((_, i) => i !== idx))} style={{ background: 'transparent', border: 'none', color: '#dc2626', cursor: 'pointer', padding: 0, minHeight: 'auto' }}>×</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
              <button type="submit" className="btn-create">
                <i className="fa-solid fa-floppy-disk mr-1"></i> Save Class &amp; Semester
              </button>
            </div>
          </form>
        )}
      </div>

      <datalist id="ggcc-sections">
        {SECTION_PRESETS.map((s) => <option key={s} value={s} />)}
      </datalist>

      {/* Main Split Workspace */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(min(300px, 100%), 1fr) minmax(min(420px, 100%), 1.8fr)', gap: '20px', alignItems: 'start' }}>
        {/* Left Column: Programs & Semesters List */}
        <div className="table-card" style={{ padding: '16px' }}>
          <div style={{ fontSize: '13px', fontWeight: 700, color: '#202020', marginBottom: '12px', paddingBottom: '8px', borderBottom: '1px solid #e2e5e9', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <School className="w-4 h-4 text-[#061B35]" />
            Programs &amp; Semesters ({rows ? rows.length : 0})
          </div>

          {!rows ? (
            <div style={{ padding: '30px', textAlign: 'center', color: '#888' }}>
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#061B35]" />
              <span>Loading programs...</span>
            </div>
          ) : rows.length === 0 ? (
            <div style={{ padding: '30px', textAlign: 'center', color: '#888' }}>
              <School className="w-8 h-8 mx-auto mb-2 opacity-40 text-slate-400" />
              <p>No programs match the current filter</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '72vh', overflowY: 'auto' }}>
              {rows.map((c) => {
                const isSel = selected?.id === c.id
                return (
                  <div
                    key={c.id}
                    onClick={() => setSelected(c)}
                    style={{
                      padding: '12px 14px',
                      borderRadius: '10px',
                      border: isSel ? '1.5px solid #061B35' : '1px solid rgba(6, 27, 53, 0.12)',
                      background: isSel ? '#061B35' : '#fff',
                      color: isSel ? '#fff' : '#222',
                      boxShadow: isSel ? 'inset 0 -3px 0 #E8B52D' : 'none',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'start', justifyContent: 'space-between', gap: '8px' }}>
                      <div>
                        <div style={{ fontWeight: 700, color: isSel ? '#FFFFFF' : '#061B35', fontSize: '14.5px' }}>
                          {c.name}
                        </div>
                        <div style={{ fontSize: '11px', color: isSel ? 'rgba(255,255,255,0.85)' : '#44474D', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', marginTop: '4px' }}>
                          <span style={{ padding: '1px 7px', background: isSel ? 'rgba(232,181,45,0.2)' : 'rgba(6,27,53,0.08)', color: isSel ? '#E8B52D' : '#061B35', borderRadius: '999px', fontWeight: 700 }}>
                            {c.semester}
                          </span>
                          <span>{c.academic_year}</span>
                          <span>• {c.shift || 'Morning'}</span>
                        </div>
                      </div>
                      {isAdmin && (
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button type="button" onClick={(e) => { e.stopPropagation(); setEditClassModal(c) }} title="Edit class" style={{ background: 'transparent', border: 'none', color: isSel ? '#E8B52D' : '#061B35', cursor: 'pointer', padding: '2px', minHeight: 'auto' }}>
                            <i className="fa-solid fa-pen-to-square"></i>
                          </button>
                          <button type="button" onClick={(e) => { e.stopPropagation(); delClass(c.id) }} title="Delete class" style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '2px', minHeight: 'auto' }}>
                            <i className="fa-solid fa-trash"></i>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Capacity Bar */}
                    <div style={{ marginTop: '8px', fontSize: '11px', color: isSel ? 'rgba(255,255,255,0.85)' : '#64748b' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                        <span>{c.class_teacher_name ? `CT: ${c.class_teacher_name}` : 'No Class Teacher'}</span>
                        <span style={{ fontWeight: 700 }}>{c.student_count}/{c.capacity} seats</span>
                      </div>
                      <div style={{ height: '5px', borderRadius: '999px', background: isSel ? 'rgba(255,255,255,0.2)' : '#e2e8f0', overflow: 'hidden' }}>
                        <div style={{ width: `${c.capacity_utilization}%`, height: '100%', background: c.is_full ? '#ef4444' : '#E8B52D' }} />
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Right Column: Selected Class Workspace */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {!selected ? (
            <div className="table-card" style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
              <BookOpen className="w-10 h-10 mx-auto mb-2 opacity-40 text-slate-400" />
              Select a program from the left to manage sections, subjects, teachers, and student rosters.
            </div>
          ) : (
            <>
              {/* Selected Class Overview Card */}
              <div className="filter-card" style={{ padding: '16px', background: '#fff' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <h5 style={{ margin: 0, color: '#061B35', fontSize: '18px', fontWeight: 800 }}>
                        {selected.name} — {selected.semester}
                      </h5>
                      <span className={`student-status-pill ${selected.status === 'archived' ? 'inactive' : 'active'}`}>
                        {selected.status || 'active'}
                      </span>
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '5px', display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                      <span><b>Session:</b> {selected.academic_year}</span>
                      <span><b>Shift:</b> {selected.shift || 'Morning'}</span>
                      <span><b>Room:</b> {selected.room || '—'}</span>
                      <span><b>Class Teacher:</b> {selected.class_teacher_name || 'Unassigned'}</span>
                      <span><b>Enrolled:</b> {selected.student_count} / {selected.capacity}</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {isAdmin && (
                      <>
                        <button type="button" className="btn-clear" onClick={() => setEditClassModal(selected)} style={{ minHeight: '34px', padding: '4px 12px', fontSize: '12px' }}>
                          <i className="fa-solid fa-pen-to-square mr-1"></i> Edit Class
                        </button>
                        <button type="button" className="btn-create" onClick={() => setPromoteModalOpen(true)} style={{ minHeight: '34px', padding: '4px 12px', fontSize: '12px' }}>
                          <i className="fa-solid fa-angles-up mr-1"></i> Promote Semester
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Workspace Tabs */}
                <div style={{ display: 'flex', gap: '8px', marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #e2e5e9', flexWrap: 'wrap' }}>
                  <button type="button" onClick={() => setRightTab('sections')} className={rightTab === 'sections' ? 'btn-show' : 'btn-clear'} style={{ minHeight: '34px', padding: '4px 14px', fontSize: '12.5px' }}>
                    <Layers className="w-3.5 h-3.5" /> Sections ({selected.sections?.length || 0})
                  </button>
                  <button type="button" onClick={() => setRightTab('subjects')} className={rightTab === 'subjects' ? 'btn-show' : 'btn-clear'} style={{ minHeight: '34px', padding: '4px 14px', fontSize: '12.5px' }}>
                    <BookOpen className="w-3.5 h-3.5" /> Subjects ({subjects.length})
                  </button>
                  <button type="button" onClick={() => setRightTab('students')} className={rightTab === 'students' ? 'btn-show' : 'btn-clear'} style={{ minHeight: '34px', padding: '4px 14px', fontSize: '12.5px' }}>
                    <Users className="w-3.5 h-3.5" /> Class Students ({selected.student_count})
                  </button>
                </div>
              </div>

              {/* TAB 1: Sections & Capacity */}
              {rightTab === 'sections' && (
                <div className="filter-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
                    <div style={{ fontWeight: 700, color: '#061B35' }}>Sections &amp; Seat Capacity</div>
                  </div>

                  {isAdmin && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px', marginBottom: '16px', padding: '12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', alignItems: 'end' }}>
                      <div className="form-group">
                        <label>Section Name *</label>
                        <input list="ggcc-sections" placeholder="Section A" value={secName} onChange={(e) => setSecName(e.target.value)} style={{ height: '36px' }} />
                      </div>
                      <div className="form-group">
                        <label>Capacity</label>
                        <input type="number" min="1" max="500" value={secCap} onChange={(e) => setSecCap(parseInt(e.target.value, 10) || 50)} style={{ height: '36px' }} />
                      </div>
                      <div className="form-group">
                        <label>Room</label>
                        <input placeholder="Room 101" value={secRoom} onChange={(e) => setSecRoom(e.target.value)} style={{ height: '36px' }} />
                      </div>
                      <div className="form-group">
                        <label>Shift</label>
                        <select value={secShift} onChange={(e) => setSecShift(e.target.value)} style={{ height: '36px' }}>
                          <option value="Morning">Morning</option>
                          <option value="Evening">Evening</option>
                        </select>
                      </div>
                      <button type="button" className="btn-create" onClick={addSection} style={{ minHeight: '36px', padding: '0 14px' }}>
                        + Add Section
                      </button>
                    </div>
                  )}

                  {!(selected.sections || []).length ? (
                    <div style={{ padding: '24px', textAlign: 'center', fontSize: '12.5px', color: '#64748b' }}>
                      No sections configured for this class yet.
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                      {selected.sections.map((s) => (
                        <div key={s.id} style={{ padding: '12px 14px', borderRadius: '8px', border: '1px solid rgba(6,27,53,0.14)', background: '#fff' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: '6px' }}>
                            <div>
                              <div style={{ fontWeight: 700, color: '#061B35', fontSize: '14px' }}>{s.name}</div>
                              <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '2px' }}>
                                {s.shift || 'Morning'} • {s.room || 'No Room'}
                              </div>
                            </div>
                            {isAdmin && (
                              <div style={{ display: 'flex', gap: '6px' }}>
                                <button type="button" onClick={() => setEditSectionModal(s)} title="Edit section" style={{ background: 'transparent', border: 'none', color: '#061B35', padding: 0, minHeight: 'auto' }}>
                                  <i className="fa-solid fa-pen-to-square"></i>
                                </button>
                                <button type="button" onClick={() => delSection(s.id)} title="Remove section" style={{ background: 'transparent', border: 'none', color: '#dc2626', padding: 0, minHeight: 'auto' }}>
                                  <i className="fa-solid fa-trash"></i>
                                </button>
                              </div>
                            )}
                          </div>
                          <div style={{ marginTop: '8px', fontSize: '11.5px', fontWeight: 700, color: '#061B35' }}>
                            Enrolled: {s.student_count} / {s.capacity}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: Subjects & Teacher Mapping */}
              {rightTab === 'subjects' && (
                <div className="filter-card">
                  <div style={{ fontWeight: 700, color: '#061B35', marginBottom: '12px' }}>Subject &amp; Teacher Mapping</div>

                  {isAdmin && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px', marginBottom: '16px', padding: '12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', alignItems: 'end' }}>
                      <div className="form-group">
                        <label>Subject Title *</label>
                        <input placeholder="e.g. Financial Accounting" value={subName} onChange={(e) => setSubName(e.target.value)} style={{ height: '36px' }} />
                      </div>
                      <div className="form-group">
                        <label>Code</label>
                        <input placeholder="ACC-101" value={subCode} onChange={(e) => setSubCode(e.target.value)} style={{ height: '36px' }} />
                      </div>
                      <div className="form-group">
                        <label>Credits</label>
                        <input type="number" min="1" max="12" value={subCredits} onChange={(e) => setSubCredits(parseInt(e.target.value, 10) || 3)} style={{ height: '36px' }} />
                      </div>
                      <div className="form-group">
                        <label>Type</label>
                        <select value={subType} onChange={(e) => setSubType(e.target.value)} style={{ height: '36px' }}>
                          <option value="core">Core</option>
                          <option value="elective">Elective</option>
                          <option value="practical">Practical</option>
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Subject Teacher</label>
                        <select value={subTeacherId} onChange={(e) => setSubTeacherId(e.target.value)} style={{ height: '36px' }}>
                          <option value="">- Optional Teacher -</option>
                          {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                        </select>
                      </div>
                      <button type="button" className="btn-create" onClick={addSubject} style={{ minHeight: '36px', padding: '0 14px' }}>
                        + Add Subject
                      </button>
                    </div>
                  )}

                  {!subjects.length ? (
                    <div style={{ padding: '24px', textAlign: 'center', fontSize: '12.5px', color: '#64748b' }}>
                      No subjects mapped to this semester yet.
                    </div>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ minWidth: '580px' }}>
                        <thead>
                          <tr>
                            <th>Subject</th>
                            <th>Code</th>
                            <th>Credits / Type</th>
                            <th>Assigned Teachers &amp; Load</th>
                            {isAdmin && <th style={{ textAlign: 'center' }}>Actions</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {subjects.map((s) => (
                            <tr key={s.id}>
                              <td style={{ fontWeight: 700, color: '#061B35' }}>{s.name}</td>
                              <td style={{ fontFamily: 'monospace' }}>{s.code || '—'}</td>
                              <td>
                                {s.credit_hours} Cr • <span style={{ textTransform: 'capitalize', fontWeight: 600 }}>{s.subject_type || 'core'}</span>
                              </td>
                              <td style={{ fontSize: '12px' }}>
                                {s.teachers?.length ? s.teachers.join(', ') : 'Unassigned'}
                                {s.lecture_count > 0 && ` (${s.lecture_count} lec/wk)`}
                              </td>
                              {isAdmin && (
                                <td style={{ textAlign: 'center' }}>
                                  <div className="action-buttons" style={{ justifyContent: 'center' }}>
                                    <button type="button" onClick={() => setEditSubjectModal(s)} title="Edit subject" style={{ color: '#061B35' }}>
                                      <i className="fa-solid fa-pen-to-square"></i>
                                    </button>
                                    <button type="button" onClick={() => delSubject(s.id)} title="Remove subject" style={{ color: '#dc2626' }}>
                                      <i className="fa-solid fa-trash"></i>
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: Class-wise Student Roster & Assignment */}
              {rightTab === 'students' && (
                <div className="table-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', flex: 1 }}>
                      <input
                        type="search"
                        placeholder="Search student name or roll no..."
                        value={rosterSearch}
                        onChange={(e) => setRosterSearch(e.target.value)}
                        style={{ maxWidth: '220px', height: '36px' }}
                      />
                      <select value={rosterSecFilter} onChange={(e) => setRosterSecFilter(e.target.value)} style={{ maxWidth: '180px', height: '36px' }}>
                        <option value="">All Sections</option>
                        {(selected.sections || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button type="button" className="btn-print" onClick={() => window.print()} style={{ minHeight: '36px', padding: '4px 12px', fontSize: '12px' }}>
                        <i className="fa-solid fa-print mr-1"></i> Print Roster
                      </button>
                      {canEnroll && (
                        <button type="button" className="btn-create" onClick={() => setEnrollModalOpen(true)} style={{ minHeight: '36px', padding: '4px 14px', fontSize: '12px' }}>
                          <i className="fa-solid fa-user-plus mr-1"></i> Assign Students
                        </button>
                      )}
                    </div>
                  </div>

                  {loadingRoster ? (
                    <div style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>Loading class students...</div>
                  ) : classStudents.length === 0 ? (
                    <div style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>
                      No students enrolled in this class/section yet.
                    </div>
                  ) : (
                    <table style={{ minWidth: '580px' }}>
                      <thead>
                        <tr>
                          <th>Roll No.</th>
                          <th>Adm No.</th>
                          <th>Student Name</th>
                          <th>Section</th>
                          <th>Phone</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {classStudents.map((st) => (
                          <tr key={st.id}>
                            <td style={{ fontFamily: 'monospace', fontWeight: 700, color: '#061B35' }}>{st.roll_number}</td>
                            <td style={{ fontFamily: 'monospace', fontSize: '11.5px', color: '#64748b' }}>{st.admission_number || '—'}</td>
                            <td><b>{st.full_name}</b><div style={{ fontSize: '11px', color: '#64748b' }}>{st.email}</div></td>
                            <td>{st.section_name || '—'}</td>
                            <td style={{ fontFamily: 'monospace', fontSize: '11.5px' }}>{st.phone || '—'}</td>
                            <td><span className={`student-status-pill ${st.student_status || 'active'}`}>{st.student_status || 'active'}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Edit Class Modal */}
      {editClassModal && (
        <EditClassModal
          cls={editClassModal}
          teachers={teachers}
          onClose={() => setEditClassModal(null)}
          onSaved={() => { setEditClassModal(null); load() }}
        />
      )}

      {/* Edit Section Modal */}
      {editSectionModal && (
        <EditSectionModal
          section={editSectionModal}
          onClose={() => setEditSectionModal(null)}
          onSaved={() => { setEditSectionModal(null); load() }}
        />
      )}

      {/* Edit Subject Modal */}
      {editSubjectModal && (
        <EditSubjectModal
          subject={editSubjectModal}
          teachers={teachers}
          onClose={() => setEditSubjectModal(null)}
          onSaved={() => { setEditSubjectModal(null); loadSelectedDetails() }}
        />
      )}

      {/* Assign / Enroll Students Modal */}
      {enrollModalOpen && selected && (
        <EnrollStudentsModal
          cls={selected}
          onClose={() => setEnrollModalOpen(false)}
          onSuccess={() => { setEnrollModalOpen(false); load(); loadSelectedDetails() }}
        />
      )}

      {/* Promote Semester Modal */}
      {promoteModalOpen && selected && (
        <PromoteSemesterModal
          fromClass={selected}
          allClasses={rows || []}
          onClose={() => setPromoteModalOpen(false)}
          onSuccess={(toId) => { setPromoteModalOpen(false); load(toId) }}
        />
      )}
    </div>
  )
}

function EditClassModal({ cls, teachers, onClose, onSaved }) {
  const toast = useToast()
  const [f, setF] = useState({
    name: cls.name || '',
    semester: cls.semester || 'Semester 1',
    academic_year: cls.academic_year || '',
    program_type: cls.program_type || 'degree',
    shift: cls.shift || 'Morning',
    capacity: cls.capacity || 60,
    room: cls.room || '',
    class_teacher_id: cls.class_teacher_id || '',
    status: cls.status || 'active',
  })
  const upd = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    try {
      await api.put(`/classes/${cls.id}`, { ...f, class_teacher_id: f.class_teacher_id || null })
      toast.success('Class details updated')
      onSaved()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update class')
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h4><i className="fa-solid fa-school mr-2"></i>Edit Class &amp; Teacher Assignment</h4>
          <button type="button" onClick={onClose} title="Close"><i className="fa-solid fa-xmark"></i></button>
        </div>
        <form onSubmit={submit}>
          <div className="modal-body">
            <div className="form-group"><label>Program Name *</label><input required value={f.name} onChange={upd('name')} /></div>
            <div className="form-group"><label>Semester / Term *</label><select value={f.semester} onChange={upd('semester')}>{SEMESTERS.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
            <div className="form-group"><label>Academic Session *</label><input required value={f.academic_year} onChange={upd('academic_year')} /></div>
            <div className="form-group">
              <label>Class Teacher</label>
              <select value={f.class_teacher_id} onChange={upd('class_teacher_id')}>
                <option value="">- Unassigned -</option>
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
            </div>
            <div className="form-group"><label>Capacity *</label><input type="number" min="1" max="2000" required value={f.capacity} onChange={upd('capacity')} /></div>
            <div className="form-group"><label>Room</label><input value={f.room} onChange={upd('room')} /></div>
            <div className="form-group">
              <label>Shift</label>
              <select value={f.shift} onChange={upd('shift')}><option value="Morning">Morning</option><option value="Evening">Evening</option><option value="Both">Both</option></select>
            </div>
            <div className="form-group">
              <label>Status</label>
              <select value={f.status} onChange={upd('status')}><option value="active">Active</option><option value="archived">Archived</option></select>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn-clear" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-create">Save Changes</button>
          </div>
        </form>
      </div>
    </div>
  )
}

function EditSectionModal({ section, onClose, onSaved }) {
  const toast = useToast()
  const [f, setF] = useState({ name: section.name, capacity: section.capacity || 50, room: section.room || '', shift: section.shift || 'Morning' })
  async function submit(e) {
    e.preventDefault()
    try {
      await api.put(`/classes/sections/${section.id}`, f)
      toast.success('Section updated')
      onSaved()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update section')
    }
  }
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h4>Edit Section</h4>
          <button type="button" onClick={onClose}><i className="fa-solid fa-xmark"></i></button>
        </div>
        <form onSubmit={submit}>
          <div className="modal-body">
            <div className="form-group"><label>Section Name *</label><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div className="form-group"><label>Capacity *</label><input type="number" min="1" max="500" required value={f.capacity} onChange={(e) => setF({ ...f, capacity: parseInt(e.target.value, 10) || 50 })} /></div>
            <div className="form-group"><label>Room</label><input value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })} /></div>
            <div className="form-group"><label>Shift</label><select value={f.shift} onChange={(e) => setF({ ...f, shift: e.target.value })}><option value="Morning">Morning</option><option value="Evening">Evening</option></select></div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn-clear" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-create">Save Section</button>
          </div>
        </form>
      </div>
    </div>
  )
}

function EditSubjectModal({ subject, teachers, onClose, onSaved }) {
  const toast = useToast()
  const [f, setF] = useState({
    name: subject.name || '',
    code: subject.code || '',
    credit_hours: subject.credit_hours || 3,
    subject_type: subject.subject_type || 'core',
    teacher_id: subject.teacher_id || '',
  })
  async function submit(e) {
    e.preventDefault()
    try {
      await api.put(`/classes/subjects/${subject.id}`, { ...f, teacher_id: f.teacher_id || null })
      toast.success('Subject updated')
      onSaved()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update subject')
    }
  }
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h4>Edit Subject Mapping</h4>
          <button type="button" onClick={onClose}><i className="fa-solid fa-xmark"></i></button>
        </div>
        <form onSubmit={submit}>
          <div className="modal-body">
            <div className="form-group"><label>Subject Title *</label><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div className="form-group"><label>Subject Code</label><input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></div>
            <div className="form-group"><label>Credit Hours</label><input type="number" min="1" max="12" value={f.credit_hours} onChange={(e) => setF({ ...f, credit_hours: parseInt(e.target.value, 10) || 3 })} /></div>
            <div className="form-group"><label>Type</label><select value={f.subject_type} onChange={(e) => setF({ ...f, subject_type: e.target.value })}><option value="core">Core</option><option value="elective">Elective</option><option value="practical">Practical</option></select></div>
            <div className="form-group full-width">
              <label>Assigned Teacher</label>
              <select value={f.teacher_id} onChange={(e) => setF({ ...f, teacher_id: e.target.value })}>
                <option value="">- Unassigned -</option>
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn-clear" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-create">Save Subject</button>
          </div>
        </form>
      </div>
    </div>
  )
}

function EnrollStudentsModal({ cls, onClose, onSuccess }) {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [students, setStudents] = useState([])
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [sectionId, setSectionId] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const q = new URLSearchParams({ limit: '50', page: '1' })
    if (search.trim()) q.set('search', search.trim())
    api.get(`/students?${q}`).then((r) => {
      setStudents(Array.isArray(r.data) ? r.data : (r.data?.data || []))
    }).catch(() => {})
  }, [search])

  function toggle(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function submit(e) {
    e.preventDefault()
    if (!selectedIds.size) {
      toast.error('Select at least one student')
      return
    }
    setSaving(true)
    try {
      const { data } = await api.post(`/classes/${cls.id}/enroll-students`, {
        student_ids: Array.from(selectedIds),
        section_id: sectionId ? parseInt(sectionId, 10) : null,
      })
      toast.success(`Assigned ${data.count} student(s) to ${cls.name} (${cls.semester})`)
      onSuccess()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Enrollment failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" style={{ maxWidth: '680px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h4>Assign Students to {cls.name} ({cls.semester})</h4>
          <button type="button" onClick={onClose}><i className="fa-solid fa-xmark"></i></button>
        </div>
        <form onSubmit={submit}>
          <div style={{ padding: '16px 20px', display: 'grid', gap: '12px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div className="form-group">
                <label>Search Student</label>
                <input type="search" placeholder="Name or Roll No..." value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Target Section (Optional)</label>
                <select value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
                  <option value="">- No Specific Section -</option>
                  {(cls.sections || []).map((s) => <option key={s.id} value={s.id}>{s.name} ({s.student_count}/{s.capacity})</option>)}
                </select>
              </div>
            </div>

            <div style={{ maxHeight: '260px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '8px' }}>
              {students.map((st) => (
                <label key={st.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '6px 8px', borderBottom: '1px solid #f1f5f9', cursor: 'pointer', margin: 0 }}>
                  <input type="checkbox" checked={selectedIds.has(st.id)} onChange={() => toggle(st.id)} style={{ width: '16px', height: '16px' }} />
                  <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#061B35' }}>{st.roll_number}</span>
                  <span style={{ flex: 1 }}>{st.full_name}</span>
                  <span style={{ fontSize: '11px', color: '#64748b' }}>{st.class_name || 'Unassigned'}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn-clear" onClick={onClose}>Cancel</button>
            <button type="submit" disabled={saving} className="btn-create">
              {saving ? 'Assigning...' : `Assign ${selectedIds.size} Student(s)`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function PromoteSemesterModal({ fromClass, allClasses, onClose, onSuccess }) {
  const toast = useToast()
  const targets = allClasses.filter((c) => c.id !== fromClass.id)
  const [targetId, setTargetId] = useState(targets[0]?.id ? String(targets[0].id) : '')
  const [targetSecId, setTargetSecId] = useState('')
  const [saving, setSaving] = useState(false)

  const targetCls = targets.find((c) => String(c.id) === String(targetId))

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    try {
      const { data } = await api.post(`/classes/${fromClass.id}/promote`, {
        target_class_id: parseInt(targetId, 10),
        target_section_id: targetSecId ? parseInt(targetSecId, 10) : null,
      })
      toast.success(`Promoted ${data.promoted} student(s) to ${targetCls?.name} (${targetCls?.semester})`)
      onSuccess(parseInt(targetId, 10))
    } catch (err) {
      toast.error(err.response?.data?.error || 'Promotion failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" style={{ maxWidth: '500px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h4>Promote Semester Roster</h4>
          <button type="button" onClick={onClose}><i className="fa-solid fa-xmark"></i></button>
        </div>
        <form onSubmit={submit}>
          <div className="modal-body" style={{ gridTemplateColumns: '1fr' }}>
            <div style={{ padding: '10px 12px', background: '#f8fafc', borderRadius: '8px', fontSize: '13px' }}>
              Promote active students from <b>{fromClass.name} ({fromClass.semester})</b> into the next semester/class.
            </div>
            <div className="form-group">
              <label>Target Class &amp; Semester *</label>
              <select required value={targetId} onChange={(e) => { setTargetId(e.target.value); setTargetSecId('') }}>
                {targets.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.semester}) — {c.student_count}/{c.capacity}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Target Section (Optional)</label>
              <select value={targetSecId} onChange={(e) => setTargetSecId(e.target.value)}>
                <option value="">- Optional Section -</option>
                {(targetCls?.sections || []).map((s) => <option key={s.id} value={s.id}>{s.name} ({s.student_count}/{s.capacity})</option>)}
              </select>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn-clear" onClick={onClose}>Cancel</button>
            <button type="submit" disabled={saving || !targetId} className="btn-create">{saving ? 'Promoting...' : 'Promote Students'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}
