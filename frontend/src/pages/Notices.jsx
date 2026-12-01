import { useEffect, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Loader2, Megaphone } from 'lucide-react'

export default function Notices() {
  const { user } = useAuth()
  const toast = useToast()
  const canPost = ['admin', 'teacher', 'staff'].includes(user.role)
  const [rows, setRows] = useState(null)
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ title: '', description: '', priority: 'normal', target_role: 'all' })

  async function load() {
    try {
      const { data } = await api.get('/notices')
      setRows(data)
    } catch {
      setRows([])
      toast.error('Failed to load notices')
    }
  }

  useEffect(() => { load() }, [])

  async function add(e) {
    e.preventDefault()
    try {
      await api.post('/notices', form)
      toast.success('Notice posted successfully')
      setAdding(false)
      setForm({ title: '', description: '', priority: 'normal', target_role: 'all' })
      load()
    } catch {
      toast.error('Failed to post notice')
    }
  }

  async function del(id) {
    if (!confirm('Are you sure you want to delete this notice?')) return
    try {
      await api.delete(`/notices/${id}`)
      toast.success('Notice deleted')
      load()
    } catch {
      toast.error('Failed to delete notice')
    }
  }

  return (
    <div className="sale-invoices-page">
      {/* Breadcrumb */}
      <div className="breadcrumb">
        <span>Home</span>
        <span>/</span>
        <span>Campus</span>
        <span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Notices</span>
      </div>

      {/* Page Heading */}
      <div className="page-heading">
        <h4>Campus Notices & Circulars</h4>
        <div style={{ fontSize: '13px', color: '#666' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* Filter / Quick Action Card */}
      <div className="filter-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: adding ? '18px' : 0 }}>
          <h5>{adding ? 'Create New Notice' : 'Notice Board Overview'}</h5>
          {canPost && (
            <button
              type="button"
              className={adding ? 'btn-clear' : 'btn-create'}
              onClick={() => setAdding(!adding)}
              style={{ minHeight: '38px', padding: '6px 18px' }}
            >
              <i className={`fa-solid ${adding ? 'fa-xmark' : 'fa-plus'} mr-1`}></i>
              {adding ? 'Cancel' : 'Post New Notice'}
            </button>
          )}
        </div>

        {adding && (
          <form onSubmit={add}>
            <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
              <div className="form-group" style={{ gridColumn: 'span 2' }}>
                <label>Notice Title *</label>
                <input
                  required
                  placeholder="e.g. Schedule for Mid-Term Examinations 2026"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label>Priority Level</label>
                <select
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                >
                  <option value="normal">Normal Priority</option>
                  <option value="high">High Priority</option>
                  <option value="urgent">Urgent Notice</option>
                </select>
              </div>

              <div className="form-group">
                <label>Target Audience</label>
                <select
                  value={form.target_role}
                  onChange={(e) => setForm({ ...form, target_role: e.target.value })}
                >
                  <option value="all">Everyone (All Campus)</option>
                  <option value="student">Students Only</option>
                  <option value="teacher">Teachers Only</option>
                  <option value="staff">Staff Members Only</option>
                </select>
              </div>

              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>Notice Description / Details *</label>
                <textarea
                  required
                  rows={4}
                  placeholder="Enter the full text of the notice or announcement..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>

              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="btn-clear" onClick={() => setAdding(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn-create">
                    <i className="fa-solid fa-bullhorn mr-1"></i> Publish Notice
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Notices List */}
      <div className="table-card">
        {!rows ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#1685c5]" />
            <span>Loading campus notices...</span>
          </div>
        ) : rows.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <Megaphone className="w-10 h-10 mx-auto mb-2 opacity-40 text-slate-400" />
            <p style={{ fontWeight: 600, color: '#333' }}>No notices published yet</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {rows.map(n => (
              <div
                key={n.id}
                style={{
                  padding: '16px 20px',
                  borderRadius: '3px',
                  border: '1px solid #e2e5e9',
                  background: '#fff',
                  borderLeft: `4px solid ${
                    n.priority === 'urgent' ? '#dc2626' : n.priority === 'high' ? '#d97706' : '#1685c5'
                  }`
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '15px', fontWeight: 700, color: '#202020' }}>
                        {n.title}
                      </span>
                      <span style={{
                        padding: '2px 8px',
                        borderRadius: '3px',
                        fontSize: '11px',
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        background: n.priority === 'urgent' ? '#fde8e8' : n.priority === 'high' ? '#fef3c7' : '#eaf3f9',
                        color: n.priority === 'urgent' ? '#dc2626' : n.priority === 'high' ? '#d97706' : '#1685c5'
                      }}>
                        {n.priority}
                      </span>
                      <span style={{
                        padding: '2px 8px',
                        borderRadius: '3px',
                        fontSize: '11px',
                        fontWeight: 500,
                        background: '#f1f4f6',
                        color: '#4b5563'
                      }}>
                        For: {n.target_role}
                      </span>
                    </div>
                    <div style={{ fontSize: '13px', color: '#555', marginTop: '8px', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                      {n.description}
                    </div>
                    <div style={{ fontSize: '11px', color: '#999', marginTop: '10px' }}>
                      Posted by <b>{n.author_name || 'System Admin'}</b> • {new Date(n.created_at).toLocaleString()}
                    </div>
                  </div>

                  {canPost && (
                    <button
                      type="button"
                      onClick={() => del(n.id)}
                      title="Delete notice"
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#dc2626',
                        cursor: 'pointer',
                        padding: '4px',
                        fontSize: '14px'
                      }}
                    >
                      <i className="fa-solid fa-trash"></i>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
