import { useMemo, useState } from 'react'
import { CLASSES, PERIOD_TIMES } from '../lib/collegeData'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const RANGE = { 'Mon–Sat': DAYS, 'Mon–Wed': DAYS.slice(0, 3), 'Thu–Sat': DAYS.slice(3) }
const INTER = new Set(['I.Com', 'D.Com', 'DIT'])

const fmt = (t) => {
  const [h, m] = t.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}

function timesFor(cls, day, p) {
  const t = INTER.has(cls.program) && day === 'Friday' ? PERIOD_TIMES.friday[p] : PERIOD_TIMES.regular[p]
  return `${fmt(t[0])} – ${fmt(t[1])}`
}

function lecturesOn(cls, day) {
  return cls.periods
    .filter((x) => RANGE[x.days].includes(day))
    .sort((a, b) => a.p - b.p)
    .map((x) => ({ ...x, time: timesFor(cls, day, x.p) }))
}

export default function TimetableViewer() {
  const [key, setKey] = useState(CLASSES[0].key)
  const cls = CLASSES.find((c) => c.key === key)
  const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long' })
  const [day, setDay] = useState(DAYS.includes(todayName) ? todayName : 'Monday')
  const isToday = day === todayName

  const grid = useMemo(() => {
    const rows = [1, 2, 3, 4, 5, 6]
    return rows.map((p) => ({
      p,
      cells: DAYS.map((d) => cls.periods.find((x) => x.p === p && RANGE[x.days].includes(d)) || null),
    }))
  }, [cls])

  const today = lecturesOn(cls, day)

  return (
    <section id="timetable" className="bg-surface-container-low py-16 md:py-20 border-t border-outline-variant/40">
      <div className="max-w-7xl mx-auto px-4 md:px-6">
        <div className="text-center flex flex-col items-center gap-2 reveal">
          <span className="text-primary font-semibold text-xs tracking-wider uppercase">
            <i className="fa-solid fa-calendar-days text-secondary mr-1.5"></i>TIMETABLE
          </span>
          <h2 className="font-headline text-2xl sm:text-3xl font-bold text-primary uppercase tracking-wide">Class Timetable</h2>
          <div className="w-14 h-0.5 bg-secondary mt-1" aria-hidden="true"></div>
          <p className="text-sm text-on-surface-variant max-w-2xl mt-2">
            Select your class to see lectures for any day and the full weekly plan. Lecture hours: 8:30 AM – 1:00 PM (Friday: until 12:00 PM for I.Com, D.Com and DIT).
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-2 mt-8">
          {CLASSES.map((c) => (
            <button
              key={c.key}
              onClick={() => setKey(c.key)}
              className={`px-4 py-2 rounded-full border text-sm font-semibold transition ${
                key === c.key ? 'bg-primary text-on-primary border-primary' : 'bg-surface border-outline-variant/60 text-primary hover:bg-surface-container'
              }`}
            >
              {c.program} • {c.semester}
            </button>
          ))}
        </div>

        <div className="mt-8 grid lg:grid-cols-3 gap-6">
          {/* Day view */}
          <div className="card p-5 border border-primary/15">
            <div className="flex gap-1 overflow-x-auto pb-2">
              {DAYS.map((d) => (
                <button
                  key={d}
                  onClick={() => setDay(d)}
                  className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    day === d ? 'bg-secondary text-on-secondary' : 'bg-primary/5 text-primary hover:bg-primary/10'
                  }`}
                >
                  {d.slice(0, 3)}
                  {d === todayName && <span className="ml-1 text-[9px]">●</span>}
                </button>
              ))}
            </div>
            <h3 className="font-title font-bold text-primary mt-3">
              {isToday ? "Today's lectures" : `${day}'s lectures`}
              <span className="text-xs font-normal text-on-surface-variant ml-2">{today.length} periods</span>
            </h3>
            <ol className="mt-3 space-y-2.5">
              {today.map((l) => (
                <li key={l.p} className="flex gap-3 rounded-lg border border-outline-variant/50 p-3">
                  <span className="w-8 h-8 rounded-full bg-primary text-secondary font-bold flex items-center justify-center text-sm shrink-0">{l.p}</span>
                  <div className="min-w-0">
                    <div className="font-semibold text-primary leading-tight">{l.subject}</div>
                    <div className="text-xs text-on-surface-variant mt-0.5">{l.teacher}</div>
                    <div className="text-xs text-on-surface-variant"><i className="fa-regular fa-clock mr-1 text-secondary"></i>{l.time}</div>
                  </div>
                </li>
              ))}
              {today.length === 0 && <li className="text-sm text-on-surface-variant">No lectures scheduled.</li>}
            </ol>
          </div>

          {/* Weekly grid */}
          <div className="lg:col-span-2 card p-5 border border-primary/15">
            <h3 className="font-title font-bold text-primary mb-3">
              Weekly plan — {cls.program} {cls.semester}
              <span className="text-xs font-normal text-on-surface-variant ml-2">Session {cls.session}</span>
            </h3>
            <div className="overflow-x-auto rounded-xl border border-outline-variant/50">
              <table className="w-full text-xs min-w-[640px]">
                <thead className="bg-primary text-on-primary">
                  <tr>
                    <th className="px-3 py-2.5 text-left">Period</th>
                    {DAYS.map((d) => (
                      <th key={d} className={`px-3 py-2.5 text-left ${d === todayName ? 'text-secondary' : ''}`}>{d.slice(0, 3)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {grid.map((r) => (
                    <tr key={r.p} className="border-t border-outline-variant/40 align-top">
                      <td className="px-3 py-2.5 font-bold text-primary whitespace-nowrap">
                        P{r.p}
                        <div className="font-normal text-[10px] text-on-surface-variant">{fmt(PERIOD_TIMES.regular[r.p][0])}</div>
                      </td>
                      {r.cells.map((c, i) => (
                        <td key={i} className={`px-3 py-2.5 ${DAYS[i] === todayName ? 'bg-secondary/10' : ''}`}>
                          {c ? (
                            <>
                              <div className="font-semibold text-primary leading-tight">{c.subject}</div>
                              <div className="text-[10px] text-on-surface-variant mt-0.5">{c.teacher}</div>
                            </>
                          ) : (
                            <span className="text-on-surface-variant/50">—</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-on-surface-variant mt-3">
              <i className="fa-solid fa-circle-info text-secondary mr-1"></i>
              Timings follow the live portal timetable. Students: sign in to see your personal attendance against these lectures.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
