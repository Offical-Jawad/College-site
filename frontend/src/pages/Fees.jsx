import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { printFeeChallan, printFeeReceipt } from '../lib/feePrint'
import { Loader2, Receipt, Banknote, Plus, Layers, Printer, AlertCircle, SlidersHorizontal } from 'lucide-react'

const CATEGORY_LABELS = {
  combined: 'Combined / Package',
  admission: 'Admission Fee',
  tuition: 'Tuition Fee',
  semester: 'Semester Fee',
  fine: 'Fine / Late Fee',
  other: 'Additional Charges',
}

const METHOD_LABELS = {
  cash: 'Cash Counter',
  bank_challan: 'Bank Challan',
  online: 'Online / Bank Transfer',
  cheque: 'Cheque / Pay Order',
}

const STATUS_STYLE = {
  unpaid: { bg: '#EFF6FF', color: '#1D4ED8', border: '#BFDBFE', label: 'UNPAID' },
  partial: { bg: '#FEF3C7', color: '#B45309', border: '#FDE68A', label: 'PARTIAL' },
  paid: { bg: '#ECFDF5', color: '#065F46', border: '#A7F3D0', label: 'PAID' },
  overdue: { bg: '#FEF2F2', color: '#991B1B', border: '#FECACA', label: 'OVERDUE' },
}

const fmtMoney = (n) => `Rs. ${Number(n || 0).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`

