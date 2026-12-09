import { useEffect, useMemo, useState, useRef, useCallback } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Loader2, ClipboardCheck } from 'lucide-react'
import { buildAttendanceSheetHTML, printAttendanceSheet } from '../lib/printSheet'

export default function Attendance() {
  const { user } = useAuth()
  const toast = useToast()
  const canMark = ['admin', 'teacher', 'staff'].includes(user.role)
  const [classes, setClasses] = useState([])
  const [subjects, setSubjects] = useState([])
  const [classId, setClassId] = useState('')
  const [sectionId, setSectionId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [students, setStudents] = useState([])
  const [marks, setMarks] = useState({})
  const [alreadyMarkedCount, setAlreadyMarkedCount] = useState(0)
  const [preventDuplicate, setPreventDuplicate] = useState(false)
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(false)

  // Print Dialog State
  const [printOpen, setPrintOpen] = useState(false)
  const [printType, setPrintType] = useState('marked') // 'marked' | 'blank'
  const [teacher, setTeacher] = useState(() => {
    try {
      const saved = localStorage.getItem('ggcc-teacher')
      if (saved && saved !== 'Prof. Muhammad Tariq') return saved
      return user?.name || 'Principal / Admin GGCC Kamoke'
    } catch {
      return user?.name || 'Principal / Admin GGCC Kamoke'
    }
  })
  const [otherTeacher, setOtherTeacher] = useState('')
  const [subject, setSubject] = useState('')
  const [period, setPeriod] = useState('')
  const [orientation, setOrientation] = useState('landscape')
  const [showSignatures, setShowSignatures] = useState(true)

  const pframeRef = useRef(null)
  const iframeRef = useRef(null)

  useEffect(() => {
    if (canMark) api.get('/classes').then((r) => setClasses(r.data || []))
  }, [canMark])

  useEffect(() => {
    if (canMark && classId) {
      api.get(`/classes/${classId}/subjects`).then((r) => setSubjects(r.data || [])).catch(() => setSubjects([]))
    } else {
      setSubjects([])
    }
  }, [canMark, classId])

  const loadStudents = useCallback(async () => {
    if (!classId) return
    setLoading(true)
    try {
      const sq = new URLSearchParams({ class_id: classId })
      if (sectionId) sq.set('section_id', sectionId)
      const { data: studs } = await api.get(`/students?${sq}`)
      const list = Array.isArray(studs) ? studs : (studs.data || [])
      setStudents(list)

      const aq = new URLSearchParams({ class_id: classId, date, subject_id: subjectId || 'daily' })
      if (sectionId) aq.set('section_id', sectionId)
      const { data: att } = await api.get(`/attendance?${aq}`)
      const attList = Array.isArray(att) ? att : (att.data || [])

      const m = {}
      let existingCnt = 0
      attList.forEach((a) => {
        existingCnt++
        m[a.student_id] = { status: a.status, remarks: a.remarks || '' }
      })
      setAlreadyMarkedCount(existingCnt)
      list.forEach((s) => {
        if (!m[s.id]) m[s.id] = { status: 'present', remarks: '' }
      })
      setMarks(m)
    } catch {
      toast.error('Failed to load class attendance')
    } finally {
      setLoading(false)
    }
  }, [classId, sectionId, subjectId, date, toast])

  useEffect(() => {
    if (canMark && classId) loadStudents()
  }, [canMark, classId, loadStudents])

  useEffect(() => {
    if (user.role === 'student') api.get('/attendance').then((r) => setRecords(Array.isArray(r.data) ? r.data : (r.data?.data || [])))
  }, [user.role])

  async function submit() {
    const recs = students.map((s) => ({
      student_id: s.id,
      status: marks[s.id]?.status || 'present',
      remarks: marks[s.id]?.remarks || '',
    }))
    try {
      const { data } = await api.post('/attendance/mark', {
        date,
        class_id: parseInt(classId, 10),
        section_id: sectionId ? parseInt(sectionId, 10) : null,
        subject_id: subjectId ? parseInt(subjectId, 10) : null,
        prevent_duplicate: preventDuplicate,
        records: recs,
      })
      toast.success(`Attendance saved (${data.inserted || 0} new, ${data.updated || 0} updated)`)
      loadStudents()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed to save attendance')
    }
  }

  const markAll = (status) => {
    const updated = { ...marks }
    students.forEach(s => {
      updated[s.id] = { ...(updated[s.id] || {}), status }
    })
    setMarks(updated)
  }

  const summary = useMemo(() => {
    let p = 0, a = 0, l = 0, lv = 0
    students.forEach(s => {
      const st = marks[s.id]?.status || 'present'
      if (st === 'present') p++
      else if (st === 'absent') a++
      else if (st === 'late') l++
      else if (st === 'leave') lv++
    })
    return { total: students.length, present: p, absent: a, late: l, leave: lv }
  }, [students, marks])

  const stats = useMemo(() => {
    const total = records.length
    const present = records.filter(r => r.status === 'present').length
    const absent = records.filter(r => r.status === 'absent').length
    const late = records.filter(r => r.status === 'late').length
    const leave = records.filter(r => r.status === 'leave').length
    return { total, present, absent, late, leave, percent: total ? Math.round(((present + late * 0.5) * 100) / total) : 0 }
  }, [records])

  const selectedClass = useMemo(() => {
    return classes.find(c => String(c.id) === String(classId))
  }, [classes, classId])

  const classSections = selectedClass?.sections || []

  const effectiveTeacher = teacher === '__other' ? otherTeacher.trim() : teacher

  const getSheetOptions = useCallback((preview = false) => {
    const blank = printType === 'blank'
    const printRows = students.map(s => ({
      date,
      roll: s.roll_number || '—',
      name: s.full_name || '—',
      program: selectedClass?.name || '—',
      semester: selectedClass?.semester || '—',
      status: blank ? '' : (marks[s.id]?.status || 'present'),
      remarks: marks[s.id]?.remarks || ''
    }))

    return {
      college: 'Govt. Graduate College of Commerce, Kamoke',
      dept: 'Higher Education Department, Punjab',
      place: 'Kamoke, Gujranwala',
      title: blank ? 'Attendance Roll Sheet' : 'Attendance Sheet',
      logoText: 'GGCC',
      orientation,
      showRemarks: false,
      showSignatures,
      teacher: effectiveTeacher,
      subject: subject.trim(),
      period: period.trim(),
      program: selectedClass?.name || '',
      semester: selectedClass?.semester || '',
      date,
      blankStatus: blank,
      rows: printRows,
      preview
    }
  }, [students, marks, printType, selectedClass, orientation, showSignatures, effectiveTeacher, subject, period, date])

  const fitPreview = useCallback(() => {
    const isLand = orientation === 'landscape'
    const pageW = isLand ? 1123 : 794
    const pageH = isLand ? 794 : 1123
    const container = pframeRef.current
    const iframe = iframeRef.current
    if (!container || !iframe) return
    const containerW = container.clientWidth || 400
    const scale = containerW / pageW
    iframe.style.width = pageW + 'px'
    iframe.style.height = pageH + 'px'
    iframe.style.transform = `scale(${scale})`
    container.style.height = Math.round(pageH * scale) + 'px'
  }, [orientation])

  useEffect(() => {
    if (!printOpen) return
    const iframe = iframeRef.current
    if (!iframe) return
    const html = buildAttendanceSheetHTML(getSheetOptions(true))
    iframe.srcdoc = html
    fitPreview()
    const timer = setTimeout(fitPreview, 80)
    return () => clearTimeout(timer)
  }, [printOpen, getSheetOptions, fitPreview])

  useEffect(() => {
    if (!printOpen) return
    const onResize = () => fitPreview()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [printOpen, fitPreview])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        if (students.length > 0) {
          setPrintOpen(true)
        } else {
          toast.error('Select a class with enrolled students first.')
        }
      } else if (e.key === 'Escape') {
        setPrintOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [students, toast])

  function handleOpenPrint() {
    if (!classId) {
      toast.error('Please select a Program & Semester first.')
      return
    }
    if (students.length === 0) {
      toast.error('No students enrolled in this program to print.')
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

  // View for Student
  if (!canMark) {
    return (
      <div className="sale-invoices-page">
        {/* Breadcrumb */}
        <div className="breadcrumb">
          <span>Home</span>
          <span>/</span>
          <span>Attendance</span>
          <span>/</span>
          <span style={{ color: 'var(--primary)', fontWeight: 600 }}>My Attendance Record</span>
        </div>

        {/* Page Heading */}
        <div className="page-heading">
          <h4>My Attendance Record</h4>
          <div style={{ fontSize: '13px', color: '#666' }}>Govt. Graduate College of Commerce, Kamoke</div>
        </div>

        {/* Stats Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '15px', marginBottom: '14px' }}>
          <div className="filter-card" style={{ padding: '16px' }}>
            <div style={{ fontSize: '12px', color: '#888', textTransform: 'uppercase', fontWeight: 600 }}>Total Marked</div>
            <div style={{ fontSize: '24px', fontWeight: 700, color: '#263238', marginTop: '6px' }}>{stats.total}</div>
          </div>
          <div className="filter-card" style={{ padding: '16px' }}>
            <div style={{ fontSize: '12px', color: '#888', textTransform: 'uppercase', fontWeight: 600 }}>Present / Absent</div>
            <div style={{ fontSize: '22px', fontWeight: 700, color: '#15803d', marginTop: '6px' }}>{stats.present} <span style={{ color: '#dc2626', fontSize: '16px' }}>/ {stats.absent}</span></div>
          </div>
          <div className="filter-card" style={{ padding: '16px' }}>
            <div style={{ fontSize: '12px', color: '#888', textTransform: 'uppercase', fontWeight: 600 }}>Attendance Percentage</div>
            <div style={{ fontSize: '24px', fontWeight: 700, color: stats.percent < 75 && stats.total > 0 ? '#dc2626' : '#061B35', marginTop: '6px' }}>{stats.percent}%</div>
          </div>
        </div>

        {stats.total > 0 && stats.percent < 75 && (
          <div style={{ marginBottom: '14px', padding: '12px 16px', borderRadius: '8px', background: '#fef2f2', border: '1px solid #fca5a5', color: '#b91c1c', fontSize: '13px', fontWeight: 600 }}>
            <i className="fa-solid fa-triangle-exclamation mr-2"></i>
            Low Attendance Alert: Your attendance is currently {stats.percent}% (below the required 75% threshold).
          </div>
        )}

        {/* Table Card */}
        <div className="table-card">
          {records.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
              <ClipboardCheck className="w-10 h-10 mx-auto mb-2 opacity-40 text-slate-400" />
              <p>No attendance recorded yet</p>
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Lecture Date</th>
                  <th>Subject / Type</th>
                  <th>Attendance Status</th>
                  <th>Faculty Remarks</th>
                </tr>
              </thead>
              <tbody>
                {records.map(r => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600 }}>{new Date(r.date).toLocaleDateString()}</td>
                    <td>{r.subject_name || 'Daily Class Attendance'}</td>
                    <td>
                      <span style={{
                        display: 'inline-block',
                        padding: '2px 8px',
                        borderRadius: '3px',
                        fontSize: '11px',
                        fontWeight: 600,
                        textTransform: 'capitalize',
                        background: r.status === 'present' ? '#ecfdf5' : r.status === 'absent' ? '#fde8e8' : '#fef3c7',
                        color: r.status === 'present' ? '#15803d' : r.status === 'absent' ? '#dc2626' : '#d97706'
                      }}>
                        {r.status}
                      </span>
                    </td>
                    <td>{r.remarks || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    )
  }

  // View for Faculty / Staff / Admin
  return (
    <div className="sale-invoices-page">
      {/* Breadcrumb */}
      <div className="breadcrumb">
        <span>Home</span>
        <span>/</span>
        <span>Attendance</span>
        <span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Daily Attendance</span>
      </div>

      {/* Page Heading */}
      <div className="page-heading">
        <h4>Daily Attendance Management</h4>
        <div style={{ fontSize: '13px', color: '#666' }}>Govt. Graduate College of Commerce, Kamoke</div>
      </div>

      {/* Filter Card */}
      <div className="filter-card">
        <h5>Select Program, Section, Subject &amp; Lecture Date</h5>
        <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
          <div className="form-group">
            <label>Program &amp; Semester *</label>
            <select
              value={classId}
              onChange={(e) => { setClassId(e.target.value); setSectionId(''); setSubjectId('') }}
              data-testid="att-class"
            >
              <option value="">- Select Program &amp; Semester -</option>
              {classes.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.semester || 'Semester 1'})
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Section (Optional)</label>
            <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} disabled={!classId}>
              <option value="">All Sections</option>
              {classSections.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Subject (Daily or Subject-wise)</label>
            <select
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value)
                const sub = subjects.find(x => String(x.id) === String(e.target.value))
                if (sub) setSubject(sub.name)
              }}
              disabled={!classId}
            >
              <option value="">Daily / General Class Attendance</option>
              {subjects.map(s => (
                <option key={s.id} value={s.id}>{s.name}{s.code ? ` (${s.code})` : ''}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Attendance Date *</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              data-testid="att-date"
            />
          </div>
        </div>

        {alreadyMarkedCount > 0 && (
          <div style={{ marginTop: '12px', padding: '10px 14px', borderRadius: '8px', background: '#fffbeb', border: '1px solid #fcd34d', color: '#92400e', fontSize: '12.5px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <span>
              <i className="fa-solid fa-circle-info mr-1.5"></i>
              <b>{alreadyMarkedCount}</b> existing attendance record(s) loaded for this {subjectId ? 'subject' : 'date'}. Saving updates them with audit history without creating duplicates.
            </span>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', margin: 0, cursor: 'pointer', fontSize: '12px' }}>
              <input type="checkbox" checked={preventDuplicate} onChange={(e) => setPreventDuplicate(e.target.checked)} style={{ width: '15px', height: '15px' }} />
              Strict duplicate block (409 if already marked)
            </label>
          </div>
        )}

        <div className="filter-bar">
          <div className="filter-actions">
            <button
              type="button"
              className="btn-create"
              onClick={submit}
              disabled={!classId || loading || students.length === 0}
              title="Save attendance"
              data-testid="att-save"
            >
              <i className="fa-solid fa-floppy-disk mr-1"></i> Save Attendance
            </button>
            {students.length > 0 && (
              <>
                <button
                  type="button"
                  className="btn-show"
                  onClick={() => markAll('present')}
                  title="Mark all present"
                >
                  <i className="fa-solid fa-check-double mr-1"></i> Mark all present
                </button>
                <button
                  type="button"
                  className="btn-clear"
                  onClick={() => markAll('')}
                  title="Reset all marks"
                >
                  <i className="fa-solid fa-rotate-left mr-1"></i> Reset
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            className="btn-print"
            onClick={handleOpenPrint}
            title="Open official print preview sheet"
          >
            <i className="fa-solid fa-print mr-1"></i> Print Sheet
          </button>
        </div>

        {students.length > 0 && (
          <div style={{ display: 'flex', gap: '12px', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #e2e5e9', flexWrap: 'wrap', fontSize: '12px', alignItems: 'center' }}>
            <span>Total: <b>{summary.total}</b></span>
            <span style={{ color: '#15803d' }}>Present: <b>{summary.present}</b></span>
            <span style={{ color: '#dc2626' }}>Absent: <b>{summary.absent}</b></span>
            <span style={{ color: '#d97706' }}>Late: <b>{summary.late}</b></span>
            <span style={{ color: '#4b5563' }}>Leave: <b>{summary.leave}</b></span>
          </div>
        )}
      </div>

      {/* Table Card */}
      <div className="table-card">
        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
            <span>Loading class students...</span>
          </div>
        ) : !classId ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <ClipboardCheck className="w-10 h-10 mx-auto mb-2 opacity-40 text-slate-400" />
            <p style={{ fontWeight: 600, color: '#333' }}>Select a Program & Date above</p>
            <span style={{ fontSize: '12px' }}>Choose a class to view enrolled students and record attendance.</span>
          </div>
        ) : students.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <p style={{ fontWeight: 600, color: '#333' }}>No students enrolled in this program yet</p>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th style={{ width: '150px' }}>Roll Number</th>
                <th>Student Full Name</th>
                <th style={{ width: '280px' }}>Attendance Status</th>
                <th>Remarks / Notes</th>
              </tr>
            </thead>
            <tbody>
              {students.map(s => {
                const currentStatus = marks[s.id]?.status || 'present'
                return (
                  <tr key={s.id}>
                    <td style={{ fontWeight: 700, color: '#061B35', fontFamily: 'monospace' }}>
                      {s.roll_number || '—'}
                    </td>
                    <td style={{ fontWeight: 600, color: '#202020' }}>{s.full_name}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        {[
                          { key: 'present', label: 'Present', activeBg: '#15803d' },
                          { key: 'absent', label: 'Absent', activeBg: '#dc2626' },
                          { key: 'late', label: 'Late', activeBg: '#d97706' },
                          { key: 'leave', label: 'Leave', activeBg: '#475569' }
                        ].map(btn => {
                          const isActive = currentStatus === btn.key
                          return (
                            <button
                              key={btn.key}
                              type="button"
                              onClick={() => setMarks({ ...marks, [s.id]: { ...(marks[s.id] || {}), status: btn.key } })}
                              style={{
                                minHeight: '30px',
                                padding: '3px 10px',
                                fontSize: '11px',
                                fontWeight: 600,
                                borderRadius: '2px',
                                border: 'none',
                                background: isActive ? btn.activeBg : '#f1f1f1',
                                color: isActive ? '#fff' : '#555',
                                cursor: 'pointer'
                              }}
                            >
                              {btn.label}
                            </button>
                          )
                        })}
                      </div>
                    </td>
                    <td>
                      <input
                        placeholder="Optional remarks..."
                        value={marks[s.id]?.remarks || ''}
                        onChange={(e) => setMarks({ ...marks, [s.id]: { ...(marks[s.id] || {}), remarks: e.target.value } })}
                        style={{ height: '32px', fontSize: '12px' }}
                      />
                    </td>
                  </tr>
                )
              })}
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
                  <div><b>Class:</b> {selectedClass ? `${selectedClass.name} (${selectedClass.semester || 'Sem 1'})` : '—'}</div>
                  <div><b>Students:</b> {students.length}</div>
                  <div><b>Date:</b> {date}</div>
                </div>

                <div className="form-group">
                  <label>Sheet Type</label>
                  <div className="seg">
                    <button
                      type="button"
                      className={printType === 'marked' ? 'active' : ''}
                      onClick={() => setPrintType('marked')}
                    >
                      <i className="fa-solid fa-clipboard-check mr-1"></i> With marks
                    </button>
                    <button
                      type="button"
                      className={printType === 'blank' ? 'active' : ''}
                      onClick={() => setPrintType('blank')}
                    >
                      <i className="fa-regular fa-square-check mr-1"></i> Blank roll
                    </button>
                  </div>
                </div>

                <div className="form-group">
                  <label>Class / Subject Teacher</label>
                  <select
                    value={teacher}
                    onChange={(e) => setTeacher(e.target.value)}
                  >
                    {user?.name && <option value={user.name}>{user.name}</option>}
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

                {printType === 'blank' && (
                  <div className="form-group">
                    <label>Lecture / Period (Blank roll)</label>
                    <input
                      placeholder="e.g. 2nd Period, 9:30 AM"
                      value={period}
                      onChange={(e) => setPeriod(e.target.value)}
                    />
                  </div>
                )}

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

              {/* Preview Panel */}
              <div>
                <div className="plabel">Preview (only this will be printed)</div>
                <div className="pframe" ref={pframeRef}>
                  <iframe ref={iframeRef} title="Print preview"></iframe>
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
    </div>
  )
}
