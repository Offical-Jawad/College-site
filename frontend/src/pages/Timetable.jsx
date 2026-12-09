import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Loader2, Calendar } from 'lucide-react'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DAY_SHORT = { Monday: 'Mon', Tuesday: 'Tue', Wednesday: 'Wed', Thursday: 'Thu', Friday: 'Fri', Saturday: 'Sat' }
const DAY_INDEX = { Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 }

const PERIOD_HEADERS_BSIT = [
  { period: 1, label: '8:30 - 9:15', start: '08:30', end: '09:15' },
  { period: 2, label: '9:15 - 10:00', start: '09:15', end: '10:00' },
  { period: 3, label: '10:00 - 10:45', start: '10:00', end: '10:45' },
  { period: 4, label: '10:45 - 11:30', start: '10:45', end: '11:30' },
  { period: 5, label: '11:30 - 12:15', start: '11:30', end: '12:15' },
  { period: 6, label: '12:15 - 1:00', start: '12:15', end: '13:00' },
]

const PERIOD_HEADERS_INTER_FRI = [
  { period: 1, label: '8:30 - 9:00', start: '08:30', end: '09:00' },
  { period: 2, label: '9:00 - 9:30', start: '09:00', end: '09:30' },
  { period: 3, label: '9:30 - 10:00', start: '09:30', end: '10:00' },
  { period: 4, label: '10:00 - 10:30', start: '10:00', end: '10:30' },
  { period: 5, label: '10:30 - 11:00', start: '10:30', end: '11:00' },
  { period: 6, label: '11:00 - 12:00', start: '11:00', end: '12:00' },
]

const INTER_PROGRAM_NAMES = new Set(['I.Com', 'D.Com', 'DIT'])

const CLASS_ORDER = [
  'BSIT|Semester 1',
  'BSIT|Semester 3',
  'BSIT|Semester 5',
  'BSIT|Semester 7',
  'ADP Commerce|Semester 1',
  'ADP Commerce|Semester 3',
  'I.Com|1st Year',
  'DIT|Semester 1',
  'D.Com|Part 1 (Annual)',
  'D.Com|Part 2 (Annual)',
  'I.Com|2nd Year',
]

function formatTime12(t) {
  if (!t) return ''
  const [hStr, mStr] = String(t).slice(0, 5).split(':')
  const h = parseInt(hStr, 10)
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h
  return `${h12}:${mStr}`
}

function calcDurationMinutes(start, end) {
  if (!start || !end) return null
  const [sh, sm] = String(start).slice(0, 5).split(':').map(Number)
  const [eh, em] = String(end).slice(0, 5).split(':').map(Number)
  if ([sh, sm, eh, em].some(Number.isNaN)) return null
  const diff = eh * 60 + em - (sh * 60 + sm)
  return diff > 0 ? diff : null
}

function addMinutesToTime(start, mins) {
  if (!start || !mins) return ''
  const [sh, sm] = String(start).slice(0, 5).split(':').map(Number)
  if (Number.isNaN(sh) || Number.isNaN(sm)) return ''
  const total = Math.min(23 * 60 + 59, sh * 60 + sm + mins)
  const eh = String(Math.floor(total / 60)).padStart(2, '0')
  const em = String(total % 60).padStart(2, '0')
  return `${eh}:${em}`
}

function formatDayIndices(indices) {
  if (!indices.length) return ''
  const sorted = [...new Set(indices)].sort((a, b) => a - b)
  const ranges = []
  let start = sorted[0]
  let end = sorted[0]
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end + 1) {
      end = sorted[i]
    } else {
      ranges.push(start === end ? `${start}` : `${start}-${end}`)
      start = end = sorted[i]
    }
  }
  ranges.push(start === end ? `${start}` : `${start}-${end}`)
  return ranges.join(',')
}

function formatClassLabel(name, semester) {
  if (name === 'BSIT') {
    const m = semester?.match(/(\d+)/)
    if (m) {
      const n = parseInt(m[1], 10)
      const suf = n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'
      return `BSIT ${n}${suf}`
    }
  }
  if (name === 'ADP Commerce') {
    const m = semester?.match(/(\d+)/)
    if (m) {
      const n = parseInt(m[1], 10)
      const suf = n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'
      return `ADP ${n}${suf}`
    }
  }
  if (name === 'I.Com') {
    if (semester === '1st Year') return 'I.Com Part 1'
    if (semester === '2nd Year') return 'I.Com Part 2'
  }
  if (name === 'D.Com') {
    if (semester?.includes('Part 1')) return 'D.Com Part 1'
    if (semester?.includes('Part 2')) return 'D.Com Part 2'
  }
  if (name === 'DIT') {
    const m = semester?.match(/(\d+)/)
    if (m) return `DIT Sem ${m[1]}`
  }
  return semester ? `${name} (${semester})` : name
}

function groupPeriodCellEntries(entries) {
  const groups = new Map()
  for (const r of entries) {
    const isBreak = Boolean(r.is_break)
    const key = isBreak
      ? `BREAK|${r.break_label || 'Break'}|${r.section_id || ''}`
      : `${r.subject_id || r.subject_name || ''}|${r.teacher_id || r.teacher_name || ''}|${r.section_id || ''}`
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        isBreak,
        subjectName: isBreak ? (r.break_label || 'Break / Recess') : (r.subject_name || '—'),
        teacherName: isBreak ? 'Break Period' : (r.teacher_name || 'Faculty Member'),
        sectionName: r.section_name || null,
        room: r.room,
        duration: r.duration_minutes || calcDurationMinutes(r.start_time, r.end_time),
        days: [],
        rows: [],
      })
    }
    const g = groups.get(key)
    const idx = DAY_INDEX[r.day_of_week]
    if (idx) g.days.push(idx)
    g.rows.push(r)
  }
  return Array.from(groups.values()).sort((a, b) => (a.days[0] || 9) - (b.days[0] || 9))
}

const EMPTY_FORM = {
  class_id: '',
  section_id: '',
  day_of_week: 'Monday',
  days: ['Monday'],
  period: 1,
  is_break: false,
  break_label: 'Break / Recess',
  subject_id: '',
  teacher_id: '',
  start_time: '08:30',
  end_time: '09:15',
  room: '',
}

