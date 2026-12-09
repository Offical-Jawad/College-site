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

const fmtMoney = (n) =>
  `Rs. ${Number(n || 0).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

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

export function printFeeChallan(voucher) {
  if (!voucher) return
  const printedOn = new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  const copies = ['BANK COPY', 'COLLEGE OFFICE COPY', 'STUDENT COPY']

  const lineItems = [
    ['Admission Fee', voucher.admission_fee],
    ['Tuition Fee', voucher.tuition_fee],
    ['Semester / Academic Fee', voucher.semester_fee],
    ['Late / Fine Charges', voucher.fine_amount],
    ['Additional Charges', voucher.additional_charges],
  ].filter(([, val]) => Number(val) > 0)

  const itemsHtml = lineItems.length
    ? lineItems.map(([label, val]) => `<tr><td>${esc(label)}</td><td class="r">${esc(fmtMoney(val))}</td></tr>`).join('')
    : `<tr><td>${esc(voucher.title)}</td><td class="r">${esc(fmtMoney(voucher.total_amount))}</td></tr>`

  const copyPanel = (copyLabel) => `
    <div class="copy">
      <div class="top">
        <div class="badge">${esc(copyLabel)}</div>
        <div class="cname">Govt. Graduate College of Commerce, Kamoke</div>
        <div class="sub">Fee Challan &bull; ${esc(voucher.invoice_no)}</div>
      </div>
      <div class="kv">
        <div><span>Challan No:</span><b>${esc(voucher.invoice_no)}</b></div>
        <div><span>Due Date:</span><b>${esc(fmtDate(voucher.due_date))}</b></div>
        <div><span>Student:</span><b>${esc(voucher.student_name)}</b></div>
        <div><span>Roll No:</span><b>${esc(voucher.roll_number || '—')}</b></div>
        <div><span>Class:</span><b>${esc(voucher.class_name || '—')} ${voucher.class_semester ? `(${esc(voucher.class_semester)})` : ''}</b></div>
        <div><span>Fee Month / Title:</span><b>${esc(voucher.fee_month || voucher.title)}</b></div>
      </div>
      <table>
        <thead><tr><th>Fee Particulars</th><th class="r">Amount</th></tr></thead>
        <tbody>
          ${itemsHtml}
          ${Number(voucher.discount_amount) > 0 ? `<tr><td>Less: Concession / Discount</td><td class="r">-${esc(fmtMoney(voucher.discount_amount))}</td></tr>` : ''}
          <tr class="tot"><td>Net Payable</td><td class="r">${esc(fmtMoney(voucher.net_amount ?? (voucher.total_amount - voucher.discount_amount)))}</td></tr>
          ${Number(voucher.paid_amount) > 0 ? `<tr><td>Already Paid</td><td class="r">${esc(fmtMoney(voucher.paid_amount))}</td></tr>` : ''}
          <tr class="bal"><td>Balance Payable</td><td class="r">${esc(fmtMoney(voucher.balance_due))}</td></tr>
        </tbody>
      </table>
      <div class="status">Status: <b>${esc(String(voucher.status || '').toUpperCase())}</b></div>
      <div class="signs">
        <div>Bank Stamp / Teller</div>
        <div>Depositor Sign</div>
      </div>
      <div class="fnote">Printed: ${esc(printedOn)}</div>
    </div>`

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Fee Challan - ${esc(voucher.invoice_no)}</title>
  <style>
    @page{size:A4 landscape;margin:8mm}
    *{box-sizing:border-box}
    body{margin:0;font:10.5px/1.35 Arial,Helvetica,sans-serif;color:#111;background:#fff}
    .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
    .copy{border:1.5px solid #061B35;padding:9px;display:flex;flex-direction:column;justify-content:space-between;min-height:178mm}
    .top{text-align:center;border-bottom:2px solid #061B35;padding-bottom:6px;margin-bottom:6px}
    .badge{display:inline-block;background:#061B35;color:#E8B52D;font-weight:800;font-size:9px;padding:2px 8px;border-radius:999px;letter-spacing:.06em;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .cname{font-size:12px;font-weight:800;color:#061B35;margin-top:4px}
    .sub{font-size:9.5px;color:#475569}
    .kv{border:1px solid #cbd5e1;padding:5px 7px;margin-bottom:7px;background:#f8fafc;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .kv div{display:flex;justify-content:space-between;gap:6px;padding:1.5px 0;font-size:10px}
    .kv span{color:#475569}
    table{width:100%;border-collapse:collapse;margin-bottom:6px}
    th,td{border:1px solid #94a3b8;padding:4px 5px;font-size:10px}
    th{background:#061B35;color:#fff;text-align:left;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .r{text-align:right;white-space:nowrap}
    .tot td{font-weight:700;background:#eef2f6;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .bal td{font-weight:800;background:#fef3c7;color:#061B35;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .status{text-align:center;font-size:10px;padding:4px;border:1px dashed #64748b;margin-bottom:10px}
    .signs{display:flex;justify-content:space-between;gap:16px;margin-top:26px}
    .signs div{flex:1;border-top:1px solid #061B35;padding-top:3px;text-align:center;font-size:9.5px}
    .fnote{margin-top:6px;font-size:8.5px;color:#64748b;text-align:center}
  </style></head><body>
  <div class="grid">${copies.map(copyPanel).join('')}</div>
  </body></html>`

  triggerIframePrint(html)
}

