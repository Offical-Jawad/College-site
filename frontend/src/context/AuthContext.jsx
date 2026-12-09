import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import api from '../lib/api'

const AuthCtx = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('hm_user') || 'null') } catch { return null }
  })
  const [permissions, setPermissions] = useState(() => {
    try {
      const u = JSON.parse(localStorage.getItem('hm_user') || 'null')
      return u?.permissions || null
    } catch {
      return null
    }
  })
  const [teacherScope, setTeacherScope] = useState(null)

  const refreshPermissions = useCallback(async () => {
    const token = localStorage.getItem('hm_token')
    if (!token) {
      setPermissions(null)
      setTeacherScope(null)
      return null
    }
    try {
      const { data } = await api.get('/roles/my-permissions')
      const resolvedPerms = data.modules || data.permissions || null
      setPermissions(resolvedPerms)
      setTeacherScope(data.teacher_scope || null)
      setUser((prev) => {
        if (!prev) return prev
        const next = { ...prev, role: data.role || prev.role, permissions: resolvedPerms || prev.permissions }
        localStorage.setItem('hm_user', JSON.stringify(next))
        return next
      })
      return data
    } catch {
      return null
    }
  }, [])

  useEffect(() => {
    if (user?.id && localStorage.getItem('hm_token')) {
      refreshPermissions()
    }
  }, [user?.id, refreshPermissions])

  async function login(email, password) {
    const { data } = await api.post('/auth/login', { email, password })
    localStorage.setItem('hm_token', data.token)
    localStorage.setItem('hm_user', JSON.stringify(data.user))
    setUser(data.user)
    setPermissions(data.user?.permissions || null)
    return data.user
  }

  async function register(payload) {
    const { data } = await api.post('/auth/register', payload)
    localStorage.setItem('hm_token', data.token)
    localStorage.setItem('hm_user', JSON.stringify(data.user))
    setUser(data.user)
    setPermissions(data.user?.permissions || null)
    return data.user
  }

  function logout() {
    localStorage.removeItem('hm_token')
    localStorage.removeItem('hm_user')
    setUser(null)
    setPermissions(null)
    setTeacherScope(null)
  }

  const can = useCallback((moduleKey, action = 'view') => {
    if (!user) return false
    if (user.role === 'admin') return true
    if (!moduleKey) return true
    const src = permissions || user.permissions
    if (!src || !src[moduleKey]) return true
    return Boolean(src[moduleKey][action])
  }, [user, permissions])

  return (
    <AuthCtx.Provider value={{ user, permissions, teacherScope, can, refreshPermissions, login, register, logout }}>
      {children}
    </AuthCtx.Provider>
  )
}

export const useAuth = () => useContext(AuthCtx)
