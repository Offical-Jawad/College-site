const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]))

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

function formatSummaryLabel(key) {
  return String(key || '')
    .replace(/_rs$/i, ' (Rs.)')
    .replace(/_pct$/i, ' (%)')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase())
}

export function printTabularReport({ title, category, filtersSummary, summary, columns, rows, orientation = 'landscape' }) {
  const printedOn = new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  const cols = columns || []
  const list = rows || []

  const summaryHtml = Object.entries(summary || {})
    .map(([k, v]) => `<div class="sbox"><span>${esc(formatSummaryLabel(k))}</span><b>${esc(v)}</b></div>`)
    .join('')

  const headHtml = `<tr><th class="c">Sr.</th>${cols.map((c) => `<th>${esc(c.label)}</th>`).join('')}</tr>`

  const bodyHtml = list.length
    ? list
        .map(
          (r, i) =>
            `<tr><td class="c">${i + 1}</td>${cols.map((c) => `<td>${esc(r[c.key] ?? '—')}</td>`).join('')}</tr>`
        )
        .join('')
    : `<tr><td colspan="${cols.length + 1}" class="c" style="padding:18px">No matching records for the selected filters.</td></tr>`

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)} - GGCC Kamoke</title>
  <style>
    @page{size:A4 ${esc(orientation)};margin:11mm 11mm 15mm;@bottom-right{content:"Page " counter(page) " of " counter(pages);font:9.5px Arial,sans-serif;color:#555}}
    *{box-sizing:border-box}
    body{margin:0;font:10.5px/1.4 Arial,Helvetica,sans-serif;color:#111;background:#fff}
    .head{display:flex;align-items:center;gap:12px;padding-bottom:8px;border-bottom:3px solid #061B35}
    .logo{width:46px;height:46px;background:#061B35;color:#E8B52D;border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .college{flex:1}.college h1{margin:0;font-size:17px;color:#061B35}.college p{margin:2px 0 0;font-size:10.5px;color:#475569}
    .doc{text-align:right}.doc h2{margin:0;font-size:13.5px;color:#061B35;text-transform:uppercase}.doc p{margin:2px 0 0;font-size:9.5px;color:#64748b}
    .filters{margin-top:8px;padding:5px 8px;background:#f8fafc;border:1px solid #cbd5e1;font-size:10px;color:#334155;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .sgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px;margin:8px 0}
    .sbox{border:1px solid #061B35;border-radius:6px;padding:6px 8px;background:#fff}
    .sbox span{display:block;font-size:8.5px;text-transform:uppercase;color:#64748b}.sbox b{font-size:13px;color:#061B35}
    table{width:100%;border-collapse:collapse;margin-top:8px}
    thead{display:table-header-group}
    tr{page-break-inside:avoid;break-inside:avoid}
    th,td{border:1px solid #94a3b8;padding:4px 6px;text-align:left;vertical-align:middle}
    th{background:#061B35;color:#fff;font-size:9.5px;text-transform:uppercase;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    tbody tr:nth-child(even) td{background:#f8fafc;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .c{text-align:center;width:32px}
    .sign{display:flex;justify-content:space-between;gap:40px;margin-top:38px;page-break-inside:avoid}
    .sign div{flex:1;border-top:1px solid #061B35;padding-top:4px;text-align:center;font-size:10px}
    .foot{margin-top:10px;font-size:9px;color:#64748b;display:flex;justify-content:space-between}
  </style></head><body>
  <div class="head">
    <div class="logo">GGCC</div>
    <div class="college">
      <h1>Govt. Graduate College of Commerce, Kamoke</h1>
      <p>Higher Education Department, Punjab &bull; ${esc(category || 'Official Report')}</p>
    </div>
    <div class="doc">
      <h2>${esc(title)}</h2>
      <p>Generated: ${esc(printedOn)}</p>
    </div>
  </div>
  ${filtersSummary ? `<div class="filters"><strong>Applied Filters:</strong> ${esc(filtersSummary)}</div>` : ''}
  ${summaryHtml ? `<div class="sgrid">${summaryHtml}</div>` : ''}
  <table><thead>${headHtml}</thead><tbody>${bodyHtml}</tbody></table>
  <div class="sign">
    <div>Prepared By</div>
    <div>Head of Department / Accounts</div>
    <div>Principal</div>
  </div>
  <div class="foot">
    <span>Govt. Graduate College of Commerce, Kamoke &mdash; ScholarOS</span>
    <span>Total Rows: ${list.length}</span>
  </div>
  </body></html>`

  triggerIframePrint(html)
}
