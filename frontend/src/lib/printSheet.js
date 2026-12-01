/* =====================================================================
   GGCC — Attendance Print Sheet  (no dependencies)
   Prints ONLY: college header + class / teacher details + attendance
   table + signature lines. The rest of the page is never printed,
   because the sheet is built in its own hidden document.
   ===================================================================== */

const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]))

const uniq = (a) => {
  const seen = {}
  const out = []
  a.forEach((v) => {
    if (v && v !== '—' && !seen[v]) {
      seen[v] = 1
      out.push(v)
    }
  })
  return out
}

const fmtDate = (iso) => {
  if (!iso) return ''
  const clean = String(iso).slice(0, 10)
  const d = new Date(clean + 'T00:00:00')
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

const STATUS = {
  present: ['P', 'Present'],
  absent: ['A', 'Absent'],
  late: ['L', 'Late'],
  leave: ['Lv', 'Leave']
}

export function buildAttendanceSheetHTML(opts) {
  const o = Object.assign(
    {
      college: 'Govt. Graduate College of Commerce, Kamoke',
      dept: 'Higher Education Department, Punjab',
      place: 'Kamoke, Gujranwala',
      title: 'Attendance Sheet',
      logoText: 'GGCC',
      orientation: 'landscape',
      showRemarks: true,
      showSignatures: true,
      teacher: '',
      subject: '',
      program: '',
      semester: '',
      section: '',
      date: '',
      period: '',
      blankStatus: false,
      rows: [],
      preview: false
    },
    opts || {}
  )

  const rows = o.rows || []
  const n = rows.length
  const cnt = (s) => rows.filter((r) => r.status === s).length
  const dates = uniq(rows.map((r) => r.date)).sort()
  const multiDate = dates.length > 1

  const title = o.title || (o.blankStatus ? 'Attendance Roll Sheet' : 'Attendance Sheet')

  const dateLabel =
    dates.length === 1
      ? fmtDate(dates[0])
      : dates.length > 1
      ? fmtDate(dates[0]) + ' to ' + fmtDate(dates[dates.length - 1])
      : o.date
      ? fmtDate(o.date)
      : '—'

  const program = o.program || uniq(rows.map((r) => r.program)).join(', ') || 'All Programs'
  const semester = o.semester || uniq(rows.map((r) => r.semester)).join(', ') || '—'
  const section = o.section || uniq(rows.map((r) => r.section)).join(', ') || '—'
  const pct = n ? Math.round((cnt('present') / n) * 100) : 0
  const printedOn = new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

  const cols = 6 + (multiDate ? 1 : 0)
  const head =
    '<tr><th class="c">Sr.</th>' +
    (multiDate ? '<th>Date</th>' : '') +
    '<th>Roll No.</th><th>Student Name</th><th>Program</th><th>Semester</th><th>Status</th>' +
    '</tr>'

  const body = n
    ? rows
        .map((r, i) => {
          const st = STATUS[r.status] || ['-', esc(r.status)]
          return (
            '<tr><td class="c">' +
            (i + 1) +
            '</td>' +
            (multiDate ? '<td>' + esc(fmtDate(r.date)) + '</td>' : '') +
            '<td class="mono">' +
            esc(r.roll) +
            '</td><td class="nm">' +
            esc(r.name) +
            '</td><td>' +
            esc(r.program) +
            '</td><td>' +
            esc(r.semester) +
            '</td>' +
            '<td class="st">' +
            (o.blankStatus ? '&#9744; P &nbsp; &#9744; A &nbsp; &#9744; L &nbsp; &#9744; Lv' : esc(st[1])) +
            '</td>' +
            '</tr>'
          )
        })
        .join('')
    : '<tr><td colspan="' + cols + '" class="c" style="padding:18px">No attendance records.</td></tr>'

  const meta = [
    ['Date', dateLabel],
    ['Program / Class', program],
    ['Semester / Year', semester],
    ['Teacher', o.teacher || '________________'],
    ['Subject', o.subject || '________________'],
    o.blankStatus
      ? ['Lecture / Period', o.period || '________________']
      : ['Total Students', n]
  ]
    .map((m) => '<div><span>' + esc(m[0]) + '</span><b>' + esc(m[1]) + '</b></div>')
    .join('')

  const signs = o.showSignatures
    ? '<div class="sign"><div>' +
      (o.teacher ? esc(o.teacher) + '<br>' : '') +
      'Class / Subject Teacher</div><div>Head of Department</div><div>Principal</div></div>'
    : ''

  const css =
    '@page{size:A4 ' +
    o.orientation +
    ';margin:12mm 12mm 16mm;@bottom-right{content:"Page " counter(page) " of " counter(pages);font:10px Arial,sans-serif;color:#444}}' +
    '*{box-sizing:border-box}' +
    'html,body{margin:0;background:#fff}' +
    'body{font:12px/1.45 Arial,Helvetica,sans-serif;color:#000;' +
    (o.preview ? 'padding:12mm;' : '') +
    '}' +
    '.head{display:flex;align-items:center;gap:14px;padding-bottom:8px;border-bottom:2.5px solid #000}' +
    '.logo{flex:none;width:52px;height:52px;border:2px solid #000;border-radius:10px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;letter-spacing:.06em}' +
    '.college{flex:1}.college h1{margin:0;font-size:19px;line-height:1.2}.college p{margin:2px 0 0;font-size:11px;color:#333}' +
    '.doc{text-align:right}.doc h2{margin:0;font-size:15px;text-transform:uppercase;letter-spacing:.08em}.doc p{margin:2px 0 0;font-size:10px;color:#444}' +
    '.meta{display:grid;grid-template-columns:repeat(3,1fr);gap:0;margin-top:10px;border:1px solid #000}' +
    '.meta div{padding:5px 8px;border-right:1px solid #000;border-bottom:1px solid #000}' +
    '.meta div:nth-child(3n){border-right:0}.meta div:nth-last-child(-n+3){border-bottom:0}' +
    '.meta span{display:block;font-size:9px;text-transform:uppercase;letter-spacing:.06em;color:#444}.meta b{font-size:12px}' +
    'table{width:100%;border-collapse:collapse}' +
    'thead{display:table-header-group}tfoot{display:table-footer-group}' +
    'tr{page-break-inside:avoid;break-inside:avoid}' +
    'th,td{border:1px solid #000;padding:5px 7px;text-align:left;vertical-align:middle}' +
    'th{background:#e6e6e6;font-size:10.5px;text-transform:uppercase;letter-spacing:.03em;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    'tbody tr:nth-child(even) td{background:#f6f6f6;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    '.c{text-align:center;width:34px}.mono{font-family:"Courier New",monospace;font-weight:700;white-space:nowrap}.nm{font-weight:700}.st{white-space:nowrap}' +
    '.legend{margin-top:8px;font-size:10px;color:#333}' +
    '.sign{display:flex;justify-content:space-between;gap:40px;margin-top:46px;page-break-inside:avoid}' +
    '.sign div{flex:1;border-top:1px solid #000;padding-top:4px;text-align:center;font-size:11px}' +
    '.foot{margin-top:14px;font-size:9.5px;color:#555;display:flex;justify-content:space-between}'

  return (
    '<!doctype html><html><head><meta charset="utf-8"><title>' +
    esc(title + ' - ' + program + ' - ' + dateLabel) +
    '</title><style>' +
    css +
    '</style></head><body>' +
    '<div class="head"><div class="logo">' +
    esc(o.logoText) +
    '</div>' +
    '<div class="college"><h1>' +
    esc(o.college) +
    '</h1><p>' +
    esc(o.dept) +
    ' &bull; ' +
    esc(o.place) +
    '</p></div>' +
    '<div class="doc"><h2>' +
    esc(title) +
    '</h2><p>Printed: ' +
    esc(printedOn) +
    '</p></div></div>' +
    '<div class="meta">' +
    meta +
    '</div>' +
    '<table><thead>' +
    head +
    '</thead><tbody>' +
    body +
    '</tbody></table>' +
    signs +
    '<div class="foot"><span>' +
    esc(o.college) +
    ' &mdash; Student Information System</span><span>Total records: ' +
    n +
    '</span></div>' +
    '</body></html>'
  )
}

export function printAttendanceSheet(opts) {
  const html = buildAttendanceSheetHTML(Object.assign({}, opts, { preview: false }))
  const f = document.createElement('iframe')
  f.setAttribute('aria-hidden', 'true')
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  document.body.appendChild(f)
  const d = f.contentWindow.document
  d.open()
  d.write(html)
  d.close()
  const cleanup = () => {
    setTimeout(() => {
      if (f.parentNode) f.parentNode.removeChild(f)
    }, 300)
  }
  const go = () => {
    try {
      f.contentWindow.onafterprint = cleanup
      f.contentWindow.focus()
      f.contentWindow.print()
    } catch {
      cleanup()
    }
    setTimeout(cleanup, 120000)
  }
  if (d.readyState === 'complete') setTimeout(go, 200)
  else f.onload = () => setTimeout(go, 200)
}
