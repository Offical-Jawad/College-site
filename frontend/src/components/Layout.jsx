import { useState, useEffect, useRef } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { LogOut } from 'lucide-react'
import { COLLEGE_LOGO_URL, PRINCIPAL_INFO } from './CollegeBrand'
import '../pages/Dashboard.css'
import '../pages/PageLayout.css'

const NAV_GROUPS = [
  {
    title: 'Main',
    items: [
      { to: '/app', label: 'Dashboard', icon: 'fa-gauge-high', tip: 'Dashboard', roles: ['admin', 'teacher', 'staff', 'student'] },
      { to: '/app/students', label: 'Students', icon: 'fa-user-graduate', tip: 'Students', roles: ['admin', 'teacher', 'staff'] },
      { to: '/app/users', label: 'Faculty & Staff', icon: 'fa-users', tip: 'Faculty & Staff', roles: ['admin'] },
      { to: '/app/classes', label: 'Classes & Semesters', icon: 'fa-school', tip: 'Classes & Semesters', roles: ['admin', 'teacher', 'staff'] },
    ]
  },
  {
    title: 'Attendance',
    items: [
      { to: '/app/attendance', label: 'Mark Attendance', icon: 'fa-clipboard-check', tip: 'Mark Attendance', roles: ['admin', 'teacher', 'staff', 'student'] },
      { to: '/app/attendance-records', label: 'Attendance Records', icon: 'fa-calendar-check', tip: 'Attendance Records', roles: ['admin', 'teacher', 'staff', 'student'] },
    ]
  },
  {
    title: 'College',
    items: [
      { to: '/app/timetable', label: 'Timetable', icon: 'fa-calendar-days', tip: 'Timetable', roles: ['admin', 'teacher', 'student'] },
      { to: '/app/notices', label: 'Notices', icon: 'fa-bullhorn', tip: 'Notices', count: 3, roles: ['admin', 'teacher', 'staff', 'student'] },
      { to: '/app/profile', label: 'Profile', icon: 'fa-id-card', tip: 'Profile', roles: ['admin', 'teacher', 'staff', 'student'] },
    ]
  }
]

const ACCENT_COLORS = [
  { key: 'emerald', hex: '#059669', title: 'Emerald' },
  { key: 'blue', hex: '#2563eb', title: 'Blue' },
  { key: 'violet', hex: '#7c3aed', title: 'Violet' },
  { key: 'rose', hex: '#e11d48', title: 'Rose' },
  { key: 'amber', hex: '#d97706', title: 'Amber' },
]

const DEFAULTS = {
  theme: 'auto',
  accent: 'emerald',
  sidebar: 'expanded',
  density: 'comfortable'
}

