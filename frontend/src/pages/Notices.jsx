import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Loader2, Megaphone, Bell, Download, CheckCheck, Pin, ExternalLink } from 'lucide-react'

const CATEGORY_LABELS = {
  general: 'General Notice',
  academic: 'Academic Circular',
  examination: 'Examination Alert',
  fee: 'Fee & Accounts',
  assignment: 'Assignment Notice',
  event: 'College Event',
  holiday: 'Holiday / Break',
  urgent: 'Urgent Circular',
}

const NOTIF_TYPE_LABELS = {
  notice: 'Campus Notice',
  exam: 'Upcoming Exam',
  fee: 'Fee Due / Overdue',
  assignment: 'Assignment Deadline',
  system: 'System Alert',
}

const TARGET_LABELS = {
  all: 'Everyone (All Campus)',
  student: 'Students',
  teacher: 'Teachers',
  staff: 'Staff Members',
  class: 'Specific Class',
  individual: 'Individual User',
}

const todayIso = () => new Date().toISOString().slice(0, 10)

async function downloadNoticeAttachment(notice, toastRef) {
  try {
    const res = await api.get(`/notices/${notice.id}/attachment`, { responseType: 'blob' })
    const url = URL.createObjectURL(res.data)
    const a = document.createElement('a')
    a.href = url
    a.download = notice.attachment_original_name || 'notice_attachment'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  } catch (err) {
    toastRef.current.error(err.response?.data?.error || 'Download failed')
  }
}

const EMPTY_FORM = {
  title: '',
  description: '',
  category: 'general',
  priority: 'normal',
  target_role: 'all',
  target_class_id: '',
  target_user_id: '',
  publish_date: todayIso(),
  expiry_date: '',
  is_pinned: false,
  remove_attachment: false,
}

