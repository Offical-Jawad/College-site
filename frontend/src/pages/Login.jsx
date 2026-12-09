import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { CollegeLogo, PrincipalPhoto, PRINCIPAL_INFO, BackHomeButton } from '../components/CollegeBrand'
import { PublicHeader, PublicFooter } from '../components/PublicShell'
import './Login.css'

const SLOGANS = [
  'Learn • Account • Lead',
  'Attendance made simple',
  'Your college, online',
  'Commerce education, digitised'
]

const PARTICLES = Array.from({ length: 22 }, (_, i) => ({
  id: i,
  left: `${(i * 4.7 + 3) % 100}%`,
  size: 4 + (i % 8) * 1.5,
  duration: 9 + (i % 6) * 2.5,
  delay: (i * 0.4) % 7,
}))

export default function Login() {
  const { login } = useAuth()
  const globalToast = useToast()
  const nav = useNavigate()

  const [role, setRole] = useState('admin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)

  const [emailErr, setEmailErr] = useState(false)
  const [passErr, setPassErr] = useState(false)
  const [shake, setShake] = useState(false)
  const [loading, setLoading] = useState(false)

  // Slogan rotation
  const [sloganIdx, setSloganIdx] = useState(0)

  // Counters
  const [counts, setCounts] = useState({ programs: 0, semesters: 0, shifts: 0, roles: 0 })

  // Forgot password modal
  const [forgotModalOpen, setForgotModalOpen] = useState(false)
  const [resetEmail, setResetEmail] = useState('')

  // Local toasts
  const [toasts, setToasts] = useState([])

  const addToast = (msg, icon = 'fa-circle-check', color = 'emerald') => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, msg, icon, color }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3200)
  }

  // Slogan interval
  useEffect(() => {
    const timer = setInterval(() => {
      setSloganIdx((prev) => (prev + 1) % SLOGANS.length)
    }, 4000)
    return () => clearInterval(timer)
  }, [])

  // Counters animation
  useEffect(() => {
    let step = 0
    const timer = setInterval(() => {
      step += 1
      setCounts({
        programs: Math.min(5, step),
        semesters: Math.min(8, step * 2),
        shifts: Math.min(2, Math.ceil(step / 2)),
        roles: Math.min(3, step),
      })
      if (step >= 5) clearInterval(timer)
    }, 180)
    return () => clearInterval(timer)
  }, [])

  // ESC key for modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setForgotModalOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const handleRoleSelect = (selectedRole) => {
    setRole(selectedRole)
  }

  const handlePasswordKeyUp = (e) => {
    if (e.getModifierState) {
      setCapsLock(e.getModifierState('CapsLock'))
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const isEmailValid = /^\S+@\S+\.\S+$/.test(email)
    const isPassValid = password.length >= 6

    setEmailErr(!isEmailValid)
    setPassErr(!isPassValid)

    if (!isEmailValid || !isPassValid) {
      setShake(true)
      setTimeout(() => setShake(false), 600)
      addToast('Please enter valid credentials', 'fa-circle-exclamation', 'rose')
      return
    }

    setLoading(true)
    try {
      await login(email, password)
      addToast('Login successful! Redirecting...', 'fa-circle-check', 'emerald')
      globalToast?.success?.('Welcome back!')
      setTimeout(() => {
        nav('/app')
      }, 500)
    } catch (err) {
      setShake(true)
      setTimeout(() => setShake(false), 600)
      const errMessage = err.response?.data?.error || 'Invalid college email or password'
      addToast(errMessage, 'fa-circle-exclamation', 'rose')
      globalToast?.error?.(errMessage)
    } finally {
      setLoading(false)
    }
  }

  const handleSendReset = (e) => {
    e.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(resetEmail)) {
      addToast('Enter a valid email address', 'fa-circle-exclamation', 'rose')
      return
    }
    setForgotModalOpen(false)
    setResetEmail('')
    addToast('Reset request sent to college administration office', 'fa-paper-plane', 'emerald')
  }

  return (
    <div className="login-page bg-surface-container-low text-on-surface min-h-screen flex flex-col">
      <PublicHeader />

      <div className="flex-1 grid lg:grid-cols-2">

        {/* ============ LEFT PANEL ============ */}
        <div className="hidden lg:flex flex-col justify-between login-grad-anim text-white p-12 relative overflow-hidden">
          <div className="absolute -top-32 -right-32 w-96 h-96 bg-secondary/15 blur-3xl a-blob pointer-events-none"></div>
          <div className="absolute -bottom-32 -left-24 w-96 h-96 bg-primary-container/50 blur-3xl a-blob pointer-events-none"></div>

          {/* Animated rising particles */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            {PARTICLES.map((p) => (
              <span
                key={p.id}
                className="particle"
                style={{
                  left: p.left,
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  animationDuration: `${p.duration}s`,
                  animationDelay: `${p.delay}s`,
                }}
              />
            ))}
          </div>

          <i className="fa-solid fa-graduation-cap absolute top-24 right-16 text-6xl text-white/10 a-float pointer-events-none"></i>
          <i className="fa-solid fa-calculator absolute top-1/2 right-10 text-5xl text-white/10 a-float pointer-events-none" style={{ animationDelay: '1s' }}></i>
          <i className="fa-solid fa-chart-pie absolute bottom-40 right-24 text-6xl text-white/10 a-float pointer-events-none" style={{ animationDelay: '2s' }}></i>
          <i className="fa-solid fa-book-open absolute top-1/3 left-1/2 text-5xl text-white/10 a-float pointer-events-none" style={{ animationDelay: '3s' }}></i>

          <div className="relative a-left space-y-5">
            <BackHomeButton variant="glass" />
            <div className="flex items-center gap-3">
              <Link to="/" className="rounded-xl border border-secondary/50 logo-ring shadow-md block">
                <CollegeLogo className="w-12 h-12 rounded-xl" />
              </Link>
              <div>
                <div className="font-bold text-lg leading-tight font-headline">Govt. Graduate College of Commerce</div>
                <div className="text-xs text-secondary font-medium">
                  <i className="fa-solid fa-location-dot mr-1"></i>Kamoke, Gujranwala
                </div>
              </div>
            </div>
          </div>

          <div className="relative a-up" style={{ animationDelay: '.2s' }}>
            <span className="inline-flex items-center gap-2 px-3 py-1 bg-primary-container/90 rounded-full text-xs font-semibold mb-4 border border-secondary/40 text-secondary">
              <i className="fa-solid fa-building-columns"></i>Higher Education Department Punjab
            </span>
            <h2 className="text-4xl font-extrabold leading-tight font-display">
              Welcome to the College <span className="stitch-text-gold-shimmer">Academic Portal.</span>
            </h2>
            <p className="mt-2 text-secondary font-semibold h-6">
              <span className="swap-text inline-block">{SLOGANS[sloganIdx]}</span>
            </p>
            <p className="mt-3 text-on-primary/85 text-sm max-w-md leading-relaxed">
              Manage BSIT &amp; ADP Commerce (UOG), I.Com (BISE Gujranwala), and D.Com &amp; DIT (Punjab Board of Technical Education, Lahore) students, lecture attendance, timetable, and campus notices.
            </p>

            <div className="mt-8 grid grid-cols-2 gap-3 max-w-md">
              <div className="bg-white/10 border border-white/15 hover:border-secondary/60 rounded-xl p-3.5 hover:bg-white/15 transition a-zoom backdrop-blur-sm" style={{ animationDelay: '.4s' }}>
                <i className="fa-solid fa-clipboard-check fa-beat mb-1.5 text-secondary"></i>
                <div className="text-sm font-semibold">Attendance</div>
                <div className="text-[11px] text-on-primary/80">Lecture-wise records</div>
              </div>
              <div className="bg-white/10 border border-white/15 hover:border-secondary/60 rounded-xl p-3.5 hover:bg-white/15 transition a-zoom backdrop-blur-sm" style={{ animationDelay: '.5s' }}>
                <i className="fa-solid fa-calendar-days fa-bounce mb-1.5 text-secondary"></i>
                <div className="text-sm font-semibold">Timetable</div>
                <div className="text-[11px] text-on-primary/80">Periods & rooms</div>
              </div>
              <div className="bg-white/10 border border-white/15 hover:border-secondary/60 rounded-xl p-3.5 hover:bg-white/15 transition a-zoom backdrop-blur-sm" style={{ animationDelay: '.6s' }}>
                <i className="fa-solid fa-graduation-cap fa-fade mb-1.5 text-secondary"></i>
                <div className="text-sm font-semibold">Enrollment</div>
                <div className="text-[11px] text-on-primary/80">BS & Intermediate</div>
              </div>
              <div className="bg-white/10 border border-white/15 hover:border-secondary/60 rounded-xl p-3.5 hover:bg-white/15 transition a-zoom backdrop-blur-sm" style={{ animationDelay: '.7s' }}>
                <i className="fa-solid fa-bullhorn fa-shake mb-1.5 text-secondary"></i>
                <div className="text-sm font-semibold">Notices</div>
                <div className="text-[11px] text-on-primary/80">Official announcements</div>
              </div>
            </div>

            <div className="mt-8 flex gap-8 text-center max-w-md">
              <div>
                <div className="text-2xl font-extrabold text-secondary font-display">{counts.programs}</div>
                <div className="text-[11px] text-on-primary/80">Programs</div>
              </div>
              <div>
                <div className="text-2xl font-extrabold text-secondary font-display">{counts.semesters}</div>
                <div className="text-[11px] text-on-primary/80">Semesters</div>
              </div>
              <div>
                <div className="text-2xl font-extrabold text-secondary font-display">{counts.shifts}</div>
                <div className="text-[11px] text-on-primary/80">Shifts</div>
              </div>
              <div>
                <div className="text-2xl font-extrabold text-secondary font-display">{counts.roles}</div>
                <div className="text-[11px] text-on-primary/80">User Roles</div>
              </div>
            </div>

            <div className="mt-7 max-w-md bg-white/10 border border-secondary/35 rounded-2xl p-3.5 flex items-center gap-3.5 backdrop-blur-sm">
              <PrincipalPhoto className="w-14 h-14 rounded-xl border-2 border-secondary/60 shadow" />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] uppercase tracking-wider text-secondary font-semibold">
                  {PRINCIPAL_INFO.designation}
                </div>
                <div className="text-base font-bold text-white truncate">
                  {PRINCIPAL_INFO.name}
                </div>
                <div className="text-xs text-on-primary/85 truncate">
                  {PRINCIPAL_INFO.college}
                </div>
              </div>
              <CollegeLogo className="w-10 h-10 rounded-lg border border-secondary/40" />
            </div>
          </div>

          <div className="relative text-xs text-on-primary/75 flex items-center justify-between">
            <span>© 2026 Govt. Graduate College of Commerce, Kamoke — Student Information System</span>
            <span className="text-secondary"><i className="fa-solid fa-shield-halved mr-1"></i>Secure</span>
          </div>
        </div>

        {/* ============ RIGHT: FORM ============ */}
        <div className="flex items-center justify-center p-6 lg:p-12 bg-surface-container-low relative overflow-hidden">
          <div className="absolute -top-20 -right-20 w-72 h-72 bg-secondary/15 a-blob blur-2xl lg:hidden pointer-events-none"></div>

          <form
            onSubmit={handleSubmit}
            className={`w-full max-w-md stitch-card p-8 relative a-zoom ${shake ? 'a-shake' : ''
              }`}
            noValidate
          >
            <div className="lg:hidden mb-4 space-y-3">
              <BackHomeButton />
              <div className="flex items-center gap-2.5">
                <Link to="/" className="block">
                  <CollegeLogo className="w-10 h-10 rounded-lg border border-primary/15 shadow-sm" />
                </Link>
                <div>
                  <div className="font-bold text-sm text-primary">GGCC Kamoke</div>
                  <div className="text-[11px] text-on-surface-variant">Principal: {PRINCIPAL_INFO.name}</div>
                </div>
              </div>
            </div>

            <div className="w-14 h-14 rounded-xl bg-primary/5 text-primary grid place-items-center text-2xl mb-4 a-float shadow-sm overflow-hidden border border-secondary/50">
              <CollegeLogo className="w-14 h-14 rounded-xl" />
            </div>
            <h1 className="text-2xl font-bold text-primary font-headline">Sign in</h1>
            <p className="text-sm text-on-surface-variant mt-1">Please enter your college email and password.</p>

            {/* Role selector */}
            <div className="mt-5 grid grid-cols-3 gap-2 p-1 bg-surface-container rounded-xl border border-primary/10" id="roles">
              <button
                type="button"
                onClick={() => handleRoleSelect('admin')}
                className={`role-btn py-2 rounded-lg text-xs font-semibold ${role === 'admin' ? 'active text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                <i className="fa-solid fa-user-tie mr-1"></i>Admin
              </button>
              <button
                type="button"
                onClick={() => handleRoleSelect('faculty')}
                className={`role-btn py-2 rounded-lg text-xs font-semibold ${role === 'faculty' ? 'active text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                <i className="fa-solid fa-chalkboard-user mr-1"></i>Faculty
              </button>
              <button
                type="button"
                onClick={() => handleRoleSelect('student')}
                className={`role-btn py-2 rounded-lg text-xs font-semibold ${role === 'student' ? 'active text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                <i className="fa-solid fa-user-graduate mr-1"></i>Student
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label className="text-sm font-medium text-slate-700">College Email</label>
                <div className="relative login-field mt-1">
                  <i className="lead fa-solid fa-envelope absolute top-3.5 left-3.5 text-slate-400"></i>
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="login-input"
                    placeholder="name@ggcck.edu.pk"
                    autoComplete="username"
                  />
                </div>
                {emailErr && (
                  <p id="emailErr" className="text-xs text-rose-600 mt-1">
                    <i className="fa-solid fa-circle-exclamation mr-1"></i>Enter a valid college email.
                  </p>
                )}
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700">Password</label>
                <div className="relative login-field mt-1">
                  <i className="lead fa-solid fa-lock absolute top-3.5 left-3.5 text-slate-400"></i>
                  <input
                    id="pass"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyUp={handlePasswordKeyUp}
                    className="login-input pr-10"
                    placeholder="••••••••"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute top-3 right-3 text-slate-400 hover:text-primary"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    <i className={`fa-solid ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                  </button>
                </div>
                {capsLock && (
                  <p id="caps" className="text-xs text-amber-600 mt-1">
                    <i className="fa-solid fa-triangle-exclamation fa-beat-fade mr-1"></i>Caps Lock is ON.
                  </p>
                )}
                {passErr && (
                  <p id="passErr" className="text-xs text-rose-600 mt-1">
                    <i className="fa-solid fa-circle-exclamation mr-1"></i>Password must be at least 6 characters.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between text-sm">
                <label className="flex items-center gap-2 text-on-surface-variant cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="accent-primary w-4 h-4 rounded"
                  />
                  Remember me
                </label>
                <button
                  type="button"
                  onClick={() => setForgotModalOpen(true)}
                  className="text-primary font-semibold hover:text-secondary transition"
                >
                  <i className="fa-solid fa-key text-secondary mr-1"></i>Forgot password?
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="login-btn-primary w-full shadow-md"
              >
                {loading ? (
                  <span>
                    <i className="fa-solid fa-circle-notch fa-spin mr-2"></i>Signing in…
                  </span>
                ) : (
                  <span>
                    <i className="fa-solid fa-right-to-bracket text-secondary mr-2"></i>Sign In
                  </span>
                )}
              </button>
            </div>

            <div className="text-sm text-on-surface-variant mt-6 text-center">
              New student?{' '}
              <Link to="/register" className="text-primary font-bold hover:text-secondary transition">
                <i className="fa-solid fa-user-plus text-secondary mr-1"></i>Create an account
              </Link>
            </div>

            {/* Help / security */}
            <div className="mt-5 pt-4 border-t border-outline-variant/40 text-[11px] text-on-surface-variant space-y-1.5">
              <div>
                <i className="fa-solid fa-shield-halved text-secondary mr-1.5"></i>Access is role-based. Never share your password with anyone.
              </div>
              <div>
                <i className="fa-solid fa-circle-question text-secondary mr-1.5"></i>Trouble signing in? Contact the college office (Mon–Sat, 8:00 AM – 2:00 PM).
              </div>
              <div className="flex flex-wrap gap-x-4 pt-1">
                <Link to="/" className="hover:text-primary font-semibold">
                  <i className="fa-solid fa-house text-secondary mr-1"></i>College Home
                </Link>
                <Link to="/privacy" className="hover:text-primary">
                  <i className="fa-solid fa-lock text-secondary mr-1"></i>Privacy
                </Link>
                <Link to="/support" className="hover:text-primary">
                  <i className="fa-solid fa-headset text-secondary mr-1"></i>Support
                </Link>
              </div>
            </div>
          </form>
        </div>
      </div>

      <PublicFooter />

      {/* Forgot password modal */}
      {forgotModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4 backdrop-blur-sm animate-fadeIn"
          onClick={() => setForgotModalOpen(false)}
        >
          <div
            className="bg-white rounded-xl p-6 w-full max-w-sm a-zoom shadow-2xl border border-primary/15"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-lg text-primary font-headline">
                <i className="fa-solid fa-key text-secondary mr-2"></i>Reset password
              </h3>
              <button
                type="button"
                onClick={() => setForgotModalOpen(false)}
                className="text-slate-400 hover:text-primary p-1"
              >
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>
            <p className="text-sm text-on-surface-variant mb-3">
              Enter your college email and the administration office will help you reset your password.
            </p>
            <form onSubmit={handleSendReset}>
              <div className="relative login-field">
                <i className="lead fa-solid fa-envelope absolute top-3.5 left-3.5 text-slate-400"></i>
                <input
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  className="login-input"
                  placeholder="name@ggcck.edu.pk"
                  required
                />
              </div>
              <button type="submit" className="login-btn-primary w-full mt-4">
                <i className="fa-solid fa-paper-plane text-secondary mr-2"></i>Send reset request
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Floating Toasts */}
      <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast-slide flex items-center gap-2 text-white text-sm px-4 py-3 rounded-xl shadow-lg pointer-events-auto border ${t.color === 'rose' ? 'bg-rose-600 border-rose-400' : 'bg-primary border-secondary'
              }`}
          >
            <i className={`fa-solid ${t.icon} ${t.color === 'rose' ? '' : 'text-secondary'}`}></i>
            <span>{t.msg}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
