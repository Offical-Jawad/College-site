import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { CollegeLogo, BackHomeButton } from '../components/CollegeBrand'
import { PublicHeader, PublicFooter } from '../components/PublicShell'
import './Register.css'

const PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${(i * 5.5 + 4) % 100}%`,
  size: 4 + (i % 8) * 1.5,
  duration: 8 + (i % 6) * 2,
  delay: (i * 0.5) % 6,
}))

const SEMS = {
  'BSIT': 8,
  'ADP Commerce': 4,
  'DIT': 2,
}

export default function Register() {
  const { register } = useAuth()
  const globalToast = useToast()
  const nav = useNavigate()

  const [step, setStep] = useState(1)
  const [stepBack, setStepBack] = useState(false)
  const [shake, setShake] = useState(false)
  const [loading, setLoading] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)

  // Step 1: Personal
  const [name, setName] = useState('')
  const [father, setFather] = useState('')
  const [dob, setDob] = useState('')
  const [gender, setGender] = useState('male')
  const [cnic, setCnic] = useState('')
  const [mobile, setMobile] = useState('')

  // Step 2: Contact & Guardian
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('Kamoke')
  const [district, setDistrict] = useState('Gujranwala')
  const [gname, setGname] = useState('')
  const [gphone, setGphone] = useState('')
  const [relation, setRelation] = useState('Father')

  // Step 3: Account & Program
  const [program, setProgram] = useState('')
  const [sem, setSem] = useState('')
  const [shift, setShift] = useState('Morning')
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [showPass2, setShowPass2] = useState(false)
  const [capsLock, setCapsLock] = useState(false)

  // Step 4: Terms
  const [terms, setTerms] = useState(false)

  // Validation error states
  const [errors, setErrors] = useState({})

  // Local toasts
  const [toasts, setToasts] = useState([])

  const addToast = (msg, icon = 'fa-circle-check', isError = false) => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, msg, icon, isError }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3200)
  }

  // Mask functions
  const handleMobileChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 11)
    const formatted = raw.length > 4 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw
    setMobile(formatted)
    clearError('mobile')
  }

  const handleGPhoneChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 11)
    const formatted = raw.length > 4 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw
    setGphone(formatted)
    clearError('gphone')
  }

  const handleCnicChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 13)
    let formatted = raw.slice(0, 5)
    if (raw.length > 5) formatted += `-${raw.slice(5, 12)}`
    if (raw.length > 12) formatted += `-${raw.slice(12)}`
    setCnic(formatted)
    clearError('cnic')
  }

  // Program selection and semester update
  const handleProgramSelect = (prog) => {
    setProgram(prog)
    clearError('program')
    if (prog === 'I.Com') {
      setSem('1st Year')
    } else if (prog === 'D.Com') {
      setSem('Part 1 (Annual)')
    } else {
      setSem('Semester 1')
    }
  }

  // Password strength calculation
  const getPasswordStrength = () => {
    if (!pass) return { score: 0, text: 'Password strength', color: '#e2e8f0' }
    let sc = 0
    if (pass.length >= 6) sc++
    if (/[A-Z]/.test(pass) && /[a-z]/.test(pass)) sc++
    if (/\d/.test(pass)) sc++
    if (/[^A-Za-z0-9]/.test(pass) || pass.length >= 12) sc++

    const texts = ['Weak', 'Fair', 'Good', 'Strong']
    const colors = ['#e11d48', '#f59e0b', '#84cc16', '#10b981']
    return {
      score: sc,
      text: texts[Math.max(sc - 1, 0)],
      color: colors[Math.max(sc - 1, 0)],
    }
  }

  const strength = getPasswordStrength()

  const clearError = (field) => {
    setErrors((prev) => ({ ...prev, [field]: false }))
  }

  const triggerShake = (msg) => {
    setShake(true)
    setTimeout(() => setShake(false), 550)
    addToast(msg || 'Please fix the highlighted fields', 'fa-circle-exclamation', true)
  }

  const validateStep = (s) => {
    const errs = {}
    if (s === 1) {
      if (!name.trim() || name.trim().length < 3) errs.name = true
      if (dob) {
        const age = (Date.now() - new Date(dob).getTime()) / 31557600000
        if (age < 10 || age > 60) errs.dob = true
      }
      if (cnic && !/^\d{5}-\d{7}-\d$/.test(cnic)) errs.cnic = true
      if (mobile && !/^03\d{2}-\d{7}$/.test(mobile)) errs.mobile = true
    }

    if (s === 2) {
      if (gphone && !/^03\d{2}-\d{7}$/.test(gphone)) errs.gphone = true
    }

    if (s === 3) {
      if (!program) errs.program = true
      if (!email || !/^\S+@\S+\.\S+$/.test(email)) errs.email = true
      if (!pass || pass.length < 6) errs.pass = true
      if (!pass2 || pass2 !== pass) errs.pass2 = true
    }

    if (s === 4) {
      if (!terms) errs.terms = true
    }

    setErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleNext = () => {
    if (validateStep(step)) {
      setStepBack(false)
      setStep((prev) => Math.min(4, prev + 1))
    } else {
      triggerShake()
    }
  }

  const handlePrev = () => {
    setStepBack(true)
    setStep((prev) => Math.max(1, prev - 1))
  }

  const triggerConfetti = () => {
    const colors = ['#061B35', '#E8B52D', '#1E314C', '#FFDF9A', '#ffffff']
    for (let i = 0; i < 60; i++) {
      const conf = document.createElement('i')
      conf.className = 'conf'
      conf.style.left = `${Math.random() * 100}vw`
      conf.style.background = colors[i % 5]
      conf.style.animationDuration = `${2 + Math.random() * 2}s`
      conf.style.animationDelay = `${Math.random() * 0.6}s`
      document.body.appendChild(conf)
      setTimeout(() => conf.remove(), 5000)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!validateStep(4)) {
      triggerShake('Please accept the college portal terms')
      return
    }

    setLoading(true)
    try {
      const payload = {
        full_name: name,
        email: email.toLowerCase().trim(),
        password: pass,
        phone: mobile,
        dob: dob || null,
        gender: gender,
        address: [address, city, district].filter(Boolean).join(', '),
        guardian_name: gname || father || null,
        guardian_phone: gphone || null,
        program: program,
        semester: sem,
      }

      await register(payload)
      setIsSuccess(true)
      triggerConfetti()
      addToast('Student account created successfully!', 'fa-circle-check', false)
      globalToast?.success?.('Student registration complete!')
    } catch (err) {
      triggerShake(err.response?.data?.error || 'Registration failed. Email may already be in use.')
      globalToast?.error?.(err.response?.data?.error || 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="register-page bg-surface-container-low text-on-surface min-h-screen flex flex-col">
      <PublicHeader />

      <div className="flex-1 grid lg:grid-cols-5">

        {/* ============ LEFT PANEL ============ */}
        <div className="hidden lg:flex lg:col-span-2 flex-col justify-between reg-grad-anim text-white p-10 relative overflow-hidden">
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

          <i className="fa-solid fa-user-graduate absolute top-28 right-10 text-6xl text-white/10 a-float pointer-events-none"></i>
          <i className="fa-solid fa-book-open absolute top-1/2 right-6 text-5xl text-white/10 a-float pointer-events-none" style={{ animationDelay: '1.5s' }}></i>
          <i className="fa-solid fa-pen-nib absolute bottom-40 right-16 text-5xl text-white/10 a-float pointer-events-none" style={{ animationDelay: '3s' }}></i>

          <div className="relative a-left space-y-5">
            <BackHomeButton variant="glass" />
            <div className="flex items-center gap-3">
              <Link to="/" className="rounded-xl border border-secondary/50 logo-ring shadow-md block">
                <CollegeLogo className="w-12 h-12 rounded-xl" />
              </Link>
              <div>
                <div className="font-bold leading-tight font-headline">Govt. Graduate College of Commerce</div>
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
            <h2 className="text-3xl font-extrabold leading-tight font-display">
              Join the College <span className="stitch-text-gold-shimmer">Academic Portal.</span>
            </h2>
            <p className="mt-3 text-on-primary/85 text-sm leading-relaxed">
              Create your student account in 3 quick steps and get access to attendance, timetable, coursework and notices.
            </p>

            <ul className="mt-6 space-y-3 text-sm">
              <li className="flex items-center gap-3 a-up" style={{ animationDelay: '.4s' }}>
                <span className="w-9 h-9 rounded-lg bg-white/10 border border-secondary/30 grid place-items-center">
                  <i className="fa-solid fa-clipboard-check fa-beat text-secondary"></i>
                </span>
                Track your lecture attendance live
              </li>
              <li className="flex items-center gap-3 a-up" style={{ animationDelay: '.5s' }}>
                <span className="w-9 h-9 rounded-lg bg-white/10 border border-secondary/30 grid place-items-center">
                  <i className="fa-solid fa-calendar-days fa-bounce text-secondary"></i>
                </span>
                View your timetable &amp; datesheets
              </li>
              <li className="flex items-center gap-3 a-up" style={{ animationDelay: '.6s' }}>
                <span className="w-9 h-9 rounded-lg bg-white/10 border border-secondary/30 grid place-items-center">
                  <i className="fa-solid fa-file-arrow-up fa-fade text-secondary"></i>
                </span>
                Access college study resources
              </li>
              <li className="flex items-center gap-3 a-up" style={{ animationDelay: '.7s' }}>
                <span className="w-9 h-9 rounded-lg bg-white/10 border border-secondary/30 grid place-items-center">
                  <i className="fa-solid fa-bell fa-shake text-secondary"></i>
                </span>
                Get official college notices
              </li>
            </ul>

            <div className="mt-8 p-4 rounded-xl bg-white/10 border border-secondary/35 text-xs space-y-1.5 a-zoom backdrop-blur-sm" style={{ animationDelay: '.8s' }}>
              <div className="font-bold text-sm text-secondary">
                <i className="fa-solid fa-graduation-cap mr-1.5"></i>Programs offered
              </div>
              <div>• BSIT &nbsp;• ADP Commerce <span className="text-secondary">(UOG)</span></div>
              <div>• I.Com <span className="text-secondary">(BISE Gujranwala)</span></div>
              <div>• D.Com &nbsp;• DIT <span className="text-secondary">(PBTE Lahore)</span></div>
            </div>
          </div>

          <div className="relative text-xs text-on-primary/75">
            <i className="fa-solid fa-shield-halved text-secondary mr-1"></i>Your data is used only for official college administration.
          </div>
        </div>

        {/* ============ RIGHT: FORM ============ */}
        <div className="lg:col-span-3 flex items-center justify-center p-5 lg:p-10 relative overflow-hidden bg-surface-container-low">
          <div className="absolute -top-20 -right-20 w-72 h-72 bg-secondary/15 a-blob blur-2xl pointer-events-none"></div>

          <form
            onSubmit={handleSubmit}
            className={`w-full max-w-2xl stitch-card p-6 sm:p-10 relative a-zoom ${shake ? 'a-shake' : ''
              }`}
            noValidate
          >
            <div className="lg:hidden mb-4">
              <BackHomeButton />
            </div>
            <div className="flex items-center gap-2.5 pb-2 border-b border-outline-variant/40">
              <Link to="/" className="block shadow-sm hover:opacity-90 transition">
                <CollegeLogo className="w-10 h-10 rounded-xl border border-primary/15" />
              </Link>
              <div>
                <div className="font-bold text-sm text-primary">Govt. Graduate College of Commerce Kamoke</div>
                <div className="text-[11px] text-on-surface-variant">Student Portal Registration</div>
              </div>
            </div>

            {/* Title & Subtitle with generous up-to-down (vertical) spacing */}
            <div className="my-8 pt-2 pb-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-primary tracking-tight flex items-center font-headline">
                <i className="fa-solid fa-user-plus text-secondary mr-3"></i>Create Student Account
              </h1>
              <p className="text-sm sm:text-base text-on-surface-variant mt-3 leading-relaxed">
                Sign up to access your attendance, lecture schedule and course notices.
              </p>
            </div>

            {/* Stepper Header */}
            <div className="mt-8 mb-8">
              <div className="flex items-center justify-between text-xs font-medium">
                <div className="flex items-center gap-2">
                  <span className={`dot w-8 h-8 rounded-full grid place-items-center ${step === 1 ? 'active' : step > 1 ? 'done' : 'bg-slate-200 text-slate-600'
                    }`}>
                    {step > 1 ? <i className="fa-solid fa-check"></i> : <i className="fa-solid fa-user"></i>}
                  </span>
                  <span className="hidden sm:inline">Personal</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`dot w-8 h-8 rounded-full grid place-items-center ${step === 2 ? 'active' : step > 2 ? 'done' : 'bg-slate-200 text-slate-600'
                    }`}>
                    {step > 2 ? <i className="fa-solid fa-check"></i> : <i className="fa-solid fa-people-roof"></i>}
                  </span>
                  <span className="hidden sm:inline">Contact & Guardian</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`dot w-8 h-8 rounded-full grid place-items-center ${step === 3 ? 'active' : step > 3 ? 'done' : 'bg-slate-200 text-slate-600'
                    }`}>
                    {step > 3 ? <i className="fa-solid fa-check"></i> : <i className="fa-solid fa-graduation-cap"></i>}
                  </span>
                  <span className="hidden sm:inline">Account & Program</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`dot w-8 h-8 rounded-full grid place-items-center ${step === 4 ? 'active' : 'bg-slate-200 text-slate-600'
                    }`}>
                    <i className="fa-solid fa-clipboard-check"></i>
                  </span>
                  <span className="hidden sm:inline">Review</span>
                </div>
              </div>

              {/* Progress bar */}
              <div className="mt-3 h-1.5 bg-surface-container rounded-full overflow-hidden">
                <div
                  className="bar h-full bg-gradient-to-r from-primary to-secondary rounded-full"
                  style={{ width: `${(step / 4) * 100}%` }}
                ></div>
              </div>
            </div>

            {/* STEP 1: Personal */}
            {step === 1 && (
              <div className={`mt-6 ${stepBack ? 'step-back' : 'step-in'}`}>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="reg-field relative">
                    <label className="reg-label">Full Name *</label>
                    <i className="lead fa-solid fa-user"></i>
                    <input
                      id="name"
                      className={`reg-input ${errors.name ? 'err' : name ? 'ok' : ''}`}
                      placeholder="e.g. Muhammad Ali"
                      value={name}
                      onChange={(e) => { setName(e.target.value); clearError('name'); }}
                    />
                    {errors.name && <p className="errmsg">Please enter your full name (minimum 3 characters).</p>}
                  </div>

                  <div className="reg-field relative">
                    <label className="reg-label">Father / Guardian Name</label>
                    <i className="lead fa-solid fa-user-tie"></i>
                    <input
                      id="father"
                      className="reg-input"
                      placeholder="e.g. Muhammad Ahmad"
                      value={father}
                      onChange={(e) => setFather(e.target.value)}
                    />
                  </div>

                  <div className="reg-field relative">
                    <label className="reg-label">Date of Birth</label>
                    <i className="lead fa-solid fa-cake-candles"></i>
                    <input
                      id="dob"
                      type="date"
                      className={`reg-input ${errors.dob ? 'err' : ''}`}
                      value={dob}
                      onChange={(e) => { setDob(e.target.value); clearError('dob'); }}
                    />
                    {errors.dob && <p className="errmsg">Please enter a valid date of birth.</p>}
                  </div>

                  <div className="reg-field relative">
                    <label className="reg-label">Gender</label>
                    <i className="lead fa-solid fa-venus-mars"></i>
                    <select
                      id="gender"
                      className="reg-input"
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                    </select>
                  </div>

                  <div className="reg-field relative">
                    <label className="reg-label">CNIC / B-Form No.</label>
                    <i className="lead fa-solid fa-id-card"></i>
                    <input
                      id="cnic"
                      className={`reg-input ${errors.cnic ? 'err' : ''}`}
                      placeholder="12345-1234567-1"
                      maxLength={15}
                      value={cnic}
                      onChange={handleCnicChange}
                    />
                    {errors.cnic && <p className="errmsg">Format: 12345-1234567-1</p>}
                  </div>

                  <div className="reg-field relative">
                    <label className="reg-label">Mobile Number</label>
                    <i className="lead fa-solid fa-mobile-screen"></i>
                    <input
                      id="mobile"
                      className={`reg-input ${errors.mobile ? 'err' : ''}`}
                      placeholder="e.g. 0300-1234567"
                      maxLength={12}
                      value={mobile}
                      onChange={handleMobileChange}
                    />
                    {errors.mobile && <p className="errmsg">Format: 0300-1234567</p>}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: Contact & Guardian */}
            {step === 2 && (
              <div className={`mt-6 ${stepBack ? 'step-back' : 'step-in'}`}>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="reg-field relative sm:col-span-2">
                    <label className="reg-label">Residential Address</label>
                    <i className="lead fa-solid fa-house"></i>
                    <input
                      id="address"
                      className="reg-input"
                      placeholder="e.g. Mohallah Islamabad, Kamoke"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                    />
                  </div>

                  <div className="reg-field relative">
                    <label className="reg-label">City</label>
                    <i className="lead fa-solid fa-city"></i>
                    <input
                      id="city"
                      className="reg-input"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                    />
                  </div>

                  <div className="reg-field relative">
                    <label className="reg-label">District</label>
                    <i className="lead fa-solid fa-map-location-dot"></i>
                    <input
                      id="district"
                      className="reg-input"
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                    />
                  </div>

                  <div className="reg-field relative">
                    <label className="reg-label">Guardian Name</label>
                    <i className="lead fa-solid fa-user-shield"></i>
                    <input
                      id="gname"
                      className="reg-input"
                      placeholder="e.g. Muhammad Ahmad"
                      value={gname}
                      onChange={(e) => setGname(e.target.value)}
                    />
                  </div>

                  <div className="reg-field relative">
                    <label className="reg-label">Guardian Contact</label>
                    <i className="lead fa-solid fa-phone"></i>
                    <input
                      id="gphone"
                      className={`reg-input ${errors.gphone ? 'err' : ''}`}
                      placeholder="e.g. 0300-7654321"
                      maxLength={12}
                      value={gphone}
                      onChange={handleGPhoneChange}
                    />
                    {errors.gphone && <p className="errmsg">Format: 0300-1234567</p>}
                  </div>

                  <div className="reg-field relative sm:col-span-2">
                    <label className="reg-label">Relation with Guardian</label>
                    <i className="lead fa-solid fa-people-arrows"></i>
                    <select
                      id="relation"
                      className="reg-input"
                      value={relation}
                      onChange={(e) => setRelation(e.target.value)}
                    >
                      <option>Father</option>
                      <option>Mother</option>
                      <option>Brother</option>
                      <option>Uncle</option>
                      <option>Other</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: Account & Program */}
            {step === 3 && (
              <div className={`mt-6 ${stepBack ? 'step-back' : 'step-in'}`}>
                <div className="reg-label">Select Program *</div>
                <div className="grid grid-cols-2 gap-3" id="progOpts">
                  <div
                    onClick={() => handleProgramSelect('BSIT')}
                    className={`opt border-2 rounded-xl p-3 ${program === 'BSIT' ? 'sel' : 'border-outline-variant/60'
                      }`}
                  >
                    <i className="fa-solid fa-laptop-code text-primary mr-1.5"></i>
                    <b className="text-sm">BSIT</b>
                    <div className="text-[11px] text-on-surface-variant">8 Semesters • UOG</div>
                  </div>

                  <div
                    onClick={() => handleProgramSelect('ADP Commerce')}
                    className={`opt border-2 rounded-xl p-3 ${program === 'ADP Commerce' ? 'sel' : 'border-outline-variant/60'
                      }`}
                  >
                    <i className="fa-solid fa-scroll text-primary mr-1.5"></i>
                    <b className="text-sm">ADP Commerce</b>
                    <div className="text-[11px] text-on-surface-variant">4 Semesters • UOG</div>
                  </div>

                  <div
                    onClick={() => handleProgramSelect('I.Com')}
                    className={`opt border-2 rounded-xl p-3 ${program === 'I.Com' ? 'sel' : 'border-outline-variant/60'
                      }`}
                  >
                    <i className="fa-solid fa-book-open-reader text-primary mr-1.5"></i>
                    <b className="text-sm">I.Com</b>
                    <div className="text-[11px] text-on-surface-variant">1st &amp; 2nd Year • BISE Gujranwala</div>
                  </div>

                  <div
                    onClick={() => handleProgramSelect('D.Com')}
                    className={`opt border-2 rounded-xl p-3 ${program === 'D.Com' ? 'sel' : 'border-outline-variant/60'
                      }`}
                  >
                    <i className="fa-solid fa-briefcase text-primary mr-1.5"></i>
                    <b className="text-sm">D.Com</b>
                    <div className="text-[11px] text-on-surface-variant">Part 1 &amp; 2 • PBTE Lahore</div>
                  </div>

                  <div
                    onClick={() => handleProgramSelect('DIT')}
                    className={`opt border-2 rounded-xl p-3 col-span-2 ${program === 'DIT' ? 'sel' : 'border-outline-variant/60'
                      }`}
                  >
                    <i className="fa-solid fa-microchip text-primary mr-1.5"></i>
                    <b className="text-sm">DIT (Diploma in Information Technology)</b>
                    <div className="text-[11px] text-on-surface-variant">1 Year (2 Semesters) • Punjab Board of Technical Education, Lahore</div>
                  </div>
                </div>
                {errors.program && <p className="errmsg">Please select an academic program.</p>}

                <div className="grid sm:grid-cols-2 gap-4 mt-4">
                  <div className="reg-field relative">
                    <label className="reg-label">Semester / Year</label>
                    <i className="lead fa-solid fa-layer-group"></i>
                    <select
                      id="sem"
                      className="reg-input"
                      value={sem}
                      onChange={(e) => setSem(e.target.value)}
                    >
                      {!program && <option>Select program first</option>}
                      {program === 'I.Com' && (
                        <>
                          <option value="1st Year">1st Year</option>
                          <option value="2nd Year">2nd Year</option>
                        </>
                      )}
                      {program === 'D.Com' && (
                        <>
                          <option value="Part 1 (Annual)">Part 1 (Annual)</option>
                          <option value="Part 2 (Annual)">Part 2 (Annual)</option>
                        </>
                      )}
                      {program && program !== 'I.Com' && program !== 'D.Com' && (
                        Array.from({ length: SEMS[program] || 8 }, (_, i) => (
                          <option key={i + 1} value={`Semester ${i + 1}`}>
                            Semester {i + 1}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="reg-field relative">
                    <label className="reg-label">Shift</label>
                    <i className="lead fa-solid fa-sun"></i>
                    <select
                      id="shift"
                      className="reg-input"
                      value={shift}
                      onChange={(e) => setShift(e.target.value)}
                    >
                      <option>Morning</option>
                      <option>Evening</option>
                    </select>
                  </div>

                  <div className="reg-field relative sm:col-span-2">
                    <label className="reg-label">College Email *</label>
                    <i className="lead fa-solid fa-envelope"></i>
                    <input
                      id="email"
                      type="email"
                      className={`reg-input ${errors.email ? 'err' : email ? 'ok' : ''}`}
                      placeholder="e.g. ali@ggcck.edu.pk"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); clearError('email'); }}
                    />
                    {errors.email && <p className="errmsg">Enter a valid college email address.</p>}
                  </div>

                  <div className="reg-field relative">
                    <label className="reg-label">Password *</label>
                    <i className="lead fa-solid fa-lock"></i>
                    <input
                      id="pass"
                      type={showPass ? 'text' : 'password'}
                      className={`reg-input pr-10 ${errors.pass ? 'err' : ''}`}
                      placeholder="••••••••"
                      value={pass}
                      onChange={(e) => { setPass(e.target.value); clearError('pass'); }}
                      onKeyUp={(e) => e.getModifierState && setCapsLock(e.getModifierState('CapsLock'))}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      className="absolute right-3 top-9 text-slate-400 hover:text-primary"
                    >
                      <i className={`fa-solid ${showPass ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                    </button>
                    {errors.pass && <p className="errmsg">At least 6 characters.</p>}

                    <div className="strength flex gap-1 mt-2">
                      <span style={{ background: strength.score >= 1 ? strength.color : '#e2e8f0' }}></span>
                      <span style={{ background: strength.score >= 2 ? strength.color : '#e2e8f0' }}></span>
                      <span style={{ background: strength.score >= 3 ? strength.color : '#e2e8f0' }}></span>
                      <span style={{ background: strength.score >= 4 ? strength.color : '#e2e8f0' }}></span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">{strength.text}</div>
                  </div>

                  <div className="reg-field relative">
                    <label className="reg-label">Confirm Password *</label>
                    <i className="lead fa-solid fa-lock-open"></i>
                    <input
                      id="pass2"
                      type={showPass2 ? 'text' : 'password'}
                      className={`reg-input pr-10 ${errors.pass2 ? 'err' : ''}`}
                      placeholder="••••••••"
                      value={pass2}
                      onChange={(e) => { setPass2(e.target.value); clearError('pass2'); }}
                      onKeyUp={(e) => e.getModifierState && setCapsLock(e.getModifierState('CapsLock'))}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass2(!showPass2)}
                      className="absolute right-3 top-9 text-slate-400 hover:text-primary"
                    >
                      <i className={`fa-solid ${showPass2 ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                    </button>
                    {errors.pass2 && <p className="errmsg">Passwords do not match.</p>}
                  </div>
                </div>

                {capsLock && (
                  <p className="text-xs text-amber-600 mt-2">
                    <i className="fa-solid fa-triangle-exclamation fa-beat-fade mr-1"></i>Caps Lock is ON.
                  </p>
                )}
              </div>
            )}

            {/* STEP 4: REVIEW */}
            {step === 4 && (
              <div className={`mt-6 ${stepBack ? 'step-back' : 'step-in'}`}>
                <div className="text-sm font-semibold mb-3 flex items-center text-primary font-headline">
                  <i className="fa-solid fa-clipboard-list text-secondary mr-2"></i>Please review your information
                </div>

                <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm bg-surface-container-low border border-primary/10 rounded-xl p-4">
                  <div className="py-1 border-b border-outline-variant/40">
                    <i className="fa-solid fa-user text-secondary w-5"></i>
                    <span className="text-on-surface-variant">Full Name:</span> <b className="text-primary">{name}</b>
                  </div>
                  <div className="py-1 border-b border-outline-variant/40">
                    <i className="fa-solid fa-user-tie text-secondary w-5"></i>
                    <span className="text-on-surface-variant">Father/Guardian:</span> <b className="text-primary">{father || '—'}</b>
                  </div>
                  <div className="py-1 border-b border-outline-variant/40">
                    <i className="fa-solid fa-cake-candles text-secondary w-5"></i>
                    <span className="text-on-surface-variant">Date of Birth:</span> <b className="text-primary">{dob || '—'}</b>
                  </div>
                  <div className="py-1 border-b border-outline-variant/40">
                    <i className="fa-solid fa-venus-mars text-secondary w-5"></i>
                    <span className="text-on-surface-variant">Gender:</span> <b className="text-primary capitalize">{gender}</b>
                  </div>
                  <div className="py-1 border-b border-outline-variant/40">
                    <i className="fa-solid fa-id-card text-secondary w-5"></i>
                    <span className="text-on-surface-variant">CNIC / B-Form:</span> <b className="text-primary">{cnic || '—'}</b>
                  </div>
                  <div className="py-1 border-b border-outline-variant/40">
                    <i className="fa-solid fa-mobile-screen text-secondary w-5"></i>
                    <span className="text-on-surface-variant">Mobile:</span> <b className="text-primary">{mobile || '—'}</b>
                  </div>
                  <div className="py-1 border-b border-outline-variant/40 sm:col-span-2">
                    <i className="fa-solid fa-house text-secondary w-5"></i>
                    <span className="text-on-surface-variant">Address:</span> <b className="text-primary">{[address, city, district].filter(Boolean).join(', ') || '—'}</b>
                  </div>
                  <div className="py-1 border-b border-outline-variant/40">
                    <i className="fa-solid fa-user-shield text-secondary w-5"></i>
                    <span className="text-on-surface-variant">Guardian:</span> <b className="text-primary">{(gname || '—') + ` (${relation})`}</b>
                  </div>
                  <div className="py-1 border-b border-outline-variant/40">
                    <i className="fa-solid fa-phone text-secondary w-5"></i>
                    <span className="text-on-surface-variant">Guardian Phone:</span> <b className="text-primary">{gphone || '—'}</b>
                  </div>
                  <div className="py-1 border-b border-outline-variant/40">
                    <i className="fa-solid fa-graduation-cap text-secondary w-5"></i>
                    <span className="text-on-surface-variant">Program:</span> <b className="text-primary">{program} • {sem}</b>
                  </div>
                  <div className="py-1 border-b border-outline-variant/40">
                    <i className="fa-solid fa-sun text-secondary w-5"></i>
                    <span className="text-on-surface-variant">Shift:</span> <b className="text-primary">{shift}</b>
                  </div>
                  <div className="py-1 border-b border-outline-variant/40 sm:col-span-2">
                    <i className="fa-solid fa-envelope text-secondary w-5"></i>
                    <span className="text-on-surface-variant">College Email:</span> <b className="text-primary">{email}</b>
                  </div>
                </div>

                <label className="flex items-start gap-2 mt-4 text-sm text-on-surface-variant cursor-pointer">
                  <input
                    id="terms"
                    type="checkbox"
                    checked={terms}
                    onChange={(e) => { setTerms(e.target.checked); clearError('terms'); }}
                    className="accent-primary w-4 h-4 mt-0.5 rounded"
                  />
                  <span>
                    I confirm that the information provided is correct and I agree to the college portal rules and privacy policy.
                  </span>
                </label>
                {errors.terms && <p className="errmsg">Please accept the terms to continue.</p>}
              </div>
            )}

            {/* Stepper Navigation Buttons */}
            <div className="flex gap-3 mt-7">
              {step > 1 && (
                <button
                  type="button"
                  onClick={handlePrev}
                  className="reg-btn-outline"
                >
                  <i className="fa-solid fa-arrow-left mr-2"></i>Back
                </button>
              )}

              {step < 4 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="reg-btn-primary flex-1"
                >
                  Next <i className="fa-solid fa-arrow-right ml-2 fa-fade"></i>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={loading}
                  className="reg-btn-primary flex-1"
                >
                  {loading ? (
                    <span>
                      <i className="fa-solid fa-circle-notch fa-spin mr-2"></i>Creating account…
                    </span>
                  ) : (
                    <span>
                      <i className="fa-solid fa-circle-check mr-2"></i>Complete Registration
                    </span>
                  )}
                </button>
              )}
            </div>

            <div className="text-sm text-on-surface-variant mt-6 text-center">
              Already registered?{' '}
              <Link to="/login" className="text-primary font-bold hover:text-secondary transition">
                <i className="fa-solid fa-right-to-bracket text-secondary mr-1"></i>Sign In
              </Link>
            </div>

            <div className="mt-4 pt-4 border-t border-outline-variant/40 text-[11px] text-on-surface-variant flex flex-wrap gap-x-4 gap-y-1">
              <span><i className="fa-solid fa-shield-halved text-secondary mr-1"></i>Secure registration</span>
              <span><i className="fa-solid fa-circle-question text-secondary mr-1"></i>Help: college office, Mon–Sat 8:00 AM – 2:00 PM</span>
            </div>

            {/* Success Celebration Overlay */}
            {isSuccess && (
              <div className="absolute inset-0 bg-white rounded-xl grid place-items-center text-center p-8 a-zoom z-50">
                <div>
                  <div className="w-24 h-24 mx-auto rounded-full bg-primary/10 border-2 border-secondary grid place-items-center" style={{ animation: 'pop .6s both' }}>
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#061B35" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path className="chk" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h2 className="text-2xl font-bold mt-5 text-primary font-headline">Registration Complete!</h2>
                  <p className="text-sm text-on-surface-variant mt-2">
                    Welcome, <b>{name}</b>. Your college student account has been created successfully.
                  </p>
                  <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
                    <button
                      type="button"
                      className="reg-btn-primary"
                      onClick={() => nav('/app')}
                    >
                      <i className="fa-solid fa-gauge text-secondary mr-2"></i>Go to Student Portal
                    </button>
                    <button
                      type="button"
                      className="reg-btn-outline"
                      onClick={() => nav('/login')}
                    >
                      <i className="fa-solid fa-right-to-bracket mr-2"></i>Sign In Again
                    </button>
                  </div>
                </div>
              </div>
            )}
          </form>
        </div>
      </div>

      <PublicFooter />

      {/* Floating Toasts */}
      <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast flex items-center gap-2 text-white text-sm px-4 py-3 rounded-xl shadow-lg pointer-events-auto border ${t.isError ? 'bg-rose-600 border-rose-400' : 'bg-primary border-secondary'
              }`}
          >
            <i className={`fa-solid ${t.icon} ${t.isError ? '' : 'text-secondary'}`}></i>
            <span>{t.msg}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