export function printFeeReceipt(payment) {
  if (!payment) return
  const printedOn = new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  const methodLabel = String(payment.payment_method || 'cash').replace('_', ' ').toUpperCase()

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Fee Receipt - ${esc(payment.receipt_no)}</title>
  <style>
    @page{size:A4 portrait;margin:16mm}
    *{box-sizing:border-box}
    body{margin:0;font:12px/1.5 Arial,Helvetica,sans-serif;color:#111;background:#fff}
    .wrap{border:2px solid #061B35;border-radius:10px;padding:18px}
    .head{display:flex;align-items:center;gap:14px;padding-bottom:10px;border-bottom:3px solid #061B35}
    .logo{width:52px;height:52px;background:#061B35;color:#E8B52D;border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .college{flex:1}.college h1{margin:0;font-size:17px;color:#061B35}.college p{margin:2px 0 0;font-size:11px;color:#475569}
    .doc{text-align:right}.doc h2{margin:0;font-size:15px;color:#061B35;text-transform:uppercase}.doc p{margin:2px 0 0;font-size:10.5px;color:#64748b}
    .meta{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid #061B35;margin-top:14px}
    .meta div{padding:7px 9px;border-right:1px solid #cbd5e1;border-bottom:1px solid #cbd5e1}
    .meta div:nth-child(3n){border-right:0}.meta div:nth-last-child(-n+3){border-bottom:0}
    .meta span{display:block;font-size:9px;text-transform:uppercase;color:#64748b}.meta b{font-size:12px;color:#061B35}
    table{width:100%;border-collapse:collapse;margin-top:16px}
    th,td{border:1px solid #94a3b8;padding:8px 10px;text-align:left}
    th{background:#061B35;color:#fff;font-size:11px;text-transform:uppercase;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .r{text-align:right;font-weight:700}
    .paidrow td{background:#ecfdf5;font-weight:800;color:#065F46;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .sign{display:flex;justify-content:space-between;gap:40px;margin-top:54px}
    .sign div{flex:1;border-top:1px solid #061B35;padding-top:5px;text-align:center;font-size:11px}
    .foot{margin-top:16px;font-size:9.5px;color:#64748b;display:flex;justify-content:space-between}
  </style></head><body>
  <div class="wrap">
    <div class="head">
      <div class="logo">GGCC</div>
      <div class="college">
        <h1>Govt. Graduate College of Commerce, Kamoke</h1>
        <p>Accounts &amp; Fee Collection Office &bull; Official Payment Receipt</p>
      </div>
      <div class="doc">
        <h2>Fee Receipt</h2>
        <p>${esc(payment.receipt_no)}</p>
      </div>
    </div>
    <div class="meta">
      <div><span>Receipt Number</span><b>${esc(payment.receipt_no)}</b></div>
      <div><span>Payment Date</span><b>${esc(fmtDate(payment.payment_date))}</b></div>
      <div><span>Payment Method</span><b>${esc(methodLabel)}</b></div>
      <div><span>Student Name</span><b>${esc(payment.student_name)}</b></div>
      <div><span>Roll Number</span><b>${esc(payment.roll_number || '—')}</b></div>
      <div><span>Program / Class</span><b>${esc(payment.class_name || '—')} ${payment.class_semester ? `(${esc(payment.class_semester)})` : ''}</b></div>
      <div><span>Voucher No.</span><b>${esc(payment.invoice_no)}</b></div>
      <div><span>Reference / Challan Ref</span><b>${esc(payment.reference_no || '—')}</b></div>
      <div><span>Collected By</span><b>${esc(payment.collected_by_name || 'Accounts Office')}</b></div>
    </div>
    <table>
      <thead><tr><th>Description</th><th class="r">Amount</th></tr></thead>
      <tbody>
        <tr><td>Voucher Total (${esc(payment.voucher_title || payment.invoice_no)})</td><td class="r">${esc(fmtMoney(payment.voucher_total))}</td></tr>
        ${Number(payment.voucher_discount) > 0 ? `<tr><td>Discount / Concession</td><td class="r">-${esc(fmtMoney(payment.voucher_discount))}</td></tr>` : ''}
        <tr class="paidrow"><td>Amount Received (This Receipt)</td><td class="r">${esc(fmtMoney(payment.amount))}</td></tr>
        <tr><td>Total Paid To Date on Voucher</td><td class="r">${esc(fmtMoney(payment.voucher_paid))}</td></tr>
        <tr><td>Remaining Balance Due</td><td class="r">${esc(fmtMoney(payment.remaining_balance))}</td></tr>
      </tbody>
    </table>
    ${payment.remarks ? `<p style="margin-top:10px;font-size:11.5px;color:#475569"><strong>Remarks:</strong> ${esc(payment.remarks)}</p>` : ''}
    <div class="sign">
      <div>Depositor / Student</div>
      <div>Accounts Clerk</div>
      <div>Principal / Drawing &amp; Disbursing Officer</div>
    </div>
    <div class="foot">
      <span>Govt. Graduate College of Commerce, Kamoke &mdash; ScholarOS</span>
      <span>Printed: ${esc(printedOn)}</span>
    </div>
  </div>
  </body></html>`

  triggerIframePrint(html)
}