const fmtDate = (iso) => {
  if (!iso) return '—'
  const clean = String(iso).slice(0, 10)
  const d = new Date(`${clean}T00:00:00`)
  return Number.isNaN(d.getTime()) ? clean : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

const todayIso = () => new Date().toISOString().slice(0, 10)
const plusDaysIso = (days) => {
  const d = new Date()
  d.setDate(d.getDate() + (parseInt(days, 10) || 15))
  return d.toISOString().slice(0, 10)
}

const EMPTY_STRUCT_FORM = {
  name: '',
  class_id: '',
  semester: '',
  academic_year: '2025-2026',
  fee_category: 'combined',
  admission_fee: '0',
  tuition_fee: '0',
  semester_fee: '0',
  fine_amount: '0',
  additional_charges: '0',
  default_due_days: '15',
  is_active: true,
}

const EMPTY_VOUCHER_FORM = {
  mode: 'single',
  student_id: '',
  class_id: '',
  section_id: '',
  fee_structure_id: '',
  fee_category: 'combined',
  title: '',
  fee_month: '',
  due_date: plusDaysIso(15),
  admission_fee: '0',
  tuition_fee: '0',
  semester_fee: '0',
  fine_amount: '0',
  additional_charges: '0',
  discount_amount: '0',
  remarks: '',
}

export default function Fees() {
  const { user } = useAuth()
  const toast = useToast()
  const toastRef = useRef(toast)
  toastRef.current = toast

  const canManage = ['admin', 'staff'].includes(user.role)
  const isAdmin = user.role === 'admin'
  const isStudent = user.role === 'student'

  const [activeTab, setActiveTab] = useState('vouchers')
  const [meta, setMeta] = useState({ classes: [], active_structures: [], categories: [], payment_methods: [] })
  const [summary, setSummary] = useState(null)

  // Vouchers state
  const [vouchersData, setVouchersData] = useState(null)
  const [vSearch, setVSearch] = useState('')
  const [vStatus, setVStatus] = useState('')
  const [vClassId, setVClassId] = useState('')
  const [vCategory, setVCategory] = useState('')
  const [vOverdueOnly, setVOverdueOnly] = useState(false)
  const [vPage, setVPage] = useState(1)

  // Payments state
  const [paymentsData, setPaymentsData] = useState(null)
  const [pSearch, setPSearch] = useState('')
  const [pMethod, setPMethod] = useState('')
  const [pFrom, setPFrom] = useState('')
  const [pTo, setPTo] = useState('')
  const [pPage, setPPage] = useState(1)

  // Structures state
  const [structures, setStructures] = useState(null)
  const [structModal, setStructModal] = useState(false)
  const [editingStruct, setEditingStruct] = useState(null)
  const [structForm, setStructForm] = useState(EMPTY_STRUCT_FORM)
  const [savingStruct, setSavingStruct] = useState(false)

  // Voucher Create Modal
  const [studentsList, setStudentsList] = useState([])
  const [voucherModal, setVoucherModal] = useState(false)
  const [voucherForm, setVoucherForm] = useState(EMPTY_VOUCHER_FORM)
  const [savingVoucher, setSavingVoucher] = useState(false)

  // Collect Payment Modal
  const [payModalVoucher, setPayModalVoucher] = useState(null)
  const [payForm, setPayForm] = useState({ amount: '', payment_method: 'cash', payment_date: todayIso(), reference_no: '', remarks: '' })
  const [savingPayment, setSavingPayment] = useState(false)

  // Adjust Voucher Modal (Fines / Charges / Discount)
  const [adjModalVoucher, setAdjModalVoucher] = useState(null)
  const [adjForm, setAdjForm] = useState({ fine_amount: '0', additional_charges: '0', discount_amount: '0', due_date: '', remarks: '' })
  const [savingAdjust, setSavingAdjust] = useState(false)

  // Voucher Payment History Modal
  const [detailModal, setDetailModal] = useState(null)

  const loadMetaAndSummary = useCallback(async () => {
    try {
      const [mRes, sRes] = await Promise.all([api.get('/fees/meta'), api.get('/fees/summary')])
      setMeta(mRes.data)
      setSummary(sRes.data)
    } catch {
      // ignore
    }
  }, [])

  const loadVouchers = useCallback(async () => {
    const params = new URLSearchParams({ page: String(vPage), limit: '15' })
    if (vSearch.trim()) params.set('search', vSearch.trim())
    if (vStatus) params.set('status', vStatus)
    if (vClassId) params.set('class_id', vClassId)
    if (vCategory) params.set('fee_category', vCategory)
    if (vOverdueOnly) params.set('overdue_only', '1')
    try {
      const { data } = await api.get(`/fees/vouchers?${params.toString()}`)
      setVouchersData(data)
    } catch {
      setVouchersData({ rows: [], pagination: { page: 1, limit: 15, total: 0, total_pages: 1 } })
      toastRef.current.error('Failed to load fee vouchers')
    }
  }, [vPage, vSearch, vStatus, vClassId, vCategory, vOverdueOnly])

  const loadPayments = useCallback(async () => {
    const params = new URLSearchParams({ page: String(pPage), limit: '15' })
    if (pSearch.trim()) params.set('search', pSearch.trim())
    if (pMethod) params.set('payment_method', pMethod)
    if (pFrom) params.set('from', pFrom)
    if (pTo) params.set('to', pTo)
    try {
      const { data } = await api.get(`/fees/payments?${params.toString()}`)
      setPaymentsData(data)
    } catch {
      setPaymentsData({ rows: [], pagination: { page: 1, limit: 15, total: 0, total_pages: 1 } })
    }
  }, [pPage, pSearch, pMethod, pFrom, pTo])

  const loadStructures = useCallback(async () => {
    if (!canManage) return
    try {
      const { data } = await api.get('/fees/structures')
      setStructures(data)
    } catch {
      setStructures([])
    }
  }, [canManage])

  useEffect(() => {
    loadMetaAndSummary()
    if (canManage) {
      api.get('/students')
        .then(r => setStudentsList(Array.isArray(r.data) ? r.data : (r.data?.data || r.data?.students || [])))
        .catch(() => {})
    }
  }, [loadMetaAndSummary, canManage])

  useEffect(() => {
    if (activeTab === 'vouchers') loadVouchers()
    if (activeTab === 'payments') loadPayments()
    if (activeTab === 'structures') loadStructures()
  }, [activeTab, loadVouchers, loadPayments, loadStructures])

  function applyStructureToVoucherForm(structId) {
    const st = meta.active_structures.find(x => String(x.id) === String(structId))
    if (!st) {
      setVoucherForm(prev => ({ ...prev, fee_structure_id: '' }))
      return
    }
    setVoucherForm(prev => ({
      ...prev,
      fee_structure_id: String(st.id),
      class_id: prev.mode === 'bulk' ? (st.class_id ? String(st.class_id) : prev.class_id) : prev.class_id,
      fee_category: st.fee_category || 'combined',
      title: st.name || prev.title,
      due_date: plusDaysIso(st.default_due_days || 15),
      admission_fee: String(st.admission_fee || 0),
      tuition_fee: String(st.tuition_fee || 0),
      semester_fee: String(st.semester_fee || 0),
      fine_amount: String(st.fine_amount || 0),
      additional_charges: String(st.additional_charges || 0),
    }))
  }

  function openVoucherModal(mode = 'single', presetStructure = null) {
    const base = { ...EMPTY_VOUCHER_FORM, mode, due_date: plusDaysIso(15) }
    if (presetStructure) {
      base.fee_structure_id = String(presetStructure.id)
      base.class_id = presetStructure.class_id ? String(presetStructure.class_id) : ''
      base.fee_category = presetStructure.fee_category
      base.title = presetStructure.name
      base.due_date = plusDaysIso(presetStructure.default_due_days || 15)
      base.admission_fee = String(presetStructure.admission_fee || 0)
      base.tuition_fee = String(presetStructure.tuition_fee || 0)
      base.semester_fee = String(presetStructure.semester_fee || 0)
      base.fine_amount = String(presetStructure.fine_amount || 0)
      base.additional_charges = String(presetStructure.additional_charges || 0)
    }
    setVoucherForm(base)
    setVoucherModal(true)
  }

  const voucherCalcTotal =
    (Number(voucherForm.admission_fee) || 0) +
    (Number(voucherForm.tuition_fee) || 0) +
    (Number(voucherForm.semester_fee) || 0) +
    (Number(voucherForm.fine_amount) || 0) +
    (Number(voucherForm.additional_charges) || 0)
  const voucherCalcNet = Math.max(0, voucherCalcTotal - (Number(voucherForm.discount_amount) || 0))

  async function submitVoucher(e) {
    e.preventDefault()
    if (voucherCalcTotal <= 0) {
      toastRef.current.error('Total fee amount must be greater than zero')
      return
    }
    setSavingVoucher(true)
    try {
      const payload = {
        fee_structure_id: voucherForm.fee_structure_id ? parseInt(voucherForm.fee_structure_id, 10) : null,
        fee_category: voucherForm.fee_category,
        title: voucherForm.title,
        fee_month: voucherForm.fee_month || null,
        due_date: voucherForm.due_date,
        admission_fee: Number(voucherForm.admission_fee) || 0,
        tuition_fee: Number(voucherForm.tuition_fee) || 0,
        semester_fee: Number(voucherForm.semester_fee) || 0,
        fine_amount: Number(voucherForm.fine_amount) || 0,
        additional_charges: Number(voucherForm.additional_charges) || 0,
        discount_amount: Number(voucherForm.discount_amount) || 0,
        remarks: voucherForm.remarks || null,
      }
      if (voucherForm.mode === 'bulk') {
        const { data } = await api.post('/fees/vouchers/bulk', {
          ...payload,
          class_id: parseInt(voucherForm.class_id, 10),
        })
        toastRef.current.success(`Generated ${data.created_count} voucher(s) (${data.skipped_count} skipped)`)
      } else {
        const { data } = await api.post('/fees/vouchers', {
          ...payload,
          student_id: parseInt(voucherForm.student_id, 10),
        })
        toastRef.current.success(`Voucher ${data.invoice_no} generated`)
      }
      setVoucherModal(false)
      loadVouchers()
      loadMetaAndSummary()
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Failed to generate voucher')
    } finally {
      setSavingVoucher(false)
    }
  }

  function openPayModal(v) {
    setPayModalVoucher(v)
    setPayForm({
      amount: String(v.balance_due),
      payment_method: 'cash',
      payment_date: todayIso(),
      reference_no: '',
      remarks: '',
    })
  }

  async function submitPayment(e) {
    e.preventDefault()
    if (!payModalVoucher) return
    setSavingPayment(true)
    try {
      const { data } = await api.post('/fees/payments', {
        invoice_id: payModalVoucher.id,
        amount: Number(payForm.amount),
        payment_method: payForm.payment_method,
        payment_date: payForm.payment_date,
        reference_no: payForm.reference_no || null,
        remarks: payForm.remarks || null,
      })
      toastRef.current.success(`Payment collected — Receipt ${data.payment.receipt_no}`)
      setPayModalVoucher(null)
      loadVouchers()
      loadMetaAndSummary()
      if (activeTab === 'payments') loadPayments()
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Payment failed')
    } finally {
      setSavingPayment(false)
    }
  }

  function openAdjustModal(v) {
    setAdjModalVoucher(v)
    setAdjForm({
      fine_amount: String(v.fine_amount || 0),
      additional_charges: String(v.additional_charges || 0),
      discount_amount: String(v.discount_amount || 0),
      due_date: String(v.due_date || '').slice(0, 10),
      remarks: v.remarks || '',
    })
  }

  async function submitAdjust(e) {
    e.preventDefault()
    if (!adjModalVoucher) return
    setSavingAdjust(true)
    try {
      await api.patch(`/fees/vouchers/${adjModalVoucher.id}/adjust`, {
        fine_amount: Number(adjForm.fine_amount) || 0,
        additional_charges: Number(adjForm.additional_charges) || 0,
        discount_amount: Number(adjForm.discount_amount) || 0,
        due_date: adjForm.due_date,
        remarks: adjForm.remarks || null,
      })
      toastRef.current.success('Voucher updated cleanly')
      setAdjModalVoucher(null)
      loadVouchers()
      loadMetaAndSummary()
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Adjustment failed')
    } finally {
      setSavingAdjust(false)
    }
  }

  async function deleteVoucher(v) {
    if (!confirm(`Delete unpaid voucher ${v.invoice_no}?`)) return
    try {
      await api.delete(`/fees/vouchers/${v.id}`)
      toastRef.current.success('Voucher deleted')
      loadVouchers()
      loadMetaAndSummary()
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Delete failed')
    }
  }

  async function viewVoucherDetail(v) {
    try {
      const { data } = await api.get(`/fees/vouchers/${v.id}`)
      setDetailModal(data)
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Failed to load voucher details')
    }
  }

  function openStructModal(st = null) {
    setEditingStruct(st)
    setStructForm(
      st
        ? {
            name: st.name,
            class_id: st.class_id ? String(st.class_id) : '',
            semester: st.semester || '',
            academic_year: st.academic_year || '2025-2026',
            fee_category: st.fee_category || 'combined',
            admission_fee: String(st.admission_fee || 0),
            tuition_fee: String(st.tuition_fee || 0),
            semester_fee: String(st.semester_fee || 0),
            fine_amount: String(st.fine_amount || 0),
            additional_charges: String(st.additional_charges || 0),
            default_due_days: String(st.default_due_days || 15),
            is_active: Boolean(st.is_active),
          }
        : EMPTY_STRUCT_FORM
    )
    setStructModal(true)
  }

  async function submitStructure(e) {
    e.preventDefault()
    setSavingStruct(true)
    try {
      const payload = {
        ...structForm,
        class_id: structForm.class_id ? parseInt(structForm.class_id, 10) : null,
        admission_fee: Number(structForm.admission_fee) || 0,
        tuition_fee: Number(structForm.tuition_fee) || 0,
        semester_fee: Number(structForm.semester_fee) || 0,
        fine_amount: Number(structForm.fine_amount) || 0,
        additional_charges: Number(structForm.additional_charges) || 0,
        default_due_days: parseInt(structForm.default_due_days, 10) || 15,
      }
      if (editingStruct) {
        await api.put(`/fees/structures/${editingStruct.id}`, payload)
        toastRef.current.success('Fee structure updated')
      } else {
        await api.post('/fees/structures', payload)
        toastRef.current.success('Fee structure created')
      }
      setStructModal(false)
      loadStructures()
      loadMetaAndSummary()
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Failed to save fee structure')
    } finally {
      setSavingStruct(false)
    }
  }

  async function deleteStructure(st) {
    if (!confirm(`Delete fee structure "${st.name}"?`)) return
    try {
      await api.delete(`/fees/structures/${st.id}`)
      toastRef.current.success('Fee structure deleted')
      loadStructures()
      loadMetaAndSummary()
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Delete failed')
    }
  }

  return (
    <div className="sale-invoices-page">
      <div className="breadcrumb">
        <span>Home</span>
        <span>/</span>
        <span>Accounts &amp; Finance</span>
        <span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Fee Management</span>
      </div>

      <div className="page-heading">
        <h4>{isStudent ? 'My Fee Vouchers, Challans & Payment History' : 'Fee Structures, Vouchers & Collections'}</h4>
        <div style={{ fontSize: '13px', color: '#666' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* KPI Cards */}
      {summary && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: '12px', marginBottom: '16px' }}>
          <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
            <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Total Billed ({summary.total_vouchers})</div>
            <div style={{ fontSize: '19px', fontWeight: 800, color: '#061B35', marginTop: '2px' }}>{fmtMoney(summary.total_billed)}</div>
          </div>
          <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
            <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Collected Payments</div>
            <div style={{ fontSize: '19px', fontWeight: 800, color: '#065F46', marginTop: '2px' }}>{fmtMoney(summary.total_paid)}</div>
          </div>
          <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
            <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Outstanding Balance</div>
            <div style={{ fontSize: '19px', fontWeight: 800, color: '#B45309', marginTop: '2px' }}>{fmtMoney(summary.outstanding_balance)}</div>
          </div>
          <div style={{ background: '#fff', border: '1px solid rgba(6,27,53,0.1)', borderRadius: '10px', padding: '12px 14px' }}>
            <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Overdue ({summary.overdue_count})</div>
            <div style={{ fontSize: '19px', fontWeight: 800, color: '#991B1B', marginTop: '2px' }}>{fmtMoney(summary.overdue_amount)}</div>
          </div>
        </div>
      )}

      {/* Tabs & Action Bar */}
      <div className="filter-card" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'inline-flex', flexWrap: 'wrap', border: '1px solid #d1d5db', borderRadius: '8px', overflow: 'hidden', background: '#f8fafc' }}>
            {[
              { id: 'vouchers', label: isStudent ? 'My Fee Vouchers' : 'Fee Vouchers', icon: 'fa-file-invoice-dollar' },
              { id: 'payments', label: 'Payments & Receipts', icon: 'fa-receipt' },
              ...(canManage ? [{ id: 'structures', label: 'Fee Structures', icon: 'fa-layer-group' }] : []),
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: '8px 14px',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  border: 'none',
                  cursor: 'pointer',
                  background: activeTab === tab.id ? '#061B35' : 'transparent',
                  color: activeTab === tab.id ? '#E8B52D' : '#334155',
                }}
              >
                <i className={`fa-solid ${tab.icon} mr-1`}></i> {tab.label}
              </button>
            ))}
          </div>

          {canManage && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {activeTab === 'structures' ? (
                <button type="button" className="btn-create" onClick={() => openStructModal(null)}>
                  <Plus className="w-4 h-4 inline mr-1" /> New Fee Structure
                </button>
              ) : (
                <>
                  <button type="button" className="btn-show" onClick={() => openVoucherModal('bulk')}>
                    <Layers className="w-4 h-4 inline mr-1" /> Bulk Class Vouchers
                  </button>
                  <button type="button" className="btn-create" onClick={() => openVoucherModal('single')}>
                    <Plus className="w-4 h-4 inline mr-1" /> Generate Voucher
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Vouchers Filters */}
        {activeTab === 'vouchers' && (
          <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginTop: '14px' }}>
            <div className="form-group">
              <label>Search Voucher / Student</label>
              <input placeholder="Voucher No, Name, Roll No..." value={vSearch} onChange={(e) => { setVSearch(e.target.value); setVPage(1) }} />
            </div>
            <div className="form-group">
              <label>Status</label>
              <select value={vStatus} onChange={(e) => { setVStatus(e.target.value); setVPage(1) }}>
                <option value="">All Statuses</option>
                {Object.entries(STATUS_STYLE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            {!isStudent && (
              <div className="form-group">
                <label>Class</label>
                <select value={vClassId} onChange={(e) => { setVClassId(e.target.value); setVPage(1) }}>
                  <option value="">All Classes</option>
                  {meta.classes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.semester})</option>)}
                </select>
              </div>
            )}
            <div className="form-group">
              <label>Category</label>
              <select value={vCategory} onChange={(e) => { setVCategory(e.target.value); setVPage(1) }}>
                <option value="">All Categories</option>
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ justifyContent: 'flex-end' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', paddingBottom: '8px' }}>
                <input type="checkbox" checked={vOverdueOnly} onChange={(e) => { setVOverdueOnly(e.target.checked); setVPage(1) }} />
                <span style={{ color: '#991B1B', fontWeight: 700 }}>Overdue Only</span>
              </label>
            </div>
          </div>
        )}

        {/* Payments Filters */}
        {activeTab === 'payments' && (
          <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginTop: '14px' }}>
            <div className="form-group">
              <label>Search Receipt / Student</label>
              <input placeholder="Receipt No, Voucher No, Name..." value={pSearch} onChange={(e) => { setPSearch(e.target.value); setPPage(1) }} />
            </div>
            <div className="form-group">
              <label>Payment Method</label>
              <select value={pMethod} onChange={(e) => { setPMethod(e.target.value); setPPage(1) }}>
                <option value="">All Methods</option>
                {Object.entries(METHOD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>From Date</label>
              <input type="date" value={pFrom} onChange={(e) => { setPFrom(e.target.value); setPPage(1) }} />
            </div>
            <div className="form-group">
              <label>To Date</label>
              <input type="date" value={pTo} onChange={(e) => { setPTo(e.target.value); setPPage(1) }} />
            </div>
          </div>
        )}
      </div>

      {/* TAB 1: FEE VOUCHERS TABLE */}
      {activeTab === 'vouchers' && (
        <div className="table-card">
          {!vouchersData ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
              Loading fee vouchers...
            </div>
          ) : vouchersData.rows.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              <Receipt className="w-10 h-10 mx-auto mb-2 opacity-40" />
              <p style={{ fontWeight: 700, color: '#061B35' }}>No fee vouchers match the selected filters</p>
            </div>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '880px' }}>
                  <thead>
                    <tr style={{ background: '#061B35', color: '#fff', fontSize: '12px', textAlign: 'left' }}>
                      <th style={{ padding: '10px 12px' }}>Voucher No.</th>
                      <th style={{ padding: '10px 12px' }}>Student &amp; Class</th>
                      <th style={{ padding: '10px 12px' }}>Fee Title &amp; Category</th>
                      <th style={{ padding: '10px 12px' }}>Due Date</th>
                      <th style={{ padding: '10px 12px', textAlign: 'right' }}>Net / Paid / Balance</th>
                      <th style={{ padding: '10px 12px', textAlign: 'center' }}>Status</th>
                      <th style={{ padding: '10px 12px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vouchersData.rows.map((v, idx) => {
                      const st = STATUS_STYLE[v.status] || STATUS_STYLE.unpaid
                      return (
                        <tr key={v.id} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#fff' : '#FAFBFD' }}>
                          <td style={{ padding: '10px 12px', fontFamily: 'monospace', fontWeight: 800, color: '#061B35' }}>
                            <button
                              type="button"
                              onClick={() => viewVoucherDetail(v)}
                              style={{ border: 'none', background: 'transparent', color: '#061B35', fontWeight: 800, textDecoration: 'underline', cursor: 'pointer', padding: 0, fontFamily: 'monospace' }}
                            >
                              {v.invoice_no}
                            </button>
                          </td>
                          <td style={{ padding: '10px 12px', fontSize: '12.5px' }}>
                            <div style={{ fontWeight: 700, color: '#061B35' }}>{v.student_name}</div>
                            <div style={{ fontSize: '11px', color: '#64748b' }}>
                              {v.roll_number} • {v.class_name || '—'} {v.class_semester ? `(${v.class_semester})` : ''}
                            </div>
                          </td>
                          <td style={{ padding: '10px 12px', fontSize: '12.5px' }}>
                            <div style={{ fontWeight: 700, color: '#0B2545' }}>{v.title}</div>
                            <div style={{ fontSize: '11px', color: '#64748b' }}>
                              {CATEGORY_LABELS[v.fee_category] || v.fee_category}{v.fee_month ? ` • ${v.fee_month}` : ''}
                            </div>
                          </td>
                          <td style={{ padding: '10px 12px', fontSize: '12px', fontFamily: 'monospace', color: v.status === 'overdue' ? '#991B1B' : '#334155', fontWeight: v.status === 'overdue' ? 700 : 500 }}>
                            {fmtDate(v.due_date)}
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', fontSize: '12px' }}>
                            <div><strong>{fmtMoney(v.net_amount)}</strong></div>
                            <div style={{ fontSize: '11px', color: '#065F46' }}>Paid: {fmtMoney(v.paid_amount)}</div>
                            {v.balance_due > 0 && (
                              <div style={{ fontSize: '11px', color: '#991B1B', fontWeight: 700 }}>Due: {fmtMoney(v.balance_due)}</div>
                            )}
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                            <span style={{ background: st.bg, color: st.color, border: `1px solid ${st.border}`, borderRadius: '999px', padding: '2px 9px', fontSize: '10.5px', fontWeight: 800 }}>
                              {st.label}
                            </span>
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                              {canManage && v.balance_due > 0 && (
                                <button
                                  type="button"
                                  className="btn-create"
                                  onClick={() => openPayModal(v)}
                                  style={{ minHeight: '28px', padding: '4px 10px', fontSize: '11.5px' }}
                                >
                                  <Banknote className="w-3.5 h-3.5 inline mr-1" /> Collect
                                </button>
                              )}
                              {canManage && (
                                <button
                                  type="button"
                                  className="btn-clear"
                                  onClick={() => openAdjustModal(v)}
                                  style={{ minHeight: '28px', padding: '4px 8px', fontSize: '11.5px' }}
                                  title="Add fine / charges / discount"
                                >
                                  <SlidersHorizontal className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn-show"
                                onClick={() => printFeeChallan(v)}
                                style={{ minHeight: '28px', padding: '4px 10px', fontSize: '11.5px' }}
                                title="Print 3-Copy Fee Challan PDF"
                              >
                                <Printer className="w-3.5 h-3.5 inline mr-1" /> Challan
                              </button>
                              {isAdmin && Number(v.paid_amount) === 0 && (
                                <button
                                  type="button"
                                  onClick={() => deleteVoucher(v)}
                                  style={{ background: '#FEF2F2', border: 'none', borderRadius: '6px', padding: '4px 8px', color: '#dc2626', cursor: 'pointer' }}
                                  title="Delete unpaid voucher"
                                >
                                  <i className="fa-solid fa-trash"></i>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {vouchersData.pagination && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #e2e8f0', fontSize: '12.5px', color: '#475569' }}>
                  <div>Showing page <strong>{vouchersData.pagination.page}</strong> of <strong>{vouchersData.pagination.total_pages}</strong> ({vouchersData.pagination.total} vouchers)</div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" className="btn-clear" disabled={vPage <= 1} onClick={() => setVPage(p => Math.max(1, p - 1))} style={{ minHeight: '30px', padding: '4px 10px' }}>Prev</button>
                    <button type="button" className="btn-clear" disabled={vPage >= vouchersData.pagination.total_pages} onClick={() => setVPage(p => Math.min(vouchersData.pagination.total_pages, p + 1))} style={{ minHeight: '30px', padding: '4px 10px' }}>Next</button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 2: PAYMENTS & RECEIPTS */}
      {activeTab === 'payments' && (
        <div className="table-card">
          {!paymentsData ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
              Loading payment history...
            </div>
          ) : paymentsData.rows.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>No fee payments recorded yet.</div>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '820px' }}>
                  <thead>
                    <tr style={{ background: '#061B35', color: '#fff', fontSize: '12px', textAlign: 'left' }}>
                      <th style={{ padding: '10px 12px' }}>Receipt No.</th>
                      <th style={{ padding: '10px 12px' }}>Payment Date</th>
                      <th style={{ padding: '10px 12px' }}>Student</th>
                      <th style={{ padding: '10px 12px' }}>Voucher</th>
                      <th style={{ padding: '10px 12px' }}>Method</th>
                      <th style={{ padding: '10px 12px', textAlign: 'right' }}>Paid Amount</th>
                      <th style={{ padding: '10px 12px', textAlign: 'right' }}>Balance Left</th>
                      <th style={{ padding: '10px 12px', textAlign: 'right' }}>Receipt PDF</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paymentsData.rows.map((p, idx) => (
                      <tr key={p.id} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#fff' : '#FAFBFD' }}>
                        <td style={{ padding: '10px 12px', fontFamily: 'monospace', fontWeight: 800, color: '#061B35' }}>{p.receipt_no}</td>
                        <td style={{ padding: '10px 12px', fontSize: '12px' }}>{fmtDate(p.payment_date)}</td>
                        <td style={{ padding: '10px 12px', fontSize: '12.5px' }}>
                          <div style={{ fontWeight: 700, color: '#061B35' }}>{p.student_name}</div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>{p.roll_number}</div>
                        </td>
                        <td style={{ padding: '10px 12px', fontSize: '12px' }}>
                          <div style={{ fontFamily: 'monospace', fontWeight: 700 }}>{p.invoice_no}</div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>{p.voucher_title}</div>
                        </td>
                        <td style={{ padding: '10px 12px', fontSize: '12px' }}>
                          <div>{METHOD_LABELS[p.payment_method] || p.payment_method}</div>
                          {p.reference_no && <div style={{ fontSize: '11px', color: '#64748b' }}>Ref: {p.reference_no}</div>}
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 800, color: '#065F46' }}>{fmtMoney(p.amount)}</td>
                        <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: p.remaining_balance > 0 ? '#B45309' : '#065F46' }}>{fmtMoney(p.remaining_balance)}</td>
                        <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                          <button type="button" className="btn-print" onClick={() => printFeeReceipt(p)} style={{ minHeight: '28px', padding: '4px 10px', fontSize: '11.5px' }}>
                            <Printer className="w-3.5 h-3.5 inline mr-1" /> Receipt
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {paymentsData.pagination && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #e2e8f0', fontSize: '12.5px', color: '#475569' }}>
                  <div>Showing page <strong>{paymentsData.pagination.page}</strong> of <strong>{paymentsData.pagination.total_pages}</strong> ({paymentsData.pagination.total} receipts)</div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" className="btn-clear" disabled={pPage <= 1} onClick={() => setPPage(p => Math.max(1, p - 1))}>Prev</button>
                    <button type="button" className="btn-clear" disabled={pPage >= paymentsData.pagination.total_pages} onClick={() => setPPage(p => Math.min(paymentsData.pagination.total_pages, p + 1))}>Next</button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: FEE STRUCTURES */}
      {activeTab === 'structures' && canManage && (
        <div className="table-card">
          {!structures ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
              Loading fee structures...
            </div>
          ) : structures.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              No fee structures defined yet. Create a reusable fee template to quickly generate class or student vouchers.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '820px' }}>
                <thead>
                  <tr style={{ background: '#061B35', color: '#fff', fontSize: '12px', textAlign: 'left' }}>
                    <th style={{ padding: '10px 12px' }}>Structure Name</th>
                    <th style={{ padding: '10px 12px' }}>Class &amp; Session</th>
                    <th style={{ padding: '10px 12px' }}>Breakdown (Adm / Tui / Sem / Fine / Add)</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Total Fee</th>
                    <th style={{ padding: '10px 12px', textAlign: 'center' }}>Status</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {structures.map((st, idx) => (
                    <tr key={st.id} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#fff' : '#FAFBFD' }}>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ fontWeight: 700, color: '#061B35' }}>{st.name}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>{CATEGORY_LABELS[st.fee_category] || st.fee_category} • Due in {st.default_due_days}d</div>
                      </td>
                      <td style={{ padding: '10px 12px', fontSize: '12px' }}>
                        <div style={{ fontWeight: 600 }}>{st.class_name ? `${st.class_name} (${st.class_semester})` : (st.semester || 'All Classes')}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>{st.academic_year}</div>
                      </td>
                      <td style={{ padding: '10px 12px', fontSize: '11.5px', fontFamily: 'monospace', color: '#475569' }}>
                        {st.admission_fee} / {st.tuition_fee} / {st.semester_fee} / {st.fine_amount} / {st.additional_charges}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 800, color: '#061B35' }}>{fmtMoney(st.total_amount)}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                        <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '10.5px', fontWeight: 700, background: st.is_active ? '#ECFDF5' : '#F1F5F9', color: st.is_active ? '#065F46' : '#64748B' }}>
                          {st.is_active ? 'ACTIVE' : 'INACTIVE'}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '6px' }}>
                          {st.is_active && (
                            <button type="button" className="btn-show" onClick={() => openVoucherModal('bulk', st)} style={{ minHeight: '28px', padding: '4px 10px', fontSize: '11.5px' }}>
                              Bill Class
                            </button>
                          )}
                          <button type="button" onClick={() => openStructModal(st)} style={{ background: '#F1F5F9', border: 'none', borderRadius: '6px', padding: '4px 8px', color: '#061B35', cursor: 'pointer' }}>
                            <i className="fa-solid fa-pen-to-square"></i>
                          </button>
                          {isAdmin && (
                            <button type="button" onClick={() => deleteStructure(st)} style={{ background: '#FEF2F2', border: 'none', borderRadius: '6px', padding: '4px 8px', color: '#dc2626', cursor: 'pointer' }}>
                              <i className="fa-solid fa-trash"></i>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* GENERATE SINGLE / BULK VOUCHER MODAL */}
      {voucherModal && canManage && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(6,27,53,0.6)', zIndex: 1020, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: '#fff', borderRadius: '12px', maxWidth: '780px', width: '100%', maxHeight: '92vh', overflowY: 'auto', padding: '22px', boxShadow: '0 20px 50px rgba(0,0,0,0.28)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', marginBottom: '14px', borderBottom: '2px solid #E8B52D' }}>
              <h5 style={{ margin: 0, fontWeight: 800, color: '#061B35' }}>
                {voucherForm.mode === 'bulk' ? 'Generate Bulk Class Fee Vouchers' : 'Generate Student Fee Voucher'}
              </h5>
              <button type="button" onClick={() => setVoucherModal(false)} style={{ border: 'none', background: 'transparent', fontSize: '18px', cursor: 'pointer' }}>
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={submitVoucher}>
              <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))' }}>
                {voucherForm.mode === 'single' ? (
                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label>Student *</label>
                    <select required value={voucherForm.student_id} onChange={(e) => setVoucherForm({ ...voucherForm, student_id: e.target.value })}>
                      <option value="">- Select Student -</option>
                      {studentsList.map(s => (
                        <option key={s.id} value={s.id}>{s.roll_number} — {s.full_name} ({s.class_name || ''})</option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label>Target Class *</label>
                    <select required value={voucherForm.class_id} onChange={(e) => setVoucherForm({ ...voucherForm, class_id: e.target.value })}>
                      <option value="">- Select Class -</option>
                      {meta.classes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.semester})</option>)}
                    </select>
                  </div>
                )}

                <div className="form-group">
                  <label>Use Fee Structure Template</label>
                  <select value={voucherForm.fee_structure_id} onChange={(e) => applyStructureToVoucherForm(e.target.value)}>
                    <option value="">Custom Amounts</option>
                    {meta.active_structures.map(st => (
                      <option key={st.id} value={st.id}>{st.name} ({fmtMoney(st.total_amount)})</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Fee Category</label>
                  <select value={voucherForm.fee_category} onChange={(e) => setVoucherForm({ ...voucherForm, fee_category: e.target.value })}>
                    {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>

                <div className="form-group">
                  <label>Voucher Title *</label>
                  <input required placeholder="e.g. Semester 1 Tuition Fee" value={voucherForm.title} onChange={(e) => setVoucherForm({ ...voucherForm, title: e.target.value })} />
                </div>

                <div className="form-group">
                  <label>Fee Month / Term</label>
                  <input placeholder="e.g. Dec 2026 / Fall 2026" value={voucherForm.fee_month} onChange={(e) => setVoucherForm({ ...voucherForm, fee_month: e.target.value })} />
                </div>

                <div className="form-group">
                  <label>Due Date *</label>
                  <input type="date" required value={voucherForm.due_date} onChange={(e) => setVoucherForm({ ...voucherForm, due_date: e.target.value })} />
                </div>

                <div className="form-group">
                  <label>Admission Fee (Rs.)</label>
                  <input type="number" min={0} step="0.01" value={voucherForm.admission_fee} onChange={(e) => setVoucherForm({ ...voucherForm, admission_fee: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Tuition Fee (Rs.)</label>
                  <input type="number" min={0} step="0.01" value={voucherForm.tuition_fee} onChange={(e) => setVoucherForm({ ...voucherForm, tuition_fee: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Semester Fee (Rs.)</label>
                  <input type="number" min={0} step="0.01" value={voucherForm.semester_fee} onChange={(e) => setVoucherForm({ ...voucherForm, semester_fee: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Fine / Late Fee (Rs.)</label>
                  <input type="number" min={0} step="0.01" value={voucherForm.fine_amount} onChange={(e) => setVoucherForm({ ...voucherForm, fine_amount: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Additional Charges (Rs.)</label>
                  <input type="number" min={0} step="0.01" value={voucherForm.additional_charges} onChange={(e) => setVoucherForm({ ...voucherForm, additional_charges: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Discount / Concession (Rs.)</label>
                  <input type="number" min={0} step="0.01" value={voucherForm.discount_amount} onChange={(e) => setVoucherForm({ ...voucherForm, discount_amount: e.target.value })} />
                </div>

                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <div style={{ padding: '10px 14px', background: '#F8FAFC', borderRadius: '8px', border: '1px solid #CBD5E1', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <span>Gross Total: <strong>{fmtMoney(voucherCalcTotal)}</strong></span>
                    <span style={{ color: '#061B35', fontSize: '15px' }}>Net Payable: <strong>{fmtMoney(voucherCalcNet)}</strong></span>
                  </div>
                </div>

                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="btn-clear" onClick={() => setVoucherModal(false)}>Cancel</button>
                    <button type="submit" className="btn-create" disabled={savingVoucher}>
                      {savingVoucher ? 'Generating...' : voucherForm.mode === 'bulk' ? 'Generate Class Vouchers' : 'Create Voucher'}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* COLLECT PAYMENT MODAL */}
      {payModalVoucher && canManage && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(6,27,53,0.6)', zIndex: 1030, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: '#fff', borderRadius: '12px', maxWidth: '540px', width: '100%', padding: '22px', boxShadow: '0 20px 50px rgba(0,0,0,0.28)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', marginBottom: '14px', borderBottom: '2px solid #E8B52D' }}>
              <div>
                <h5 style={{ margin: 0, fontWeight: 800, color: '#061B35' }}>Collect Fee Payment — {payModalVoucher.invoice_no}</h5>
                <div style={{ fontSize: '12px', color: '#64748b' }}>
                  {payModalVoucher.student_name} ({payModalVoucher.roll_number}) • Balance Due: <strong>{fmtMoney(payModalVoucher.balance_due)}</strong>
                </div>
              </div>
              <button type="button" onClick={() => setPayModalVoucher(null)} style={{ border: 'none', background: 'transparent', fontSize: '18px', cursor: 'pointer' }}>
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: '8px', padding: '8px 12px', marginBottom: '12px', fontSize: '12px', color: '#1E40AF' }}>
              <AlertCircle className="w-4 h-4 inline mr-1" /> Manual offline / bank challan / cash verification entry (row-locked MySQL transaction).
            </div>

            <form onSubmit={submitPayment}>
              <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
                <div className="form-group">
                  <label>Amount Received (Rs.) *</label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    max={payModalVoucher.balance_due}
                    step="0.01"
                    value={payForm.amount}
                    onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Payment Method *</label>
                  <select value={payForm.payment_method} onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })}>
                    {Object.entries(METHOD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Payment Date *</label>
                  <input type="date" required value={payForm.payment_date} onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Challan / Ref No.</label>
                  <input placeholder="Bank scroll / slip no." value={payForm.reference_no} onChange={(e) => setPayForm({ ...payForm, reference_no: e.target.value })} />
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Remarks</label>
                  <input placeholder="Optional note" value={payForm.remarks} onChange={(e) => setPayForm({ ...payForm, remarks: e.target.value })} />
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="btn-clear" onClick={() => setPayModalVoucher(null)}>Cancel</button>
                    <button type="submit" className="btn-create" disabled={savingPayment}>
                      {savingPayment ? 'Recording...' : 'Record Payment & Issue Receipt'}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADJUST VOUCHER MODAL */}
      {adjModalVoucher && canManage && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(6,27,53,0.6)', zIndex: 1030, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: '#fff', borderRadius: '12px', maxWidth: '520px', width: '100%', padding: '22px', boxShadow: '0 20px 50px rgba(0,0,0,0.28)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', marginBottom: '14px', borderBottom: '2px solid #E8B52D' }}>
              <h5 style={{ margin: 0, fontWeight: 800, color: '#061B35' }}>Adjust Fine / Charges — {adjModalVoucher.invoice_no}</h5>
              <button type="button" onClick={() => setAdjModalVoucher(null)} style={{ border: 'none', background: 'transparent', fontSize: '18px', cursor: 'pointer' }}>
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
            <form onSubmit={submitAdjust}>
              <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
                <div className="form-group">
                  <label>Fine / Late Fee (Rs.)</label>
                  <input type="number" min={0} step="0.01" value={adjForm.fine_amount} onChange={(e) => setAdjForm({ ...adjForm, fine_amount: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Additional Charges (Rs.)</label>
                  <input type="number" min={0} step="0.01" value={adjForm.additional_charges} onChange={(e) => setAdjForm({ ...adjForm, additional_charges: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Discount / Concession (Rs.)</label>
                  <input type="number" min={0} step="0.01" value={adjForm.discount_amount} onChange={(e) => setAdjForm({ ...adjForm, discount_amount: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Due Date *</label>
                  <input type="date" required value={adjForm.due_date} onChange={(e) => setAdjForm({ ...adjForm, due_date: e.target.value })} />
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Remarks</label>
                  <input value={adjForm.remarks} onChange={(e) => setAdjForm({ ...adjForm, remarks: e.target.value })} />
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="btn-clear" onClick={() => setAdjModalVoucher(null)}>Cancel</button>
                    <button type="submit" className="btn-create" disabled={savingAdjust}>{savingAdjust ? 'Saving...' : 'Update Voucher'}</button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FEE STRUCTURE CREATE / EDIT MODAL */}
      {structModal && canManage && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(6,27,53,0.6)', zIndex: 1030, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: '#fff', borderRadius: '12px', maxWidth: '680px', width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '22px', boxShadow: '0 20px 50px rgba(0,0,0,0.28)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', marginBottom: '14px', borderBottom: '2px solid #E8B52D' }}>
              <h5 style={{ margin: 0, fontWeight: 800, color: '#061B35' }}>{editingStruct ? 'Edit Fee Structure' : 'Create Fee Structure'}</h5>
              <button type="button" onClick={() => setStructModal(false)} style={{ border: 'none', background: 'transparent', fontSize: '18px', cursor: 'pointer' }}>
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
            <form onSubmit={submitStructure}>
              <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label>Structure Name *</label>
                  <input required placeholder="e.g. BSIT Semester 1 Regular Fee" value={structForm.name} onChange={(e) => setStructForm({ ...structForm, name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Class (optional)</label>
                  <select value={structForm.class_id} onChange={(e) => setStructForm({ ...structForm, class_id: e.target.value })}>
                    <option value="">All / General</option>
                    {meta.classes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.semester})</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Category</label>
                  <select value={structForm.fee_category} onChange={(e) => setStructForm({ ...structForm, fee_category: e.target.value })}>
                    {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Academic Year</label>
                  <input value={structForm.academic_year} onChange={(e) => setStructForm({ ...structForm, academic_year: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Admission Fee</label>
                  <input type="number" min={0} step="0.01" value={structForm.admission_fee} onChange={(e) => setStructForm({ ...structForm, admission_fee: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Tuition Fee</label>
                  <input type="number" min={0} step="0.01" value={structForm.tuition_fee} onChange={(e) => setStructForm({ ...structForm, tuition_fee: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Semester Fee</label>
                  <input type="number" min={0} step="0.01" value={structForm.semester_fee} onChange={(e) => setStructForm({ ...structForm, semester_fee: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Fine Amount</label>
                  <input type="number" min={0} step="0.01" value={structForm.fine_amount} onChange={(e) => setStructForm({ ...structForm, fine_amount: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Additional Charges</label>
                  <input type="number" min={0} step="0.01" value={structForm.additional_charges} onChange={(e) => setStructForm({ ...structForm, additional_charges: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Default Due Days</label>
                  <input type="number" min={1} max={180} value={structForm.default_due_days} onChange={(e) => setStructForm({ ...structForm, default_due_days: e.target.value })} />
                </div>
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="btn-clear" onClick={() => setStructModal(false)}>Cancel</button>
                    <button type="submit" className="btn-create" disabled={savingStruct}>{savingStruct ? 'Saving...' : 'Save Fee Structure'}</button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VOUCHER PAYMENT HISTORY DETAIL MODAL */}
      {detailModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(6,27,53,0.6)', zIndex: 1040, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: '#fff', borderRadius: '12px', maxWidth: '680px', width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '22px', boxShadow: '0 20px 50px rgba(0,0,0,0.28)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', marginBottom: '14px', borderBottom: '2px solid #E8B52D' }}>
              <div>
                <h5 style={{ margin: 0, fontWeight: 800, color: '#061B35' }}>Voucher {detailModal.voucher.invoice_no} — Breakdown &amp; Payments</h5>
                <div style={{ fontSize: '12px', color: '#64748b' }}>{detailModal.voucher.student_name} ({detailModal.voucher.roll_number})</div>
              </div>
              <button type="button" onClick={() => setDetailModal(null)} style={{ border: 'none', background: 'transparent', fontSize: '18px', cursor: 'pointer' }}>
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '8px', marginBottom: '14px', fontSize: '12.5px' }}>
              <div style={{ background: '#F8FAFC', padding: '8px 10px', borderRadius: '8px' }}>Total: <strong>{fmtMoney(detailModal.voucher.total_amount)}</strong></div>
              <div style={{ background: '#F8FAFC', padding: '8px 10px', borderRadius: '8px' }}>Discount: <strong>{fmtMoney(detailModal.voucher.discount_amount)}</strong></div>
              <div style={{ background: '#ECFDF5', padding: '8px 10px', borderRadius: '8px' }}>Paid: <strong>{fmtMoney(detailModal.voucher.paid_amount)}</strong></div>
              <div style={{ background: '#FEF2F2', padding: '8px 10px', borderRadius: '8px' }}>Balance: <strong>{fmtMoney(detailModal.voucher.balance_due)}</strong></div>
            </div>
            <h6 style={{ margin: '0 0 8px', color: '#061B35', fontWeight: 800 }}>Recorded Payments ({detailModal.payments.length})</h6>
            {detailModal.payments.length === 0 ? (
              <div style={{ color: '#64748b', fontSize: '13px', padding: '12px 0' }}>No payments collected on this voucher yet.</div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: '#061B35', color: '#fff', fontSize: '11.5px', textAlign: 'left' }}>
                    <th style={{ padding: '7px 8px' }}>Receipt No.</th>
                    <th style={{ padding: '7px 8px' }}>Date</th>
                    <th style={{ padding: '7px 8px' }}>Method</th>
                    <th style={{ padding: '7px 8px', textAlign: 'right' }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {detailModal.payments.map(p => (
                    <tr key={p.id} style={{ borderBottom: '1px solid #e2e8f0', fontSize: '12px' }}>
                      <td style={{ padding: '7px 8px', fontFamily: 'monospace', fontWeight: 700 }}>{p.receipt_no}</td>
                      <td style={{ padding: '7px 8px' }}>{fmtDate(p.payment_date)}</td>
                      <td style={{ padding: '7px 8px' }}>{METHOD_LABELS[p.payment_method] || p.payment_method}</td>
                      <td style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 700, color: '#065F46' }}>{fmtMoney(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
