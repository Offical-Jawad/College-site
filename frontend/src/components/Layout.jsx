import { useState, useEffect, useRef, useCallback } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../lib/api'
import { LogOut } from 'lucide-react'
import { COLLEGE_LOGO_URL, PRINCIPAL_INFO } from './CollegeBrand'
import '../pages/Dashboard.css'
import '../pages/PageLayout.css'

const NAV_GROUPS = [
  {
    title: 'Main',
    items: [
      { to: '/app', label: 'Dashboard', icon: 'fa-gauge-high', tip: 'Dashboard', roles: ['admin', 'teacher', 'staff', 'student'] },
      { to: '/app/students', label: 'Students', icon: 'fa-user-graduate', tip: 'Students', roles: ['admin', 'teacher', 'staff'], permModule: 'students' },
      { to: '/app/admissions', label: 'Admissions', icon: 'fa-file-signature', tip: 'Admissions', roles: ['admin', 'staff'], permModule: 'admissions' },
      { to: '/app/users', label: 'Faculty & Staff', icon: 'fa-users', tip: 'Faculty & Staff', roles: ['admin', 'staff'], permModule: 'teachers' },
      { to: '/app/classes', label: 'Classes & Semesters', icon: 'fa-school', tip: 'Classes & Semesters', roles: ['admin', 'teacher', 'staff'], permModule: 'classes' },
    ]
  },
  {
    title: 'Attendance',
    items: [
      { to: '/app/attendance', label: 'Mark Attendance', icon: 'fa-clipboard-check', tip: 'Mark Attendance', roles: ['admin', 'teacher', 'staff', 'student'], permModule: 'attendance' },
      { to: '/app/attendance-records', label: 'Attendance Records', icon: 'fa-calendar-check', tip: 'Attendance Records', roles: ['admin', 'teacher', 'staff', 'student'], permModule: 'attendance' },
    ]
  },
  {
    title: 'College',
    items: [
      { to: '/app/timetable', label: 'Timetable', icon: 'fa-calendar-days', tip: 'Timetable', roles: ['admin', 'teacher', 'staff', 'student'], permModule: 'timetable' },
      { to: '/app/exams', label: 'Examinations', icon: 'fa-file-pen', tip: 'Examinations', roles: ['admin', 'teacher', 'staff', 'student'], permModule: 'exams' },
      { to: '/app/results', label: 'Results & Marks', icon: 'fa-award', tip: 'Results & Marks', roles: ['admin', 'teacher', 'staff', 'student'], permModule: 'results' },
      { to: '/app/assignments', label: 'Assignments', icon: 'fa-book-open-reader', tip: 'Assignments', roles: ['admin', 'teacher', 'staff', 'student'], permModule: 'assignments' },
      { to: '/app/fees', label: 'Fee Management', icon: 'fa-sack-dollar', tip: 'Fee Management', roles: ['admin', 'staff', 'student'], permModule: 'fees' },
      { to: '/app/reports', label: 'Reports & PDF', icon: 'fa-file-pdf', tip: 'Reports & PDF', roles: ['admin', 'teacher', 'staff'], permModule: 'reports' },
      { to: '/app/notices', label: 'Notices', icon: 'fa-bullhorn', tip: 'Notices', badgeKey: 'notices', roles: ['admin', 'teacher', 'staff', 'student'], permModule: 'notices' },
      { to: '/app/roles', label: 'Roles & Permissions', icon: 'fa-user-shield', tip: 'Roles & Permissions', roles: ['admin'], permModule: 'users_roles' },
      { to: '/app/security', label: 'Security & Audit', icon: 'fa-shield-halved', tip: 'Security & Audit', roles: ['admin'], permModule: 'users_roles' },
      { to: '/app/settings', label: 'System Settings', icon: 'fa-sliders', tip: 'System Settings', roles: ['admin', 'teacher', 'staff', 'student'] },
      { to: '/app/profile', label: 'Profile', icon: 'fa-id-card', tip: 'Profile', roles: ['admin', 'teacher', 'staff', 'student'] },
    ]
  }
]

const ACCENT_COLORS = [
  { key: 'navy', hex: '#061B35', title: 'Stitch Navy & Gold' },
  { key: 'emerald', hex: '#059669', title: 'Emerald' },
  { key: 'blue', hex: '#2563eb', title: 'Blue' },
  { key: 'violet', hex: '#7c3aed', title: 'Violet' },
  { key: 'rose', hex: '#e11d48', title: 'Rose' },
  { key: 'amber', hex: '#d97706', title: 'Amber' },
]

