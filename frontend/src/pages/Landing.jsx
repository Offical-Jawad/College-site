import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { CollegeLogo, PrincipalPhoto, PRINCIPAL_INFO, COLLEGE_CONTACT } from '../components/CollegeBrand'
import './Landing.css'
import './LandingEnhancement.css'

export default function Landing() {
  const [activeTab, setActiveTab] = useState('t1')
  const [openFaqs, setOpenFaqs] = useState({ 0: true })
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [scrollProgress, setScrollProgress] = useState(0)
  const [showToTop, setShowToTop] = useState(false)
  const [toastMsg, setToastMsg] = useState('')
  const [counts, setCounts] = useState({ programs: 0, semesters: 0, shifts: 0, roles: 0 })

  // Scroll observer for animations
  useEffect(() => {
    const handleScroll = () => {
      const h = document.documentElement
      const winScroll = document.body.scrollTop || h.scrollTop
      const height = h.scrollHeight - h.clientHeight
      const scrolled = height > 0 ? (winScroll / height) * 100 : 0
      setScrollProgress(scrolled)
      setShowToTop(winScroll > 400)
    }

    window.addEventListener('scroll', handleScroll)

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('show')
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.12 }
    )

    document.querySelectorAll('.reveal, .reveal-left, .reveal-right').forEach((el) => {
      observer.observe(el)
    })

    // Counters animation
    let step = 0
    const timer = setInterval(() => {
      step += 1
      setCounts({
        programs: Math.min(5, step),
        semesters: Math.min(8, step * 2),
        shifts: Math.min(2, Math.ceil(step / 2)),
        roles: Math.min(4, step),
      })
      if (step >= 5) clearInterval(timer)
    }, 150)

    return () => {
      window.removeEventListener('scroll', handleScroll)
      observer.disconnect()
      clearInterval(timer)
    }
  }, [])

  const toggleFaq = (index) => {
    setOpenFaqs((prev) => ({ ...prev, [index]: !prev[index] }))
  }

  const showToast = (msg) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(''), 3500)
  }

  const handleContactSubmit = (e) => {
    e.preventDefault()
    e.target.reset()
    showToast('Thank you! Your message has been sent successfully.')
  }

  return (
    <div className="landing-page bg-slate-50 text-slate-800 min-h-screen">
      {/* Scroll progress bar */}
      <div
        id="progress"
        className="fixed top-0 left-0 h-1 bg-emerald-600 z-[70] transition-all duration-75"
        style={{ width: `${scrollProgress}%` }}
      />

      {/* Top info bar */}
      <div className="bg-emerald-900 text-emerald-50 text-xs">
        <div className="max-w-7xl mx-auto px-6 py-2 flex flex-wrap gap-x-6 gap-y-1 items-center">
          <span>
            <i className="fa-solid fa-location-dot fa-beat-fade mr-1.5 text-emerald-400"></i>
            Kamoke, District Gujranwala, Punjab
          </span>
          <span>
            <i className="fa-solid fa-clock mr-1.5 text-emerald-400"></i>
            Mon – Sat • 8:00 AM – 2:00 PM
          </span>
          <span className="ml-auto hidden sm:inline-flex items-center">
            <i className="fa-solid fa-building-columns mr-1.5 text-emerald-400"></i>
            Higher Education Department, Govt. of the Punjab
          </span>
        </div>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <a href="#home" className="flex items-center gap-3">
            <CollegeLogo className="w-12 h-12 rounded-xl shadow-md border border-emerald-100 a-ripple" />
            <div>
              <div className="font-bold leading-tight text-slate-900">Govt. Graduate College of Commerce</div>
              <div className="text-xs text-slate-500">Kamoke, Gujranwala • Student Portal</div>
            </div>
          </a>

          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="text-sm font-medium text-slate-600 hover:text-emerald-700 px-3 py-2 rounded-lg transition"
            >
              <i className="fa-solid fa-right-to-bracket mr-1.5"></i>Sign In
            </Link>
            <Link
              to="/register"
              className="landing-btn-primary text-sm hidden sm:inline-flex"
            >
              <i className="fa-solid fa-user-graduate mr-1.5"></i>Student Portal
            </Link>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden text-xl text-slate-700 p-2"
              aria-label="Toggle menu"
            >
              <i className={`fa-solid ${mobileMenuOpen ? 'fa-xmark' : 'fa-bars'}`}></i>
            </button>
          </div>
        </div>

        {/* Mobile dropdown */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t px-6 py-4 flex flex-col gap-3 text-sm bg-white shadow-lg animate-fadeIn">
            <a onClick={() => setMobileMenuOpen(false)} href="#about" className="py-1 text-slate-700 hover:text-emerald-700">About</a>
            <a onClick={() => setMobileMenuOpen(false)} href="#programs" className="py-1 text-slate-700 hover:text-emerald-700">Programs</a>
            <a onClick={() => setMobileMenuOpen(false)} href="#modules" className="py-1 text-slate-700 hover:text-emerald-700">Modules</a>
            <a onClick={() => setMobileMenuOpen(false)} href="#facilities" className="py-1 text-slate-700 hover:text-emerald-700">Facilities</a>
            <a onClick={() => setMobileMenuOpen(false)} href="#notices" className="py-1 text-slate-700 hover:text-emerald-700">Notices</a>
            <a onClick={() => setMobileMenuOpen(false)} href="#admission" className="py-1 text-slate-700 hover:text-emerald-700">Admissions</a>
            <a onClick={() => setMobileMenuOpen(false)} href="#faq" className="py-1 text-slate-700 hover:text-emerald-700">FAQ</a>
            <a onClick={() => setMobileMenuOpen(false)} href="#contact" className="py-1 text-slate-700 hover:text-emerald-700">Contact</a>
            <Link
              to="/register"
              className="landing-btn-primary text-sm mt-2 text-center"
              onClick={() => setMobileMenuOpen(false)}
            >
              <i className="fa-solid fa-user-graduate mr-1.5"></i>Open Student Portal
            </Link>
          </div>
        )}
      </header>

      {/* Notice marquee */}
      <div className="bg-amber-50 border-b border-amber-200 overflow-hidden marquee-wrap">
        <div className="max-w-7xl mx-auto flex items-center">
          <span className="bg-amber-500 text-white text-xs font-bold px-3 py-2 shrink-0 flex items-center">
            <i className="fa-solid fa-bullhorn fa-shake mr-1.5"></i> LATEST
          </span>
          <div className="overflow-hidden flex-1">
            <div className="marquee-track text-sm text-amber-900 py-2">
              <span className="mx-8">
                <i className="fa-solid fa-circle-info mr-1.5"></i> Admissions open for BSIT &amp; ADP Commerce (UOG), I.Com (BISE Gujranwala), D.Com &amp; DIT (PBTE Lahore)
              </span>
              <span className="mx-8">
                <i className="fa-solid fa-calendar-check mr-1.5"></i> Attendance minimum requirement: 75%
              </span>
              <span className="mx-8">
                <i className="fa-solid fa-file-pen mr-1.5"></i> Daily lecture attendance tracked live on the portal
              </span>
              <span className="mx-8">
                <i className="fa-solid fa-id-card mr-1.5"></i> Students must carry their college ID card on campus
              </span>
              <span className="mx-8">
                <i className="fa-solid fa-circle-info mr-1.5"></i> Admissions open for BSIT &amp; ADP Commerce (UOG), I.Com (BISE Gujranwala), D.Com &amp; DIT (PBTE Lahore)
              </span>
              <span className="mx-8">
                <i className="fa-solid fa-calendar-check mr-1.5"></i> Attendance minimum requirement: 75%
              </span>
              <span className="mx-8">
                <i className="fa-solid fa-file-pen mr-1.5"></i> Daily lecture attendance tracked live on the portal
              </span>
              <span className="mx-8">
                <i className="fa-solid fa-id-card mr-1.5"></i> Students must carry their college ID card on campus
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Hero */}
      <section id="home" className="relative overflow-hidden px-6 lg:px-12 pt-14 lg:pt-24 pb-20 max-w-7xl mx-auto">
        <div className="absolute -top-10 -right-10 w-72 h-72 bg-emerald-200/50 a-blob blur-2xl -z-10 pointer-events-none"></div>
        <div className="absolute bottom-0 -left-10 w-64 h-64 bg-teal-200/40 a-blob blur-2xl -z-10 pointer-events-none"></div>
        <i className="fa-solid fa-graduation-cap text-emerald-200 text-8xl absolute top-10 right-1/3 a-float -z-10 pointer-events-none"></i>
        <i className="fa-solid fa-book-open text-emerald-100 text-7xl absolute bottom-10 right-10 a-tilt -z-10 pointer-events-none"></i>
        <i className="fa-solid fa-calculator text-teal-100 text-6xl absolute top-1/2 left-4 a-float -z-10 pointer-events-none"></i>

        <div className="grid lg:grid-cols-2 gap-12 items-center">
          <div className="a-fadeleft">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-full text-xs font-semibold">
              <i className="fa-solid fa-wand-magic-sparkles fa-beat"></i> Higher Education Department Punjab
            </div>
            <h1 className="mt-5 text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.08] tracking-tight text-slate-900">
              Govt. Graduate College of Commerce <span className="text-emerald-700">Kamoke</span>
            </h1>
            <p className="mt-4 text-lg font-semibold text-emerald-800">
              <span className="typewriter">Learn • Account • Lead — Commerce Education</span>
            </p>
            <p className="mt-4 text-slate-600 text-lg max-w-xl leading-relaxed">
              Official student and academic management portal for BSIT &amp; ADP Commerce (UOG), I.Com (BISE Gujranwala), and D.Com &amp; DIT (Punjab Board of Technical Education, Lahore). Admissions, attendance, timetable, and campus notices.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/login" className="landing-btn-primary">
                <i className="fa-solid fa-right-to-bracket mr-2"></i>Sign In to Portal{' '}
                <i className="fa-solid fa-arrow-right fa-fade ml-2"></i>
              </Link>
              <Link to="/register" className="landing-btn-outline">
                <i className="fa-solid fa-user-plus mr-2"></i>New Student Registration
              </Link>
            </div>
            <div className="mt-8 flex items-center gap-3 text-xs text-slate-500">
              <i className="fa-solid fa-shield-halved text-emerald-600 text-base"></i>
              Role-based access control for Principal, Faculty, Staff and Students
            </div>
          </div>

          <div className="a-faderight">
            <div className="card p-6 lg:p-8 shadow-lg bg-white">
              <div className="mb-4 pb-3 border-b border-slate-100 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-400 uppercase font-semibold">Campus Overview</div>
                  <div className="font-bold text-slate-900 text-lg">Academic Programs</div>
                </div>
                <span className="text-xs bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-full font-medium shrink-0">
                  <i className="fa-solid fa-link mr-1"></i>UOG • BISE • PBTE
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 hover:bg-emerald-50/70 transition">
                  <i className="fa-solid fa-laptop-code text-emerald-700 fa-bounce mb-1"></i>
                  <div className="font-bold text-emerald-800 text-sm">BSIT</div>
                  <div className="text-xs text-slate-500 mt-0.5">4-Year Degree • 8 Semesters • UOG</div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 hover:bg-emerald-50/70 transition">
                  <i className="fa-solid fa-scroll text-emerald-700 fa-beat mb-1"></i>
                  <div className="font-bold text-emerald-800 text-sm">ADP Commerce</div>
                  <div className="text-xs text-slate-500 mt-0.5">2-Year Associate • 4 Semesters • UOG</div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 hover:bg-emerald-50/70 transition">
                  <i className="fa-solid fa-book-open-reader text-emerald-700 fa-flip mb-1"></i>
                  <div className="font-bold text-emerald-800 text-sm">I.Com</div>
                  <div className="text-xs text-slate-500 mt-0.5">1st &amp; 2nd Year • BISE Gujranwala</div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 hover:bg-emerald-50/70 transition">
                  <i className="fa-solid fa-briefcase text-emerald-700 fa-shake mb-1"></i>
                  <div className="font-bold text-emerald-800 text-sm">D.Com</div>
                  <div className="text-xs text-slate-500 mt-0.5">Part 1 &amp; 2 • PBTE Lahore</div>
                </div>
                <div className="col-span-2 p-3.5 rounded-xl bg-slate-50 border border-slate-100 hover:bg-emerald-50/70 transition flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-emerald-800 text-sm">
                      <i className="fa-solid fa-microchip text-emerald-700 mr-1.5"></i>DIT (Diploma in Information Technology)
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">1-Year Technical Diploma • Punjab Board of Technical Education, Lahore</div>
                  </div>
                  <span className="text-[11px] font-semibold bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full shrink-0">PBTE Lahore</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="grad-anim text-white shadow-inner">
        <div className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
          <div className="reveal">
            <i className="fa-solid fa-user-graduate text-3xl mb-2 fa-bounce"></i>
            <div className="text-4xl font-extrabold">{counts.programs}</div>
            <div className="text-sm opacity-90 mt-1">Academic Programs</div>
          </div>
          <div className="reveal">
            <i className="fa-solid fa-layer-group text-3xl mb-2 fa-beat"></i>
            <div className="text-4xl font-extrabold">{counts.semesters}</div>
            <div className="text-sm opacity-90 mt-1">Semesters (BS)</div>
          </div>
          <div className="reveal">
            <i className="fa-solid fa-sun text-3xl mb-2 fa-spin" style={{ animationDuration: '6s' }}></i>
            <div className="text-4xl font-extrabold">{counts.shifts}</div>
            <div className="text-sm opacity-90 mt-1">Shifts: Morning / Evening</div>
          </div>
          <div className="reveal">
            <i className="fa-solid fa-user-shield text-3xl mb-2 fa-fade"></i>
            <div className="text-4xl font-extrabold">{counts.roles}</div>
            <div className="text-sm opacity-90 mt-1">Portal Roles</div>
          </div>
        </div>
      </section>

      {/* About */}
      <section id="about" className="px-6 lg:px-12 py-20 max-w-7xl mx-auto">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          <div className="reveal-left">
            <span className="text-emerald-700 font-semibold text-sm tracking-wide">
              <i className="fa-solid fa-circle-info mr-1.5"></i>ABOUT THE COLLEGE
            </span>
            <h2 className="text-3xl font-bold mt-2 text-slate-900 leading-tight">
              A premier public-sector college for commerce & business education
            </h2>
            <p className="mt-4 text-slate-600 leading-relaxed">
              Govt. Graduate College of Commerce, Kamoke is a public-sector institution in Kamoke, Gujranwala District, operating under the Higher Education Department, Government of the Punjab. The college offers BSIT and ADP Commerce affiliated with the University of Gujrat (UOG), Intermediate in Commerce (I.Com) affiliated with BISE Gujranwala, and technical/commerce diplomas (DIT &amp; D.Com) affiliated with the Punjab Board of Technical Education (PBTE), Lahore.
            </p>
            <p className="mt-3 text-slate-600 leading-relaxed">
              This portal digitises daily academic operations: student records, lecture attendance, timetables, coursework and official notices, all in one secure place.
            </p>
            <div className="mt-6 grid sm:grid-cols-2 gap-4">
              <div className="flex gap-3 items-start">
                <span className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-700 grid place-items-center shrink-0 shadow-sm">
                  <i className="fa-solid fa-eye"></i>
                </span>
                <div>
                  <div className="font-semibold text-slate-900">Vision</div>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Produce skilled, ethical commerce graduates ready for industry and higher study.
                  </p>
                </div>
              </div>
              <div className="flex gap-3 items-start">
                <span className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-700 grid place-items-center shrink-0 shadow-sm">
                  <i className="fa-solid fa-bullseye"></i>
                </span>
                <div>
                  <div className="font-semibold text-slate-900">Mission</div>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Quality, affordable and accessible education with modern, transparent administration.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="reveal-right grid grid-cols-2 gap-4">
            <div className="card p-5 text-center">
              <i className="fa-solid fa-landmark text-3xl text-emerald-700 a-float"></i>
              <div className="font-semibold mt-3 text-slate-900">Public Sector</div>
              <div className="text-xs text-slate-500">Govt. of the Punjab • Kamoke</div>
            </div>
            <div className="card p-5 text-center mt-6">
              <i className="fa-solid fa-award text-3xl text-emerald-700 a-tilt"></i>
              <div className="font-semibold mt-3 text-slate-900">UOG Affiliated</div>
              <div className="text-xs text-slate-500">BSIT &amp; ADP Commerce</div>
            </div>
            <div className="card p-5 text-center">
              <i className="fa-solid fa-school text-3xl text-emerald-700 a-float"></i>
              <div className="font-semibold mt-3 text-slate-900">BISE Gujranwala</div>
              <div className="text-xs text-slate-500">I.Com (Intermediate)</div>
            </div>
            <div className="card p-5 text-center mt-6">
              <i className="fa-solid fa-microchip text-3xl text-emerald-700 a-tilt"></i>
              <div className="font-semibold mt-3 text-slate-900">PBTE Lahore</div>
              <div className="text-xs text-slate-500">D.Com &amp; DIT Programs</div>
            </div>
          </div>
        </div>
      </section>

      {/* Principal's Message */}
      <section id="principal" className="px-6 lg:px-12 pb-20 max-w-7xl mx-auto">
        <div className="card p-6 sm:p-10 bg-white border border-emerald-100 shadow-lg relative overflow-hidden reveal">
          <div className="flex flex-col md:flex-row items-center gap-8">
            <div className="relative shrink-0">
              <div className="w-44 h-44 sm:w-52 sm:h-52 rounded-2xl overflow-hidden border-4 border-emerald-100 shadow-md bg-slate-100">
                <PrincipalPhoto className="w-full h-full" />
              </div>
              <div className="absolute -bottom-3 -right-3 rounded-xl shadow-lg border-2 border-white">
                <CollegeLogo className="w-14 h-14 rounded-xl" />
              </div>
            </div>

            <div className="flex-1 text-center md:text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                <i className="fa-solid fa-user-tie"></i> College Leadership
              </div>
              <h2 className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900">
                {PRINCIPAL_INFO.name}
              </h2>
              <p className="text-sm font-semibold text-emerald-700 mt-1">
                {PRINCIPAL_INFO.designation} • {PRINCIPAL_INFO.college}
              </p>
              <p className="mt-4 text-slate-600 leading-relaxed max-w-2xl">
                “Our mission at Govt. Graduate College of Commerce, Kamoke is to cultivate disciplined, knowledgeable, and ethical commerce graduates equipped for modern industry and higher education. Through this digital portal, students, faculty, and administration stay seamlessly connected.”
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center md:justify-start gap-3 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-medium">
                  <i className="fa-solid fa-building-columns text-emerald-700"></i> Higher Education Department, Punjab
                </span>
                <a
                  href={`mailto:${COLLEGE_CONTACT.email}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-medium hover:border-emerald-300 hover:text-emerald-700 transition"
                >
                  <i className="fa-solid fa-envelope text-emerald-700"></i> {COLLEGE_CONTACT.email}
                </a>
                <a
                  href={COLLEGE_CONTACT.phoneHref}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-medium hover:border-emerald-300 hover:text-emerald-700 transition"
                >
                  <i className="fa-solid fa-phone text-emerald-700"></i> {COLLEGE_CONTACT.phone}
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Programs tabs */}
      <section id="programs" className="bg-white border-y border-slate-200">
        <div className="px-6 lg:px-12 py-20 max-w-7xl mx-auto">
          <div className="text-center reveal">
            <span className="text-emerald-700 font-semibold text-sm">
              <i className="fa-solid fa-graduation-cap mr-1.5"></i>PROGRAMS
            </span>
            <h2 className="text-3xl font-bold mt-2 text-slate-900">Degrees & Programs Offered</h2>
          </div>

          <div className="mt-8 flex flex-wrap justify-center gap-2 reveal">
            <button
              onClick={() => setActiveTab('t1')}
              className={`tab-btn px-4 py-2 rounded-full border text-sm font-medium transition ${activeTab === 't1' ? 'active' : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200'
                }`}
            >
              <i className="fa-solid fa-laptop-code mr-1.5"></i>BSIT
            </button>
            <button
              onClick={() => setActiveTab('t2')}
              className={`tab-btn px-4 py-2 rounded-full border text-sm font-medium transition ${activeTab === 't2' ? 'active' : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200'
                }`}
            >
              <i className="fa-solid fa-scroll mr-1.5"></i>ADP Commerce
            </button>
            <button
              onClick={() => setActiveTab('t3')}
              className={`tab-btn px-4 py-2 rounded-full border text-sm font-medium transition ${activeTab === 't3' ? 'active' : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200'
                }`}
            >
              <i className="fa-solid fa-book-open-reader mr-1.5"></i>I.Com
            </button>
            <button
              onClick={() => setActiveTab('t4')}
              className={`tab-btn px-4 py-2 rounded-full border text-sm font-medium transition ${activeTab === 't4' ? 'active' : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200'
                }`}
            >
              <i className="fa-solid fa-briefcase mr-1.5"></i>D.Com
            </button>
            <button
              onClick={() => setActiveTab('t5')}
              className={`tab-btn px-4 py-2 rounded-full border text-sm font-medium transition ${activeTab === 't5' ? 'active' : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200'
                }`}
            >
              <i className="fa-solid fa-microchip mr-1.5"></i>DIT
            </button>
          </div>

          <div className="mt-8 max-w-4xl mx-auto">
            {activeTab === 't1' && (
              <div className="tab-pane a-zoom">
                <div className="card p-6 shadow-sm">
                  <div className="flex flex-wrap gap-4 text-sm mb-4 text-slate-700 font-medium">
                    <span><i className="fa-solid fa-hourglass-half text-emerald-700 mr-1.5"></i>4 Years</span>
                    <span><i className="fa-solid fa-layer-group text-emerald-700 mr-1.5"></i>8 Semesters</span>
                    <span><i className="fa-solid fa-building-columns text-emerald-700 mr-1.5"></i>Affiliated with University of Gujrat (UOG)</span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    A comprehensive four-year BS in Information Technology (BSIT) degree affiliated with University of Gujrat (UOG), covering programming fundamentals, data structures, databases, web engineering, computer networks, and IT project management.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-code mr-1"></i>Programming</span>
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-database mr-1"></i>Databases</span>
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-network-wired mr-1"></i>Networking</span>
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-globe mr-1"></i>Web Systems</span>
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-gears mr-1"></i>Software Engineering</span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 't2' && (
              <div className="tab-pane a-zoom">
                <div className="card p-6 shadow-sm">
                  <div className="flex flex-wrap gap-4 text-sm mb-4 text-slate-700 font-medium">
                    <span><i className="fa-solid fa-hourglass-half text-emerald-700 mr-1.5"></i>2 Years</span>
                    <span><i className="fa-solid fa-layer-group text-emerald-700 mr-1.5"></i>4 Semesters</span>
                    <span><i className="fa-solid fa-building-columns text-emerald-700 mr-1.5"></i>Affiliated with University of Gujrat (UOG)</span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    A two-year Associate Degree Program in Commerce (ADP Commerce) affiliated with University of Gujrat (UOG), giving a solid foundation in financial accounting, economics, business laws, and IT, with a direct pathway to continue into the 5th semester of BS programs.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-briefcase mr-1"></i>Accounting Principles</span>
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-calculator mr-1"></i>Business Math</span>
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-scale-balanced mr-1"></i>Business Law</span>
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-arrow-trend-up mr-1"></i>BS Pathway</span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 't3' && (
              <div className="tab-pane a-zoom">
                <div className="card p-6 shadow-sm">
                  <div className="flex flex-wrap gap-4 text-sm mb-4 text-slate-700 font-medium">
                    <span><i className="fa-solid fa-hourglass-half text-emerald-700 mr-1.5"></i>2 Years</span>
                    <span><i className="fa-solid fa-layer-group text-emerald-700 mr-1.5"></i>1st Year &amp; 2nd Year</span>
                    <span><i className="fa-solid fa-building-columns text-emerald-700 mr-1.5"></i>BISE Gujranwala</span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    Intermediate in Commerce (I.Com) with annual examinations conducted by BISE Gujranwala, covering principles of accounting, principles of commerce, banking, commercial geography, economics, and business mathematics &amp; statistics.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-book mr-1"></i>I.Com Part 1 &amp; 2</span>
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-coins mr-1"></i>Accounting &amp; Banking</span>
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-chart-line mr-1"></i>Economics</span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 't4' && (
              <div className="tab-pane a-zoom">
                <div className="card p-6 shadow-sm">
                  <div className="flex flex-wrap gap-4 text-sm mb-4 text-slate-700 font-medium">
                    <span><i className="fa-solid fa-hourglass-half text-emerald-700 mr-1.5"></i>2 Years</span>
                    <span><i className="fa-solid fa-layer-group text-emerald-700 mr-1.5"></i>Part 1 &amp; Part 2</span>
                    <span><i className="fa-solid fa-building-columns text-emerald-700 mr-1.5"></i>Punjab Board of Technical Education, Lahore</span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    Diploma in Commerce (D.Com) affiliated with the Punjab Board of Technical Education (PBTE), Lahore, combining commercial accounting, office practice, shorthand/typing, business communication, and computer applications for practical careers.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-book mr-1"></i>D.Com Part 1 &amp; 2</span>
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-calculator mr-1"></i>Book-Keeping &amp; Accounting</span>
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-keyboard mr-1"></i>Office Practice &amp; Typing</span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 't5' && (
              <div className="tab-pane a-zoom">
                <div className="card p-6 shadow-sm">
                  <div className="flex flex-wrap gap-4 text-sm mb-4 text-slate-700 font-medium">
                    <span><i className="fa-solid fa-hourglass-half text-emerald-700 mr-1.5"></i>1 Year</span>
                    <span><i className="fa-solid fa-layer-group text-emerald-700 mr-1.5"></i>2 Semesters / Annual</span>
                    <span><i className="fa-solid fa-building-columns text-emerald-700 mr-1.5"></i>Punjab Board of Technical Education, Lahore</span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    Diploma in Information Technology (DIT) affiliated with the Punjab Board of Technical Education (PBTE), Lahore, offering hands-on training in computer applications, office automation, database management, networking, and web &amp; programming fundamentals.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-desktop mr-1"></i>Office Automation</span>
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-database mr-1"></i>Database &amp; SQL</span>
                    <span className="bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full"><i className="fa-solid fa-network-wired mr-1"></i>Networking &amp; Web</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Modules */}
      <section id="modules" className="px-6 lg:px-12 py-20 max-w-7xl mx-auto">
        <div className="text-center reveal">
          <span className="text-emerald-700 font-semibold text-sm">
            <i className="fa-solid fa-cubes mr-1.5"></i>PORTAL MODULES
          </span>
          <h2 className="text-3xl font-bold mt-2 text-slate-900">Core Academic Modules</h2>
          <p className="text-sm text-slate-500 mt-1">Designed specifically for college operations and intermediate/semester workflows.</p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5 mt-10">
          <div className="card p-5 reveal">
            <div className="ico w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center mb-3">
              <i className="fa-solid fa-user-graduate"></i>
            </div>
            <div className="font-semibold text-slate-900">Student Enrollment</div>
            <p className="text-sm text-slate-500 mt-1">Manage BSIT, ADP Commerce, I.Com, D.Com and DIT student records, roll numbers, sections and student files.</p>
          </div>

          <div className="card p-5 reveal">
            <div className="ico w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center mb-3">
              <i className="fa-solid fa-school"></i>
            </div>
            <div className="font-semibold text-slate-900">Programs & Semesters</div>
            <p className="text-sm text-slate-500 mt-1">Organised by programs (BSIT, ADP Commerce, I.Com, D.Com, DIT), semesters 1 to 8 / annual parts, and morning/evening sections.</p>
          </div>

          <div className="card p-5 reveal">
            <div className="ico w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center mb-3">
              <i className="fa-solid fa-clipboard-check"></i>
            </div>
            <div className="font-semibold text-slate-900">Lecture Attendance</div>
            <p className="text-sm text-slate-500 mt-1">Daily lecture-wise attendance marking with date filtering and real-time student percentage reports.</p>
          </div>

          <div className="card p-5 reveal">
            <div className="ico w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center mb-3">
              <i className="fa-solid fa-calendar-days"></i>
            </div>
            <div className="font-semibold text-slate-900">Academic Timetable</div>
            <p className="text-sm text-slate-500 mt-1">Complete period schedules, lecture timings, faculty allocation and classroom management.</p>
          </div>

          <div className="card p-5 reveal">
            <div className="ico w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center mb-3">
              <i className="fa-solid fa-file-pen"></i>
            </div>
            <div className="font-semibold text-slate-900">Coursework & Study Material</div>
            <p className="text-sm text-slate-500 mt-1">Professors share lecture outlines, reference slides and syllabus progress for every enrolled class.</p>
          </div>

          <div className="card p-5 reveal">
            <div className="ico w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center mb-3">
              <i className="fa-solid fa-bullhorn"></i>
            </div>
            <div className="font-semibold text-slate-900">College Notice Board</div>
            <p className="text-sm text-slate-500 mt-1">Official administrative notifications, schedules, holidays and departmental announcements.</p>
          </div>

          <div className="card p-5 reveal">
            <div className="ico w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center mb-3">
              <i className="fa-solid fa-clock-rotate-left"></i>
            </div>
            <div className="font-semibold text-slate-900">Attendance History & Search</div>
            <p className="text-sm text-slate-500 mt-1">Dedicated historical register to filter attendance records by date, semester, class, and roll number.</p>
          </div>

          <div className="card p-5 reveal">
            <div className="ico w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center mb-3">
              <i className="fa-solid fa-shield-halved"></i>
            </div>
            <div className="font-semibold text-slate-900">Secure Access Control</div>
            <p className="text-sm text-slate-500 mt-1">Role-based authentication protecting student data, staff records and administrative logs.</p>
          </div>

          <div className="card p-5 reveal">
            <div className="ico w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center mb-3">
              <i className="fa-solid fa-chalkboard-user"></i>
            </div>
            <div className="font-semibold text-slate-900">Faculty & Staff</div>
            <p className="text-sm text-slate-500 mt-1">Professor profiles, subject allocation, department management and faculty directory.</p>
          </div>
        </div>
      </section>

      {/* Roles */}
      <section className="bg-emerald-900 text-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-12 py-16">
          <div className="text-center reveal">
            <h2 className="text-3xl font-bold">
              <i className="fa-solid fa-user-lock mr-2"></i>Role-Based Access
            </h2>
            <p className="text-emerald-200 text-sm mt-1">Everyone sees only what they need with clear role permissions.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-10">
            <div className="reveal bg-white/10 rounded-2xl p-5 hover:bg-white/20 transition text-center backdrop-blur-sm">
              <i className="fa-solid fa-user-tie text-3xl fa-beat mb-2 text-emerald-300"></i>
              <div className="font-semibold text-base">Principal / Admin</div>
              <p className="text-xs text-emerald-100 mt-1">Full oversight, analytics, user management and college-wide notices.</p>
            </div>
            <div className="reveal bg-white/10 rounded-2xl p-5 hover:bg-white/20 transition text-center backdrop-blur-sm">
              <i className="fa-solid fa-chalkboard-user text-3xl fa-bounce mb-2 text-emerald-300"></i>
              <div className="font-semibold text-base">Faculty / Teachers</div>
              <p className="text-xs text-emerald-100 mt-1">Lecture attendance marking, timetable schedules and class student lists.</p>
            </div>
            <div className="reveal bg-white/10 rounded-2xl p-5 hover:bg-white/20 transition text-center backdrop-blur-sm">
              <i className="fa-solid fa-id-badge text-3xl fa-shake mb-2 text-emerald-300"></i>
              <div className="font-semibold text-base">College Staff</div>
              <p className="text-xs text-emerald-100 mt-1">Student enrollment, sections allocation, timetable management and office tasks.</p>
            </div>
            <div className="reveal bg-white/10 rounded-2xl p-5 hover:bg-white/20 transition text-center backdrop-blur-sm">
              <i className="fa-solid fa-user-graduate text-3xl fa-flip mb-2 text-emerald-300"></i>
              <div className="font-semibold text-base">Students</div>
              <p className="text-xs text-emerald-100 mt-1">Check personal attendance percentage, timetable, profile, and campus notices.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Facilities */}
      <section id="facilities" className="px-6 lg:px-12 py-20 max-w-7xl mx-auto">
        <div className="text-center reveal">
          <span className="text-emerald-700 font-semibold text-sm">
            <i className="fa-solid fa-building mr-1.5"></i>CAMPUS
          </span>
          <h2 className="text-3xl font-bold mt-2 text-slate-900">Campus Facilities</h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-10">
          <div className="card p-5 text-center reveal">
            <i className="fa-solid fa-book-bookmark text-3xl text-emerald-700 a-float"></i>
            <div className="font-semibold mt-3 text-slate-900">Library</div>
            <p className="text-xs text-slate-500 mt-1">Extensive commerce textbooks, reference volumes, journals and reading hall.</p>
          </div>
          <div className="card p-5 text-center reveal">
            <i className="fa-solid fa-computer text-3xl text-emerald-700 a-float"></i>
            <div className="font-semibold mt-3 text-slate-900">Computer Lab</div>
            <p className="text-xs text-slate-500 mt-1">Modern PCs for practical IT lectures, accounting packages and research.</p>
          </div>
          <div className="card p-5 text-center reveal">
            <i className="fa-solid fa-chalkboard text-3xl text-emerald-700 a-float"></i>
            <div className="font-semibold mt-3 text-slate-900">Classrooms</div>
            <p className="text-xs text-slate-500 mt-1">Spacious, airy lecture rooms equipped for morning and evening sessions.</p>
          </div>
          <div className="card p-5 text-center reveal">
            <i className="fa-solid fa-futbol text-3xl text-emerald-700 a-float"></i>
            <div className="font-semibold mt-3 text-slate-900">Sports & Grounds</div>
            <p className="text-xs text-slate-500 mt-1">Cricket, badminton and athletic activities encouraging physical fitness.</p>
          </div>
          <div className="card p-5 text-center reveal">
            <i className="fa-solid fa-mosque text-3xl text-emerald-700 a-float"></i>
            <div className="font-semibold mt-3 text-slate-900">Prayer Area</div>
            <p className="text-xs text-slate-500 mt-1">Dedicated, serene prayer hall on campus for faculty and students.</p>
          </div>
          <div className="card p-5 text-center reveal">
            <i className="fa-solid fa-utensils text-3xl text-emerald-700 a-float"></i>
            <div className="font-semibold mt-3 text-slate-900">Cafeteria</div>
            <p className="text-xs text-slate-500 mt-1">Hygienic and affordable refreshments during break hours.</p>
          </div>
          <div className="card p-5 text-center reveal">
            <i className="fa-solid fa-wifi text-3xl text-emerald-700 a-float"></i>
            <div className="font-semibold mt-3 text-slate-900">Internet & Wi-Fi</div>
            <p className="text-xs text-slate-500 mt-1">High-speed connectivity across computer labs and academic blocks.</p>
          </div>
          <div className="card p-5 text-center reveal">
            <i className="fa-solid fa-people-group text-3xl text-emerald-700 a-float"></i>
            <div className="font-semibold mt-3 text-slate-900">Societies</div>
            <p className="text-xs text-slate-500 mt-1">Commerce club, debate teams, and annual literary & sports events.</p>
          </div>
        </div>
      </section>

      {/* Notices */}
      <section id="notices" className="bg-white border-y border-slate-200">
        <div className="px-6 lg:px-12 py-20 max-w-5xl mx-auto">
          <div className="text-center reveal">
            <span className="text-emerald-700 font-semibold text-sm">
              <i className="fa-solid fa-bell mr-1.5"></i>NOTICE BOARD
            </span>
            <h2 className="text-3xl font-bold mt-2 text-slate-900">Latest College Notices</h2>
          </div>
          <div className="mt-8 space-y-3">
            <div className="reveal-left flex gap-4 items-start p-4 rounded-xl border border-slate-200 hover:border-emerald-400 hover:shadow transition bg-slate-50/50">
              <div className="w-12 shrink-0 text-center bg-emerald-50 rounded-lg py-1 border border-emerald-100">
                <div className="text-xs text-emerald-700 font-semibold">NOV</div>
                <div className="font-bold text-lg text-emerald-950">18</div>
              </div>
              <div className="flex-1">
                <div className="font-semibold text-slate-900">Admissions Open — BSIT, ADP Commerce, I.Com, D.Com &amp; DIT</div>
                <p className="text-sm text-slate-500">Eligible candidates can apply online or visit the admission office in person.</p>
              </div>
              <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full font-medium">
                <i className="fa-solid fa-circle fa-fade text-[8px] mr-1"></i>New
              </span>
            </div>

            <div className="reveal-left flex gap-4 items-start p-4 rounded-xl border border-slate-200 hover:border-emerald-400 hover:shadow transition bg-slate-50/50">
              <div className="w-12 shrink-0 text-center bg-amber-50 rounded-lg py-1 border border-amber-100">
                <div className="text-xs text-amber-700 font-semibold">NOV</div>
                <div className="font-bold text-lg text-amber-950">20</div>
              </div>
              <div className="flex-1">
                <div className="font-semibold text-slate-900">Attendance Minimum 75% Requirement</div>
                <p className="text-sm text-slate-500">Students below 75% lecture attendance must immediately contact their class advisor.</p>
              </div>
              <span className="text-xs bg-amber-100 text-amber-700 px-2 py-1 rounded-full font-medium">
                <i className="fa-solid fa-triangle-exclamation mr-1"></i>Important
              </span>
            </div>

            <div className="reveal-left flex gap-4 items-start p-4 rounded-xl border border-slate-200 hover:border-emerald-400 hover:shadow transition bg-slate-50/50">
              <div className="w-12 shrink-0 text-center bg-sky-50 rounded-lg py-1 border border-sky-100">
                <div className="text-xs text-sky-700 font-semibold">DEC</div>
                <div className="font-bold text-lg text-sky-950">01</div>
              </div>
              <div className="flex-1">
                <div className="font-semibold text-slate-900">Mid-Term Academic Review</div>
                <p className="text-sm text-slate-500">Departmental review meeting for UOG (BSIT &amp; ADP Commerce), BISE Gujranwala (I.Com) and PBTE Lahore (D.Com &amp; DIT) classes.</p>
              </div>
              <span className="text-xs bg-sky-100 text-sky-700 px-2 py-1 rounded-full font-medium">
                <i className="fa-solid fa-clock mr-1"></i>Schedule
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Admission steps */}
      <section id="admission" className="px-6 lg:px-12 py-20 max-w-7xl mx-auto">
        <div className="text-center reveal">
          <span className="text-emerald-700 font-semibold text-sm">
            <i className="fa-solid fa-door-open mr-1.5"></i>ADMISSIONS
          </span>
          <h2 className="text-3xl font-bold mt-2 text-slate-900">How to Get Admission</h2>
        </div>
        <div className="grid md:grid-cols-4 gap-6 mt-12 relative">
          <div className="reveal text-center">
            <div className="w-16 h-16 mx-auto rounded-full bg-emerald-700 text-white grid place-items-center text-2xl a-ripple shadow-md">
              <i className="fa-solid fa-user-plus"></i>
            </div>
            <div className="font-semibold mt-3 text-slate-900">1. Register</div>
            <p className="text-sm text-slate-500 mt-1">Create your student account on the portal.</p>
          </div>
          <div className="reveal text-center">
            <div className="w-16 h-16 mx-auto rounded-full bg-emerald-700 text-white grid place-items-center text-2xl a-ripple shadow-md">
              <i className="fa-solid fa-file-lines"></i>
            </div>
            <div className="font-semibold mt-3 text-slate-900">2. Apply</div>
            <p className="text-sm text-slate-500 mt-1">Fill the admission form and select your program.</p>
          </div>
          <div className="reveal text-center">
            <div className="w-16 h-16 mx-auto rounded-full bg-emerald-700 text-white grid place-items-center text-2xl a-ripple shadow-md">
              <i className="fa-solid fa-folder-open"></i>
            </div>
            <div className="font-semibold mt-3 text-slate-900">3. Documents</div>
            <p className="text-sm text-slate-500 mt-1">Submit previous result card, CNIC/B-Form and photos.</p>
          </div>
          <div className="reveal text-center">
            <div className="w-16 h-16 mx-auto rounded-full bg-emerald-700 text-white grid place-items-center text-2xl a-ripple shadow-md">
              <i className="fa-solid fa-circle-check"></i>
            </div>
            <div className="font-semibold mt-3 text-slate-900">4. Confirm</div>
            <p className="text-sm text-slate-500 mt-1">Fee confirmation and issuance of college roll number.</p>
          </div>
        </div>

        <div className="mt-10 card p-6 reveal bg-white">
          <div className="font-semibold text-slate-900 mb-3 flex items-center">
            <i className="fa-solid fa-list-check text-emerald-700 mr-2 text-lg"></i>Documents Required for Admission
          </div>
          <ul className="grid sm:grid-cols-2 gap-2.5 text-sm text-slate-600">
            <li className="flex items-center"><i className="fa-solid fa-check text-emerald-600 mr-2"></i>Attested copy of Matric / Intermediate result card</li>
            <li className="flex items-center"><i className="fa-solid fa-check text-emerald-600 mr-2"></i>Copy of Student CNIC or B-Form</li>
            <li className="flex items-center"><i className="fa-solid fa-check text-emerald-600 mr-2"></i>Father's / Guardian's CNIC copy</li>
            <li className="flex items-center"><i className="fa-solid fa-check text-emerald-600 mr-2"></i>Recent passport-size photographs (blue background)</li>
            <li className="flex items-center"><i className="fa-solid fa-check text-emerald-600 mr-2"></i>Character certificate from last attended institution</li>
            <li className="flex items-center"><i className="fa-solid fa-check text-emerald-600 mr-2"></i>Domicile certificate (where required)</li>
          </ul>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="bg-white border-y border-slate-200">
        <div className="px-6 lg:px-12 py-20 max-w-3xl mx-auto">
          <div className="text-center reveal">
            <span className="text-emerald-700 font-semibold text-sm">
              <i className="fa-solid fa-circle-question mr-1.5"></i>FAQ
            </span>
            <h2 className="text-3xl font-bold mt-2 text-slate-900">Frequently Asked Questions</h2>
          </div>
          <div className="mt-8 space-y-3">
            <div className={`acc card reveal ${openFaqs[0] ? 'open' : ''}`}>
              <button
                onClick={() => toggleFaq(0)}
                className="w-full flex justify-between items-center p-4 text-left font-semibold text-slate-800"
              >
                <span><i className="fa-solid fa-key text-emerald-700 mr-2"></i>How do I get my portal login?</span>
                <i className="fa-solid fa-chevron-down acc-arrow text-slate-400"></i>
              </button>
              <div className="acc-body px-4 pb-4 text-sm text-slate-600">
                Register as a new student through the registration page, or contact the administration office. Faculty and staff accounts are set up and managed by the Principal's administration office.
              </div>
            </div>

            <div className={`acc card reveal ${openFaqs[1] ? 'open' : ''}`}>
              <button
                onClick={() => toggleFaq(1)}
                className="w-full flex justify-between items-center p-4 text-left font-semibold text-slate-800"
              >
                <span><i className="fa-solid fa-percent text-emerald-700 mr-2"></i>What is the minimum attendance required?</span>
                <i className="fa-solid fa-chevron-down acc-arrow text-slate-400"></i>
              </button>
              <div className="acc-body px-4 pb-4 text-sm text-slate-600">
                Students must maintain at least 75% attendance in each course subject according to Punjab Higher Education / UOG / BISE / PBTE regulations. You can check your live lecture-wise percentage directly in the student dashboard.
              </div>
            </div>

            <div className={`acc card reveal ${openFaqs[2] ? 'open' : ''}`}>
              <button
                onClick={() => toggleFaq(2)}
                className="w-full flex justify-between items-center p-4 text-left font-semibold text-slate-800"
              >
                <span><i className="fa-solid fa-book-open text-emerald-700 mr-2"></i>Which programs are currently offered?</span>
                <i className="fa-solid fa-chevron-down acc-arrow text-slate-400"></i>
              </button>
              <div className="acc-body px-4 pb-4 text-sm text-slate-600">
                We offer BSIT (4-Year) and ADP Commerce (2-Year) affiliated with University of Gujrat (UOG), I.Com (1st Year &amp; 2nd Year) affiliated with BISE Gujranwala, and D.Com (2-Year) &amp; DIT (1-Year) affiliated with Punjab Board of Technical Education (PBTE), Lahore.
              </div>
            </div>

            <div className={`acc card reveal ${openFaqs[3] ? 'open' : ''}`}>
              <button
                onClick={() => toggleFaq(3)}
                className="w-full flex justify-between items-center p-4 text-left font-semibold text-slate-800"
              >
                <span><i className="fa-solid fa-sun text-emerald-700 mr-2"></i>Are there morning and evening shifts?</span>
                <i className="fa-solid fa-chevron-down acc-arrow text-slate-400"></i>
              </button>
              <div className="acc-body px-4 pb-4 text-sm text-slate-600">
                Yes, academic classes are organized into Morning and Evening shifts. You can select your preferred shift during enrollment subject to merit and seat availability.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="px-6 lg:px-12 py-20 max-w-7xl mx-auto">
        <div className="text-center reveal">
          <span className="text-emerald-700 font-semibold text-sm">
            <i className="fa-solid fa-envelope mr-1.5"></i>CONTACT
          </span>
          <h2 className="text-3xl font-bold mt-2 text-slate-900">Get in Touch</h2>
        </div>
        <div className="grid lg:grid-cols-2 gap-8 mt-10">
          <div className="space-y-4 reveal-left">
            <div className="card p-5 flex gap-4 items-center">
              <span className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 grid place-items-center shrink-0">
                <i className="fa-solid fa-location-dot fa-bounce"></i>
              </span>
              <div>
                <div className="font-semibold text-slate-900">Address</div>
                <div className="text-sm text-slate-500">Govt. Graduate College of Commerce, Kamoke, District Gujranwala, Punjab, Pakistan</div>
              </div>
            </div>
            <div className="card p-5 flex gap-4 items-center">
              <span className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 grid place-items-center shrink-0">
                <i className="fa-solid fa-phone fa-shake"></i>
              </span>
              <div>
                <div className="font-semibold text-slate-900">Phone</div>
                <div className="text-sm text-slate-500">
                  <a href={COLLEGE_CONTACT.phoneHref} className="hover:text-emerald-700 font-medium transition">
                    {COLLEGE_CONTACT.phone}
                  </a>{' '}
                  / Official Admission Desk
                </div>
              </div>
            </div>
            <div className="card p-5 flex gap-4 items-center">
              <span className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 grid place-items-center shrink-0">
                <i className="fa-solid fa-envelope fa-beat"></i>
              </span>
              <div>
                <div className="font-semibold text-slate-900">Email</div>
                <div className="text-sm text-slate-500">
                  <a href={`mailto:${COLLEGE_CONTACT.email}`} className="hover:text-emerald-700 font-medium transition">
                    {COLLEGE_CONTACT.email}
                  </a>
                </div>
              </div>
            </div>
            <div className="card p-5 flex gap-4 items-center">
              <span className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 grid place-items-center shrink-0">
                <i className="fa-solid fa-clock fa-spin" style={{ animationDuration: '8s' }}></i>
              </span>
              <div>
                <div className="font-semibold text-slate-900">Office Hours</div>
                <div className="text-sm text-slate-500">Monday – Saturday, 8:00 AM – 2:00 PM</div>
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <a href={COLLEGE_CONTACT.facebookUrl} target="_blank" rel="noreferrer" aria-label="Facebook" className="w-11 h-11 rounded-full bg-blue-600 text-white grid place-items-center hover:-translate-y-1 hover:rotate-12 transition shadow">
                <i className="fa-brands fa-facebook-f"></i>
              </a>
              <a href={COLLEGE_CONTACT.whatsappUrl} target="_blank" rel="noreferrer" aria-label="WhatsApp" className="w-11 h-11 rounded-full bg-green-500 text-white grid place-items-center hover:-translate-y-1 hover:rotate-12 transition shadow">
                <i className="fa-brands fa-whatsapp"></i>
              </a>
              <a href="https://youtube.com" target="_blank" rel="noreferrer" aria-label="YouTube" className="w-11 h-11 rounded-full bg-red-600 text-white grid place-items-center hover:-translate-y-1 hover:rotate-12 transition shadow">
                <i className="fa-brands fa-youtube"></i>
              </a>
              <a href="https://instagram.com" target="_blank" rel="noreferrer" aria-label="Instagram" className="w-11 h-11 rounded-full bg-pink-600 text-white grid place-items-center hover:-translate-y-1 hover:rotate-12 transition shadow">
                <i className="fa-brands fa-instagram"></i>
              </a>
            </div>
          </div>

          <form className="card p-6 reveal-right space-y-4" onSubmit={handleContactSubmit}>
            <div className="font-semibold text-lg text-slate-900 flex items-center">
              <i className="fa-solid fa-paper-plane text-emerald-700 mr-2"></i>Send us a message
            </div>
            <div className="relative">
              <i className="fa-solid fa-user absolute left-3 top-3.5 text-slate-400"></i>
              <input
                required
                placeholder="Your name"
                className="w-full border rounded-xl pl-10 pr-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 border-slate-200"
              />
            </div>
            <div className="relative">
              <i className="fa-solid fa-envelope absolute left-3 top-3.5 text-slate-400"></i>
              <input
                required
                type="email"
                placeholder="Email address"
                className="w-full border rounded-xl pl-10 pr-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 border-slate-200"
              />
            </div>
            <div className="relative">
              <i className="fa-solid fa-message absolute left-3 top-3.5 text-slate-400"></i>
              <textarea
                required
                rows={4}
                placeholder="Your message or inquiry..."
                className="w-full border rounded-xl pl-10 pr-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 border-slate-200"
              ></textarea>
            </div>
            <button type="submit" className="landing-btn-primary w-full">
              <i className="fa-solid fa-paper-plane mr-2"></i>Send Message
            </button>
          </form>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-300">
        <div className="max-w-7xl mx-auto px-6 py-12 grid md:grid-cols-3 gap-8">
          <div>
            <div className="flex items-center gap-3 text-white font-bold text-lg">
              <CollegeLogo className="w-10 h-10 rounded-lg border border-slate-700" />
              <span>GGCC Kamoke</span>
            </div>
            <p className="text-sm mt-3 text-slate-400 leading-relaxed">
              Official student and academic management portal of Govt. Graduate College of Commerce, Kamoke (Gujranwala). Higher Education Department, Punjab.
            </p>
          </div>
          <div>
            <div className="text-white font-semibold mb-3">Quick Navigation</div>
            <ul className="text-sm space-y-2">
              <li><a className="hover:text-emerald-400 transition" href="#about"><i className="fa-solid fa-angle-right mr-1.5 text-emerald-500"></i>About College</a></li>
              <li><a className="hover:text-emerald-400 transition" href="#programs"><i className="fa-solid fa-angle-right mr-1.5 text-emerald-500"></i>Academic Programs</a></li>
              <li><a className="hover:text-emerald-400 transition" href="#modules"><i className="fa-solid fa-angle-right mr-1.5 text-emerald-500"></i>Portal Modules</a></li>
              <li><a className="hover:text-emerald-400 transition" href="#notices"><i className="fa-solid fa-angle-right mr-1.5 text-emerald-500"></i>Notice Board</a></li>
              <li><a className="hover:text-emerald-400 transition" href="#admission"><i className="fa-solid fa-angle-right mr-1.5 text-emerald-500"></i>Admissions</a></li>
            </ul>
          </div>
          <div>
            <div className="text-white font-semibold mb-3">Student & Staff Portal</div>
            <ul className="text-sm space-y-2.5">
              <li>
                <Link to="/login" className="hover:text-emerald-400 transition flex items-center">
                  <i className="fa-solid fa-right-to-bracket mr-2 text-emerald-500"></i>Sign In to Portal
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-emerald-400 transition flex items-center">
                  <i className="fa-solid fa-user-plus mr-2 text-emerald-500"></i>New Student Registration
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-emerald-400 transition flex items-center">
                  <i className="fa-solid fa-lock mr-2 text-emerald-500"></i>Privacy & Data Security
                </Link>
              </li>
              <li>
                <Link to="/support" className="hover:text-emerald-400 transition flex items-center">
                  <i className="fa-solid fa-headset mr-2 text-emerald-500"></i>Help & Support
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-800 py-4 px-6 text-center text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-3">
          <span>© 2026 Govt. Graduate College of Commerce, Kamoke (Gujranwala). All rights reserved.</span>
          <span className="hidden sm:inline text-slate-700">•</span>
          <span className="text-slate-400">
            Founder: <strong className="text-emerald-400 font-semibold">Muhammad Jawad</strong>
          </span>
        </div>
      </footer>

      {/* Back to top */}
      <button
        id="toTop"
        className={`fixed bottom-6 right-6 w-12 h-12 rounded-full bg-emerald-700 text-white shadow-xl z-50 a-ripple grid place-items-center transition-all duration-300 ${showToTop ? 'show opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        aria-label="Back to top"
      >
        <i className="fa-solid fa-arrow-up fa-bounce"></i>
      </button>

      {/* Toast alert */}
      {toastMsg && (
        <div className="fixed top-5 right-5 z-[100] bg-emerald-700 text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 animate-bounce">
          <i className="fa-solid fa-circle-check text-emerald-200"></i>
          <span className="text-sm font-medium">{toastMsg}</span>
        </div>
      )}
    </div>
  )
}
