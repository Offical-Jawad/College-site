import { useMemo, useState } from 'react'
import { FACULTY } from '../lib/collegeData'

const PROGRAMS = ['All', 'BSIT', 'ADP Commerce', 'I.Com', 'D.Com', 'DIT']

export default function FacultyDirectory() {
  const [filter, setFilter] = useState('All')
  const [q, setQ] = useState('')

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return FACULTY.filter(
      (f) =>
        (filter === 'All' || f.programs.includes(filter)) &&
        (!s || f.name.toLowerCase().includes(s) || f.subjects.some((x) => x.toLowerCase().includes(s))),
    )
  }, [filter, q])

  return (
    <section id="faculty" className="bg-surface py-16 md:py-20 border-t border-outline-variant/40">
      <div className="max-w-7xl mx-auto px-4 md:px-6">
        <div className="text-center flex flex-col items-center gap-2 reveal">
          <span className="text-primary font-semibold text-xs tracking-wider uppercase">
            <i className="fa-solid fa-chalkboard-user text-secondary mr-1.5"></i>FACULTY
          </span>
          <h2 className="font-headline text-2xl sm:text-3xl font-bold text-primary uppercase tracking-wide">Our Teaching Faculty</h2>
          <div className="w-14 h-0.5 bg-secondary mt-1" aria-hidden="true"></div>
          <p className="text-sm text-on-surface-variant max-w-2xl mt-2">
            {FACULTY.length} faculty members teaching across five programs. Search by name or subject.
          </p>
        </div>

        <div className="mt-8 flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
          <div className="flex flex-wrap gap-2">
            {PROGRAMS.map((p) => (
              <button
                key={p}
                onClick={() => setFilter(p)}
                className={`px-4 py-2 rounded-full border text-sm font-semibold transition ${
                  filter === p ? 'bg-primary text-on-primary border-primary' : 'bg-surface border-outline-variant/60 text-primary hover:bg-surface-container'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <label className="relative md:w-72">
            <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-sm"></i>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search teacher or subject"
              className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-outline-variant/60 bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-secondary"
            />
          </label>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-8">
          {list.map((f) => (
            <article key={f.name} className="card p-5 border border-primary/10 hover:border-secondary transition">
              <div className="flex items-center gap-3">
                <span className="w-12 h-12 rounded-full bg-primary text-secondary flex items-center justify-center text-lg font-bold">
                  {f.name.replace(/^(Sir|Mam)\s+/i, '').charAt(0)}
                </span>
                <div className="min-w-0">
                  <h3 className="font-title font-bold text-primary leading-tight">{f.name}</h3>
                  <p className="text-xs text-on-surface-variant">{f.lecturesPerWeek} lectures / week</p>
                </div>
              </div>
              <div className="mt-4 text-[11px] font-bold uppercase tracking-wide text-primary">Subjects</div>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {f.subjects.map((s) => (
                  <span key={s} className="px-2.5 py-1 rounded-full bg-primary/5 border border-primary/15 text-xs text-primary font-medium">{s}</span>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {f.programs.map((p) => (
                  <span key={p} className="px-2.5 py-1 rounded-full bg-secondary/15 text-xs text-primary font-semibold">{p}</span>
                ))}
              </div>
            </article>
          ))}
          {list.length === 0 && (
            <p className="col-span-full text-center text-on-surface-variant py-10">No faculty match your search.</p>
          )}
        </div>
      </div>
    </section>
  )
}
