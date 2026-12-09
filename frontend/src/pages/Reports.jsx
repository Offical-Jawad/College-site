import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import api from '../lib/api'
import { useToast } from '../components/Toast'
import { printTabularReport } from '../lib/reportPrint'
import { Loader2, FileSpreadsheet, Printer, FileBarChart2, RefreshCw } from 'lucide-react'

function formatSummaryLabel(key) {
  return String(key || '')
    .replace(/_rs$/i, ' (Rs.)')
    .replace(/_pct$/i, ' (%)')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase())
}

export default function Reports() {
  const toast = useToast()
  const toastRef = useRef(toast)
  toastRef.current = toast

  const [meta, setMeta] = useState({ allowed_reports: [], classes: [], academic_years: [], exams: [] })
  const [selectedType, setSelectedType] = useState('')
  const [reportData, setReportData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)

  // Unified filters
  const [search, setSearch] = useState('')
  const [classId, setClassId] = useState('')
  const [academicYear, setAcademicYear] = useState('')
  const [examId, setExamId] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)

  useEffect(() => {
    api.get('/reports/meta')
      .then(r => {
        setMeta(r.data)
        if (r.data?.allowed_reports?.length) {
          setSelectedType(prev => prev || r.data.allowed_reports[0].key)
        }
      })
      .catch(() => toastRef.current.error('Failed to load report catalog'))
  }, [])

  const loadReport = useCallback(async () => {
    if (!selectedType) return
    setLoading(true)
    const params = new URLSearchParams()
    if (search.trim()) params.set('search', search.trim())
    if (classId) params.set('class_id', classId)
    if (academicYear) params.set('academic_year', academicYear)
    if (examId && selectedType === 'results') params.set('exam_id', examId)
    if (fromDate) params.set('from', fromDate)
    if (toDate) params.set('to', toDate)
    if (status.trim()) params.set('status', status.trim())
    try {
      const { data } = await api.get(`/reports/${selectedType}${params.toString() ? `?${params.toString()}` : ''}`)
      setReportData(data)
      setPage(1)
    } catch (err) {
      setReportData(null)
      toastRef.current.error(err.response?.data?.error || 'Failed to generate report')
    } finally {
      setLoading(false)
    }
  }, [selectedType, search, classId, academicYear, examId, fromDate, toDate, status])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  const filtersSummary = useMemo(() => {
    const parts = []
    if (academicYear) parts.push(`Session: ${academicYear}`)
    if (classId) {
      const cls = meta.classes.find(c => String(c.id) === String(classId))
      parts.push(`Class: ${cls ? `${cls.name} (${cls.semester})` : classId}`)
    }
    if (examId && selectedType === 'results') {
      const ex = meta.exams.find(e => String(e.id) === String(examId))
      parts.push(`Exam: ${ex ? ex.title : examId}`)
    }
    if (fromDate || toDate) parts.push(`Date Range: ${fromDate || 'Start'} to ${toDate || 'Present'}`)
    if (status) parts.push(`Status/Method: ${status}`)
    if (search.trim()) parts.push(`Search: "${search.trim()}"`)
    return parts.length ? parts.join(' | ') : 'All Records (No Filters)'
  }, [academicYear, classId, examId, selectedType, fromDate, toDate, status, search, meta.classes, meta.exams])

  async function downloadCsv() {
    if (!selectedType) return
    setExporting(true)
    const params = new URLSearchParams({ format: 'csv' })
    if (search.trim()) params.set('search', search.trim())
    if (classId) params.set('class_id', classId)
    if (academicYear) params.set('academic_year', academicYear)
    if (examId && selectedType === 'results') params.set('exam_id', examId)
    if (fromDate) params.set('from', fromDate)
    if (toDate) params.set('to', toDate)
    if (status.trim()) params.set('status', status.trim())
    try {
      const res = await api.get(`/reports/${selectedType}/export?${params.toString()}`, { responseType: 'blob' })
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = `ggcc-${selectedType}-${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      toastRef.current.success('CSV / Excel file downloaded')
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Export failed')
    } finally {
      setExporting(false)
    }
  }

  function exportPdf() {
    if (!reportData) return
    printTabularReport({
      title: reportData.title,
      category: reportData.category,
      filtersSummary,
      summary: reportData.summary,
      columns: reportData.columns,
      rows: reportData.rows,
      orientation: reportData.columns?.length > 7 ? 'landscape' : 'portrait',
    })
  }

  const allRows = useMemo(() => reportData?.rows || [], [reportData])
  const totalPages = Math.max(1, Math.ceil(allRows.length / pageSize))
  const pagedRows = useMemo(() => {
    const start = (page - 1) * pageSize
    return allRows.slice(start, start + pageSize)
  }, [allRows, page, pageSize])

  return (
    <div className="sale-invoices-page">
      <div className="breadcrumb">
        <span>Home</span>
        <span>/</span>
        <span>Analytics</span>
        <span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Reports &amp; PDF Generation</span>
      </div>

      <div className="page-heading">
        <h4>Institutional Reports &amp; PDF / Excel Export Center</h4>
        <div style={{ fontSize: '13px', color: '#666' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* Report Type Pills */}
      <div className="filter-card" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
          <h5>Select Report Module</h5>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="btn-clear" onClick={loadReport} disabled={loading}>
              <RefreshCw className={`w-4 h-4 inline mr-1 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <button type="button" className="btn-show" onClick={downloadCsv} disabled={exporting || !reportData}>
              <FileSpreadsheet className="w-4 h-4 inline mr-1" /> {exporting ? 'Exporting...' : 'Export Excel / CSV'}
            </button>
            <button type="button" className="btn-print" onClick={exportPdf} disabled={!reportData}>
              <Printer className="w-4 h-4 inline mr-1" /> Export PDF / Print
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
          {meta.allowed_reports.map(r => {
            const active = selectedType === r.key
            return (
              <button
                key={r.key}
                type="button"
                onClick={() => {
                  setSelectedType(r.key)
                  setStatus('')
                }}
                style={{
                  padding: '7px 13px',
                  borderRadius: '8px',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: active ? '1px solid #061B35' : '1px solid #cbd5e1',
                  background: active ? '#061B35' : '#f8fafc',
                  color: active ? '#E8B52D' : '#334155',
                }}
              >
                {r.label}
              </button>
            )
          })}
        </div>

        {/* Filters Grid */}
        <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))' }}>
          <div className="form-group">
            <label>Search</label>
            <input placeholder="Name, roll no, receipt..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Class / Program</label>
            <select value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">All Classes</option>
              {meta.classes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.semester})</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Academic Session</label>
            <select value={academicYear} onChange={(e) => setAcademicYear(e.target.value)}>
              <option value="">All Sessions</option>
              {meta.academic_years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          {selectedType === 'results' && (
            <div className="form-group">
              <label>Examination</label>
              <select value={examId} onChange={(e) => setExamId(e.target.value)}>
                <option value="">All Examinations</option>
                {meta.exams.map(ex => <option key={ex.id} value={ex.id}>{ex.title}</option>)}
              </select>
            </div>
          )}
          <div className="form-group">
            <label>Date From</label>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Date To</label>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Status / Method Filter</label>
            <input placeholder="e.g. active, overdue, cash..." value={status} onChange={(e) => setStatus(e.target.value)} />
          </div>
        </div>
      </div>

      {/* Live Report Summary Strip */}
      {reportData?.summary && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: '12px', marginBottom: '16px' }}>
          {Object.entries(reportData.summary).map(([k, v]) => (
            <div key={k} style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
              <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>{formatSummaryLabel(k)}</div>
              <div style={{ fontSize: '20px', fontWeight: 800, color: '#061B35', marginTop: '2px' }}>{v}</div>
            </div>
          ))}
        </div>
      )}

      {/* Report Data Table */}
      <div className="table-card">
        {loading ? (
          <div style={{ padding: '44px', textAlign: 'center', color: '#64748b' }}>
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
            Generating real-time MySQL report...
          </div>
        ) : !reportData ? (
          <div style={{ padding: '44px', textAlign: 'center', color: '#64748b' }}>
            <FileBarChart2 className="w-10 h-10 mx-auto mb-2 opacity-40" />
            <p style={{ fontWeight: 700, color: '#061B35' }}>Select a report module above</p>
          </div>
        ) : allRows.length === 0 ? (
          <div style={{ padding: '44px', textAlign: 'center', color: '#64748b' }}>
            No records matched the applied filters for <strong>{reportData.title}</strong>.
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
              <div>
                <h5 style={{ margin: 0, color: '#061B35', fontWeight: 800 }}>{reportData.title}</h5>
                <div style={{ fontSize: '11.5px', color: '#64748b' }}>{filtersSummary}</div>
              </div>
              <span style={{ background: '#FEF3C7', color: '#92400E', padding: '3px 10px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 800 }}>
                {allRows.length} Record(s)
              </span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '820px' }}>
                <thead>
                  <tr style={{ background: '#061B35', color: '#fff', fontSize: '12px', textAlign: 'left' }}>
                    <th style={{ padding: '10px 10px', textAlign: 'center', width: '44px' }}>#</th>
                    {reportData.columns.map(col => (
                      <th key={col.key} style={{ padding: '10px 10px' }}>{col.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pagedRows.map((row, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid #e2e8f0', background: i % 2 === 0 ? '#fff' : '#FAFBFD', fontSize: '12.5px' }}>
                      <td style={{ padding: '9px 10px', textAlign: 'center', color: '#64748b' }}>{(page - 1) * pageSize + i + 1}</td>
                      {reportData.columns.map(col => (
                        <td key={col.key} style={{ padding: '9px 10px', color: '#1e293b' }}>
                          {row[col.key] !== null && row[col.key] !== undefined && row[col.key] !== '' ? String(row[col.key]) : '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #e2e8f0', fontSize: '12.5px', color: '#475569' }}>
              <div>Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({allRows.length} total records)</div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <select value={pageSize} onChange={(e) => { setPageSize(parseInt(e.target.value, 10) || 25); setPage(1) }} style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                  {[15, 25, 50, 100].map(n => <option key={n} value={n}>{n} / page</option>)}
                </select>
                <button type="button" className="btn-clear" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</button>
                <button type="button" className="btn-clear" disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