export default function Notices() {
  const { user } = useAuth()
  const nav = useNavigate()
  const toast = useToast()
  const toastRef = useRef(toast)
  toastRef.current = toast

  const canPost = ['admin', 'teacher', 'staff'].includes(user.role)
  const [activeTab, setActiveTab] = useState('notices')

  const [meta, setMeta] = useState({ classes: [], users: [], categories: [], priorities: [], target_roles: [] })
  const [rows, setRows] = useState(null)

  // Filters for Notices
  const [search, setSearch] = useState('')
  const [filterCategory, setFilterCategory] = useState('')
  const [filterPriority, setFilterPriority] = useState('')
  const [filterLifecycle, setFilterLifecycle] = useState('active')

  // Create / Edit state
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [attachmentFile, setAttachmentFile] = useState(null)
  const [saving, setSaving] = useState(false)

  // Notifications History Tab state
  const [notifData, setNotifData] = useState(null)
  const [notifType, setNotifType] = useState('')
  const [notifUnreadOnly, setNotifUnreadOnly] = useState(false)
  const [notifPage, setNotifPage] = useState(1)

  useEffect(() => {
    api.get('/notices/meta').then(r => setMeta(r.data)).catch(() => {})
  }, [])

  const loadNotices = useCallback(async () => {
    const params = new URLSearchParams()
    if (search.trim()) params.set('search', search.trim())
    if (filterCategory) params.set('category', filterCategory)
    if (filterPriority) params.set('priority', filterPriority)
    if (canPost && filterLifecycle) params.set('lifecycle', filterLifecycle)
    try {
      const { data } = await api.get(`/notices${params.toString() ? `?${params.toString()}` : ''}`)
      setRows(data)
    } catch {
      setRows([])
      toastRef.current.error('Failed to load notices')
    }
  }, [search, filterCategory, filterPriority, filterLifecycle, canPost])

  const loadNotifications = useCallback(async () => {
    const params = new URLSearchParams({ page: String(notifPage), limit: '20' })
    if (notifType) params.set('notification_type', notifType)
    if (notifUnreadOnly) params.set('is_read', '0')
    try {
      const { data } = await api.get(`/notices/notifications?${params.toString()}`)
      setNotifData(data)
    } catch {
      setNotifData({ rows: [], unread_count: 0, pagination: { page: 1, limit: 20, total: 0, total_pages: 1 } })
    }
  }, [notifPage, notifType, notifUnreadOnly])

  useEffect(() => {
    if (activeTab === 'notices') loadNotices()
    if (activeTab === 'notifications') loadNotifications()
  }, [activeTab, loadNotices, loadNotifications])

  function openCreate() {
    setEditing(null)
    setAttachmentFile(null)
    setForm({ ...EMPTY_FORM, publish_date: todayIso() })
    setFormOpen(true)
  }

  function openEdit(n) {
    setEditing(n)
    setAttachmentFile(null)
    setForm({
      title: n.title || '',
      description: n.description || '',
      category: n.category || 'general',
      priority: n.priority || 'normal',
      target_role: n.target_role || 'all',
      target_class_id: n.target_class_id ? String(n.target_class_id) : '',
      target_user_id: n.target_user_id ? String(n.target_user_id) : '',
      publish_date: n.publish_date ? String(n.publish_date).slice(0, 10) : todayIso(),
      expiry_date: n.expiry_date ? String(n.expiry_date).slice(0, 10) : '',
      is_pinned: Boolean(n.is_pinned),
      remove_attachment: false,
    })
    setFormOpen(true)
  }

  async function submitNotice(e) {
    e.preventDefault()
    if (form.expiry_date && form.publish_date && form.expiry_date < form.publish_date) {
      toastRef.current.error('Expiry date must be on or after publish date')
      return
    }
    setSaving(true)
    try {
      const fd = new FormData()
      fd.append('title', form.title)
      fd.append('description', form.description)
      fd.append('category', form.category)
      fd.append('priority', form.priority)
      fd.append('target_role', form.target_role)
      if (form.target_class_id) fd.append('target_class_id', form.target_class_id)
      if (form.target_user_id) fd.append('target_user_id', form.target_user_id)
      if (form.publish_date) fd.append('publish_date', form.publish_date)
      if (form.expiry_date) fd.append('expiry_date', form.expiry_date)
      fd.append('is_pinned', form.is_pinned ? '1' : '0')
      if (form.remove_attachment) fd.append('remove_attachment', '1')
      if (attachmentFile) fd.append('attachment', attachmentFile)

      if (editing) {
        await api.put(`/notices/${editing.id}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
        toastRef.current.success('Notice updated')
      } else {
        await api.post('/notices', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
        toastRef.current.success('Notice published & notifications dispatched')
      }
      setFormOpen(false)
      loadNotices()
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Failed to save notice')
    } finally {
      setSaving(false)
    }
  }

  async function del(id) {
    if (!confirm('Are you sure you want to delete this notice?')) return
    try {
      await api.delete(`/notices/${id}`)
      toastRef.current.success('Notice deleted')
      loadNotices()
    } catch (err) {
      toastRef.current.error(err.response?.data?.error || 'Failed to delete notice')
    }
  }

  async function markNoticeRead(id) {
    try {
      await api.post(`/notices/${id}/read`)
      loadNotices()
    } catch {
      // ignore
    }
  }

  async function markNotifRead(notif) {
    try {
      if (!notif.is_read) {
        await api.post(`/notices/notifications/${notif.id}/read`)
        loadNotifications()
      }
      if (notif.link_path && notif.link_path !== '/app/notices') {
        nav(notif.link_path)
      }
    } catch {
      // ignore
    }
  }

  async function markAllNotifsRead() {
    try {
      await api.post('/notices/notifications/read-all')
      toastRef.current.success('All notifications marked as read')
      loadNotifications()
      loadNotices()
    } catch {
      // ignore
    }
  }

  const showClassSelect = form.target_role === 'class' || form.target_role === 'student'
  const showUserSelect = form.target_role === 'individual'

  return (
    <div className="sale-invoices-page">
      <div className="breadcrumb">
        <span>Home</span>
        <span>/</span>
        <span>Campus</span>
        <span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Notices &amp; Notifications</span>
      </div>

      <div className="page-heading">
        <h4>Campus Notices, Announcements &amp; Notifications</h4>
        <div style={{ fontSize: '13px', color: '#666' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* Tabs + Controls */}
      <div className="filter-card" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'inline-flex', flexWrap: 'wrap', border: '1px solid #d1d5db', borderRadius: '8px', overflow: 'hidden', background: '#f8fafc' }}>
            <button
              type="button"
              onClick={() => setActiveTab('notices')}
              style={{
                padding: '8px 14px',
                fontSize: '12.5px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                background: activeTab === 'notices' ? '#061B35' : 'transparent',
                color: activeTab === 'notices' ? '#E8B52D' : '#334155',
              }}
            >
              <i className="fa-solid fa-bullhorn mr-1"></i> Notice Board
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              style={{
                padding: '8px 14px',
                fontSize: '12.5px',
                fontWeight: 700,
                border: 'none',
                cursor: 'pointer',
                background: activeTab === 'notifications' ? '#061B35' : 'transparent',
                color: activeTab === 'notifications' ? '#E8B52D' : '#334155',
              }}
            >
              <i className="fa-solid fa-bell mr-1"></i> Notification Center &amp; Auto-Alerts
            </button>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {activeTab === 'notifications' && (
              <button type="button" className="btn-show" onClick={markAllNotifsRead}>
                <CheckCheck className="w-4 h-4 inline mr-1" /> Mark All Read
              </button>
            )}
            {canPost && activeTab === 'notices' && (
              <button
                type="button"
                className={formOpen ? 'btn-clear' : 'btn-create'}
                onClick={() => (formOpen ? setFormOpen(false) : openCreate())}
                style={{ minHeight: '38px', padding: '6px 18px' }}
              >
                <i className={`fa-solid ${formOpen ? 'fa-xmark' : 'fa-plus'} mr-1`}></i>
                {formOpen ? 'Cancel' : 'Post Announcement'}
              </button>
            )}
          </div>
        </div>

        {/* Notice Board Filters */}
        {activeTab === 'notices' && !formOpen && (
          <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', marginTop: '14px' }}>
            <div className="form-group">
              <label>Search Notices</label>
              <input placeholder="Title or keyword..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Category</label>
              <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
                <option value="">All Categories</option>
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Priority</label>
              <select value={filterPriority} onChange={(e) => setFilterPriority(e.target.value)}>
                <option value="">All Priorities</option>
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            {canPost && (
              <div className="form-group">
                <label>Schedule Status</label>
                <select value={filterLifecycle} onChange={(e) => setFilterLifecycle(e.target.value)}>
                  <option value="active">Active Notices</option>
                  <option value="scheduled">Scheduled (Future)</option>
                  <option value="expired">Expired Archive</option>
                  <option value="all">All Notices</option>
                </select>
              </div>
            )}
          </div>
        )}

        {/* Notifications Filters */}
        {activeTab === 'notifications' && (
          <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', marginTop: '14px' }}>
            <div className="form-group">
              <label>Alert Type</label>
              <select value={notifType} onChange={(e) => { setNotifType(e.target.value); setNotifPage(1) }}>
                <option value="">All Notification Types</option>
                {Object.entries(NOTIF_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ justifyContent: 'flex-end' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', paddingBottom: '8px' }}>
                <input type="checkbox" checked={notifUnreadOnly} onChange={(e) => { setNotifUnreadOnly(e.target.checked); setNotifPage(1) }} />
                <span>Unread Notifications Only</span>
              </label>
            </div>
          </div>
        )}

        {/* Create / Edit Announcement Form */}
        {formOpen && canPost && (
          <form onSubmit={submitNotice} style={{ marginTop: '18px', paddingTop: '16px', borderTop: '1px solid #e2e8f0' }}>
            <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))' }}>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>Announcement Title *</label>
                <input required placeholder="e.g. Midterm Date Sheet Published" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>

              <div className="form-group">
                <label>Category</label>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label>Priority</label>
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              <div className="form-group">
                <label>Target Audience *</label>
                <select
                  value={form.target_role}
                  onChange={(e) => setForm({ ...form, target_role: e.target.value, target_class_id: '', target_user_id: '' })}
                >
                  {Object.entries(TARGET_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>

              {showClassSelect && (
                <div className="form-group">
                  <label>{form.target_role === 'class' ? 'Target Class *' : 'Filter Class (optional)'}</label>
                  <select
                    required={form.target_role === 'class'}
                    value={form.target_class_id}
                    onChange={(e) => setForm({ ...form, target_class_id: e.target.value })}
                  >
                    <option value="">{form.target_role === 'class' ? '- Select Class -' : 'All Classes'}</option>
                    {meta.classes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.semester})</option>)}
                  </select>
                </div>
              )}

              {showUserSelect && (
                <div className="form-group">
                  <label>Individual Recipient *</label>
                  <select required value={form.target_user_id} onChange={(e) => setForm({ ...form, target_user_id: e.target.value })}>
                    <option value="">- Select User -</option>
                    {meta.users.map(u => <option key={u.id} value={u.id}>{u.full_name} ({u.role})</option>)}
                  </select>
                </div>
              )}

              <div className="form-group">
                <label>Publish Date *</label>
                <input type="date" required value={form.publish_date} onChange={(e) => setForm({ ...form, publish_date: e.target.value })} />
              </div>

              <div className="form-group">
                <label>Expiry Date (optional)</label>
                <input type="date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} />
              </div>

              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>Notice Details *</label>
                <textarea
                  required
                  rows={4}
                  placeholder="Enter full announcement text..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontFamily: 'inherit', fontSize: '13px' }}
                />
              </div>

              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>Attachment (PDF, DOCX, PPTX, TXT, PNG, JPG — max 10 MB)</label>
                <input type="file" accept=".pdf,.docx,.doc,.pptx,.txt,.png,.jpg,.jpeg" onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)} />
                {editing?.has_attachment && !attachmentFile && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px', fontSize: '12px', color: '#DC2626', cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.remove_attachment} onChange={(e) => setForm({ ...form, remove_attachment: e.target.checked })} />
                    <span>Remove existing attachment ({editing.attachment_original_name})</span>
                  </label>
                )}
              </div>

              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.is_pinned} onChange={(e) => setForm({ ...form, is_pinned: e.target.checked })} />
                  <span>Pin announcement to top of notice board</span>
                </label>
              </div>

              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="btn-clear" onClick={() => setFormOpen(false)}>Cancel</button>
                  <button type="submit" className="btn-create" disabled={saving}>
                    {saving ? 'Saving...' : editing ? 'Update Notice' : 'Publish Notice'}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* TAB 1: NOTICE BOARD */}
      {activeTab === 'notices' && (
        <div className="table-card">
          {!rows ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
              <span>Loading campus notices...</span>
            </div>
          ) : rows.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
              <Megaphone className="w-10 h-10 mx-auto mb-2 opacity-40 text-slate-400" />
              <p style={{ fontWeight: 600, color: '#333' }}>No notices found for this view</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {rows.map(n => (
                <div
                  key={n.id}
                  style={{
                    padding: '16px 20px',
                    borderRadius: '10px',
                    border: n.is_read ? '1px solid rgba(6, 27, 53, 0.12)' : '1px solid rgba(232, 181, 45, 0.65)',
                    background: n.is_read ? '#fff' : '#FFFDF5',
                    borderLeft: `4px solid ${n.priority === 'urgent' ? '#dc2626' : n.priority === 'high' ? '#E8B52D' : '#061B35'}`,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                    <div style={{ flex: 1, minWidth: '240px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        {n.is_pinned && <Pin className="w-4 h-4 text-[#B45309]" />}
                        <span style={{ fontSize: '15px', fontWeight: 700, color: '#061B35' }}>{n.title}</span>
                        <span style={{
                          padding: '2px 9px', borderRadius: '999px', fontSize: '10.5px', fontWeight: 800, textTransform: 'uppercase',
                          background: n.priority === 'urgent' ? '#fde8e8' : n.priority === 'high' ? '#FFF9E6' : '#061B35',
                          color: n.priority === 'urgent' ? '#dc2626' : n.priority === 'high' ? '#92400e' : '#E8B52D',
                        }}>
                          {n.priority}
                        </span>
                        <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 700, background: '#EEF2F6', color: '#061B35' }}>
                          {CATEGORY_LABELS[n.category] || n.category || 'General'}
                        </span>
                        <span style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 600, background: '#f1f4f6', color: '#4b5563' }}>
                          For: {n.target_role === 'individual'
                            ? (n.target_user_name || 'Individual User')
                            : n.target_class_name
                              ? `${n.target_class_name} (${n.target_class_semester || ''})`
                              : (TARGET_LABELS[n.target_role] || n.target_role)}
                        </span>
                      </div>

                      <div style={{ fontSize: '13px', color: '#334155', marginTop: '8px', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
                        {n.description}
                      </div>

                      <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center', fontSize: '11.5px', color: '#64748b', marginTop: '10px' }}>
                        <span>Posted by <b>{n.author_name || 'System Admin'}</b></span>
                        {n.publish_date && <span>Published: {String(n.publish_date).slice(0, 10)}</span>}
                        {n.expiry_date && <span>Expires: {String(n.expiry_date).slice(0, 10)}</span>}
                        {n.has_attachment && (
                          <button
                            type="button"
                            onClick={() => downloadNoticeAttachment(n, toastRef)}
                            style={{ border: 'none', background: '#EFF6FF', color: '#1D4ED8', padding: '3px 9px', borderRadius: '6px', cursor: 'pointer', fontWeight: 700, fontSize: '11.5px' }}
                          >
                            <Download className="w-3.5 h-3.5 inline mr-1" /> {n.attachment_original_name || 'Attachment'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      {!n.is_read && (
                        <button type="button" className="btn-show" onClick={() => markNoticeRead(n.id)} style={{ minHeight: '28px', padding: '4px 10px', fontSize: '11.5px' }}>
                          Mark Read
                        </button>
                      )}
                      {canPost && (
                        <>
                          <button type="button" onClick={() => openEdit(n)} title="Edit notice" style={{ background: '#F1F5F9', border: 'none', borderRadius: '6px', padding: '6px 9px', color: '#061B35', cursor: 'pointer' }}>
                            <i className="fa-solid fa-pen-to-square"></i>
                          </button>
                          <button type="button" onClick={() => del(n.id)} title="Delete notice" style={{ background: '#FEF2F2', border: 'none', borderRadius: '6px', padding: '6px 9px', color: '#dc2626', cursor: 'pointer' }}>
                            <i className="fa-solid fa-trash"></i>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: NOTIFICATION HISTORY & AUTO-ALERTS */}
      {activeTab === 'notifications' && (
        <div className="table-card">
          {!notifData ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#061B35]" />
              <span>Syncing alerts &amp; notification history...</span>
            </div>
          ) : notifData.rows.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
              <Bell className="w-10 h-10 mx-auto mb-2 opacity-40" />
              <p style={{ fontWeight: 700, color: '#061B35' }}>No notifications in this filter</p>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {notifData.rows.map(item => (
                  <div
                    key={item.id}
                    style={{
                      padding: '12px 16px',
                      borderRadius: '10px',
                      border: item.is_read ? '1px solid #e2e8f0' : '1px solid rgba(232,181,45,0.65)',
                      background: item.is_read ? '#fff' : '#FFFBEB',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '10px',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: '240px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        {!item.is_read && <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#E8B52D', display: 'inline-block' }} />}
                        <span style={{ fontWeight: 700, color: '#061B35', fontSize: '14px' }}>{item.title}</span>
                        <span style={{ background: '#EEF2F6', color: '#061B35', padding: '2px 8px', borderRadius: '999px', fontSize: '10.5px', fontWeight: 700 }}>
                          {NOTIF_TYPE_LABELS[item.notification_type] || item.notification_type}
                        </span>
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '4px' }}>{item.message}</div>
                      <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px' }}>
                        {new Date(item.created_at).toLocaleString()} {item.is_read ? '• Read' : '• Unread'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button type="button" className="btn-show" onClick={() => markNotifRead(item)} style={{ minHeight: '30px', padding: '4px 12px', fontSize: '12px' }}>
                        {item.link_path && item.link_path !== '/app/notices' ? (
                          <><ExternalLink className="w-3.5 h-3.5 inline mr-1" /> Open</>
                        ) : (
                          item.is_read ? 'Viewed' : 'Mark Read'
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {notifData.pagination && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #e2e8f0', fontSize: '12.5px', color: '#475569' }}>
                  <div>Page <strong>{notifData.pagination.page}</strong> of <strong>{notifData.pagination.total_pages}</strong> ({notifData.pagination.total} total)</div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" className="btn-clear" disabled={notifPage <= 1} onClick={() => setNotifPage(p => Math.max(1, p - 1))}>Prev</button>
                    <button type="button" className="btn-clear" disabled={notifPage >= notifData.pagination.total_pages} onClick={() => setNotifPage(p => Math.min(notifData.pagination.total_pages, p + 1))}>Next</button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
