import { useEffect, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { Loader2 } from 'lucide-react'
import { CollegeLogo, PrincipalPhoto, PRINCIPAL_INFO } from '../components/CollegeBrand'

export default function Profile() {
  const { user } = useAuth()
  const toast = useToast()
  const [me, setMe] = useState(null)
  const [form, setForm] = useState({ full_name: '', phone: '' })
  const [pw, setPw] = useState({ current_password: '', new_password: '' })

  useEffect(() => {
    api.get('/auth/me').then(r => {
      setMe(r.data)
      setForm({ full_name: r.data.user.full_name, phone: r.data.user.phone || '' })
    }).catch(() => {})
  }, [])

  async function save(e) {
    e.preventDefault()
    try {
      await api.put('/auth/me', form)
      toast.success('Profile details updated successfully')
    } catch {
      toast.error('Failed to update profile')
    }
  }

  async function changePw(e) {
    e.preventDefault()
    try {
      const { data } = await api.post('/auth/change-password', pw)
      if (data?.token) localStorage.setItem('hm_token', data.token)
      toast.success('Password updated successfully')
      setPw({ current_password: '', new_password: '' })
    } catch (e) {
      toast.error(e.response?.data?.error || 'Failed to change password')
    }
  }

  if (!me) {
    return (
      <div className="sale-invoices-page" style={{ display: 'grid', placeItems: 'center', minHeight: '60vh' }}>
        <Loader2 className="w-6 h-6 animate-spin text-[#061B35]" />
      </div>
    )
  }

  return (
    <div className="sale-invoices-page">
      {/* Breadcrumb */}
      <div className="breadcrumb">
        <span>Home</span>
        <span>/</span>
        <span>Account</span>
        <span>/</span>
        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>My Profile</span>
      </div>

      {/* Page Heading */}
      <div className="page-heading">
        <h4>User Profile & Account Settings</h4>
        <div style={{ fontSize: '13px', color: '#666' }}>
          Govt. Graduate College of Commerce, Kamoke
        </div>
      </div>

      {/* Account Info Card */}
      <div className="filter-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px', flexWrap: 'wrap' }}>
          {user.role === 'admin' ? (
            <div style={{
              width: '72px',
              height: '72px',
              borderRadius: '10px',
              overflow: 'hidden',
              border: '2px solid #E8B52D'
            }}>
              <PrincipalPhoto className="w-full h-full" />
            </div>
          ) : (
            <div style={{
              width: '60px',
              height: '60px',
              borderRadius: '10px',
              background: '#061B35',
              color: '#E8B52D',
              border: '2px solid #E8B52D',
              display: 'grid',
              placeItems: 'center',
              fontSize: '22px',
              fontWeight: 700
            }}>
              {user.name?.charAt(0).toUpperCase()}
            </div>
          )}
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '18px', fontWeight: 700, color: '#061B35' }}>
              {me.user.full_name}
            </div>
            <div style={{ fontSize: '13px', color: '#44474D' }}>
              {me.user.email}
            </div>
            <div style={{ fontSize: '11px', color: '#061B35', fontWeight: 700, textTransform: 'uppercase', marginTop: '2px' }}>
              Role: {me.user.role} {user.role === 'admin' ? `• ${PRINCIPAL_INFO.designation}` : ''}
            </div>
          </div>
          <CollegeLogo className="w-14 h-14 rounded-xl border border-slate-200 shadow-sm" />
        </div>

        <h5>Edit Personal Details</h5>
        <form onSubmit={save}>
          <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <div className="form-group">
              <label>Full Name *</label>
              <input
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label>Phone Number</label>
              <input
                placeholder="0300-1234567"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>

            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="submit" className="btn-create">
                  <i className="fa-solid fa-floppy-disk mr-1"></i> Save Profile
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>

      {/* Student Details Card if user is a student */}
      {me.student && (
        <div className="filter-card">
          <h5>Enrolled Student Information</h5>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', fontSize: '13px', color: '#444' }}>
            <div>
              <span style={{ color: '#888', display: 'block', fontSize: '11px', textTransform: 'uppercase' }}>Roll Number</span>
              <b style={{ color: '#061B35' }}>{me.student.roll_number}</b>
            </div>
            <div>
              <span style={{ color: '#888', display: 'block', fontSize: '11px', textTransform: 'uppercase' }}>Program & Section</span>
              <b>{me.student.class_name || '—'} ({me.student.section_name || '—'})</b>
            </div>
            <div>
              <span style={{ color: '#888', display: 'block', fontSize: '11px', textTransform: 'uppercase' }}>Date of Birth</span>
              <b>{me.student.dob ? new Date(me.student.dob).toLocaleDateString() : '—'}</b>
            </div>
            <div>
              <span style={{ color: '#888', display: 'block', fontSize: '11px', textTransform: 'uppercase' }}>Gender</span>
              <b style={{ textTransform: 'capitalize' }}>{me.student.gender || '—'}</b>
            </div>
            <div>
              <span style={{ color: '#888', display: 'block', fontSize: '11px', textTransform: 'uppercase' }}>Guardian Name</span>
              <b>{me.student.guardian_name || '—'}</b>
            </div>
            <div>
              <span style={{ color: '#888', display: 'block', fontSize: '11px', textTransform: 'uppercase' }}>Guardian Phone</span>
              <b>{me.student.guardian_phone || '—'}</b>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <span style={{ color: '#888', display: 'block', fontSize: '11px', textTransform: 'uppercase' }}>Residential Address</span>
              <b>{me.student.address || '—'}</b>
            </div>
          </div>
        </div>
      )}

      {/* Change Password Card */}
      <div className="filter-card">
        <h5>Security & Password</h5>
        <form onSubmit={changePw}>
          <div className="filter-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <div className="form-group">
              <label>Current Password *</label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={pw.current_password}
                onChange={(e) => setPw({ ...pw, current_password: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label>New Password (min 6 characters) *</label>
              <input
                type="password"
                required
                minLength={6}
                placeholder="••••••••"
                value={pw.new_password}
                onChange={(e) => setPw({ ...pw, new_password: e.target.value })}
              />
            </div>

            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <div className="filter-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="submit" className="btn-show">
                  <i className="fa-solid fa-key mr-1"></i> Update Password
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
