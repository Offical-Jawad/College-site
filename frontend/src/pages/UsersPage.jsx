import { useEffect, useState, useMemo } from 'react'
import api from '../lib/api'
import { useToast } from '../components/Toast'
import { Loader2, Users } from 'lucide-react'

export default function UsersPage() {
  const toast = useToast()
  const [rows, setRows] = useState(null)
  const [role, setRole] = useState('teacher')
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState(null)

  async function load() {
    try {
      const { data } = await api.get(`/users?role=${role}`)
      setRows(data)
    } catch {
      setRows([])
      toast.error('Failed to load user records')
    }
  }

  useEffect(() => {
    load()
  }, [role])

  const filteredRows = useMemo(() => {
    if (!rows) return []
    if (!search.trim()) return rows
    const q = search.toLowerCase()
    return rows.filter(r =>
      (r.full_name || '').toLowerCase().includes(q) ||
      (r.email || '').toLowerCase().includes(q) ||
      (r.phone || '').toLowerCase().includes(q)
    )
  }, [rows, search])

  async function save(form) {
    try {
      if (modal.id) {
        await api.put(`/users/${modal.id}`, form)
      } else {
        await api.post('/users', { ...form, role })
      }
      toast.success('User record saved successfully')
      setModal(null)
      load()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Save failed')
    }
  }

  async function del(id) {
    if (!confirm('Are you sure you want to delete this user?')) return
    try {
      await api.delete(`/users/${id}`)
      toast.success('User deleted')
      load()
    } catch (e) {
      toast.error(e.response?.data?.error || 'Delete failed')
    }
  }

  return (
    <div className="sale-invoices-page">
      {/* Breadcrumb */}
      <div className="breadcrumb">
        <span>Home</span>
        <span>/</span>
        <span>Administration</span>
        <span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>Faculty & Staff</span>
      </div>

      {/* Page Heading */}
      <div className="page-heading">
        <h4>Faculty & Staff Directory</h4>
        <div style={{ fontSize: '13px', color: '#666' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* Filter Card */}
      <div className="filter-card">
        <h5>Filter Faculty & Staff</h5>
        <div className="filter-grid">
          <div className="form-group">
            <label>Select Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              data-testid="user-role-select"
            >
              <option value="teacher">Teachers / Faculty</option>
              <option value="staff">Staff Members</option>
              <option value="admin">Administrators</option>
            </select>
          </div>

          <div className="form-group">
            <label>Search Name / Email</label>
            <input
              type="search"
              placeholder="Search by name, email, phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ gridColumn: 'span 2' }}>
            <div className="filter-actions">
              <button type="button" className="btn-show" onClick={load}>
                <i className="fa-solid fa-magnifying-glass mr-1"></i> Show
              </button>
              <button
                type="button"
                className="btn-create"
                onClick={() => setModal({})}
                data-testid="user-add"
              >
                <i className="fa-solid fa-plus mr-1"></i> Add {role}
              </button>
              <button
                type="button"
                className="btn-clear"
                onClick={() => setSearch('')}
              >
                Clear
              </button>
              <button
                type="button"
                className="btn-print"
                onClick={() => window.print()}
              >
                <i className="fa-solid fa-print mr-1"></i> Print
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Table Card */}
      <div className="table-card">
        {!rows ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#1685c5]" />
            <span>Loading {role} records...</span>
          </div>
        ) : filteredRows.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>
            <Users className="w-10 h-10 mx-auto mb-2 opacity-40 text-slate-400" />
            <p style={{ fontWeight: 600, color: '#333' }}>No {role}s found</p>
            <span style={{ fontSize: '12px' }}>Try selecting a different role or adjusting your search.</span>
          </div>
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <th>Full Name</th>
                  <th>College Email</th>
                  <th>Phone Number</th>
                  <th>Assigned Role</th>
                  <th>Account Status</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map(r => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600, color: '#202020' }}>{r.full_name}</td>
                    <td style={{ color: '#1685c5' }}>{r.email}</td>
                    <td style={{ fontFamily: 'monospace' }}>{r.phone || '—'}</td>
                    <td>
                      <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: '3px', background: '#eaf3f9', color: '#1685c5', fontSize: '11px', fontWeight: 600, textTransform: 'capitalize' }}>
                        {r.role || role}
                      </span>
                    </td>
                    <td>
                      <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: '3px', background: r.is_active ? '#eaf8ea' : '#f1f1f1', color: r.is_active ? '#319b08' : '#777', fontSize: '11px', fontWeight: 600 }}>
                        {r.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <div className="action-buttons" style={{ justifyContent: 'center' }}>
                        <button
                          type="button"
                          onClick={() => setModal(r)}
                          title="Edit user"
                          style={{ color: '#1685c5', cursor: 'pointer' }}
                        >
                          <i className="fa-solid fa-pen-to-square"></i>
                        </button>
                        <button
                          type="button"
                          onClick={() => del(r.id)}
                          title="Delete user"
                          style={{ color: '#dc2626', cursor: 'pointer' }}
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #e2e5e9', fontSize: '13px', color: '#666' }}>
              <div>Total <b>{filteredRows.length}</b> {role}(s) listed</div>
            </div>
          </>
        )}
      </div>

      {/* Modal Dialog */}
      {modal && (
        <UserModal
          role={role}
          initial={modal}
          onClose={() => setModal(null)}
          onSave={save}
        />
      )}
    </div>
  )
}

