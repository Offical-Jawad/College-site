const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]))

const fmtDate = (iso) => {
  if (!iso) return '—'
  const clean = String(iso).slice(0, 10)
  const d = new Date(`${clean}T00:00:00`)
  return Number.isNaN(d.getTime())
    ? clean
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function triggerIframePrint(html) {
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

export function printStudentResultCard({ student, card }) {
  if (!student || !card?.result || !card?.exam) return
  const r = card.result
  const ex = card.exam
  const printedOn = new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

  const rowsHtml = (r.subjects || [])
    .map(
      (sub, idx) => `
      <tr>
        <td class="c">${idx + 1}</td>
        <td><strong>${esc(sub.subject_name)}</strong>${sub.subject_code ? ` <span class="muted">(${esc(sub.subject_code)})</span>` : ''}</td>
        <td class="c">${esc(sub.total_marks)}</td>
        <td class="c">${esc(sub.passing_marks)}</td>
        <td class="c"><strong>${sub.is_absent ? 'AB' : esc(sub.obtained_marks)}</strong></td>
        <td class="c">${sub.is_absent ? '0%' : `${esc(sub.percentage)}%`}</td>
        <td class="c"><strong>${esc(sub.grade)}</strong></td>
        <td class="c"><span class="pill ${sub.pass_status === 'pass' ? 'pass' : 'fail'}">${esc(String(sub.pass_status || '').toUpperCase())}</span></td>
        <td>${esc(sub.remarks || '—')}</td>
      </tr>`
    )
    .join('')

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Result Card - ${esc(student.roll_number || student.full_name)}</title>
  <style>
    @page{size:A4 portrait;margin:14mm 14mm 16mm;@bottom-right{content:"Page " counter(page) " of " counter(pages);font:10px Arial,sans-serif;color:#555}}
    *{box-sizing:border-box}
    body{margin:0;font:12px/1.45 Arial,Helvetica,sans-serif;color:#111;background:#fff}
    .head{display:flex;align-items:center;gap:14px;padding-bottom:10px;border-bottom:3px solid #061B35}
    .logo{width:54px;height:54px;border:2px solid #061B35;background:#061B35;color:#E8B52D;border-radius:10px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px;letter-spacing:.06em;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .college{flex:1}.college h1{margin:0;font-size:18px;color:#061B35}.college p{margin:2px 0 0;font-size:11px;color:#475569}
    .doc{text-align:right}.doc h2{margin:0;font-size:14px;color:#061B35;text-transform:uppercase;letter-spacing:.06em}.doc p{margin:2px 0 0;font-size:10px;color:#64748b}
    .meta{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid #061B35;margin-top:12px}
    .meta div{padding:6px 9px;border-right:1px solid #cbd5e1;border-bottom:1px solid #cbd5e1}
    .meta div:nth-child(3n){border-right:0}.meta div:nth-last-child(-n+3){border-bottom:0}
    .meta span{display:block;font-size:9px;text-transform:uppercase;color:#64748b;letter-spacing:.05em}.meta b{font-size:12px;color:#061B35}
    table{width:100%;border-collapse:collapse;margin-top:14px}
    th,td{border:1px solid #94a3b8;padding:6px 8px;text-align:left;vertical-align:middle}
    th{background:#061B35;color:#fff;font-size:10.5px;text-transform:uppercase;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    tbody tr:nth-child(even) td{background:#f8fafc;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .c{text-align:center}.muted{color:#64748b;font-size:11px}
    .pill{display:inline-block;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:700}
    .pass{background:#dcfce7;color:#166534;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .fail{background:#fee2e2;color:#991b1b;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .summary{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:14px}
    .sbox{border:1px solid #061B35;border-radius:6px;padding:8px;text-align:center;background:#f8fafc;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .sbox span{display:block;font-size:9.5px;text-transform:uppercase;color:#475569}.sbox b{font-size:14px;color:#061B35}
    .sign{display:flex;justify-content:space-between;gap:36px;margin-top:52px;page-break-inside:avoid}
    .sign div{flex:1;border-top:1px solid #061B35;padding-top:5px;text-align:center;font-size:11px;color:#334155}
    .foot{margin-top:14px;font-size:9.5px;color:#64748b;display:flex;justify-content:space-between}
  </style></head><body>
  <div class="head">
    <div class="logo">GGCC</div>
    <div class="college">
      <h1>Govt. Graduate College of Commerce, Kamoke</h1>
      <p>Higher Education Department, Punjab &bull; Official Academic Transcript</p>
    </div>
    <div class="doc">
      <h2>Student Result Card</h2>
      <p>Printed: ${esc(printedOn)}</p>
    </div>
  </div>
  <div class="meta">
    <div><span>Student Name</span><b>${esc(student.full_name)}</b></div>
    <div><span>Roll Number</span><b>${esc(student.roll_number || '—')}</b></div>
    <div><span>Father Name</span><b>${esc(student.father_name || '—')}</b></div>
    <div><span>Program / Class</span><b>${esc(student.class_name || r.class_name || '—')} (${esc(student.class_semester || r.class_semester || '')})</b></div>
    <div><span>Examination</span><b>${esc(ex.title)} (${esc(ex.academic_year)})</b></div>
    <div><span>Exam Date</span><b>${esc(fmtDate(ex.start_date))}</b></div>
  </div>
  <table>
    <thead>
      <tr>
        <th class="c">Sr.</th><th>Subject</th><th class="c">Total</th><th class="c">Pass</th>
        <th class="c">Obtained</th><th class="c">%</th><th class="c">Grade</th><th class="c">Status</th><th>Remarks</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="summary">
    <div class="sbox"><span>Total Marks</span><b>${esc(r.total_marks)}</b></div>
    <div class="sbox"><span>Obtained Marks</span><b>${esc(r.obtained_marks)}</b></div>
    <div class="sbox"><span>Percentage</span><b>${esc(r.percentage)}%</b></div>
    <div class="sbox"><span>Overall Grade</span><b>${esc(r.grade)} (${esc(String(r.overall_status || '').toUpperCase())})</b></div>
    <div class="sbox"><span>Merit Position</span><b>${r.merit_position ? `#${esc(r.merit_position)} / ${esc(card.class_size || '')}` : '—'}</b></div>
  </div>
  <div class="sign">
    <div>Class Incharge</div>
    <div>Controller of Examinations</div>
    <div>Principal</div>
  </div>
  <div class="foot">
    <span>Govt. Graduate College of Commerce, Kamoke &mdash; ScholarOS</span>
    <span>Overall Remarks: ${esc(r.remarks || '—')}</span>
  </div>
  </body></html>`

  triggerIframePrint(html)
}

export function printClassResultSheet({ exam, cls, subjects_list, students, class_stats }) {
  if (!exam || !cls) return
  const printedOn = new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  const subjects = subjects_list || []

  const subHeaders = subjects.map((s) => `<th class="c">${esc(s.subject_code || s.subject_name)}<br><span style="font-weight:400;font-size:9px">/${esc(s.total_marks)}</span></th>`).join('')

  const bodyHtml = (students || [])
    .map((st, idx) => {
      const subCells = subjects
        .map((sub) => {
          const found = (st.subjects || []).find((x) => Number(x.subject_id) === Number(sub.subject_id))
          if (!found) return '<td class="c">—</td>'
          return `<td class="c">${found.is_absent ? 'AB' : esc(found.obtained_marks)} <span style="font-size:9px;color:#475569">(${esc(found.grade)})</span></td>`
        })
        .join('')

      return `
      <tr>
        <td class="c">${idx + 1}</td>
        <td class="c"><strong>${st.merit_position ? `#${esc(st.merit_position)}` : '—'}</strong></td>
        <td class="mono">${esc(st.roll_number || '—')}</td>
        <td><strong>${esc(st.student_name)}</strong></td>
        ${subCells}
        <td class="c"><strong>${esc(st.obtained_marks)} / ${esc(st.total_marks)}</strong></td>
        <td class="c"><strong>${esc(st.percentage)}%</strong></td>
        <td class="c"><strong>${esc(st.grade)}</strong></td>
        <td class="c"><span class="pill ${st.overall_status === 'pass' ? 'pass' : 'fail'}">${esc(String(st.overall_status || '').toUpperCase())}</span></td>
      </tr>`
    })
    .join('')

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Class Result Sheet - ${esc(cls.name)}</title>
  <style>
    @page{size:A4 landscape;margin:12mm 12mm 16mm;@bottom-right{content:"Page " counter(page) " of " counter(pages);font:10px Arial,sans-serif;color:#555}}
    *{box-sizing:border-box}
    body{margin:0;font:11px/1.4 Arial,Helvetica,sans-serif;color:#111;background:#fff}
    .head{display:flex;align-items:center;gap:12px;padding-bottom:8px;border-bottom:3px solid #061B35}
    .logo{width:46px;height:46px;background:#061B35;color:#E8B52D;border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .college{flex:1}.college h1{margin:0;font-size:17px;color:#061B35}.college p{margin:2px 0 0;font-size:10.5px;color:#475569}
    .doc{text-align:right}.doc h2{margin:0;font-size:14px;color:#061B35;text-transform:uppercase}.doc p{margin:2px 0 0;font-size:9.5px;color:#64748b}
    .meta{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid #061B35;margin-top:10px}
    .meta div{padding:5px 8px;border-right:1px solid #cbd5e1}
    .meta div:last-child{border-right:0}
    .meta span{display:block;font-size:8.5px;text-transform:uppercase;color:#64748b}.meta b{font-size:11.5px;color:#061B35}
    table{width:100%;border-collapse:collapse;margin-top:10px}
    th,td{border:1px solid #94a3b8;padding:4px 6px;text-align:left;vertical-align:middle}
    th{background:#061B35;color:#fff;font-size:9.5px;text-transform:uppercase;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    tbody tr:nth-child(even) td{background:#f8fafc;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .c{text-align:center}.mono{font-family:"Courier New",monospace;font-weight:700;white-space:nowrap}
    .pill{display:inline-block;padding:1px 6px;border-radius:999px;font-size:9.5px;font-weight:700}
    .pass{background:#dcfce7;color:#166534;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .fail{background:#fee2e2;color:#991b1b;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .sign{display:flex;justify-content:space-between;gap:40px;margin-top:40px;page-break-inside:avoid}
    .sign div{flex:1;border-top:1px solid #061B35;padding-top:4px;text-align:center;font-size:10.5px}
  </style></head><body>
  <div class="head">
    <div class="logo">GGCC</div>
    <div class="college">
      <h1>Govt. Graduate College of Commerce, Kamoke</h1>
      <p>Class-Wise Examination Result Gazette &amp; Merit Sheet</p>
    </div>
    <div class="doc">
      <h2>${esc(exam.title)}</h2>
      <p>Session ${esc(exam.academic_year)} &bull; Printed: ${esc(printedOn)}</p>
    </div>
  </div>
  <div class="meta">
    <div><span>Program / Class</span><b>${esc(cls.name)} (${esc(cls.semester || '')})</b></div>
    <div><span>Total Students</span><b>${esc(class_stats?.total_students ?? students.length)} (Pass: ${esc(class_stats?.passed_count ?? 0)})</b></div>
    <div><span>Pass Percentage</span><b>${esc(class_stats?.pass_percentage ?? 0)}%</b></div>
    <div><span>Highest Percentage</span><b>${esc(class_stats?.highest_percentage ?? 0)}%</b></div>
  </div>
  <table>
    <thead>
      <tr>
        <th class="c">Sr.</th><th class="c">Pos.</th><th>Roll No.</th><th>Student Name</th>
        ${subHeaders}
        <th class="c">Total</th><th class="c">%</th><th class="c">Grade</th><th class="c">Result</th>
      </tr>
    </thead>
    <tbody>${bodyHtml || `<tr><td colspan="${8 + subjects.length}" class="c" style="padding:14px">No result entries recorded.</td></tr>`}</tbody>
  </table>
  <div class="sign">
    <div>Tabulator / Subject Teacher</div>
    <div>Controller of Examinations</div>
    <div>Principal</div>
  </div>
  </body></html>`

  triggerIframePrint(html)
}
