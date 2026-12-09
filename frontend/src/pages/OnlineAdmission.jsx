import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../lib/api'
import { PublicHeader, PublicFooter } from '../components/PublicShell'
import { CollegeLogo } from '../components/CollegeBrand'
import { useToast } from '../components/Toast'

export default function OnlineAdmission() {
  const toast = useToast()
  const [tab, setTab] = useState('apply')
  const [classes, setClasses] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [errMsg, setErrMsg] = useState('')

  const [f, setF] = useState({
    applicant_name: '',
    father_name: '',
    cnic: '',
    email: '',
    phone: '',
    dob: '',
    gender: 'male',
    city: 'Kamoke',
    address: '',
    guardian_name: '',
    guardian_relation: 'Father',
    guardian_phone: '',
    program_applied: '',
    semester_applied: 'Semester 1',
    shift: 'Morning',
    previous_qualification: 'Intermediate / Matric',
    previous_institution: '',
    board_name: 'BISE Gujranwala',
    passing_year: String(new Date().getFullYear()),
    obtained_marks: '',
    total_marks: '1100',
  })

  const [files, setFiles] = useState({
    photo: null,
    cnic_doc: null,
    matric_doc: null,
    inter_doc: null,
    character_doc: null,
  })

  // Status tracking state
  const [trackAppNo, setTrackAppNo] = useState('')
  const [trackVerify, setTrackVerify] = useState('')
  const [trackLoading, setTrackLoading] = useState(false)
  const [trackResult, setTrackResult] = useState(null)
  const [trackError, setTrackError] = useState('')

  // Public merit list state
  const [meritProgram, setMeritProgram] = useState('')
  const [meritRows, setMeritRows] = useState([])
  const [meritLoading, setMeritLoading] = useState(false)

  useEffect(() => {
    api.get('/admissions/programs').then((r) => {
      const list = r.data || []
      setClasses(list)
      if (list.length) {
        setF((prev) => prev.program_applied ? prev : ({
          ...prev,
          program_applied: list[0].name,
          semester_applied: list[0].semester || 'Semester 1',
        }))
      }
    }).catch(() => {})
  }, [])

  const uniquePrograms = useMemo(() => {
    const names = Array.from(new Set(classes.map((c) => c.name)))
    return names.length ? names : ['BSIT', 'ADP Commerce', 'I.Com', 'D.Com', 'DIT']
  }, [classes])

  const semesterOptions = useMemo(() => {
    const filtered = classes.filter((c) => c.name === f.program_applied).map((c) => c.semester)
    return filtered.length ? Array.from(new Set(filtered)) : ['Semester 1', '1st Year', 'Part 1 (Annual)']
  }, [classes, f.program_applied])

  const livePercentage = useMemo(() => {
    const ob = Number(f.obtained_marks)
    const tot = Number(f.total_marks)
    if (!ob || !tot || ob <= 0 || tot <= 0 || ob > tot) return null
    return ((ob / tot) * 100).toFixed(2)
  }, [f.obtained_marks, f.total_marks])

  const upd = (k) => (e) => setF({ ...f, [k]: e.target.value })

  function handleProgramChange(prog) {
    const firstSem = classes.find((c) => c.name === prog)?.semester || 'Semester 1'
    setF({ ...f, program_applied: prog, semester_applied: firstSem })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setErrMsg('')
    if (f.obtained_marks && f.total_marks && Number(f.obtained_marks) > Number(f.total_marks)) {
      setErrMsg('Obtained marks cannot exceed total marks.')
      return
    }

    setSubmitting(true)
    try {
      const fd = new FormData()
      Object.entries(f).forEach(([k, v]) => {
        if (v !== '' && v !== null && v !== undefined) fd.append(k, v)
      })
      Object.entries(files).forEach(([k, file]) => {
        if (file) fd.append(k, file)
      })

      const { data } = await api.post('/admissions/apply', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setReceipt(data)
      setTrackAppNo(data.application_number)
      setTrackVerify(f.email)
      toast.success(`Application submitted! Number: ${data.application_number}`)
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to submit admission application'
      setErrMsg(msg)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleTrack(e) {
    e.preventDefault()
    setTrackError('')
    setTrackResult(null)
    setTrackLoading(true)
    try {
      const q = new URLSearchParams({ application_number: trackAppNo.trim(), verify: trackVerify.trim() })
      const { data } = await api.get(`/admissions/track?${q}`)
      setTrackResult(data)
    } catch (err) {
      setTrackError(err.response?.data?.error || 'Application not found')
    } finally {
      setTrackLoading(false)
    }
  }

  async function loadMeritList(prog = meritProgram) {
    setMeritLoading(true)
    try {
      const q = new URLSearchParams()
      if (prog) q.set('program_applied', prog)
      const { data } = await api.get(`/admissions/merit-list/public?${q}`)
      setMeritRows(data || [])
    } catch {
      setMeritRows([])
    } finally {
      setMeritLoading(false)
    }
  }

  useEffect(() => {
    if (tab === 'merit') loadMeritList(meritProgram)
  }, [tab, meritProgram])

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F5F5] text-[#1B1B1E]">
      <PublicHeader active="admissions" />

      <section className="bg-gradient-to-r from-[#041326] via-[#061B35] to-[#1E314C] text-white border-b-4 border-[#E8B52D] py-10 px-4">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <CollegeLogo className="w-16 h-16 rounded-2xl border-2 border-[#E8B52D]/60 shadow-lg" />
            <div>
              <span className="inline-block px-3 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#E8B52D] text-[#061B35] mb-1.5">
                Admissions Portal {new Date().getFullYear()}
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold font-headline">
                Govt. Graduate College of Commerce, Kamoke
              </h1>
              <p className="text-sm text-white/80 mt-0.5">
                Online Admission Form, Status Tracking &amp; Official Merit Lists
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTab('apply')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition ${tab === 'apply' ? 'bg-[#E8B52D] text-[#061B35]' : 'bg-white/10 text-white hover:bg-white/20'}`}
            >
              <i className="fa-solid fa-file-signature mr-1.5"></i>Apply Online
            </button>
            <button
              type="button"
              onClick={() => setTab('track')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition ${tab === 'track' ? 'bg-[#E8B52D] text-[#061B35]' : 'bg-white/10 text-white hover:bg-white/20'}`}
            >
              <i className="fa-solid fa-magnifying-glass mr-1.5"></i>Track Status
            </button>
            <button
              type="button"
              onClick={() => setTab('merit')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition ${tab === 'merit' ? 'bg-[#E8B52D] text-[#061B35]' : 'bg-white/10 text-white hover:bg-white/20'}`}
            >
              <i className="fa-solid fa-award mr-1.5"></i>Merit List
            </button>
          </div>
        </div>
      </section>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8">
        {tab === 'apply' && (
          receipt ? (
            <div className="bg-white rounded-2xl border-2 border-[#E8B52D] shadow-xl p-6 sm:p-8 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 mx-auto grid place-items-center text-3xl">
                <i className="fa-solid fa-circle-check"></i>
              </div>
              <h2 className="text-2xl font-extrabold text-[#061B35]">Application Submitted Successfully</h2>
              <p className="text-sm text-slate-600 max-w-lg mx-auto">
                Keep your Application Number safe to track your merit status and document review online.
              </p>
              <div className="inline-block px-6 py-3 rounded-xl bg-[#061B35] text-[#E8B52D] font-mono text-xl font-extrabold tracking-wider">
                {receipt.application_number}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto text-left bg-slate-50 p-4 rounded-xl border border-slate-200 text-sm">
                <div><span className="text-xs text-slate-500 block">Applicant</span><b>{receipt.applicant_name}</b></div>
                <div><span className="text-xs text-slate-500 block">Program</span><b>{receipt.program_applied} ({receipt.semester_applied})</b></div>
                <div><span className="text-xs text-slate-500 block">Academic Merit %</span><b>{receipt.percentage != null ? `${receipt.percentage}%` : '—'}</b></div>
              </div>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <button type="button" onClick={() => window.print()} className="btn-outline">
                  <i className="fa-solid fa-print"></i> Print Slip
                </button>
                <button type="button" onClick={() => setTab('track')} className="btn-primary">
                  <i className="fa-solid fa-magnifying-glass"></i> Track My Application
                </button>
                <button type="button" onClick={() => setReceipt(null)} className="btn-gold">
                  Submit Another Application
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
              <div>
                <h2 className="text-xl font-extrabold text-[#061B35]">Online Admission Application Form</h2>
                <p className="text-xs text-slate-500 mt-1">All uploaded documents are stored privately and reviewed strictly by the College Admission Committee.</p>
              </div>

              {errMsg && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
                  <i className="fa-solid fa-circle-exclamation mr-1.5"></i>{errMsg}
                </div>
              )}

              {/* Section 1: Personal Details */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-[#061B35] border-b border-slate-200 pb-1.5">
                  1. Personal &amp; Contact Information
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="label">Applicant Full Name *</label>
                    <input className="input" required value={f.applicant_name} onChange={upd('applicant_name')} placeholder="Full name as per Matric" />
                  </div>
                  <div>
                    <label className="label">Father Name *</label>
                    <input className="input" required value={f.father_name} onChange={upd('father_name')} placeholder="Father full name" />
                  </div>
                  <div>
                    <label className="label">CNIC / B-Form</label>
                    <input className="input" value={f.cnic} onChange={upd('cnic')} placeholder="34102-1234567-1" />
                  </div>
                  <div>
                    <label className="label">Email Address *</label>
                    <input type="email" className="input" required value={f.email} onChange={upd('email')} placeholder="applicant@example.com" />
                  </div>
                  <div>
                    <label className="label">Mobile Phone *</label>
                    <input className="input" required value={f.phone} onChange={upd('phone')} placeholder="0300-1234567" />
                  </div>
                  <div>
                    <label className="label">Date of Birth</label>
                    <input type="date" className="input" value={f.dob} onChange={upd('dob')} />
                  </div>
                  <div>
                    <label className="label">Gender</label>
                    <select className="input" value={f.gender} onChange={upd('gender')}>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">City</label>
                    <input className="input" value={f.city} onChange={upd('city')} />
                  </div>
                  <div>
                    <label className="label">Guardian Phone</label>
                    <input className="input" value={f.guardian_phone} onChange={upd('guardian_phone')} placeholder="0300-7654321" />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="label">Residential Address</label>
                    <input className="input" value={f.address} onChange={upd('address')} placeholder="Full street / Mohallah / Village address" />
                  </div>
                </div>
              </div>

              {/* Section 2: Program & Academic Qualification */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-[#061B35] border-b border-slate-200 pb-1.5">
                  2. Program Selection &amp; Previous Academic Qualification
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="label">Program Applied *</label>
                    <select className="input" required value={f.program_applied} onChange={(e) => handleProgramChange(e.target.value)}>
                      {uniquePrograms.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">Semester / Part</label>
                    <select className="input" value={f.semester_applied} onChange={upd('semester_applied')}>
                      {semesterOptions.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">Preferred Shift</label>
                    <select className="input" value={f.shift} onChange={upd('shift')}>
                      <option value="Morning">Morning</option>
                      <option value="Evening">Evening</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Previous Qualification *</label>
                    <input className="input" required value={f.previous_qualification} onChange={upd('previous_qualification')} placeholder="e.g. Matric / F.Sc / I.Com" />
                  </div>
                  <div>
                    <label className="label">Previous School / College</label>
                    <input className="input" value={f.previous_institution} onChange={upd('previous_institution')} placeholder="Institution name" />
                  </div>
                  <div>
                    <label className="label">Board / University</label>
                    <input className="input" value={f.board_name} onChange={upd('board_name')} placeholder="e.g. BISE Gujranwala" />
                  </div>
                  <div>
                    <label className="label">Passing Year</label>
                    <input className="input" value={f.passing_year} onChange={upd('passing_year')} placeholder="2026" />
                  </div>
                  <div>
                    <label className="label">Obtained Marks *</label>
                    <input type="number" min="0" step="1" className="input" required value={f.obtained_marks} onChange={upd('obtained_marks')} placeholder="e.g. 880" />
                  </div>
                  <div>
                    <label className="label">
                      Total Marks * {livePercentage && <span className="ml-1 text-emerald-700 font-bold">({livePercentage}%)</span>}
                    </label>
                    <input type="number" min="1" step="1" className="input" required value={f.total_marks} onChange={upd('total_marks')} placeholder="e.g. 1100" />
                  </div>
                </div>
              </div>

              {/* Section 3: Secure Document Uploads */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-[#061B35] border-b border-slate-200 pb-1.5">
                  3. Document Uploads (PDF, JPG, PNG, WebP — Max 5MB each)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[
                    { key: 'photo', label: 'Passport Photo', accept: 'image/jpeg,image/png,image/webp' },
                    { key: 'cnic_doc', label: 'CNIC / B-Form Scan', accept: '.pdf,image/jpeg,image/png,image/webp' },
                    { key: 'matric_doc', label: 'Matric Certificate / Result', accept: '.pdf,image/jpeg,image/png,image/webp' },
                    { key: 'inter_doc', label: 'Inter / Equivalent Result (if applicable)', accept: '.pdf,image/jpeg,image/png,image/webp' },
                    { key: 'character_doc', label: 'Character Certificate', accept: '.pdf,image/jpeg,image/png,image/webp' },
                  ].map((d) => (
                    <div key={d.key} className="p-3 rounded-lg border border-slate-200 bg-slate-50/70">
                      <label className="label">{d.label}</label>
                      <input
                        type="file"
                        accept={d.accept}
                        onChange={(e) => setFiles((prev) => ({ ...prev, [d.key]: e.target.files?.[0] || null }))}
                        className="text-xs w-full"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <Link to="/login" className="text-xs font-semibold text-[#061B35] hover:underline">
                  Already enrolled? Sign in to Portal →
                </Link>
                <button type="submit" disabled={submitting} className="btn-gold px-6 py-2.5">
                  <i className={`fa-solid ${submitting ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`}></i>
                  {submitting ? 'Submitting Application...' : 'Submit Admission Application'}
                </button>
              </div>
            </form>
          )
        )}

        {tab === 'track' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="text-xl font-extrabold text-[#061B35]">Track Admission Status</h2>
              <p className="text-xs text-slate-500 mt-1">Enter your Application Number and registered Email or CNIC to verify and view your status.</p>
            </div>

            <form onSubmit={handleTrack} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div>
                <label className="label">Application Number *</label>
                <input className="input" required value={trackAppNo} onChange={(e) => setTrackAppNo(e.target.value)} placeholder="e.g. GGCC-ADM-2026-0001" />
              </div>
              <div>
                <label className="label">Email or CNIC *</label>
                <input className="input" required value={trackVerify} onChange={(e) => setTrackVerify(e.target.value)} placeholder="Registered email or CNIC" />
              </div>
              <button type="submit" disabled={trackLoading} className="btn-primary h-[42px]">
                <i className={`fa-solid ${trackLoading ? 'fa-spinner fa-spin' : 'fa-magnifying-glass'}`}></i>
                Check Status
              </button>
            </form>

            {trackError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
                {trackError}
              </div>
            )}

            {trackResult && (
              <div className="p-5 rounded-xl bg-slate-50 border border-[#E8B52D]/60 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <div className="font-mono text-xs text-slate-500">{trackResult.application_number}</div>
                    <h3 className="text-lg font-extrabold text-[#061B35]">{trackResult.applicant_name}</h3>
                    <div className="text-xs text-slate-600">S/D of {trackResult.father_name} • {trackResult.program_applied} ({trackResult.semester_applied}) • {trackResult.shift}</div>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                    trackResult.status === 'approved' ? 'bg-emerald-100 text-emerald-800' :
                      trackResult.status === 'rejected' ? 'bg-red-100 text-red-800' :
                        trackResult.status === 'under_review' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                  }`}>
                    {trackResult.status.replace('_', ' ')}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div><span className="text-slate-500 block">Academic Score</span><b>{trackResult.percentage != null ? `${trackResult.percentage}%` : '—'}</b></div>
                  <div><span className="text-slate-500 block">Documents Attached</span><b>{trackResult.document_count} files</b></div>
                  <div><span className="text-slate-500 block">Merit Rank</span><b>{trackResult.merit_list_published ? `#${trackResult.merit_rank}` : 'Not Published'}</b></div>
                  <div><span className="text-slate-500 block">Enrolled Roll No.</span><b className="font-mono text-[#061B35]">{trackResult.enrolled_roll_number || 'Pending Enrollment'}</b></div>
                </div>

                {trackResult.remarks && (
                  <div className="text-xs bg-white p-3 rounded-lg border border-slate-200">
                    <b>Committee Remarks:</b> {trackResult.remarks}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'merit' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold text-[#061B35]">Published Merit Lists</h2>
                <p className="text-xs text-slate-500 mt-1">Official merit lists published by Govt. Graduate College of Commerce, Kamoke.</p>
              </div>
              <select className="input w-auto min-w-[200px]" value={meritProgram} onChange={(e) => setMeritProgram(e.target.value)}>
                <option value="">All Programs</option>
                {uniquePrograms.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>

            {meritLoading ? (
              <div className="py-10 text-center text-slate-500 text-sm">Loading merit list...</div>
            ) : meritRows.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-sm border border-dashed border-slate-300 rounded-xl">
                <i className="fa-solid fa-award text-3xl text-[#E8B52D] mb-2 block"></i>
                No merit list has been published for the selected program yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="table w-full">
                  <thead>
                    <tr>
                      <th>Merit #</th>
                      <th>App No.</th>
                      <th>Applicant</th>
                      <th>Father Name</th>
                      <th>Program</th>
                      <th>Marks</th>
                      <th>Merit %</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {meritRows.map((m, idx) => (
                      <tr key={m.application_number || idx}>
                        <td className="font-extrabold text-[#061B35]">#{m.merit_rank || idx + 1}</td>
                        <td className="font-mono text-xs">{m.application_number}</td>
                        <td className="font-semibold">{m.applicant_name}</td>
                        <td>{m.father_name || '—'}</td>
                        <td>{m.program_applied} ({m.shift})</td>
                        <td className="font-mono text-xs">{m.obtained_marks}/{m.total_marks}</td>
                        <td className="font-bold text-emerald-700">{m.percentage}%</td>
                        <td>
                          <span className="badge bg-[#061B35] text-[#E8B52D]">
                            {m.is_enrolled ? 'Enrolled' : m.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>

      <PublicFooter />
    </div>
  )
}