const DEFAULTS = {
  theme: 'light',
  accent: 'navy',
  sidebar: 'expanded',
  density: 'comfortable'
}

export default function Layout() {
  const { user, logout, can } = useAuth()
  const nav = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [recentNotifs, setRecentNotifs] = useState([])
  const popoverRef = useRef(null)
  const paletteBtnRef = useRef(null)
  const notifRef = useRef(null)
  const notifBtnRef = useRef(null)

  const loadNotifications = useCallback(async () => {
    if (!user) return
    try {
      const { data } = await api.get('/notices/unread-count')
      setUnreadCount(Number(data?.unread_count) || 0)
      setRecentNotifs(Array.isArray(data?.recent) ? data.recent : [])
    } catch {
      // keep silent on network hiccup
    }
  }, [user])

  useEffect(() => {
    loadNotifications()
  }, [loadNotifications])

  const markNoticeRead = async (id) => {
    try {
      await api.post(`/notices/notifications/${id}/read`)
      await loadNotifications()
    } catch {
      // ignore
    }
  }

  const markAllNoticesRead = async () => {
    try {
      await api.post('/notices/notifications/read-all')
      await loadNotifications()
    } catch {
      // ignore
    }
  }

  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('ggcc-prefs') || '{}')
      if (!saved.accent || saved.accent === 'emerald') saved.accent = 'navy'
      return { ...DEFAULTS, ...saved }
    } catch {
      return DEFAULTS
    }
  })

  // Apply preferences to documentElement
  const applyPreferences = (newPrefs, animate = false) => {
    const root = document.documentElement
    if (animate) {
      root.classList.add('theming')
      setTimeout(() => root.classList.remove('theming'), 450)
    }

    if (newPrefs.theme === 'auto') {
      root.removeAttribute('data-theme')
    } else {
      root.dataset.theme = newPrefs.theme
    }

    root.dataset.accent = newPrefs.accent
    root.dataset.sidebar = newPrefs.sidebar
    root.dataset.density = newPrefs.density

    try {
      localStorage.setItem('ggcc-prefs', JSON.stringify(newPrefs))
    } catch {
      // ignore
    }
  }

  const initPrefsRef = useRef(prefs)
  useEffect(() => {
    applyPreferences(initPrefsRef.current, false)
  }, [])

  const updatePref = (key, val) => {
    const updated = { ...prefs, [key]: val }
    setPrefs(updated)
    applyPreferences(updated, true)
  }

  const resetPrefs = () => {
    setPrefs(DEFAULTS)
    applyPreferences(DEFAULTS, true)
  }

  const toggleSidebarCollapse = () => {
    const nextSidebar = prefs.sidebar === 'collapsed' ? 'expanded' : 'collapsed'
    updatePref('sidebar', nextSidebar)
  }

  // Close popovers when clicking outside or pressing Escape
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        popoverOpen &&
        popoverRef.current &&
        !popoverRef.current.contains(e.target) &&
        paletteBtnRef.current &&
        !paletteBtnRef.current.contains(e.target)
      ) {
        setPopoverOpen(false)
      }
      if (
        notifOpen &&
        notifRef.current &&
        !notifRef.current.contains(e.target) &&
        notifBtnRef.current &&
        !notifBtnRef.current.contains(e.target)
      ) {
        setNotifOpen(false)
      }
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setPopoverOpen(false)
        setNotifOpen(false)
      }
    }

    document.addEventListener('click', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('click', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [popoverOpen, notifOpen])

  if (!user) {
    nav('/login')
    return null
  }

  const todayFormatted = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  }).format(new Date())

  const isCollapsed = prefs.sidebar === 'collapsed'

  return (
    <div className="min-h-screen flex bg-[#F5F5F5] text-[#1B1B1E] transition-colors duration-300">
      {/* Sidebar — Stitch Navy & Gold */}
      <aside
        id="sidebar"
        className={`sidebar fixed lg:sticky top-0 inset-y-0 left-0 z-40 h-screen bg-[#061B35] text-white border-r border-[#E8B52D]/25 transition-all duration-300 ${
          mobileOpen ? 'open translate-x-0' : '-translate-x-full'
        } lg:translate-x-0 flex flex-col shadow-xl ${
          isCollapsed ? 'lg:w-[4.9rem]' : 'lg:w-[16.5rem] w-[16.5rem]'
        }`}
      >
        {/* Brand */}
        <div className={`brand h-[4.25rem] px-4 flex items-center border-b border-white/15 shrink-0 gap-3 ${
          isCollapsed ? 'lg:justify-center lg:px-0' : ''
        }`}>
          <div className="logo shrink-0 bg-white overflow-hidden p-0.5 rounded-lg border border-[#E8B52D]/60 stitch-gold-pulse">
            <img
              src={COLLEGE_LOGO_URL}
              alt="GGCC Kamoke Logo"
              className="w-full h-full object-contain rounded-[0.35rem]"
            />
          </div>
          {!isCollapsed && (
            <div className="min-w-0">
              <b className="font-bold text-white text-sm leading-tight truncate font-headline">GGCC Kamoke</b>
              <small className="text-[10px] text-[#E8B52D] font-medium truncate block">Govt. Graduate College</small>
            </div>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="nav flex-1 overflow-y-auto overflow-x-hidden p-3 space-y-3">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter(
              (it) => it.roles.includes(user.role) && (!it.permModule || can(it.permModule, 'view'))
            )
            if (visibleItems.length === 0) return null

            return (
              <div key={group.title} className="space-y-1">
                {!isCollapsed && (
                  <div className="nav-label px-2 text-[10px] font-bold uppercase tracking-wider text-[#E8B52D]/85">
                    {group.title}
                  </div>
                )}
                {visibleItems.map((it) => (
                  <NavLink
                    key={it.to}
                    to={it.to}
                    end={it.to === '/app'}
                    data-tip={it.tip}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-200 ${
                        isCollapsed ? 'lg:justify-center lg:px-0' : ''
                      } ${
                        isActive
                          ? 'bg-[#1E314C] text-white font-semibold border-l-4 border-[#E8B52D] shadow-sm'
                          : 'text-white/80 hover:bg-[#1E314C]/65 hover:text-white'
                      }`
                    }
                  >
                    <i className={`fa-solid ${it.icon} w-4 text-center text-[#E8B52D]`}></i>
                    {!isCollapsed && <span className="txt truncate flex-1">{it.label}</span>}
                    {it.badgeKey === 'notices' && unreadCount > 0 && (
                      <span className="count bg-[#E8B52D] text-[#061B35] text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-auto">
                        {unreadCount}
                      </span>
                    )}
                  </NavLink>
                ))}
              </div>
            )
          })}

          <div className="pt-2 border-t border-white/10">
            <NavLink
              to="/"
              data-tip="College Home"
              onClick={() => setMobileOpen(false)}
              className={`relative flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-white/75 hover:bg-[#1E314C]/65 hover:text-[#E8B52D] transition-all duration-200 ${
                isCollapsed ? 'lg:justify-center lg:px-0' : ''
              }`}
            >
              <i className="fa-solid fa-house w-4 text-center text-[#E8B52D]"></i>
              {!isCollapsed && <span className="txt truncate flex-1">College Home Page</span>}
            </NavLink>
          </div>
        </nav>

        {/* User Card */}
        <div className={`user p-3 border-t border-white/15 shrink-0 bg-[#041326]/70 flex items-center gap-3 ${
          isCollapsed ? 'lg:flex-col lg:px-0' : ''
        }`}>
          <div className="avatar shrink-0 overflow-hidden border-2 border-[#E8B52D]">
            {user.role === 'admin' ? (
              <img
                src={PRINCIPAL_INFO.photoUrl}
                alt={PRINCIPAL_INFO.name}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              user.name?.charAt(0).toUpperCase() || 'U'
            )}
          </div>
          {!isCollapsed && (
            <div className="who min-w-0 flex-1">
              <b className="text-sm font-semibold text-white truncate block">
                {user.name}
              </b>
              <small className="text-[11px] text-[#E8B52D] capitalize block font-medium">
                {user.role}
              </small>
            </div>
          )}
          <button
            onClick={() => { logout(); nav('/login') }}
            className="icon-btn danger shrink-0 text-white/80 hover:text-[#E8B52D]"
            title="Logout"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Scrim */}
      <div
        className={`scrim ${mobileOpen ? 'show' : ''}`}
        onClick={() => setMobileOpen(false)}
      />

      {/* Main Column */}
      <div className="main-col flex-1 flex flex-col min-w-0">
        {/* Topbar — Stitch Navy & Gold */}
        <header className="topbar sticky top-0 z-30 h-[4.25rem] bg-[#061B35] text-white border-b-2 border-[#E8B52D]/60 flex items-center px-4 lg:px-8 gap-3 shadow-md">
          <button
            onClick={() => setMobileOpen(true)}
            className="icon-btn only-mobile text-white hover:text-[#E8B52D] border border-white/20"
            aria-label="Open navigation menu"
          >
            <i className="fa-solid fa-bars"></i>
          </button>

          <button
            onClick={toggleSidebarCollapse}
            className="icon-btn only-desktop text-white/85 hover:text-[#E8B52D] border border-white/15"
            id="collapseBtn"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label="Collapse sidebar"
          >
            <i className={`fa-solid ${isCollapsed ? 'fa-angles-right' : 'fa-angles-left'}`}></i>
          </button>

          <div className="title min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-white leading-tight truncate font-headline">
              Govt. Graduate College of Commerce, Kamoke
            </h1>
            <p className="text-xs text-[#E8B52D] hidden sm:block truncate font-medium">
              Welcome, {user.name} ({user.role})
            </p>
          </div>

          <div className="date ml-auto flex items-center gap-2 text-xs text-white/80 hidden md:flex">
            <i className="fa-regular fa-calendar text-[#E8B52D]"></i>
            <span>{todayFormatted}</span>
          </div>

          {/* Action buttons */}
          <div className="actions relative flex items-center gap-1.5 ml-auto md:ml-0">
            <NavLink
              to="/"
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded border border-white/25 text-white hover:border-[#E8B52D] hover:text-[#E8B52D] transition"
            >
              <i className="fa-solid fa-house text-[#E8B52D]"></i>
              <span>Home</span>
            </NavLink>

            {/* Palette Button */}
            <button
              ref={paletteBtnRef}
              id="paletteBtn"
              onClick={() => { setPopoverOpen(!popoverOpen); setNotifOpen(false) }}
              aria-expanded={popoverOpen}
              className={`icon-btn text-white/85 hover:text-[#E8B52D] ${popoverOpen ? 'bg-[#1E314C] text-[#E8B52D]' : ''}`}
              title="Appearance"
            >
              <i className="fa-solid fa-palette"></i>
            </button>

            {/* Notification button */}
            <button
              ref={notifBtnRef}
              onClick={() => {
                const next = !notifOpen
                setNotifOpen(next)
                setPopoverOpen(false)
                if (next) loadNotifications()
              }}
              aria-expanded={notifOpen}
              className={`icon-btn text-white/85 hover:text-[#E8B52D] stitch-swing-hover ${notifOpen ? 'bg-[#1E314C] text-[#E8B52D]' : ''}`}
              title="Notices & Notifications"
            >
              <i className="fa-solid fa-bell"></i>
              {unreadCount > 0 && <span className="dot"></span>}
            </button>

            {/* Notification Center Popover */}
            <div
              ref={notifRef}
              className={`popover notif-popover ${notifOpen ? 'open' : ''}`}
              role="dialog"
              aria-label="Notification center"
            >
              <div className="pop-head">
                <b>
                  <i className="fa-solid fa-bell"></i>Notifications
                  {unreadCount > 0 && (
                    <span className="ml-2 px-1.5 py-0.5 text-[10px] rounded-full bg-[#E8B52D] text-[#061B35] font-bold">
                      {unreadCount} new
                    </span>
                  )}
                </b>
                <div className="flex items-center gap-1">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllNoticesRead}
                      className="text-[11px] font-semibold text-[#061B35] hover:underline px-2 py-1"
                    >
                      Mark all read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="icon-btn"
                    aria-label="Close notifications"
                  >
                    <i className="fa-solid fa-xmark"></i>
                  </button>
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto space-y-2 pr-0.5">
                {recentNotifs.length === 0 ? (
                  <div className="text-center py-6 text-xs text-slate-500">
                    <i className="fa-regular fa-bell-slash text-xl text-[#E8B52D] mb-1.5 block"></i>
                    No campus notifications yet.
                  </div>
                ) : (
                  recentNotifs.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => {
                        if (!n.is_read) markNoticeRead(n.id)
                        setNotifOpen(false)
                        nav(n.link_path || '/app/notices')
                      }}
                      style={{
                        background: n.is_read ? 'var(--surface-2)' : 'color-mix(in srgb, #E8B52D 12%, var(--surface))',
                        borderColor: n.is_read ? 'var(--border)' : 'rgba(232, 181, 45, 0.55)',
                      }}
                      className="p-2.5 rounded-lg border cursor-pointer transition text-left"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-bold leading-snug line-clamp-1" style={{ color: 'var(--text)' }}>
                          {!n.is_read && (
                            <span className="inline-block w-2 h-2 rounded-full bg-[#E8B52D] mr-1.5 align-middle" />
                          )}
                          {n.title}
                        </div>
                        <span className="badge shrink-0" data-s={n.priority || 'normal'}>
                          {n.priority || 'normal'}
                        </span>
                      </div>
                      {n.description && (
                        <p className="text-[11px] mt-1 line-clamp-2" style={{ color: 'var(--muted)' }}>{n.description}</p>
                      )}
                      <div className="text-[10px] mt-1 flex items-center justify-between" style={{ color: 'var(--muted)' }}>
                        <span>{new Date(n.created_at).toLocaleDateString()}</span>
                        <span className="capitalize">{n.notification_type || 'notice'}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-2.5 mt-2.5 border-t border-slate-200 flex justify-between items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setNotifOpen(false); nav('/app/notices') }}
                  className="btn btn-primary btn-sm flex-1"
                >
                  <i className="fa-solid fa-bullhorn"></i> Notices &amp; Alerts
                </button>
              </div>
            </div>

            {/* Appearance Popover */}
            <div
              ref={popoverRef}
              className={`popover ${popoverOpen ? 'open' : ''}`}
              role="dialog"
              aria-label="Appearance settings"
            >
              <div className="pop-head">
                <b><i className="fa-solid fa-palette"></i>Appearance</b>
                <button
                  type="button"
                  onClick={() => setPopoverOpen(false)}
                  className="icon-btn"
                  aria-label="Close"
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              {/* Theme */}
              <div className="pop-group">
                <label>Theme</label>
                <div className="seg">
                  <button
                    type="button"
                    aria-pressed={prefs.theme === 'light'}
                    onClick={() => updatePref('theme', 'light')}
                  >
                    <i className="fa-solid fa-sun"></i>Light
                  </button>
                  <button
                    type="button"
                    aria-pressed={prefs.theme === 'dark'}
                    onClick={() => updatePref('theme', 'dark')}
                  >
                    <i className="fa-solid fa-moon"></i>Dark
                  </button>
                  <button
                    type="button"
                    aria-pressed={prefs.theme === 'auto'}
                    onClick={() => updatePref('theme', 'auto')}
                  >
                    <i className="fa-solid fa-circle-half-stroke"></i>Auto
                  </button>
                </div>
              </div>

              {/* Accent Color */}
              <div className="pop-group">
                <label>Accent color</label>
                <div className="swatches">
                  {ACCENT_COLORS.map(c => (
                    <button
                      key={c.key}
                      type="button"
                      className="swatch"
                      style={{ '--sw': c.hex }}
                      title={c.title}
                      aria-pressed={prefs.accent === c.key}
                      onClick={() => updatePref('accent', c.key)}
                    />
                  ))}
                </div>
              </div>

              {/* Sidebar Mode */}
              <div className="pop-group">
                <label>Sidebar</label>
                <div className="seg">
                  <button
                    type="button"
                    aria-pressed={prefs.sidebar === 'expanded'}
                    onClick={() => updatePref('sidebar', 'expanded')}
                  >
                    <i className="fa-solid fa-table-columns"></i>Expanded
                  </button>
                  <button
                    type="button"
                    aria-pressed={prefs.sidebar === 'collapsed'}
                    onClick={() => updatePref('sidebar', 'collapsed')}
                  >
                    <i className="fa-solid fa-grip-lines-vertical"></i>Collapsed
                  </button>
                </div>
              </div>

              {/* Layout Density */}
              <div className="pop-group">
                <label>Layout density</label>
                <div className="seg">
                  <button
                    type="button"
                    aria-pressed={prefs.density === 'comfortable'}
                    onClick={() => updatePref('density', 'comfortable')}
                  >
                    <i className="fa-solid fa-expand"></i>Comfortable
                  </button>
                  <button
                    type="button"
                    aria-pressed={prefs.density === 'compact'}
                    onClick={() => updatePref('density', 'compact')}
                  >
                    <i className="fa-solid fa-compress"></i>Compact
                  </button>
                </div>
              </div>

              {/* Reset to Default */}
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={resetPrefs}
                style={{ inlineSize: '100%' }}
              >
                <i className="fa-solid fa-rotate-left"></i>Reset to default
              </button>
            </div>
          </div>
        </header>

        {/* Content Area */}
        <main className="content flex-1 p-4 lg:p-8 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