function UserModal({ role, initial, onClose, onSave }) {
  const isEdit = !!initial.id
  const [f, setF] = useState({
    email: initial.email || '',
    password: '',
    full_name: initial.full_name || '',
    phone: initial.phone || '',
    is_active: initial.is_active ?? true
  })

  const upd = (k) => (e) => setF({ ...f, [k]: k === 'is_active' ? e.target.checked : e.target.value })

  function submit(e) {
    e.preventDefault()
    const d = { ...f }
    if (isEdit) {
      delete d.email
      if (!d.password) delete d.password
    }
    onSave(d)
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-container" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h4>
            <i className="fa-solid fa-user-shield mr-2"></i>
            {isEdit ? 'Edit User Account' : `Add New ${role}`}
          </h4>
          <button
            type="button"
            onClick={onClose}
            title="Close"
            style={{ background: 'transparent', border: 'none', fontSize: '18px', color: '#888', cursor: 'pointer', padding: 0 }}
          >
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>

        <form onSubmit={submit}>
          <div className="modal-body">
            <div className="form-group">
              <label>Full Name *</label>
              <input
                required
                placeholder="e.g. Prof. Tariq Mahmood"
                value={f.full_name}
                onChange={upd('full_name')}
              />
            </div>

            <div className="form-group">
              <label>College Email *</label>
              <input
                type="email"
                required
                disabled={isEdit}
                placeholder="e.g. tariq@ggcck.edu.pk"
                value={f.email}
                onChange={upd('email')}
              />
            </div>

            <div className="form-group">
              <label>{isEdit ? 'New Password (leave blank to keep current)' : 'Login Password *'}</label>
              <input
                type="password"
                minLength={isEdit ? 0 : 6}
                required={!isEdit}
                placeholder="••••••••"
                value={f.password}
                onChange={upd('password')}
              />
            </div>

            <div className="form-group">
              <label>Mobile Phone</label>
              <input
                placeholder="e.g. 0300-1234567"
                value={f.phone}
                onChange={upd('phone')}
              />
            </div>

            {isEdit && (
              <div className="form-group full-width" style={{ flexDirection: 'row', alignItems: 'center', gap: '8px' }}>
                <input
                  type="checkbox"
                  id="user_active_check"
                  checked={f.is_active}
                  onChange={upd('is_active')}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
                <label htmlFor="user_active_check" style={{ cursor: 'pointer', marginBottom: 0 }}>
                  Active Account (can sign in to the portal)
                </label>
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn-clear" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-create">
              <i className="fa-solid fa-floppy-disk mr-1"></i> {isEdit ? 'Save Changes' : `Create ${role}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