export default function Timetable() {
  const { user } = useAuth()
  const toast = useToast()
  const toastRef = useRef(toast)
  toastRef.current = toast
  const [searchParams, setSearchParams] = useSearchParams()
  const canEdit = ['admin', 'teacher'].includes(user.role)
  const isStudent = user.role === 'student'

  const [rows, setRows] = useState(null)
  const [classes, setClasses] = useState([])
  const [subjects, setSubjects] = useState([])
  const [teachers, setTeachers] = useState([])

  // Filters
  const [classId, setClassId] = useState(() => searchParams.get('class_id') || '')
  const [sectionFilter, setSectionFilter] = useState('')
  const [teacherId, setTeacherId] = useState(() => searchParams.get('teacher_id') || '')
  const [dayFilter, setDayFilter] = useState('')
  const [roomFilter, setRoomFilter] = useState('')
  const [slotTypeFilter, setSlotTypeFilter] = useState('all')
  const [viewMode, setViewMode] = useState(isStudent ? 'cards' : 'grid')

  // Create / Edit state
  const [adding, setAdding] = useState(false)
  const [editingRow, setEditingRow] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [liveConflicts, setLiveConflicts] = useState([])
  const [checkingConflicts, setCheckingConflicts] = useState(false)

  // Availability Modal state
  const [availModalOpen, setAvailModalOpen] = useState(false)
  const [availQuery, setAvailQuery] = useState({
    day_of_week: 'Monday',
    period: 1,
    start_time: '08:30',
    end_time: '09:15',
  })
  const [availData, setAvailData] = useState(null)
  const [availLoading, setAvailLoading] = useState(false)

  const load = useCallback(async () => {
    const params = new URLSearchParams()
    if (classId) params.set('class_id', classId)
    if (teacherId) params.set('teacher_id', teacherId)
    if (sectionFilter) params.set('section_id', sectionFilter)
    const q = params.toString() ? `?${params.toString()}` : ''
    try {
      const { data } = await api.get('/timetable' + q)
      setRows(data)
    } catch {
      setRows([])
      toastRef.current?.error('Failed to load timetable')
    }
  }, [classId, teacherId, sectionFilter])

  useEffect(() => {
    if (!isStudent) {
      api.get('/classes').then(r => setClasses(r.data)).catch(() => {})
      api.get('/timetable/teachers').then(r => setTeachers(r.data)).catch(() => {})
    }
  }, [isStudent])

  useEffect(() => {
    const next = new URLSearchParams()
    if (classId) next.set('class_id', classId)
    if (teacherId) next.set('teacher_id', teacherId)
    setSearchParams(next, { replace: true })
    load()
  }, [classId, teacherId, sectionFilter, load, setSearchParams])

  useEffect(() => {
    if (form.class_id) {
      api.get(`/classes/${form.class_id}/subjects`).then(r => setSubjects(r.data)).catch(() => setSubjects([]))
    } else {
      setSubjects([])
    }
  }, [form.class_id])

  // Debounced live conflict check whenever Add/Edit form changes
  useEffect(() => {
    if (!canEdit || (!adding && !editingRow)) {
      setLiveConflicts([])
      return
    }
    const targetDay = editingRow ? form.day_of_week : (form.days[0] || form.day_of_week)
    if (!form.class_id || !targetDay || !form.period) {
      setLiveConflicts([])
      return
    }

    const timer = setTimeout(async () => {
      setCheckingConflicts(true)
      try {
        const { data } = await api.post('/timetable/check-conflicts', {
          class_id: form.class_id,
          section_id: form.section_id || null,
          day_of_week: targetDay,
          period: form.period,
          is_break: form.is_break,
          subject_id: form.is_break ? null : (form.subject_id || null),
          teacher_id: form.is_break ? null : (form.teacher_id || null),
          start_time: form.start_time || null,
          end_time: form.end_time || null,
          room: form.room || null,
          exclude_id: editingRow?.id || null,
        })
        setLiveConflicts(data.conflicts || [])
      } catch {
        setLiveConflicts([])
      } finally {
        setCheckingConflicts(false)
      }
    }, 250)

    return () => clearTimeout(timer)
  }, [
    canEdit,
    adding,
    editingRow,
    form.class_id,
    form.section_id,
    form.day_of_week,
    form.days,
    form.period,
    form.is_break,
    form.subject_id,
    form.teacher_id,
    form.start_time,
    form.end_time,
    form.room,
  ])

  const filterSections = useMemo(() => {
    if (!classId) return []
    const cls = classes.find(c => String(c.id) === String(classId))
    return cls?.sections || []
  }, [classes, classId])

  const formSections = useMemo(() => {
    if (!form.class_id) return []
    const cls = classes.find(c => String(c.id) === String(form.class_id))
    return cls?.sections || []
  }, [classes, form.class_id])

  const availableRooms = useMemo(() => {
    const set = new Set()
    for (const c of classes) {
      for (const s of (c.sections || [])) {
        if (s.room && s.room.trim()) set.add(s.room.trim())
      }
    }
    for (const r of (rows || [])) {
      if (r.room && r.room.trim()) set.add(r.room.trim())
    }
    return Array.from(set).sort()
  }, [classes, rows])

  function applyPeriodPreset(periodNum) {
    const cls = classes.find(c => String(c.id) === String(form.class_id))
    const isInterFri = cls && INTER_PROGRAM_NAMES.has(cls.name) && (editingRow ? form.day_of_week === 'Friday' : form.days.includes('Friday') && form.days.length === 1)
    const list = isInterFri ? PERIOD_HEADERS_INTER_FRI : PERIOD_HEADERS_BSIT
    const match = list.find(p => p.period === periodNum)
    if (match) {
      setForm(prev => ({ ...prev, period: periodNum, start_time: match.start, end_time: match.end }))
    } else {
      setForm(prev => ({ ...prev, period: periodNum }))
    }
  }

  function openAddForm() {
    setEditingRow(null)
    setLiveConflicts([])
    setForm({
      ...EMPTY_FORM,
      class_id: classId || '',
      section_id: sectionFilter || '',
      day_of_week: dayFilter || 'Monday',
      days: [dayFilter || 'Monday'],
    })
    setAdding(true)
  }

  function openEditModal(row) {
    setAdding(false)
    setLiveConflicts([])
    setEditingRow(row)
    setForm({
      class_id: String(row.class_id || ''),
      section_id: row.section_id ? String(row.section_id) : '',
      day_of_week: row.day_of_week || 'Monday',
      days: [row.day_of_week || 'Monday'],
      period: row.period || 1,
      is_break: Boolean(row.is_break),
      break_label: row.break_label || 'Break / Recess',
      subject_id: row.subject_id ? String(row.subject_id) : '',
      teacher_id: row.teacher_id ? String(row.teacher_id) : '',
      start_time: row.start_time ? String(row.start_time).slice(0, 5) : '',
      end_time: row.end_time ? String(row.end_time).slice(0, 5) : '',
      room: row.room || '',
    })
  }

  function toggleBulkDay(day) {
    setForm(prev => {
      const exists = prev.days.includes(day)
      const next = exists ? prev.days.filter(d => d !== day) : [...prev.days, day]
      return {
        ...prev,
        days: next.length ? next : [day],
        day_of_week: next[0] || day,
      }
    })
  }

  async function submitForm(e) {
    e.preventDefault()
    if (form.start_time && form.end_time && !calcDurationMinutes(form.start_time, form.end_time)) {
      toast.error('End time must be after start time')
      return
    }
    setSaving(true)
    try {
      const duration = calcDurationMinutes(form.start_time, form.end_time)
      const basePayload = {
        class_id: parseInt(form.class_id, 10),
        section_id: form.section_id ? parseInt(form.section_id, 10) : null,
        period: parseInt(form.period, 10),
        is_break: Boolean(form.is_break),
        break_label: form.is_break ? (form.break_label || 'Break / Recess') : null,
        subject_id: form.is_break ? null : (form.subject_id ? parseInt(form.subject_id, 10) : null),
        teacher_id: form.is_break ? null : (form.teacher_id ? parseInt(form.teacher_id, 10) : null),
        start_time: form.start_time || null,
        end_time: form.end_time || null,
        room: form.room?.trim() || null,
        duration_minutes: duration,
      }

      if (editingRow) {
        await api.put(`/timetable/${editingRow.id}`, {
          ...basePayload,
          day_of_week: form.day_of_week,
        })
        toast.success('Timetable slot updated')
        setEditingRow(null)
      } else if (form.days.length > 1) {
        const { data } = await api.post('/timetable/bulk', {
          ...basePayload,
          days: form.days,
        })
        toast.success(`Scheduled ${data.created_count} timetable slots`)
        setAdding(false)
      } else {
        await api.post('/timetable', {
          ...basePayload,
          day_of_week: form.days[0] || form.day_of_week,
        })
        toast.success(form.is_break ? 'Break period added' : 'Lecture entry added')
        setAdding(false)
      }
      load()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save timetable slot')
    } finally {
      setSaving(false)
    }
  }

  async function del(id) {
    if (!confirm('Are you sure you want to delete this timetable slot?')) return
    try {
      await api.delete(`/timetable/${id}`)
      toast.success('Timetable slot deleted')
      load()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Delete failed')
    }
  }

  async function fetchAvailability(q = availQuery) {
    setAvailLoading(true)
    try {
      const params = new URLSearchParams({ day_of_week: q.day_of_week })
      if (q.period) params.set('period', String(q.period))
      if (q.start_time) params.set('start_time', q.start_time)
      if (q.end_time) params.set('end_time', q.end_time)
      if (editingRow?.id) params.set('exclude_id', String(editingRow.id))
      const { data } = await api.get(`/timetable/availability?${params.toString()}`)
      setAvailData(data)
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to check availability')
    } finally {
      setAvailLoading(false)
    }
  }

  function openAvailabilityModal() {
    const initial = {
      day_of_week: (adding || editingRow) ? (editingRow ? form.day_of_week : (form.days[0] || form.day_of_week)) : (dayFilter || 'Monday'),
      period: (adding || editingRow) ? form.period : 1,
      start_time: (adding || editingRow) ? (form.start_time || '08:30') : '08:30',
      end_time: (adding || editingRow) ? (form.end_time || '09:15') : '09:15',
    }
    setAvailQuery(initial)
    setAvailModalOpen(true)
    fetchAvailability(initial)
  }

  const filteredRows = useMemo(() => {
    if (!rows) return null
    return rows.filter(r => {
      if (dayFilter && r.day_of_week !== dayFilter) return false
      if (roomFilter && (r.room || '').trim().toLowerCase() !== roomFilter.trim().toLowerCase()) return false
      if (slotTypeFilter === 'lectures' && r.is_break) return false
      if (slotTypeFilter === 'breaks' && !r.is_break) return false
      return true
    })
  }, [rows, dayFilter, roomFilter, slotTypeFilter])

  const stats = useMemo(() => {
    const list = filteredRows || []
    const lectures = list.filter(r => !r.is_break)
    const breaks = list.filter(r => Boolean(r.is_break))
    const totalMinutes = lectures.reduce((sum, r) => sum + (Number(r.duration_minutes) || calcDurationMinutes(r.start_time, r.end_time) || 45), 0)
    const uniqueRooms = new Set(list.map(r => r.room?.trim()).filter(Boolean))
    return {
      totalSlots: list.length,
      lecturesCount: lectures.length,
      breaksCount: breaks.length,
      roomsCount: uniqueRooms.size,
      hoursLabel: `${(totalMinutes / 60).toFixed(1)} hrs`,
    }
  }, [filteredRows])

  const studentClassSummary = useMemo(() => {
    if (!isStudent || !rows?.length) return null
    const sample = rows[0]
    return {
      className: formatClassLabel(sample.class_name, sample.class_semester),
      program: sample.class_name,
      semester: sample.class_semester,
      section: sample.section_name || 'All Sections',
    }
  }, [isStudent, rows])

  const groupedByDay = useMemo(() => {
    const g = {}
    ;(filteredRows || []).forEach(r => {
      ;(g[r.day_of_week] = g[r.day_of_week] || []).push(r)
    })
    return g
  }, [filteredRows])

  const { bsitClasses, interClasses, maxPeriod } = useMemo(() => {
    const map = new Map()
    let maxP = 6
    for (const r of (filteredRows || [])) {
      if (r.period > maxP) maxP = r.period
      if (!map.has(r.class_id)) {
        map.set(r.class_id, {
          class_id: r.class_id,
          class_name: r.class_name || 'Class',
          class_semester: r.class_semester || '',
          periods: {}
        })
      }
      const cls = map.get(r.class_id)
      if (!cls.periods[r.period]) cls.periods[r.period] = []
      cls.periods[r.period].push(r)
    }

    const sortClasses = (arr) => arr.sort((a, b) => {
      const ka = `${a.class_name}|${a.class_semester}`
      const kb = `${b.class_name}|${b.class_semester}`
      const ia = CLASS_ORDER.indexOf(ka)
      const ib = CLASS_ORDER.indexOf(kb)
      if (ia !== -1 && ib !== -1) return ia - ib
      if (ia !== -1) return -1
      if (ib !== -1) return 1
      return a.class_id - b.class_id
    })

    const all = Array.from(map.values())
    const bsit = sortClasses(all.filter(c => !INTER_PROGRAM_NAMES.has(c.class_name)))
    const inter = sortClasses(all.filter(c => INTER_PROGRAM_NAMES.has(c.class_name)))
    return { bsitClasses: bsit, interClasses: inter, maxPeriod: maxP }
  }, [filteredRows])

  const periodCols = useMemo(() => {
    const cols = []
    for (let p = 1; p <= maxPeriod; p++) {
      const std = PERIOD_HEADERS_BSIT.find(h => h.period === p)
      const fri = PERIOD_HEADERS_INTER_FRI.find(h => h.period === p)
      cols.push({
        period: p,
        stdLabel: std ? std.label : `Period ${p}`,
        friLabel: fri ? fri.label : '',
      })
    }
    return cols
  }, [maxPeriod])

  const formDuration = calcDurationMinutes(form.start_time, form.end_time)

  function renderFormFields({ isModal = false } = {}) {
    return (
      <form onSubmit={submitForm} style={isModal ? {} : { marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #e2e5e9' }}>
        {/* Slot Type & Multi-day header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
          <div style={{ display: 'inline-flex', border: '1px solid rgba(6,27,53,0.18)', borderRadius: '8px', overflow: 'hidden', background: '#f8fafc' }}>
            <button
              type="button"
              onClick={() => setForm(prev => ({ ...prev, is_break: false }))}
              style={{
                padding: '6px 14px',
                fontSize: '12.5px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                background: !form.is_break ? '#061B35' : 'transparent',
                color: !form.is_break ? '#E8B52D' : '#334155',
              }}
            >
              <i className="fa-solid fa-chalkboard-user mr-1"></i> Lecture Slot
            </button>
            <button
              type="button"
              onClick={() => setForm(prev => ({ ...prev, is_break: true, subject_id: '', teacher_id: '' }))}
              style={{
                padding: '6px 14px',
                fontSize: '12.5px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                background: form.is_break ? '#92400E' : 'transparent',
                color: form.is_break ? '#FEF3C7' : '#334155',
              }}
            >
              <i className="fa-solid fa-mug-hot mr-1"></i> Break Period
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {formDuration && (
              <span style={{
                fontSize: '12px',
                fontWeight: 700,
                color: '#061B35',
                background: '#EEF2F6',
                padding: '4px 10px',
                borderRadius: '999px',
                border: '1px solid rgba(6,27,53,0.12)'
              }}>
                <i className="fa-regular fa-clock mr-1"></i> Duration: {formDuration} min
              </span>
            )}
            <button
              type="button"
              onClick={openAvailabilityModal}
              className="btn-show"
              style={{ minHeight: '32px', padding: '4px 12px', fontSize: '12px' }}
            >
              <i className="fa-solid fa-user-check mr-1"></i> Check Free Teachers & Rooms
            </button>
          </div>
        </div>

        {/* Live Conflict Warning Banner */}
        {(checkingConflicts || liveConflicts.length > 0) && (
          <div
            style={{
              marginBottom: '14px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: liveConflicts.length ? '1px solid #FCA5A5' : '1px solid #CBD5E1',
              background: liveConflicts.length ? '#FEF2F2' : '#F8FAFC',
              color: liveConflicts.length ? '#991B1B' : '#475569',
              fontSize: '12.5px',
            }}
          >
            {checkingConflicts ? (
              <span><i className="fa-solid fa-spinner fa-spin mr-1"></i> Checking teacher, room, and class slot conflicts...</span>
            ) : (
              <div>
                <div style={{ fontWeight: 700, marginBottom: '4px' }}>
                  <i className="fa-solid fa-triangle-exclamation mr-1"></i> Scheduling Conflict Detected ({liveConflicts.length})
                </div>
                <ul style={{ margin: 0, paddingLeft: '18px' }}>
                  {liveConflicts.map((c, i) => (
                    <li key={i}>{c.message}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))' }}>
          <div className="form-group">
            <label>Program & Semester *</label>
            <select
              required
              value={form.class_id}
              onChange={(e) => setForm({ ...form, class_id: e.target.value, section_id: '', subject_id: '' })}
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
            <label>Section</label>
            <select
              value={form.section_id}
              onChange={(e) => setForm({ ...form, section_id: e.target.value })}
              disabled={!form.class_id || formSections.length === 0}
            >
              <option value="">All Sections (Whole Class)</option>
              {formSections.map(s => (
                <option key={s.id} value={s.id}>
                  Section {s.name} {s.room ? `(${s.room})` : ''}
                </option>
              ))}
            </select>
          </div>

          {editingRow ? (
            <div className="form-group">
              <label>Day of Week *</label>
              <select
                value={form.day_of_week}
                onChange={(e) => setForm({ ...form, day_of_week: e.target.value, days: [e.target.value] })}
              >
                {DAYS.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
          ) : (
            <div className="form-group" style={{ gridColumn: 'span 2' }}>
              <label>Day(s) of Week * <span style={{ fontWeight: 400, color: '#64748b' }}>(select multiple for weekly schedule)</span></label>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', paddingTop: '2px' }}>
                {DAYS.map(d => {
                  const active = form.days.includes(d)
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleBulkDay(d)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: active ? '1px solid #061B35' : '1px solid #cbd5e1',
                        background: active ? '#061B35' : '#fff',
                        color: active ? '#E8B52D' : '#334155',
                      }}
                    >
                      {DAY_SHORT[d]}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div className="form-group">
            <label>Period No. (1-12) *</label>
            <input
              type="number"
              required
              min={1}
              max={12}
              value={form.period}
              onChange={(e) => applyPeriodPreset(parseInt(e.target.value, 10) || 1)}
            />
          </div>

          {form.is_break ? (
            <div className="form-group" style={{ gridColumn: 'span 2' }}>
              <label>Break Label *</label>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <input
                  required
                  placeholder="e.g. Tea Break / Lunch Recess"
                  value={form.break_label}
                  onChange={(e) => setForm({ ...form, break_label: e.target.value })}
                  style={{ flex: 1, minWidth: '160px' }}
                />
                {['Break / Recess', 'Lunch Break', 'Jummah Break'].map(preset => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setForm({ ...form, break_label: preset })}
                    style={{
                      padding: '4px 8px',
                      fontSize: '11px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      background: '#FFFBEB',
                      color: '#92400E',
                      cursor: 'pointer',
                      fontWeight: 600,
                    }}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="form-group">
                <label>Course Subject *</label>
                <select
                  required
                  value={form.subject_id}
                  onChange={(e) => setForm({ ...form, subject_id: e.target.value })}
                >
                  <option value="">- Select Subject -</option>
                  {subjects.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.code ? `(${s.code})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Faculty Teacher</label>
                <select
                  value={form.teacher_id}
                  onChange={(e) => setForm({ ...form, teacher_id: e.target.value })}
                >
                  <option value="">- Select Teacher -</option>
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.full_name}{t.designation ? ` (${t.designation})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="form-group">
            <label>Start Time</label>
            <input
              type="time"
              value={form.start_time}
              onChange={(e) => setForm({ ...form, start_time: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>End Time</span>
              {form.start_time && (
                <span style={{ display: 'inline-flex', gap: '4px' }}>
                  {[30, 45, 60].map(m => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setForm(prev => ({ ...prev, end_time: addMinutesToTime(prev.start_time, m) }))}
                      style={{
                        border: '1px solid #cbd5e1',
                        background: '#f8fafc',
                        borderRadius: '4px',
                        padding: '0 5px',
                        fontSize: '10px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        color: '#061B35',
                      }}
                    >
                      +{m}m
                    </button>
                  ))}
                </span>
              )}
            </label>
            <input
              type="time"
              value={form.end_time}
              onChange={(e) => setForm({ ...form, end_time: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label>Room / Hall</label>
            <input
              list="timetable-room-suggestions"
              placeholder="e.g. Room 1 / IT Lab"
              value={form.room}
              onChange={(e) => setForm({ ...form, room: e.target.value })}
            />
            <datalist id="timetable-room-suggestions">
              {availableRooms.map(r => <option key={r} value={r} />)}
            </datalist>
          </div>

          <div className="form-group" style={{ gridColumn: '1 / -1' }}>
            <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn-clear"
                onClick={() => {
                  setAdding(false)
                  setEditingRow(null)
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-create"
                disabled={saving || liveConflicts.length > 0}
                style={{ opacity: (saving || liveConflicts.length > 0) ? 0.65 : 1 }}
              >
                <i className="fa-solid fa-floppy-disk mr-1"></i>
                {saving
                  ? 'Saving...'
                  : editingRow
                    ? 'Update Slot'
                    : form.days.length > 1
                      ? `Schedule ${form.days.length} Days`
                      : form.is_break ? 'Save Break Period' : 'Save Lecture'}
              </button>
            </div>
          </div>
        </div>
      </form>
    )
  }

  function renderMatrixTable(title, classRows, showFridayHeader) {
    if (!classRows.length) return null
    return (
      <div className="tt-print-block" style={{ marginBottom: '28px' }}>
        <div style={{
          textAlign: 'center',
          padding: '10px 14px',
          background: '#061B35',
          color: '#FFFFFF',
          borderRadius: '8px 8px 0 0',
          borderBottom: '3px solid #E8B52D',
        }}>
          <div style={{ fontSize: '11px', letterSpacing: '0.06em', color: '#E8B52D', fontWeight: 600 }}>
            GOVT. GRADUATE COLLEGE OF COMMERCE, KAMOKE
          </div>
          <div style={{ fontSize: '15px', fontWeight: 700, marginTop: '2px' }}>
            {title}
          </div>
        </div>

        <div style={{ overflowX: 'auto', border: '1px solid rgba(6, 27, 53, 0.16)', borderTop: 'none', borderRadius: '0 0 8px 8px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '880px', background: '#fff' }}>
            <thead>
              <tr style={{ background: '#0B2545', color: '#fff', fontSize: '12px' }}>
                <th style={{ padding: '10px 12px', textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.18)', width: '140px' }}>
                  {showFridayHeader ? 'Monday To Thu' : 'Section / Class'}
                </th>
                {periodCols.map(col => (
                  <th key={col.period} style={{ padding: '10px 8px', textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.18)' }}>
                    <div>P{col.period}</div>
                    <div style={{ fontSize: '10.5px', fontWeight: 500, opacity: 0.85 }}>{col.stdLabel}</div>
                  </th>
                ))}
              </tr>
              {showFridayHeader && (
                <tr style={{ background: '#13315C', color: '#E8B52D', fontSize: '11.5px' }}>
                  <th style={{ padding: '7px 12px', textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.18)', borderTop: '1px solid rgba(255,255,255,0.15)' }}>
                    Friday
                  </th>
                  {periodCols.map(col => (
                    <th key={col.period} style={{ padding: '7px 8px', textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.18)', borderTop: '1px solid rgba(255,255,255,0.15)' }}>
                      {col.friLabel || '—'}
                    </th>
                  ))}
                </tr>
              )}
            </thead>
            <tbody>
              {classRows.map((cls, idx) => (
                <tr key={cls.class_id} style={{ borderTop: '1px solid rgba(6, 27, 53, 0.14)', background: idx % 2 === 0 ? '#FFFFFF' : '#FAFBFD' }}>
                  <td style={{
                    padding: '12px 10px',
                    textAlign: 'center',
                    fontWeight: 700,
                    fontSize: '13px',
                    color: '#061B35',
                    background: '#EAF0F6',
                    borderRight: '1px solid rgba(6, 27, 53, 0.14)',
                    verticalAlign: 'middle',
                  }}>
                    <div>{formatClassLabel(cls.class_name, cls.class_semester)}</div>
                    <div style={{ fontSize: '10.5px', fontWeight: 500, color: '#526071', marginTop: '2px' }}>
                      {cls.class_name} • {cls.class_semester}
                    </div>
                  </td>

                  {periodCols.map(col => {
                    const cellRows = cls.periods[col.period] || []
                    const groups = groupPeriodCellEntries(cellRows)
                    return (
                      <td
                        key={col.period}
                        style={{
                          padding: '8px 8px',
                          textAlign: 'center',
                          verticalAlign: 'middle',
                          borderRight: '1px solid rgba(6, 27, 53, 0.12)',
                          fontSize: '12px',
                          lineHeight: 1.35,
                        }}
                      >
                        {groups.length === 0 ? (
                          <span style={{ color: '#cbd5e1' }}>—</span>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            {groups.map(g => {
                              const daySpan = dayFilter ? '' : ` (${formatDayIndices(g.days)})`
                              return (
                                <div
                                  key={g.key}
                                  style={{
                                    position: 'relative',
                                    padding: g.isBreak ? '5px 6px' : 0,
                                    borderRadius: g.isBreak ? '6px' : 0,
                                    background: g.isBreak ? '#FEF3C7' : 'transparent',
                                    border: g.isBreak ? '1px solid #FDE68A' : 'none',
                                  }}
                                >
                                  <div style={{ fontWeight: 700, color: g.isBreak ? '#92400E' : '#061B35' }}>
                                    {g.isBreak && <i className="fa-solid fa-mug-hot mr-1" style={{ fontSize: '10px' }}></i>}
                                    {g.subjectName}
                                    {daySpan && (
                                      <span style={{ fontWeight: 600, color: g.isBreak ? '#B45309' : '#8A6300' }}>{daySpan}</span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: '11.5px', color: g.isBreak ? '#92400E' : '#44474D' }}>
                                    {g.isBreak ? (g.duration ? `${g.duration} min break` : 'Recess') : g.teacherName}
                                  </div>
                                  {(g.sectionName || g.room) && (
                                    <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                                      {[g.sectionName ? `Sec ${g.sectionName}` : null, g.room].filter(Boolean).join(' • ')}
                                    </div>
                                  )}
                                  {canEdit && g.rows.length === 1 && (
                                    <div className="tt-no-print" style={{ marginTop: '3px', display: 'flex', justifyContent: 'center', gap: '6px' }}>
                                      <button
                                        type="button"
                                        onClick={() => openEditModal(g.rows[0])}
                                        title="Edit slot"
                                        style={{
                                          background: 'transparent',
                                          border: 'none',
                                          color: '#0B2545',
                                          cursor: 'pointer',
                                          fontSize: '11px',
                                          padding: '2px 4px',
                                        }}
                                      >
                                        <i className="fa-solid fa-pen-to-square"></i>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => del(g.rows[0].id)}
                                        title="Delete slot"
                                        style={{
                                          background: 'transparent',
                                          border: 'none',
                                          color: '#dc2626',
                                          cursor: 'pointer',
                                          fontSize: '11px',
                                          padding: '2px 4px',
                                        }}
                                      >
                                        <i className="fa-solid fa-trash"></i>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  return (
    <div className="sale-invoices-page">
      <style>{`
        .tt-print-only { display: none; }
        @media print {
          .tt-no-print, .breadcrumb, .filter-card, .btn-create, .btn-clear, .btn-print { display: none !important; }
          .tt-print-only { display: block !important; }
          .table-card { border: none !important; box-shadow: none !important; padding: 0 !important; }
          .tt-print-block { break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>

      {/* Print-only official college banner */}
      <div className="tt-print-only" style={{ textAlign: 'center', marginBottom: '16px', paddingBottom: '10px', borderBottom: '2px solid #061B35' }}>
        <h2 style={{ margin: 0, color: '#061B35', fontSize: '18px', fontWeight: 800 }}>
          Govt. Graduate College of Commerce, Kamoke
        </h2>
        <div style={{ fontSize: '12.5px', color: '#334155', marginTop: '3px' }}>
          Official Weekly Academic Timetable
          {studentClassSummary ? ` — ${studentClassSummary.className} (${studentClassSummary.section})` : ''}
          {dayFilter ? ` • ${dayFilter}` : ''}
          {roomFilter ? ` • Room: ${roomFilter}` : ''}
        </div>
        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
          Printed on {new Date().toLocaleDateString()}
        </div>
      </div>

      {/* Breadcrumb */}
      <div className="breadcrumb tt-no-print">
        <span>Home</span>
        <span>/</span>
        <span>Academic</span>
        <span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Timetable Schedule</span>
      </div>

      {/* Page Heading */}
      <div className="page-heading tt-no-print">
        <h4>{isStudent ? 'My Weekly Class Timetable' : 'Academic Timetable & Lecture Schedule'}</h4>
        <div style={{ fontSize: '13px', color: '#666' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* Student Class Info Banner */}
      {isStudent && studentClassSummary && (
        <div
          style={{
            marginBottom: '14px',
            padding: '12px 16px',
            background: '#061B35',
            color: '#FFFFFF',
            borderRadius: '10px',
            borderLeft: '4px solid #E8B52D',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <div>
            <div style={{ fontSize: '11px', color: '#E8B52D', fontWeight: 700, textTransform: 'uppercase' }}>
              Enrolled Student Schedule
            </div>
            <div style={{ fontSize: '15px', fontWeight: 700, marginTop: '2px' }}>
              {studentClassSummary.program} — {studentClassSummary.semester} ({studentClassSummary.section})
            </div>
          </div>
          <div style={{ fontSize: '12.5px', color: '#E2E8F0' }}>
            <strong>{stats.lecturesCount}</strong> Weekly Lectures • <strong>{stats.hoursLabel}</strong> Teaching Time
          </div>
        </div>
      )}

      {/* KPI Summary Bar */}
      <div className="tt-no-print" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', marginBottom: '16px' }}>
        <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Scheduled Slots</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#061B35', marginTop: '2px' }}>{stats.totalSlots}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Active Lectures</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#0B2545', marginTop: '2px' }}>{stats.lecturesCount}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Break Periods</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#B45309', marginTop: '2px' }}>{stats.breaksCount}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Rooms Allocated</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#065F46', marginTop: '2px' }}>{stats.roomsCount}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Weekly Lecture Hours</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#8A6300', marginTop: '2px' }}>{stats.hoursLabel}</div>
        </div>
      </div>

      {/* Filter Card */}
      <div className="filter-card tt-no-print">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: adding ? '18px' : 0 }}>
          <h5>Filter & Manage Lectures</h5>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ display: 'inline-flex', border: '1px solid #d1d5db', borderRadius: '8px', overflow: 'hidden', background: '#f8fafc' }}>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                style={{
                  padding: '6px 12px',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  border: 'none',
                  cursor: 'pointer',
                  background: viewMode === 'grid' ? '#061B35' : 'transparent',
                  color: viewMode === 'grid' ? '#E8B52D' : '#334155',
                }}
              >
                <i className="fa-solid fa-table-cells mr-1"></i> Grid View
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                style={{
                  padding: '6px 12px',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  border: 'none',
                  cursor: 'pointer',
                  background: viewMode === 'cards' ? '#061B35' : 'transparent',
                  color: viewMode === 'cards' ? '#E8B52D' : '#334155',
                }}
              >
                <i className="fa-solid fa-calendar-week mr-1"></i> Day Cards
              </button>
            </div>

            {canEdit && (
              <>
                <button
                  type="button"
                  className="btn-show"
                  onClick={openAvailabilityModal}
                  style={{ minHeight: '38px', padding: '6px 14px' }}
                >
                  <i className="fa-solid fa-user-clock mr-1"></i> Availability
                </button>
                <button
                  type="button"
                  className={adding ? 'btn-clear' : 'btn-create'}
                  onClick={() => (adding ? setAdding(false) : openAddForm())}
                  style={{ minHeight: '38px', padding: '6px 18px' }}
                >
                  <i className={`fa-solid ${adding ? 'fa-xmark' : 'fa-plus'} mr-1`}></i>
                  {adding ? 'Cancel' : 'Add Slot / Break'}
                </button>
              </>
            )}

            <button
              type="button"
              className="btn-print"
              onClick={() => window.print()}
              style={{ minHeight: '38px', padding: '6px 18px' }}
            >
              <i className="fa-solid fa-print mr-1"></i> Print
            </button>
          </div>
        </div>

        <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', marginTop: '14px' }}>
          {!isStudent && (
            <div className="form-group">
              <label>Filter by Program & Semester</label>
              <select
                value={classId}
                onChange={(e) => {
                  setClassId(e.target.value)
                  setSectionFilter('')
                }}
              >
                <option value="">All Programs & Semesters</option>
                {classes.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.semester || 'Semester 1'})
                  </option>
                ))}
              </select>
            </div>
          )}

          {!isStudent && filterSections.length > 0 && (
            <div className="form-group">
              <label>Filter by Section</label>
              <select
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
              >
                <option value="">All Sections</option>
                {filterSections.map(s => (
                  <option key={s.id} value={s.id}>
                    Section {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {!isStudent && (
            <div className="form-group">
              <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Filter by Teacher</span>
                {user.role === 'teacher' && (
                  <button
                    type="button"
                    onClick={() => setTeacherId(String(teacherId) === String(user.id) ? '' : String(user.id))}
                    style={{
                      background: String(teacherId) === String(user.id) ? '#061B35' : 'rgba(6,27,53,0.08)',
                      color: String(teacherId) === String(user.id) ? '#E8B52D' : '#061B35',
                      border: 'none',
                      borderRadius: '999px',
                      padding: '1px 8px',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      minHeight: 'auto'
                    }}
                  >
                    {String(teacherId) === String(user.id) ? 'Showing My Lectures' : 'My Lectures'}
                  </button>
                )}
              </label>
              <select
                value={teacherId}
                onChange={(e) => setTeacherId(e.target.value)}
              >
                <option value="">All Teachers</option>
                {teachers.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="form-group">
            <label>Filter by Day</label>
            <select
              value={dayFilter}
              onChange={(e) => setDayFilter(e.target.value)}
            >
              <option value="">All Days (Monday – Saturday)</option>
              {DAYS.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          {!isStudent && (
            <div className="form-group">
              <label>Filter by Room</label>
              <select
                value={roomFilter}
                onChange={(e) => setRoomFilter(e.target.value)}
              >
                <option value="">All Rooms</option>
                {availableRooms.map(r => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
          )}

          <div className="form-group">
            <label>Slot Type</label>
            <select
              value={slotTypeFilter}
              onChange={(e) => setSlotTypeFilter(e.target.value)}
            >
              <option value="all">All Slots</option>
              <option value="lectures">Lectures Only</option>
              <option value="breaks">Breaks Only</option>
            </select>
          </div>
        </div>

        {adding && canEdit && renderFormFields()}
      </div>

      {/* Timetable Display */}
      <div className="table-card">
        {!filteredRows ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
            <span>Loading timetable schedule...</span>
          </div>
        ) : filteredRows.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <Calendar className="w-10 h-10 mx-auto mb-2 opacity-40 text-slate-400" />
            <p style={{ fontWeight: 600, color: '#333' }}>No timetable entries match the selected filters</p>
          </div>
        ) : viewMode === 'grid' ? (
          <div>
            {renderMatrixTable('CLASS TIMETABLE FOR BSIT & ADP COMMERCE', bsitClasses, false)}
            {renderMatrixTable('CLASS TIMETABLE FOR INTER (I.COM / DIT / D.COM)', interClasses, true)}
            <div style={{ fontSize: '12px', color: '#526071', marginTop: '4px' }}>
              <strong>Day Legend:</strong> (1-6) Monday to Saturday &nbsp;|&nbsp; (1-3) Monday to Wednesday &nbsp;|&nbsp; (4-6) Thursday to Saturday
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
            {DAYS.filter(d => groupedByDay[d]?.length).map(day => (
              <div
                key={day}
                className="tt-print-block"
                style={{
                  border: '1px solid rgba(6, 27, 53, 0.12)',
                  borderRadius: '10px',
                  background: '#fff',
                  overflow: 'hidden'
                }}
              >
                <div style={{
                  padding: '12px 16px',
                  background: '#061B35',
                  borderBottom: '2px solid #E8B52D',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontWeight: 700,
                  color: '#FFFFFF'
                }}>
                  <span>{day}</span>
                  <span style={{ fontSize: '11px', color: '#061B35', background: '#E8B52D', padding: '2px 10px', borderRadius: '999px', fontWeight: 700 }}>
                    {groupedByDay[day].length} Slots
                  </span>
                </div>

                <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {groupedByDay[day].map(r => {
                    const isBreak = Boolean(r.is_break)
                    const dur = r.duration_minutes || calcDurationMinutes(r.start_time, r.end_time)
                    return (
                      <div
                        key={r.id}
                        style={{
                          padding: '10px 12px',
                          background: isBreak ? '#FFFBEB' : '#F5F5F5',
                          border: isBreak ? '1px solid #FDE68A' : '1px solid rgba(6, 27, 53, 0.1)',
                          borderRadius: '8px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '8px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div style={{
                            width: '38px',
                            height: '38px',
                            flexShrink: 0,
                            borderRadius: '8px',
                            background: isBreak ? '#92400E' : '#061B35',
                            color: isBreak ? '#FEF3C7' : '#E8B52D',
                            fontWeight: 700,
                            fontSize: '12px',
                            display: 'grid',
                            placeItems: 'center'
                          }}>
                            {isBreak ? <i className="fa-solid fa-mug-hot"></i> : `P${r.period}`}
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, color: isBreak ? '#92400E' : '#061B35', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span>{isBreak ? (r.break_label || 'Break / Recess') : (r.subject_name || '—')}</span>
                              {!classId && r.class_name && (
                                <span style={{
                                  fontSize: '10.5px',
                                  fontWeight: 600,
                                  background: '#E2E8F0',
                                  color: '#061B35',
                                  padding: '1px 7px',
                                  borderRadius: '999px'
                                }}>
                                  {formatClassLabel(r.class_name, r.class_semester)}
                                  {r.section_name ? ` (${r.section_name})` : ''}
                                </span>
                              )}
                              {dur && (
                                <span style={{
                                  fontSize: '10.5px',
                                  fontWeight: 600,
                                  background: '#ECFDF5',
                                  color: '#065F46',
                                  padding: '1px 7px',
                                  borderRadius: '999px'
                                }}>
                                  {dur}m
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '11px', color: '#44474D', marginTop: '2px' }}>
                              {isBreak ? (
                                <span style={{ color: '#92400E', fontWeight: 600 }}>Break Period (P{r.period})</span>
                              ) : (
                                <span style={{ color: '#061B35', fontWeight: 600 }}>{r.teacher_name || 'Faculty Member'}</span>
                              )}
                              {r.room && ` • ${r.room}`}
                              {r.start_time && ` • ${formatTime12(r.start_time)} - ${formatTime12(r.end_time)}`}
                            </div>
                          </div>
                        </div>

                        {canEdit && (
                          <div className="tt-no-print" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => openEditModal(r)}
                              title="Edit slot"
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: '#061B35',
                                cursor: 'pointer',
                                padding: '4px'
                              }}
                            >
                              <i className="fa-solid fa-pen-to-square"></i>
                            </button>
                            <button
                              type="button"
                              onClick={() => del(r.id)}
                              title="Delete slot"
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
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Lecture / Break Modal */}
      {editingRow && canEdit && (
        <div
          className="tt-no-print"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(6, 27, 53, 0.58)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div style={{ background: '#fff', borderRadius: '12px', maxWidth: '820px', width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '22px', boxShadow: '0 20px 50px rgba(0,0,0,0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', marginBottom: '14px', borderBottom: '2px solid #E8B52D' }}>
              <div>
                <h5 style={{ margin: 0, color: '#061B35', fontWeight: 800, fontSize: '16px' }}>
                  Edit Timetable Slot #{editingRow.id}
                </h5>
                <div style={{ fontSize: '12px', color: '#64748b' }}>
                  Conflict checks verify teacher, room, and class/section availability automatically
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                style={{ background: 'transparent', border: 'none', fontSize: '18px', cursor: 'pointer', color: '#475569' }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
            {renderFormFields({ isModal: true })}
          </div>
        </div>
      )}

      {/* Teacher & Room Availability Modal */}
      {availModalOpen && canEdit && (
        <div
          className="tt-no-print"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(6, 27, 53, 0.58)',
            zIndex: 1050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div style={{ background: '#fff', borderRadius: '12px', maxWidth: '920px', width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '22px', boxShadow: '0 20px 50px rgba(0,0,0,0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', marginBottom: '14px', borderBottom: '2px solid #E8B52D' }}>
              <div>
                <h5 style={{ margin: 0, color: '#061B35', fontWeight: 800, fontSize: '16px' }}>
                  Teacher & Room Availability Checker
                </h5>
                <div style={{ fontSize: '12px', color: '#64748b' }}>
                  Find free faculty members and vacant classrooms for any slot
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAvailModalOpen(false)}
                style={{ background: 'transparent', border: 'none', fontSize: '18px', cursor: 'pointer', color: '#475569' }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', marginBottom: '14px' }}>
              <div className="form-group">
                <label>Day</label>
                <select
                  value={availQuery.day_of_week}
                  onChange={(e) => setAvailQuery(prev => ({ ...prev, day_of_week: e.target.value }))}
                >
                  {DAYS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Period</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={availQuery.period}
                  onChange={(e) => {
                    const p = parseInt(e.target.value, 10) || 1
                    const preset = PERIOD_HEADERS_BSIT.find(x => x.period === p)
                    setAvailQuery(prev => ({
                      ...prev,
                      period: p,
                      start_time: preset ? preset.start : prev.start_time,
                      end_time: preset ? preset.end : prev.end_time,
                    }))
                  }}
                />
              </div>
              <div className="form-group">
                <label>Start Time</label>
                <input
                  type="time"
                  value={availQuery.start_time}
                  onChange={(e) => setAvailQuery(prev => ({ ...prev, start_time: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label>End Time</label>
                <input
                  type="time"
                  value={availQuery.end_time}
                  onChange={(e) => setAvailQuery(prev => ({ ...prev, end_time: e.target.value }))}
                />
              </div>
              <div className="form-group" style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button
                  type="button"
                  className="btn-create"
                  onClick={() => fetchAvailability(availQuery)}
                  style={{ width: '100%' }}
                >
                  <i className="fa-solid fa-magnifying-glass mr-1"></i> Check Slot
                </button>
              </div>
            </div>

            {availLoading ? (
              <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
                Checking availability...
              </div>
            ) : availData ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px' }}>
                {/* Teachers Availability */}
                <div style={{ border: '1px solid rgba(6,27,53,0.12)', borderRadius: '8px', overflow: 'hidden' }}>
                  <div style={{ background: '#061B35', color: '#fff', padding: '8px 12px', fontSize: '13px', fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                    <span>Faculty Teachers</span>
                    <span style={{ color: '#E8B52D' }}>
                      {availData.teachers.filter(t => t.available).length} / {availData.teachers.length} Free
                    </span>
                  </div>
                  <div style={{ maxHeight: '300px', overflowY: 'auto', padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {availData.teachers.map(t => (
                      <div
                        key={t.id}
                        style={{
                          padding: '8px 10px',
                          borderRadius: '6px',
                          background: t.available ? '#F0FDF4' : '#FEF2F2',
                          border: `1px solid ${t.available ? '#BBF7D0' : '#FECACA'}`,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '12.5px', color: '#061B35' }}>{t.full_name}</div>
                          <div style={{ fontSize: '11px', color: t.available ? '#166534' : '#991B1B' }}>
                            {t.available
                              ? (t.department || t.designation || 'Available')
                              : `Busy: ${t.conflict.class_name} (${t.conflict.subject_name || 'Lecture'})`}
                          </div>
                        </div>
                        {t.available && (adding || editingRow) && (
                          <button
                            type="button"
                            onClick={() => {
                              setForm(prev => ({ ...prev, is_break: false, teacher_id: String(t.id) }))
                              setAvailModalOpen(false)
                            }}
                            style={{
                              padding: '4px 8px',
                              fontSize: '11px',
                              fontWeight: 700,
                              borderRadius: '5px',
                              border: 'none',
                              background: '#061B35',
                              color: '#E8B52D',
                              cursor: 'pointer',
                            }}
                          >
                            Select
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Rooms Availability */}
                <div style={{ border: '1px solid rgba(6,27,53,0.12)', borderRadius: '8px', overflow: 'hidden' }}>
                  <div style={{ background: '#061B35', color: '#fff', padding: '8px 12px', fontSize: '13px', fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                    <span>Rooms & Labs</span>
                    <span style={{ color: '#E8B52D' }}>
                      {availData.rooms.filter(r => r.available).length} / {availData.rooms.length} Free
                    </span>
                  </div>
                  <div style={{ maxHeight: '300px', overflowY: 'auto', padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {availData.rooms.length === 0 ? (
                      <div style={{ padding: '16px', textAlign: 'center', color: '#64748b', fontSize: '12.5px' }}>
                        No rooms configured yet. Enter a room name when scheduling to track allocation.
                      </div>
                    ) : availData.rooms.map(r => (
                      <div
                        key={r.room}
                        style={{
                          padding: '8px 10px',
                          borderRadius: '6px',
                          background: r.available ? '#F0FDF4' : '#FEF2F2',
                          border: `1px solid ${r.available ? '#BBF7D0' : '#FECACA'}`,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '12.5px', color: '#061B35' }}>{r.room}</div>
                          <div style={{ fontSize: '11px', color: r.available ? '#166534' : '#991B1B' }}>
                            {r.available
                              ? 'Vacant for selected slot'
                              : `In use: ${r.conflict.class_name}${r.conflict.teacher_name ? ` • ${r.conflict.teacher_name}` : ''}`}
                          </div>
                        </div>
                        {r.available && (adding || editingRow) && (
                          <button
                            type="button"
                            onClick={() => {
                              setForm(prev => ({ ...prev, room: r.room }))
                              setAvailModalOpen(false)
                            }}
                            style={{
                              padding: '4px 8px',
                              fontSize: '11px',
                              fontWeight: 700,
                              borderRadius: '5px',
                              border: 'none',
                              background: '#061B35',
                              color: '#E8B52D',
                              cursor: 'pointer',
                            }}
                          >
                            Use Room
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
}
