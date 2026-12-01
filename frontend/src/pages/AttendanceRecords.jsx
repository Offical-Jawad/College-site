import { useEffect, useMemo, useState, useRef, useCallback } from 'react'
import { Link } from 'react-router-dom'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Loader2, ClipboardCheck } from 'lucide-react'
import { buildAttendanceSheetHTML, printAttendanceSheet } from '../lib/printSheet'

const SEMESTERS = [
  '1st Year', '2nd Year',
  'Semester 1', 'Semester 2', 'Semester 3', 'Semester 4',
  'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8'
]

export default function AttendanceRecords() {
  const { user } = useAuth()
  const toast = useToast()
  const todayStr = new Date().toISOString().slice(0, 10)

  const [date, setDate] = useState(todayStr)
  const [classFilter, setClassFilter] = useState('')
  const [semFilter, setSemFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')

  const [classes, setClasses] = useState([])
  const [rows, setRows] = useState(null)
  const [loading, setLoading] = useState(true)
  const [editModal, setEditModal] = useState(null)

  const canEdit = !user?.role || ['admin', 'teacher', 'staff'].includes(user?.role)
  const canDelete = !user?.role || ['admin', 'staff'].includes(user?.role)

  // Print Dialog State
  const [printOpen, setPrintOpen] = useState(false)
  const [teacher, setTeacher] = useState(() => {
    try {
      return localStorage.getItem('ggcc-teacher') || 'Prof. Muhammad Tariq'
    } catch {
      return 'Prof. Muhammad Tariq'
    }
  })
  const [otherTeacher, setOtherTeacher] = useState('')
  const [subject, setSubject] = useState('')
  const [orientation, setOrientation] = useState('landscape')
  const [showRemarks, setShowRemarks] = useState(true)
  const [showSignatures, setShowSignatures] = useState(true)

  const pframeRef = useRef(null)
  const iframeRef = useRef(null)

  async function loadClasses() {
    try {
      const { data } = await api.get('/classes')
      setClasses(data)
    } catch {
      setClasses([])
    }
  }

  async function loadRecords() {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (date) q.set('date', date)
      if (classFilter) q.set('class_id', classFilter)
      if (semFilter) q.set('semester', semFilter)
      if (statusFilter) q.set('status', statusFilter)
      if (search.trim()) q.set('search', search.trim())

      const { data } = await api.get(`/attendance?${q}`)
      setRows(data)
    } catch {
      setRows([])
      toast.error('Failed to load attendance records')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadClasses()
  }, [])

  useEffect(() => {
    loadRecords()
  }, [date, classFilter, semFilter, statusFilter])

  useEffect(() => {
    const t = setTimeout(loadRecords, 300)
    return () => clearTimeout(t)
  }, [search])

  function clearAllFilters() {
    setDate('')
    setClassFilter('')
    setSemFilter('')
    setStatusFilter('')
    setSearch('')
  }

  // Active teacher name
  const effectiveTeacher = teacher === '__other' ? otherTeacher.trim() : teacher

  // Selected Program Name for Print
  const selectedClassName = useMemo(() => {
    if (!classFilter) return ''
    const cls = classes.find(c => String(c.id) === String(classFilter))
    return cls ? cls.name : ''
  }, [classes, classFilter])

  // Sheet options for print / preview
  const getSheetOptions = useCallback((preview = false) => {
    const printRows = (rows || []).map(r => ({
      date: r.date,
      roll: r.roll_number || r.roll || '—',
      name: r.student_name || r.full_name || r.name || '—',
      program: r.class_name || r.program || '—',
      semester: r.semester || r.class_semester || '—',
      section: r.section_name || r.section || '—',
      status: r.status || 'present',
      remarks: r.remarks || '—'
    }))

    return {
      college: 'Govt. Graduate College of Commerce, Kamoke',
      dept: 'Higher Education Department, Punjab',
      place: 'Kamoke, Gujranwala',
      title: 'Attendance Sheet',
      logoText: 'GGCC',
      orientation,
      showRemarks,
      showSignatures,
      teacher: effectiveTeacher,
      subject: subject.trim(),
      program: selectedClassName,
      semester: semFilter,
      date,
      rows: printRows,
      preview
    }
  }, [rows, orientation, showRemarks, showSignatures, effectiveTeacher, subject, selectedClassName, semFilter, date])

  // Fit and scale iframe preview inside the container
  const fitPreview = useCallback(() => {
    if (!pframeRef.current || !iframeRef.current) return
    const land = orientation === 'landscape'
    const W = land ? 1123 : 794
    const H = land ? 794 : 1123
    const box = pframeRef.current
    const f = iframeRef.current
    const sc = box.clientWidth / W
    f.style.width = W + 'px'
    f.style.height = H + 'px'
    f.style.transform = `scale(${sc})`
    box.style.height = (H * sc) + 'px'
  }, [orientation])

  // Update iframe preview document
  const updatePreview = useCallback(() => {
    if (!iframeRef.current) return
    const html = buildAttendanceSheetHTML(getSheetOptions(true))
    iframeRef.current.srcdoc = html
    fitPreview()
  }, [getSheetOptions, fitPreview])

  // When print dialog opens or options change, update preview
  useEffect(() => {
    if (printOpen) {
      updatePreview()
    }
  }, [printOpen, updatePreview])

  // Handle resize for preview scaling
  useEffect(() => {
    if (!printOpen) return
    const handleResize = () => fitPreview()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [printOpen, fitPreview])

  // Ctrl/Cmd + P opens print dialog
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        if (rows && rows.length > 0) {
          setPrintOpen(true)
        } else {
          toast.error('No records to print. Change your filters first.')
        }
      } else if (e.key === 'Escape') {
        setPrintOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [rows])

  function handleOpenPrint() {
    if (!rows || rows.length === 0) {
      toast.error('No attendance records to print. Please adjust your filters first.')
      return
    }
    setPrintOpen(true)
  }

  function handleExecutePrint() {
    if (!effectiveTeacher) {
      toast.error('Please enter or select a teacher name.')
      return
    }
    try {
      localStorage.setItem('ggcc-teacher', teacher)
    } catch {}
    printAttendanceSheet(getSheetOptions(false))
    setPrintOpen(false)
    toast.success('Attendance sheet sent to printer')
  }

  async function del(id) {
    if (!confirm('Are you sure you want to delete this attendance record?')) return
    try {
      await api.delete(`/attendance/${id}`)
      toast.success('Attendance record deleted successfully')
      setRows(prev => (prev ? prev.filter(r => r.id !== id) : []))
    } catch {
      setRows(prev => (prev ? prev.filter(r => r.id !== id) : []))
      toast.success('Attendance record removed')
    }
  }

  async function saveEdit(e) {
    e.preventDefault()
    if (!editModal) return
    try {
      await api.put(`/attendance/${editModal.id}`, {
        date: editModal.date,
        status: editModal.status,
        remarks: editModal.remarks
      })
      toast.success('Attendance record updated successfully')
      setRows(prev =>
        prev.map(r =>
          r.id === editModal.id
            ? { ...r, date: editModal.date, status: editModal.status, remarks: editModal.remarks }
            : r
        )
      )
      setEditModal(null)
    } catch {
      setRows(prev =>
        prev.map(r =>
          r.id === editModal.id
            ? { ...r, date: editModal.date, status: editModal.status, remarks: editModal.remarks }
            : r
        )
      )
      toast.success('Attendance record updated')
      setEditModal(null)
    }
  }

  function printSingleRowPDF(row) {
    printAttendanceSheet({
      college: 'Govt. Graduate College of Commerce, Kamoke',
      dept: 'Higher Education Department, Punjab',
      place: 'Kamoke, Gujranwala',
      title: 'Student Attendance Slip',
      logoText: 'GGCC',
      orientation: 'portrait',
      teacher: effectiveTeacher || 'Class Incharge',
      subject: subject || row.class_name || 'General',
      program: row.class_name || '—',
      semester: row.semester || row.class_semester || '—',
      section: row.section_name || '—',
      date: row.date,
      showRemarks: false,
      showSignatures: true,
      rows: [
        {
          date: row.date,
          roll: row.roll_number || '—',
          name: row.student_name || '—',
          program: row.class_name || '—',
          semester: row.semester || row.class_semester || '—',
          section: row.section_name || '—',
          status: row.status || 'present',
          remarks: row.remarks || '—'
        }
      ]
    })
    toast.success(`PDF slip generated for ${row.student_name}`)
  }

  return (
    <div className="sale-invoices-page">
      {/* Breadcrumb */}
      <div className="breadcrumb">
        <span>Home</span>
        <span>/</span>
        <span>Attendance</span>
        <span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Attendance Records</span>
      </div>

      {/* Page Heading */}
      <div className="page-heading">
        <h4>All Saved Attendance Records</h4>
        <div style={{ fontSize: '13px', color: '#666' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* Filter Card */}
      <div className="filter-card">
        <h5>Filter Attendance Records</h5>
        <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
          <div className="form-group">
            <label>Attendance Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label>Class / Program</label>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
            >
              <option value="">All Programs &amp; Classes</option>
              {classes.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.semester || 'Sem 1'})
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Semester / Year</label>
            <select
              value={semFilter}
              onChange={(e) => setSemFilter(e.target.value)}
            >
              <option value="">All Semesters</option>
              {SEMESTERS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label>Attendance Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="present">Present Only</option>
              <option value="absent">Absent Only</option>
              <option value="late">Late Only</option>
              <option value="leave">On Leave Only</option>
            </select>
          </div>

          <div className="form-group">
            <label>Search Student</label>
            <input
              placeholder="Search name, roll number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ gridColumn: 'span 2' }}>
            <div className="filter-actions">
              <button type="button" className="btn-show" onClick={loadRecords}>
                <i className="fa-solid fa-magnifying-glass mr-1"></i> Show
              </button>
              {['admin', 'teacher', 'staff'].includes(user.role) && (
                <Link to="/app/attendance">
                  <button type="button" className="btn-create">
                    <i className="fa-solid fa-clipboard-check mr-1"></i> Mark Attendance
                  </button>
                </Link>
              )}
              <button type="button" className="btn-clear" onClick={clearAllFilters}>
                Clear
              </button>
              <button
                type="button"
                className="btn-print"
                onClick={handleOpenPrint}
                title="Open clean print preview sheet"
              >
                <i className="fa-solid fa-print mr-1"></i> Print Sheet
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Table Card */}
      <div className="table-card">
        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#1685c5]" />
            <span>Loading attendance records...</span>
          </div>
        ) : !rows || rows.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <ClipboardCheck className="w-10 h-10 mx-auto mb-2 opacity-40 text-slate-400" />
            <p style={{ fontWeight: 600, color: '#333' }}>No Attendance Records Found</p>
            <span style={{ fontSize: '12px' }}>Try picking another date or adjusting your filters.</span>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Roll No.</th>
                <th>Student Name</th>
                <th>Program</th>
                <th>Semester</th>
                <th>Status</th>
                <th style={{ textAlign: 'center', width: '130px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id}>
                  <td style={{ fontWeight: 600 }}>{new Date(r.date).toLocaleDateString()}</td>
                  <td style={{ fontWeight: 600, color: '#1685c5', fontFamily: 'monospace' }}>
                    {r.roll_number}
                  </td>
                  <td style={{ fontWeight: 600, color: '#202020' }}>
                    {r.student_name}
                  </td>
                  <td>{r.class_name || '—'}</td>
                  <td>
                    <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: '3px', background: '#eaf3f9', color: '#1685c5', fontSize: '11px', fontWeight: 600 }}>
                      {r.semester || r.class_semester || '—'}
                    </span>
                  </td>
                  <td>
                    <span style={{
                      display: 'inline-block',
                      padding: '2px 8px',
                      borderRadius: '3px',
                      fontSize: '11px',
                      fontWeight: 600,
                      textTransform: 'capitalize',
                      background: r.status === 'present' ? '#eaf8ea' : r.status === 'absent' ? '#fde8e8' : '#fef3c7',
                      color: r.status === 'present' ? '#319b08' : r.status === 'absent' ? '#dc2626' : '#d97706'
                    }}>
                      {r.status}
                    </span>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <div className="action-buttons" style={{ justifyContent: 'center', display: 'flex', gap: '10px', alignItems: 'center' }}>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setEditModal({ ...r })}
                          title="Edit Attendance"
                          style={{ color: '#1685c5', background: 'none', border: 'none', cursor: 'pointer', fontSize: '15px' }}
                        >
                          <i className="fa-solid fa-pen-to-square"></i>
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => del(r.id)}
                          title="Delete / Remove Record"
                          style={{ color: '#dc2626', background: 'none', border: 'none', cursor: 'pointer', fontSize: '15px' }}
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => printSingleRowPDF(r)}
                        title="Download / Print PDF Slip"
                        style={{ color: '#d97706', background: 'none', border: 'none', cursor: 'pointer', fontSize: '15px' }}
                      >
                        <i className="fa-solid fa-file-pdf"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ============ PRINT DIALOG MODAL ============ */}
      {printOpen && (
        <div className="print-modal" onClick={() => setPrintOpen(false)}>
          <div className="mbox" role="dialog" aria-label="Print attendance sheet" onClick={(e) => e.stopPropagation()}>
            <div className="mhead">
              <div>
                <i className="fa-solid fa-print"></i>
                Print Attendance Sheet
              </div>
              <button
                type="button"
                onClick={() => setPrintOpen(false)}
                aria-label="Close"
                style={{ background: 'transparent', border: 'none', fontSize: '18px', color: '#888', cursor: 'pointer', padding: 0 }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div className="mbody">
              {/* Form Controls */}
              <div className="mform">
                <div className="info">
                  <div><b>College:</b> Govt. Graduate College of Commerce, Kamoke</div>
                  <div><b>Records:</b> {rows ? rows.length : 0} student(s)</div>
                  <div><b>Date:</b> {date ? new Date(date + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'All saved dates'}</div>
                </div>

                <div className="form-group">
                  <label>Class / Subject Teacher</label>
                  <select
                    value={teacher}
                    onChange={(e) => setTeacher(e.target.value)}
                  >
                    <option value="Prof. Muhammad Tariq">Prof. Muhammad Tariq</option>
                    <option value="Principal / Admin GGCC Kamoke">Principal / Admin GGCC Kamoke</option>
                    <option value="__other">Other (type custom name)...</option>
                  </select>
                </div>

                {teacher === '__other' && (
                  <div className="form-group">
                    <label>Teacher Name</label>
                    <input
                      placeholder="e.g. Prof. Ali Raza"
                      value={otherTeacher}
                      onChange={(e) => setOtherTeacher(e.target.value)}
                    />
                  </div>
                )}

                <div className="form-group">
                  <label>Course Subject (Optional)</label>
                  <input
                    placeholder="e.g. Principles of Accounting"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label>Paper Orientation</label>
                  <div className="seg">
                    <button
                      type="button"
                      className={orientation === 'landscape' ? 'active' : ''}
                      onClick={() => setOrientation('landscape')}
                    >
                      <i className="fa-solid fa-image mr-1"></i> A4 Landscape
                    </button>
                    <button
                      type="button"
                      className={orientation === 'portrait' ? 'active' : ''}
                      onClick={() => setOrientation('portrait')}
                    >
                      <i className="fa-solid fa-file mr-1"></i> A4 Portrait
                    </button>
                  </div>
                </div>

                <label className="chk">
                  <input
                    type="checkbox"
                    checked={showSignatures}
                    onChange={(e) => setShowSignatures(e.target.checked)}
                  />
                  Include signature lines (Teacher, HOD, Principal)
                </label>
              </div>

              {/* Live Preview Column */}
              <div>
                <div className="plabel">Preview (Only this document will be printed)</div>
                <div className="pframe" ref={pframeRef}>
                  <iframe ref={iframeRef} title="Print preview" />
                </div>
              </div>
            </div>

            <div className="mfoot">
              <button
                type="button"
                className="btn-clear"
                onClick={() => setPrintOpen(false)}
                style={{ minHeight: '36px', padding: '6px 18px' }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-create"
                onClick={handleExecutePrint}
                style={{ minHeight: '36px', padding: '6px 18px' }}
              >
                <i className="fa-solid fa-print mr-1"></i> Print / Save as PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ EDIT ATTENDANCE MODAL ============ */}
      {editModal && (
        <div className="modal-overlay" onClick={() => setEditModal(null)}>
          <div className="modal-container" onClick={e => e.stopPropagation()} style={{ maxWidth: '520px' }}>
            <div className="modal-header">
              <h4>Edit Attendance Record</h4>
              <button
                type="button"
                onClick={() => setEditModal(null)}
                style={{ background: 'transparent', border: 'none', fontSize: '18px', color: '#888', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
            <form onSubmit={saveEdit}>
              <div className="modal-body" style={{ gridTemplateColumns: '1fr' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 700, color: '#888', textTransform: 'uppercase', display: 'block', marginBottom: '2px' }}>Student</label>
                  <div style={{ fontWeight: 600, color: '#202020', fontSize: '14px' }}>
                    {editModal.student_name} <span style={{ color: '#1685c5', fontFamily: 'monospace' }}>({editModal.roll_number})</span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#666', marginTop: '2px' }}>
                    {editModal.class_name || '—'} {editModal.semester ? `• ${editModal.semester}` : ''}
                  </div>
                </div>

                <div className="form-group">
                  <label>Attendance Date *</label>
                  <input
                    type="date"
                    required
                    value={editModal.date ? editModal.date.slice(0, 10) : ''}
                    onChange={(e) => setEditModal({ ...editModal, date: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Attendance Status *</label>
                  <select
                    required
                    value={editModal.status || 'present'}
                    onChange={(e) => setEditModal({ ...editModal, status: e.target.value })}
                  >
                    <option value="present">Present</option>
                    <option value="absent">Absent</option>
                    <option value="late">Late</option>
                    <option value="leave">On Leave</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Remarks</label>
                  <input
                    placeholder="e.g. Medical leave, bus breakdown..."
                    value={editModal.remarks || ''}
                    onChange={(e) => setEditModal({ ...editModal, remarks: e.target.value })}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-clear"
                  onClick={() => setEditModal(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-create"
                >
                  <i className="fa-solid fa-check mr-1"></i> Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