export default function Layout() {
  const { user, logout } = useAuth()
  const nav = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [popoverOpen, setPopoverOpen] = useState(false)
  const popoverRef = useRef(null)
  const paletteBtnRef = useRef(null)

  const [prefs, setPrefs] = useState(() => {
    try {
      return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('ggcc-prefs') || '{}') }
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

  useEffect(() => {
    applyPreferences(prefs, false)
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

  // Close popover when clicking outside or pressing Escape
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
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setPopoverOpen(false)
    }

    document.addEventListener('click', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('click', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [popoverOpen])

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
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--text)] transition-colors duration-300">
      {/* Sidebar */}
      <aside
        id="sidebar"
        className={`sidebar fixed lg:sticky top-0 inset-y-0 left-0 z-40 h-screen bg-[var(--surface)] border-r border-[var(--border)] transition-all duration-300 ${
          mobileOpen ? 'open translate-x-0' : '-translate-x-full'
        } lg:translate-x-0 flex flex-col shadow-sm ${
          isCollapsed ? 'lg:w-[4.9rem]' : 'lg:w-[16.5rem] w-[16.5rem]'
        }`}
      >
        {/* Brand */}
        <div className={`brand h-[4.25rem] px-4 flex items-center border-b border-[var(--border)] shrink-0 gap-3 ${
          isCollapsed ? 'lg:justify-center lg:px-0' : ''
        }`}>
          <div className="logo shrink-0 bg-white overflow-hidden p-0.5">
            <img
              src={COLLEGE_LOGO_URL}
              alt="GGCC Kamoke Logo"
              className="w-full h-full object-contain rounded-[0.35rem]"
            />
          </div>
          {!isCollapsed && (
            <div className="min-w-0">
              <b className="font-bold text-[var(--text)] text-sm leading-tight truncate">GGCC Kamoke</b>
              <small className="text-[10px] text-[var(--muted)] truncate block">Govt. Graduate College</small>
            </div>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="nav flex-1 overflow-y-auto overflow-x-hidden p-3 space-y-3">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((it) => it.roles.includes(user.role))
            if (visibleItems.length === 0) return null

            return (
              <div key={group.title} className="space-y-1">
                {!isCollapsed && (
                  <div className="nav-label px-2 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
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
                      `relative flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-all duration-200 ${
                        isCollapsed ? 'lg:justify-center lg:px-0' : ''
                      } ${
                        isActive
                          ? 'bg-[var(--brand-soft)] text-[var(--brand-strong)] font-semibold'
                          : 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
                      }`
                    }
                  >
                    <i className={`fa-solid ${it.icon} w-4 text-center text-[var(--brand)]`}></i>
                    {!isCollapsed && <span className="txt truncate flex-1">{it.label}</span>}
                    {it.count && (
                      <span className="count bg-[var(--bad)] text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-auto">
                        {it.count}
                      </span>
                    )}
                  </NavLink>
                ))}
              </div>
            )
          })}
        </nav>

        {/* User Card */}
        <div className={`user p-3 border-t border-[var(--border)] shrink-0 bg-[var(--surface)] flex items-center gap-3 ${
          isCollapsed ? 'lg:flex-col lg:px-0' : ''
        }`}>
          <div className="avatar shrink-0 overflow-hidden">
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
              <b className="text-sm font-semibold text-[var(--text)] truncate block">
                {user.name}
              </b>
              <small className="text-[11px] text-[var(--muted)] capitalize block">
                {user.role}
              </small>
            </div>
          )}
          <button
            onClick={() => { logout(); nav('/login') }}
            className="icon-btn danger shrink-0"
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
        {/* Topbar */}
        <header className="topbar sticky top-0 z-30 h-[4.25rem] bg-[var(--glass)] backdrop-blur-md border-b border-[var(--border)] flex items-center px-4 lg:px-8 gap-3">
          <button
            onClick={toggleSidebarCollapse}
            className="icon-btn only-desktop"
            id="collapseBtn"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label="Collapse sidebar"
          >
            <i className={`fa-solid ${isCollapsed ? 'fa-angles-right' : 'fa-angles-left'}`}></i>
          </button>

          <div className="title min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-[var(--text)] leading-tight truncate">
              Govt. Graduate College of Commerce, Kamoke
            </h1>
            <p className="text-xs text-[var(--muted)] hidden sm:block truncate">
              Welcome, {user.name} ({user.role})
            </p>
          </div>

          <div className="date ml-auto flex items-center gap-2 text-xs text-[var(--muted)] hidden md:flex">
            <i className="fa-regular fa-calendar"></i>
            <span>{todayFormatted}</span>
          </div>

          {/* Action buttons */}
          <div className="actions relative flex items-center gap-1.5 ml-auto md:ml-0">
            {/* Palette Button */}
            <button
              ref={paletteBtnRef}
              id="paletteBtn"
              onClick={() => setPopoverOpen(!popoverOpen)}
              aria-expanded={popoverOpen}
              className={`icon-btn ${popoverOpen ? 'bg-[var(--brand-soft)] text-[var(--brand-strong)]' : ''}`}
              title="Appearance"
            >
              <i className="fa-solid fa-palette"></i>
            </button>

            {/* Notification button */}
            <button className="icon-btn" title="Notifications">
              <i className="fa-solid fa-bell"></i>
              <span className="dot"></span>
            </button>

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
