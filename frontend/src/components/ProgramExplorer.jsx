import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CLASSES, FACULTY, PERIOD_TIMES, PROGRAM_KEY, PROGRAM_EXTRA } from '../lib/collegeData'

const TABS = [
  { id: 'overview', label: 'Overview', icon: 'fa-circle-info' },
  { id: 'scheme', label: 'Classes & Subjects', icon: 'fa-book' },
  { id: 'week', label: 'Weekly Lectures', icon: 'fa-calendar-week' },
  { id: 'faculty', label: 'Faculty', icon: 'fa-chalkboard-user' },
  { id: 'admission', label: 'Eligibility & Careers', icon: 'fa-graduation-cap' },
]

const fmt = (t) => {
  const [h, m] = t.split(':').map(Number)
  const ap = h >= 12 ? 'PM' : 'AM'
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${ap}`
}

function Stat({ icon, value, label }) {
  return (
    <div className="rounded-xl border border-primary/15 bg-primary/5 p-3.5 text-center">
      <i className={`fa-solid ${icon} text-secondary text-lg`}></i>
      <div className="text-2xl font-bold text-primary font-display mt-1">{value}</div>
      <div className="text-[11px] uppercase tracking-wide text-on-surface-variant font-semibold">{label}</div>
    </div>
  )
}

export default function ProgramExplorer({ program }) {
  const [tab, setTab] = useState('overview')
  const [classKey, setClassKey] = useState(null)

  const pkey = PROGRAM_KEY[program.id]
  const extra = PROGRAM_EXTRA[pkey]
  const classes = useMemo(() => CLASSES.filter((c) => c.program === pkey), [pkey])
  const faculty = useMemo(() => FACULTY.filter((f) => f.programs.includes(pkey)), [pkey])
  const subjectCount = useMemo(() => new Set(classes.flatMap((c) => c.subjects.map((s) => s.name))).size, [classes])
  const activeClass = classes.find((c) => c.key === classKey) || classes[0]

  const weeklyLectures = useMemo(
    () => classes.reduce((n, c) => n + c.periods.reduce((m, p) => m + (p.days === 'Mon–Sat' ? 6 : 3), 0), 0),
    [classes],
  )

  // reset inner state when program changes (parent keys this component by program id)
  return (
    <div className="card shadow-sm border border-primary/15 overflow-hidden">
      <div className="p-6 sm:p-8 border-b border-outline-variant/40">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-block text-[11px] font-bold tracking-wider uppercase text-secondary bg-primary px-2.5 py-1 rounded-full">
              {program.boardShort}
            </span>
            <h3 className="text-2xl font-bold text-primary font-headline mt-2">{program.title}</h3>
            <p className="text-sm text-on-surface-variant mt-1">{extra.level}</p>
          </div>
          <Link
            to="/admissions"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-secondary text-on-secondary text-sm font-bold shadow-sm hover:-translate-y-0.5 transition"
          >
            <i className="fa-solid fa-file-signature"></i> Apply for {program.shortTitle}
          </Link>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
          <Stat icon="fa-hourglass-half" value={program.duration} label="Duration" />
          <Stat icon="fa-users-rectangle" value={classes.length} label="Active classes" />
          <Stat icon="fa-book-open" value={subjectCount} label="Subjects taught" />
          <Stat icon="fa-person-chalkboard" value={faculty.length} label="Faculty" />
        </div>
      </div>

      <div role="tablist" className="flex gap-1 overflow-x-auto px-3 pt-3 border-b border-outline-variant/40 bg-surface-container-low">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-t-lg border border-b-0 transition ${
              tab === t.id
                ? 'bg-surface text-primary border-outline-variant/60'
                : 'border-transparent text-on-surface-variant hover:text-primary'
            }`}
          >
            <i className={`fa-solid ${t.icon} text-secondary`}></i>
            {t.label}
          </button>
        ))}
      </div>

      <div className="p-6 sm:p-8">
        {tab === 'overview' && (
          <div className="grid lg:grid-cols-5 gap-8">
            <div className="lg:col-span-3 space-y-5">
              <p className="text-on-surface-variant leading-7">{program.description}</p>
              <dl className="grid sm:grid-cols-2 gap-3 text-sm">
                {[
                  ['Structure', program.structure],
                  ['Affiliation', program.affiliation],
                  ['Shifts', 'Morning (Mon – Sat)'],
                  ['Weekly lectures (all classes)', `${weeklyLectures} periods`],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-outline-variant/50 p-3">
                    <dt className="text-[11px] uppercase tracking-wide font-bold text-primary">{k}</dt>
                    <dd className="text-on-surface-variant mt-0.5">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex flex-wrap gap-2.5 text-xs font-semibold">
                {program.tags.map((tag) => (
                  <span key={tag.label} className="bg-primary/5 border border-primary/15 text-primary px-3.5 py-2 rounded-full">
                    <i className={`fa-solid ${tag.icon} text-secondary mr-1.5`}></i>
                    {tag.label}
                  </span>
                ))}
              </div>
            </div>
            <div className="lg:col-span-2">
              <h4 className="font-title font-bold text-primary mb-3">What you will learn</h4>
              <ul className="space-y-2.5">
                {extra.outcomes.map((o) => (
                  <li key={o} className="flex gap-2.5 text-sm text-on-surface-variant">
                    <i className="fa-solid fa-circle-check text-secondary mt-0.5"></i>
                    {o}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {tab === 'scheme' && (
          <div>
            <div className="flex flex-wrap gap-2 mb-5">
              {classes.map((c) => (
                <button
                  key={c.key}
                  onClick={() => setClassKey(c.key)}
                  className={`px-4 py-2 rounded-full border text-sm font-semibold transition ${
                    activeClass.key === c.key ? 'bg-primary text-on-primary border-primary' : 'bg-surface hover:bg-surface-container border-outline-variant/60 text-primary'
                  }`}
                >
                  {c.semester}
                  <span className="ml-2 text-[11px] opacity-70">{c.session}</span>
                </button>
              ))}
            </div>
            <div className="overflow-x-auto rounded-xl border border-outline-variant/50">
              <table className="w-full text-sm">
                <thead className="bg-primary text-on-primary text-left">
                  <tr>
                    <th className="px-4 py-3 w-12">#</th>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3">Teacher</th>
                  </tr>
                </thead>
                <tbody>
                  {activeClass.subjects.map((s, i) => (
                    <tr key={s.name} className="border-t border-outline-variant/40 odd:bg-surface-container-low/60">
                      <td className="px-4 py-3 text-on-surface-variant">{i + 1}</td>
                      <td className="px-4 py-3 font-semibold text-primary">{s.name}</td>
                      <td className="px-4 py-3 text-on-surface-variant">{s.teachers.join(', ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-on-surface-variant mt-3">
              Section: {activeClass.section} • Session {activeClass.session}
            </p>
          </div>
        )}

        {tab === 'week' && (
          <div>
            <div className="flex flex-wrap gap-2 mb-5">
              {classes.map((c) => (
                <button
                  key={c.key}
                  onClick={() => setClassKey(c.key)}
                  className={`px-4 py-2 rounded-full border text-sm font-semibold transition ${
                    activeClass.key === c.key ? 'bg-primary text-on-primary border-primary' : 'bg-surface hover:bg-surface-container border-outline-variant/60 text-primary'
                  }`}
                >
                  {c.semester}
                </button>
              ))}
            </div>
            <div className="overflow-x-auto rounded-xl border border-outline-variant/50">
              <table className="w-full text-sm">
                <thead className="bg-primary text-on-primary text-left">
                  <tr>
                    <th className="px-4 py-3">Period</th>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Days</th>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3">Teacher</th>
                  </tr>
                </thead>
                <tbody>
                  {activeClass.periods.map((p, i) => {
                    const t = PERIOD_TIMES.regular[p.p]
                    return (
                      <tr key={i} className="border-t border-outline-variant/40 odd:bg-surface-container-low/60">
                        <td className="px-4 py-3 font-bold text-primary">{p.p}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-on-surface-variant">{fmt(t[0])} – {fmt(t[1])}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-semibold">{p.days}</span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-primary">{p.subject}</td>
                        <td className="px-4 py-3 text-on-surface-variant">{p.teacher}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {pkey !== 'BSIT' && pkey !== 'ADP Commerce' && (
              <p className="text-xs text-on-surface-variant mt-3">
                <i className="fa-solid fa-circle-info text-secondary mr-1"></i>
                Friday has shorter periods (08:30 AM – 12:00 PM) for this program.
              </p>
            )}
          </div>
        )}

        {tab === 'faculty' && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {faculty.map((f) => (
              <div key={f.name} className="rounded-xl border border-outline-variant/50 p-4 flex gap-3">
                <span className="w-11 h-11 rounded-full bg-primary text-secondary flex items-center justify-center font-bold shrink-0">
                  {f.name.replace(/^(Sir|Mam)\s+/i, '').charAt(0)}
                </span>
                <div className="min-w-0">
                  <div className="font-bold text-primary leading-tight">{f.name}</div>
                  <div className="text-xs text-on-surface-variant mt-1 line-clamp-2">{f.subjects.join(' • ')}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'admission' && (
          <div className="grid md:grid-cols-2 gap-8">
            <div>
              <h4 className="font-title font-bold text-primary mb-3">
                <i className="fa-solid fa-clipboard-list text-secondary mr-2"></i>Eligibility
              </h4>
              <ul className="space-y-2.5 mb-6">
                {extra.eligibility.map((e) => (
                  <li key={e} className="flex gap-2.5 text-sm text-on-surface-variant">
                    <i className="fa-solid fa-check text-secondary mt-0.5"></i>
                    {e}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-on-surface-variant rounded-lg bg-secondary/10 border border-secondary/30 p-3">
                Final criteria are set by the affiliating body ({program.boardShort}). Please confirm with the admission office before applying.
              </p>
            </div>
            <div>
              <h4 className="font-title font-bold text-primary mb-3">
                <i className="fa-solid fa-briefcase text-secondary mr-2"></i>Career & Next Steps
              </h4>
              <div className="flex flex-wrap gap-2">
                {extra.careers.map((c) => (
                  <span key={c} className="px-3 py-1.5 rounded-full bg-primary/5 border border-primary/15 text-primary text-xs font-semibold">
                    {c}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
