import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { COLLEGE_CONTACT } from '../components/CollegeBrand'
import { PublicHeader, PublicFooter } from '../components/PublicShell'
import './Landing.css'

const PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${(i * 5.7 + 3) % 100}%`,
  size: 4 + (i % 8) * 1.5,
  duration: 8 + (i % 6) * 2,
  delay: (i * 0.5) % 6
}))

const FAQS = [
  {
    cat: 'Account',
    q: 'How do I get a portal account?',
    a: 'New students can use "Create an account" on the sign-in page. After registration, the college office reviews and approves your account.'
  },
  {
    cat: 'Account',
    q: 'Which email should I use to sign in?',
    a: 'Use the college email you registered with, for example name@ggcck.edu.pk. If you are unsure, contact the college office.'
  },
  {
    cat: 'Sign in',
    q: 'I forgot my password. What should I do?',
    a: 'Click "Forgot password?" on the sign-in page, or visit the college office with your ID card. The office will help you reset it. Never share your password with anyone.'
  },
  {
    cat: 'Sign in',
    q: 'Why does the portal say my password is wrong?',
    a: 'Check that Caps Lock is off and that you typed your college email correctly. Use the eye icon to view the password while typing. If it still fails, request a reset.'
  },
  {
    cat: 'Sign in',
    q: 'What does "Remember me" do?',
    a: 'It keeps you signed in on this browser. Do not use it on shared or public computers.'
  },
  {
    cat: 'Attendance',
    q: 'Where can I see my attendance?',
    a: 'After signing in, open the Attendance section. You will see your lecture-wise records and percentage. The minimum requirement is set by the college.'
  },
  {
    cat: 'Attendance',
    q: 'My attendance is marked wrong. What now?',
    a: 'Tell your subject teacher first. Attendance corrections are made by faculty or the college administration after verification.'
  },
  {
    cat: 'Coursework',
    q: 'How do I submit an assignment?',
    a: 'Open Coursework, choose the assignment shared by your teacher, upload your file and press Submit before the deadline.'
  },
  {
    cat: 'Coursework',
    q: 'Where can I find my timetable?',
    a: 'Your timetable is in the Timetable section after signing in. It shows periods, rooms and teachers for your program and section.'
  },
  {
    cat: 'Privacy',
    q: 'Who can see my information?',
    a: 'Access is role-based. Students see only their own records, faculty see their own classes and the Principal/Admin manages college records. See the Privacy Policy for details.'
  },
  {
    cat: 'Privacy',
    q: 'How do I correct my personal details?',
    a: 'Visit the college office or send us a message below. Some details need verification before they can be changed.'
  }
]

export default function Support() {
  const [scrollProgress, setScrollProgress] = useState(0)
  const [showToTop, setShowToTop] = useState(false)
  const [isOpenNow, setIsOpenNow] = useState(false)

  // Search & FAQ state
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCat, setSelectedCat] = useState('All')
  const [openFaqIndex, setOpenFaqIndex] = useState(null)

  // Ticket form state
  const [ticketForm, setTicketForm] = useState({
    name: '',
    roll: '',
    email: '',
    role: 'Student',
    topic: 'Sign-in problem',
    msg: ''
  })
  const [fieldErrors, setFieldErrors] = useState({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [ticketSuccessId, setTicketSuccessId] = useState(null)
  const [shakeForm, setShakeForm] = useState(false)
  const [toasts, setToasts] = useState([])

  const addToast = (msg, icon = 'fa-circle-check', isError = false) => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, msg, icon, isError }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3200)
  }

  // Pakistan office hours check (Mon-Sat 8:00 AM - 2:00 PM Asia/Karachi)
  useEffect(() => {
    const checkOpenStatus = () => {
      try {
        const parts = new Intl.DateTimeFormat('en-US', {
          timeZone: 'Asia/Karachi',
          weekday: 'short',
          hour: 'numeric',
          hour12: false
        }).formatToParts(new Date())

        const day = parts.find((p) => p.type === 'weekday')?.value
        const hour = parseInt(parts.find((p) => p.type === 'hour')?.value || '0', 10) % 24
        setIsOpenNow(day !== 'Sun' && hour >= 8 && hour < 14)
      } catch {
        setIsOpenNow(true)
      }
    }

    checkOpenStatus()
    const timer = setInterval(checkOpenStatus, 60000)
    return () => clearInterval(timer)
  }, [])

  // Scroll listener
  useEffect(() => {
    const handleScroll = () => {
      const h = document.documentElement
      const winScroll = document.body.scrollTop || h.scrollTop
      const height = h.scrollHeight - h.clientHeight
      const scrolled = height > 0 ? (winScroll / height) * 100 : 0
      setScrollProgress(scrolled)
      setShowToTop(winScroll > 400)
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  // Categories list
  const categories = ['All', ...new Set(FAQS.map((f) => f.cat))]

  // Filtered FAQ list
  const filteredFaqs = FAQS.filter((f) => {
    const matchesCat = selectedCat === 'All' || f.cat === selectedCat
    const q = searchQuery.toLowerCase().trim()
    const matchesQuery = !q || f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q)
    return matchesCat && matchesQuery
  })

  const toggleFaq = (idx) => {
    setOpenFaqIndex((prev) => (prev === idx ? null : idx))
  }

  // Ticket form submission
  const handleTicketSubmit = (e) => {
    e.preventDefault()
    const errors = {}

    if (ticketForm.name.trim().length < 3) {
      errors.name = 'Please enter your name (min. 3 characters).'
    }
    if (!/^\S+@\S+\.\S+$/.test(ticketForm.email)) {
      errors.email = 'Enter a valid email address.'
    }
    if (ticketForm.msg.trim().length < 10) {
      errors.msg = 'Please write at least 10 characters.'
    }

    setFieldErrors(errors)

    if (Object.keys(errors).length > 0) {
      setShakeForm(true)
      setTimeout(() => setShakeForm(false), 500)
      addToast('Please fix the highlighted fields', 'fa-circle-exclamation', true)
      return
    }

    setIsSubmitting(true)
    setTimeout(() => {
      const generatedId = '#GGCC-' + Math.floor(1000 + Math.random() * 9000)
      setTicketSuccessId(generatedId)
      setIsSubmitting(false)
      addToast('Message sent (demo)', 'fa-circle-check', false)
    }, 1200)
  }

  const handleResetTicket = () => {
    setTicketSuccessId(null)
    setTicketForm({
      name: '',
      roll: '',
      email: '',
      role: 'Student',
      topic: 'Sign-in problem',
      msg: ''
    })
    setFieldErrors({})
  }

  return (
    <div className="support-page bg-surface-container-low text-on-surface min-h-screen flex flex-col">
      {/* Scroll progress bar */}
      <div
        className="fixed top-0 left-0 h-1 bg-secondary z-[60] transition-all duration-150"
        style={{ width: `${scrollProgress}%` }}
      />

      <PublicHeader active="support" />

      {/* Hero */}
      <section className="stitch-grad-anim text-white relative overflow-hidden">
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
        <div className="absolute -top-24 -right-24 w-80 h-80 bg-secondary/15 blur-3xl a-blob pointer-events-none"></div>
        <i className="fa-solid fa-headset absolute top-8 right-[12%] text-7xl text-white/10 a-float pointer-events-none"></i>
        <i
          className="fa-solid fa-comments absolute bottom-6 right-[30%] text-5xl text-white/10 a-float pointer-events-none"
          style={{ animationDelay: '1.5s' }}
        ></i>

        <div className="relative max-w-7xl mx-auto px-4 md:px-6 py-14 md:py-16">
          <span className="inline-flex items-center gap-2 px-3 py-1 bg-primary-container/90 rounded-full text-xs font-semibold border border-secondary/50 text-secondary">
            <i className="fa-solid fa-headset"></i>HELP &amp; SUPPORT
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold mt-4 leading-tight font-display">
            How can we <span className="stitch-text-gold-shimmer">help you?</span>
          </h1>
          <p className="mt-3 text-on-primary/85 max-w-2xl">
            Trouble signing in or using the portal? Find quick answers below or contact the college office.
          </p>
          <div className="mt-6 max-w-xl relative">
            <i className="fa-solid fa-magnifying-glass absolute left-4 top-4 text-primary"></i>
            <input
              id="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search help topics… e.g. password, attendance"
              className="w-full rounded-full pl-11 pr-4 py-3.5 text-primary shadow-lg focus:outline-none focus:ring-4 focus:ring-secondary/50 bg-white text-sm"
            />
          </div>
        </div>
      </section>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 md:px-6 py-12 space-y-14">
        {/* Contact cards */}
        <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="stitch-card p-6 hover:-translate-y-1">
            <div className="w-12 h-12 rounded-xl bg-primary text-secondary grid place-items-center text-lg shadow-sm">
              <i className="fa-solid fa-location-dot"></i>
            </div>
            <div className="font-bold text-primary mt-3 font-headline">Visit the office</div>
            <p className="text-sm text-on-surface-variant mt-1">
              Govt. Graduate College of Commerce, Kamoke, District Gujranwala, Punjab
            </p>
            <a
              target="_blank"
              rel="noopener noreferrer"
              href="https://www.google.com/maps/search/?api=1&query=Govt.+Graduate+College+of+Commerce+Kamoke"
              className="text-sm text-primary font-semibold mt-2 inline-flex items-center gap-1.5 hover:text-secondary transition"
            >
              Get directions <i className="fa-solid fa-arrow-right text-xs text-secondary"></i>
            </a>
          </div>

          <div className="stitch-card p-6 hover:-translate-y-1">
            <div className="w-12 h-12 rounded-xl bg-primary text-secondary grid place-items-center text-lg shadow-sm">
              <i className="fa-solid fa-phone"></i>
            </div>
            <div className="font-bold text-primary mt-3 font-headline">Call us</div>
            <p className="text-sm text-on-surface-variant mt-1">
              <a href={COLLEGE_CONTACT.phoneHref} className="text-primary font-semibold hover:text-secondary transition">
                {COLLEGE_CONTACT.phone}
              </a>
              <br />
              <span className="text-xs text-on-surface-variant">Official Admission &amp; Principal Desk</span>
            </p>
          </div>

          <div className="stitch-card p-6 hover:-translate-y-1">
            <div className="w-12 h-12 rounded-xl bg-primary text-secondary grid place-items-center text-lg shadow-sm">
              <i className="fa-solid fa-envelope"></i>
            </div>
            <div className="font-bold text-primary mt-3 font-headline">Email</div>
            <p className="text-sm text-on-surface-variant mt-1 break-all">
              <a href={`mailto:${COLLEGE_CONTACT.email}`} className="text-primary font-semibold hover:text-secondary transition">
                {COLLEGE_CONTACT.email}
              </a>
              <br />
              <span className="text-xs text-on-surface-variant">Official College Email</span>
            </p>
          </div>

          <div className="stitch-card p-6 hover:-translate-y-1">
            <div className="w-12 h-12 rounded-xl bg-primary text-secondary grid place-items-center text-lg shadow-sm">
              <i className="fa-solid fa-clock"></i>
            </div>
            <div className="font-bold text-primary mt-3 font-headline">Office hours</div>
            <p className="text-sm text-on-surface-variant mt-1">
              Mon–Sat, 8:00 AM – 2:00 PM<br />
              Sunday closed
            </p>
            <div
              className={`mt-2.5 inline-flex items-center gap-2 text-xs font-semibold px-2.5 py-1 rounded-full ${
                isOpenNow ? 'bg-primary text-secondary' : 'bg-rose-50 text-rose-700'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${isOpenNow ? 'bg-secondary animate-pulse' : 'bg-rose-500'}`}
              ></span>
              {isOpenNow ? 'Open now' : 'Closed now'}
            </div>
          </div>
        </section>

        {/* Quick fixes */}
        <section>
          <div className="text-center flex flex-col items-center gap-1.5">
            <span className="text-primary font-semibold text-xs tracking-wider uppercase">
              <i className="fa-solid fa-bolt text-secondary mr-1.5"></i>QUICK FIXES
            </span>
            <h2 className="font-headline text-2xl sm:text-3xl font-bold text-primary uppercase tracking-wide">
              Common problems
            </h2>
            <div className="w-14 h-0.5 bg-secondary mt-1" aria-hidden="true"></div>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-8">
            <div className="stitch-card p-6 hover:-translate-y-1">
              <div className="w-12 h-12 rounded-xl bg-primary text-secondary grid place-items-center text-lg shadow-sm">
                <i className="fa-solid fa-right-to-bracket"></i>
              </div>
              <div className="font-bold text-primary mt-3 font-headline">I can't sign in</div>
              <ol className="text-sm text-on-surface-variant mt-2 space-y-1.5 list-decimal ml-4">
                <li>Check your college email is spelled correctly.</li>
                <li>Turn off Caps Lock and retype the password.</li>
                <li>Still stuck? Use "Forgot password?".</li>
              </ol>
            </div>

            <div className="stitch-card p-6 hover:-translate-y-1">
              <div className="w-12 h-12 rounded-xl bg-primary text-secondary grid place-items-center text-lg shadow-sm">
                <i className="fa-solid fa-key"></i>
              </div>
              <div className="font-bold text-primary mt-3 font-headline">I forgot my password</div>
              <ol className="text-sm text-on-surface-variant mt-2 space-y-1.5 list-decimal ml-4">
                <li>Click "Forgot password?" on the sign-in page.</li>
                <li>Or visit the college office with your ID card.</li>
                <li>The office will help you reset it.</li>
              </ol>
            </div>

            <div className="stitch-card p-6 hover:-translate-y-1">
              <div className="w-12 h-12 rounded-xl bg-primary text-secondary grid place-items-center text-lg shadow-sm">
                <i className="fa-solid fa-user-clock"></i>
              </div>
              <div className="font-bold text-primary mt-3 font-headline">Account not approved yet</div>
              <ol className="text-sm text-on-surface-variant mt-2 space-y-1.5 list-decimal ml-4">
                <li>New accounts are approved by the college office.</li>
                <li>Carry your documents and fee receipt.</li>
                <li>Wait for confirmation, then sign in.</li>
              </ol>
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section id="faq">
          <div className="text-center flex flex-col items-center gap-1.5">
            <span className="text-primary font-semibold text-xs tracking-wider uppercase">
              <i className="fa-solid fa-circle-question text-secondary mr-1.5"></i>FAQ
            </span>
            <h2 className="font-headline text-2xl sm:text-3xl font-bold text-primary uppercase tracking-wide">
              Frequently asked questions
            </h2>
            <div className="w-14 h-0.5 bg-secondary mt-1" aria-hidden="true"></div>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setSelectedCat(c)}
                className={`stitch-pill-hover px-4 py-2 rounded-full border text-sm font-semibold transition ${
                  selectedCat === c
                    ? 'bg-primary text-on-primary border-primary shadow-[inset_0_-3px_0_#E8B52D]'
                    : 'bg-white text-primary border-outline-variant hover:border-secondary'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="mt-8 max-w-3xl mx-auto space-y-3">
            {filteredFaqs.map((f, i) => {
              const isOpen = openFaqIndex === i
              return (
                <div
                  key={i}
                  className={`stitch-card overflow-hidden transition ${isOpen ? 'border-secondary' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => toggleFaq(i)}
                    className="w-full flex justify-between items-center gap-3 p-4 text-left font-semibold text-sm text-primary hover:bg-surface-container-low transition"
                  >
                    <span className="flex items-center gap-2.5">
                      <i className="fa-solid fa-circle-question text-secondary"></i>
                      {f.q}
                    </span>
                    <i
                      className={`fa-solid fa-chevron-down text-primary text-xs transition-transform duration-300 ${
                        isOpen ? 'rotate-180 text-secondary' : ''
                      }`}
                    ></i>
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 text-sm text-on-surface-variant leading-relaxed border-t border-outline-variant/40 pt-3">
                      <span className="inline-block text-[10px] font-bold bg-primary text-secondary px-2.5 py-0.5 rounded-full mb-2">
                        {f.cat}
                      </span>
                      <br />
                      {f.a}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {filteredFaqs.length === 0 && (
            <p className="text-center text-on-surface-variant mt-6 text-sm">
              <i className="fa-solid fa-face-frown text-secondary mr-1"></i>No matching topics. Try different words or send us a message below.
            </p>
          )}
        </section>

        {/* Ticket Form Section */}
        <section id="contact" className="grid lg:grid-cols-5 gap-8 items-start">
          <div className="lg:col-span-2">
            <span className="text-primary font-semibold text-xs tracking-wider uppercase">
              <i className="fa-solid fa-paper-plane text-secondary mr-1.5"></i>STILL NEED HELP?
            </span>
            <h2 className="font-headline text-2xl sm:text-3xl font-bold mt-1 text-primary">Send us a message</h2>
            <p className="text-on-surface-variant mt-3 text-sm leading-relaxed">
              Describe your problem and the college office will get back to you. For urgent matters please visit the office during working hours.
            </p>
            <div className="mt-5 space-y-3 text-sm text-on-surface-variant">
              <div className="flex gap-3">
                <i className="fa-solid fa-circle-check text-secondary mt-1"></i>
                Include your roll number so we can find your account quickly.
              </div>
              <div className="flex gap-3">
                <i className="fa-solid fa-circle-check text-secondary mt-1"></i>
                Never write your password in the message.
              </div>
              <div className="flex gap-3">
                <i className="fa-solid fa-circle-check text-secondary mt-1"></i>
                Replies are usually sent within working days.
              </div>
            </div>
          </div>

          <div className="lg:col-span-3 relative">
            <form
              onSubmit={handleTicketSubmit}
              className={`stitch-card p-6 sm:p-8 relative ${
                shakeForm ? 'a-shake' : ''
              }`}
              noValidate
            >
              <div className="grid sm:grid-cols-2 gap-4">
                {/* Full name */}
                <div>
                  <label className="block text-xs font-semibold text-primary mb-1">Full Name *</label>
                  <div className="relative">
                    <i className="fa-solid fa-user absolute top-3.5 left-3.5 text-slate-400 text-xs"></i>
                    <input
                      value={ticketForm.name}
                      onChange={(e) => setTicketForm({ ...ticketForm, name: e.target.value })}
                      className={`w-full border rounded-lg pl-9 pr-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 transition ${
                        fieldErrors.name
                          ? 'border-rose-400 focus:ring-rose-200'
                          : 'border-outline-variant focus:border-primary focus:ring-secondary/35'
                      }`}
                      placeholder="e.g. Muhammad Ali"
                    />
                  </div>
                  {fieldErrors.name && (
                    <p className="text-xs text-rose-600 mt-1">{fieldErrors.name}</p>
                  )}
                </div>

                {/* Roll number */}
                <div>
                  <label className="block text-xs font-semibold text-primary mb-1">Roll Number</label>
                  <div className="relative">
                    <i className="fa-solid fa-hashtag absolute top-3.5 left-3.5 text-slate-400 text-xs"></i>
                    <input
                      value={ticketForm.roll}
                      onChange={(e) => setTicketForm({ ...ticketForm, roll: e.target.value })}
                      className="w-full border border-outline-variant rounded-lg pl-9 pr-3 py-2.5 text-sm bg-white focus:border-primary focus:ring-2 focus:ring-secondary/35 outline-none transition"
                      placeholder="e.g. COM-2025-001"
                    />
                  </div>
                </div>

                {/* Email */}
                <div>
                  <label className="block text-xs font-semibold text-primary mb-1">Email *</label>
                  <div className="relative">
                    <i className="fa-solid fa-envelope absolute top-3.5 left-3.5 text-slate-400 text-xs"></i>
                    <input
                      type="email"
                      value={ticketForm.email}
                      onChange={(e) => setTicketForm({ ...ticketForm, email: e.target.value })}
                      className={`w-full border rounded-lg pl-9 pr-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 transition ${
                        fieldErrors.email
                          ? 'border-rose-400 focus:ring-rose-200'
                          : 'border-outline-variant focus:border-primary focus:ring-secondary/35'
                      }`}
                      placeholder="name@ggcck.edu.pk"
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="text-xs text-rose-600 mt-1">{fieldErrors.email}</p>
                  )}
                </div>

                {/* Role */}
                <div>
                  <label className="block text-xs font-semibold text-primary mb-1">I am a</label>
                  <div className="relative">
                    <i className="fa-solid fa-user-tag absolute top-3.5 left-3.5 text-slate-400 text-xs"></i>
                    <select
                      value={ticketForm.role}
                      onChange={(e) => setTicketForm({ ...ticketForm, role: e.target.value })}
                      className="w-full border border-outline-variant rounded-lg pl-9 pr-3 py-2.5 text-sm bg-white focus:border-primary focus:ring-2 focus:ring-secondary/35 outline-none transition"
                    >
                      <option>Student</option>
                      <option>Faculty</option>
                      <option>Staff</option>
                      <option>Parent / Guardian</option>
                    </select>
                  </div>
                </div>

                {/* Topic */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-primary mb-1">Topic</label>
                  <div className="relative">
                    <i className="fa-solid fa-list absolute top-3.5 left-3.5 text-slate-400 text-xs"></i>
                    <select
                      value={ticketForm.topic}
                      onChange={(e) => setTicketForm({ ...ticketForm, topic: e.target.value })}
                      className="w-full border border-outline-variant rounded-lg pl-9 pr-3 py-2.5 text-sm bg-white focus:border-primary focus:ring-2 focus:ring-secondary/35 outline-none transition"
                    >
                      <option>Sign-in problem</option>
                      <option>Forgot password</option>
                      <option>Account approval</option>
                      <option>Attendance issue</option>
                      <option>Assignment / coursework</option>
                      <option>Wrong personal details</option>
                      <option>Other</option>
                    </select>
                  </div>
                </div>

                {/* Message */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-primary mb-1">Message *</label>
                  <div className="relative">
                    <i className="fa-solid fa-message absolute top-3.5 left-3.5 text-slate-400 text-xs"></i>
                    <textarea
                      value={ticketForm.msg}
                      onChange={(e) => setTicketForm({ ...ticketForm, msg: e.target.value })}
                      maxLength={600}
                      rows={4}
                      placeholder="Describe your problem…"
                      className={`w-full border rounded-lg pl-9 pr-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 transition ${
                        fieldErrors.msg
                          ? 'border-rose-400 focus:ring-rose-200'
                          : 'border-outline-variant focus:border-primary focus:ring-secondary/35'
                      }`}
                    />
                  </div>
                  <div className="flex justify-between items-center mt-1">
                    {fieldErrors.msg ? (
                      <p className="text-xs text-rose-600">{fieldErrors.msg}</p>
                    ) : <span />}
                    <span className="text-[11px] text-on-surface-variant ml-auto">
                      {ticketForm.msg.length} / 600
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="stitch-shimmer w-full mt-5 bg-primary hover:bg-primary-container text-on-primary font-semibold py-3 rounded-lg border border-primary hover:border-secondary shadow-md transition disabled:opacity-75 flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <i className="fa-solid fa-circle-notch fa-spin text-secondary"></i>
                    <span>Sending…</span>
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-paper-plane text-secondary"></i>
                    <span>Send Message</span>
                  </>
                )}
              </button>

              <p className="text-[11px] text-on-surface-variant mt-3 text-center">
                <i className="fa-solid fa-lock text-secondary mr-1"></i>Your details are used only to reply to your request. See our{' '}
                <Link to="/privacy" className="text-primary font-semibold hover:underline">
                  Privacy Policy
                </Link>
                .
              </p>
            </form>

            {/* Success Overlay */}
            {ticketSuccessId && (
              <div className="absolute inset-0 bg-white/95 backdrop-blur rounded-xl grid place-items-center text-center p-8 a-zoom border border-secondary shadow-xl z-20">
                <div>
                  <div className="w-20 h-20 mx-auto rounded-full bg-primary text-secondary text-3xl grid place-items-center shadow-inner border-2 border-secondary">
                    <i className="fa-solid fa-check"></i>
                  </div>
                  <h3 className="text-xl font-bold mt-4 text-primary font-headline">Message sent!</h3>
                  <p className="text-sm text-on-surface-variant mt-2">
                    Ticket <b className="font-mono text-primary">{ticketSuccessId}</b> (demo). The college office will contact you soon.
                  </p>
                  <button
                    type="button"
                    onClick={handleResetTicket}
                    className="mt-5 bg-primary hover:bg-primary-container text-on-primary font-semibold text-sm px-5 py-2.5 rounded-lg border border-primary hover:border-secondary shadow transition inline-flex items-center gap-2"
                  >
                    <i className="fa-solid fa-rotate-left text-secondary"></i>Send another
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Back to sign in banner */}
        <section className="text-center">
          <div className="stitch-grad-anim text-white rounded-xl p-8 border border-secondary/40 shadow-lg">
            <i className="fa-solid fa-shield-halved text-3xl text-secondary a-float"></i>
            <p className="mt-3 font-semibold text-on-primary">
              Access is role-based. Never share your password with anyone.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                to="/login"
                className="stitch-shimmer bg-secondary hover:bg-secondary-container text-on-secondary font-bold text-sm px-5 py-2.5 rounded-lg shadow transition inline-flex items-center gap-2"
              >
                <i className="fa-solid fa-right-to-bracket"></i>Back to Sign In
              </Link>
              <Link
                to="/privacy"
                className="px-5 py-2.5 rounded-lg border border-white/40 text-on-primary font-semibold text-sm hover:border-secondary hover:text-secondary transition inline-flex items-center gap-2"
              >
                <i className="fa-solid fa-lock text-secondary"></i>Privacy Policy
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />

      {/* Back to top button */}
      <button
        className={`fixed bottom-6 right-6 w-12 h-12 rounded-full bg-primary text-secondary border-2 border-secondary shadow-lg z-50 grid place-items-center transition-all duration-300 ${
          showToTop ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        aria-label="Back to top"
      >
        <i className="fa-solid fa-arrow-up"></i>
      </button>

      {/* Toast notifications */}
      <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center gap-2 text-white text-sm px-4 py-3 rounded-xl shadow-lg border transition-all ${
              t.isError ? 'bg-rose-600 border-rose-400' : 'bg-primary border-secondary'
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
