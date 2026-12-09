import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { CollegeLogo, PrincipalPhoto, PRINCIPAL_INFO, COLLEGE_CONTACT } from '../components/CollegeBrand'
import { useLandingEnhance } from '../lib/useLandingEnhance'
import './Landing.css'
import './LandingEnhancement.css'
import './LandingMobile.css'
import './LandingDeepEnhancement.css'

const CAMPUS_PHOTO_URL = '/images/WhatsApp%20Image%202026-12-02%20at%2008.31.52.jpeg'

const HERO_FEATURES = [
  { to: '#programs', icon: 'menu_book', label: 'Academic Programs', isRoute: false },
  { to: '#modules', icon: 'co_present', label: 'Core Modules', isRoute: false },
  { to: '/login', icon: 'edit_document', label: 'Lecture Attendance', isRoute: true },
  { to: '#notices', icon: 'bar_chart', label: 'College Notices', isRoute: false },
  { to: '/support', icon: 'headset_mic', label: 'Student Support', isRoute: true },
]

const PROGRAMS_DATA = [
  {
    id: 't1',
    shortTitle: 'BSIT',
    title: 'BS Information Technology',
    subtitle: '4 Years • 8 Semesters',
    boardShort: 'UOG Affiliated',
    icon: 'fa-laptop-code',
    materialIcon: 'computer',
    duration: '4 Years',
    structure: '8 Semesters',
    affiliation: 'Affiliated with University of Gujrat (UOG)',
    description:
      'A comprehensive four-year BS in Information Technology (BSIT) degree affiliated with University of Gujrat (UOG), covering programming fundamentals, data structures, databases, web engineering, computer networks, and IT project management.',
    tags: [
      { icon: 'fa-code', label: 'Programming' },
      { icon: 'fa-database', label: 'Databases' },
      { icon: 'fa-network-wired', label: 'Networking' },
      { icon: 'fa-globe', label: 'Web Systems' },
      { icon: 'fa-gears', label: 'Software Engineering' },
    ],
  },
  {
    id: 't2',
    shortTitle: 'ADP Commerce',
    title: 'ADP Commerce',
    subtitle: '2 Years • 4 Semesters',
    boardShort: 'UOG Affiliated',
    icon: 'fa-scroll',
    materialIcon: 'account_balance',
    duration: '2 Years',
    structure: '4 Semesters',
    affiliation: 'Affiliated with University of Gujrat (UOG)',
    description:
      'A two-year Associate Degree Program in Commerce (ADP Commerce) affiliated with University of Gujrat (UOG), giving a solid foundation in financial accounting, economics, business laws, and IT, with a direct pathway to continue into the 5th semester of BS programs.',
    tags: [
      { icon: 'fa-briefcase', label: 'Accounting Principles' },
      { icon: 'fa-calculator', label: 'Business Math' },
      { icon: 'fa-scale-balanced', label: 'Business Law' },
      { icon: 'fa-arrow-trend-up', label: 'BS Pathway' },
    ],
  },
  {
    id: 't3',
    shortTitle: 'I.Com',
    title: 'Intermediate (I.Com)',
    subtitle: '2 Years • Part 1 & 2',
    boardShort: 'BISE Gujranwala',
    icon: 'fa-book-open-reader',
    materialIcon: 'menu_book',
    duration: '2 Years',
    structure: '1st Year & 2nd Year',
    affiliation: 'BISE Gujranwala',
    description:
      'Intermediate in Commerce (I.Com) with annual examinations conducted by BISE Gujranwala, covering principles of accounting, principles of commerce, banking, commercial geography, economics, and business mathematics & statistics.',
    tags: [
      { icon: 'fa-book', label: 'I.Com Part 1 & 2' },
      { icon: 'fa-coins', label: 'Accounting & Banking' },
      { icon: 'fa-chart-line', label: 'Economics' },
    ],
  },
  {
    id: 't4',
    shortTitle: 'D.Com',
    title: 'Diploma in Commerce',
    subtitle: '2 Years • Part 1 & 2',
    boardShort: 'PBTE Lahore',
    icon: 'fa-briefcase',
    materialIcon: 'business_center',
    duration: '2 Years',
    structure: 'Part 1 & Part 2',
    affiliation: 'Punjab Board of Technical Education, Lahore',
    description:
      'Diploma in Commerce (D.Com) affiliated with the Punjab Board of Technical Education (PBTE), Lahore, combining commercial accounting, office practice, shorthand/typing, business communication, and computer applications for practical careers.',
    tags: [
      { icon: 'fa-book', label: 'D.Com Part 1 & 2' },
      { icon: 'fa-calculator', label: 'Book-Keeping & Accounting' },
      { icon: 'fa-keyboard', label: 'Office Practice & Typing' },
    ],
  },
  {
    id: 't5',
    shortTitle: 'DIT',
    title: 'Diploma in IT (DIT)',
    subtitle: '1 Year • 2 Semesters',
    boardShort: 'PBTE Lahore',
    icon: 'fa-microchip',
    materialIcon: 'memory',
    duration: '1 Year',
    structure: '2 Semesters / Annual',
    affiliation: 'Punjab Board of Technical Education, Lahore',
    description:
      'Diploma in Information Technology (DIT) affiliated with the Punjab Board of Technical Education (PBTE), Lahore, offering hands-on training in computer applications, office automation, database management, networking, and web & programming fundamentals.',
    tags: [
      { icon: 'fa-desktop', label: 'Office Automation' },
      { icon: 'fa-database', label: 'Database & SQL' },
      { icon: 'fa-network-wired', label: 'Networking & Web' },
    ],
  },
]

const CORE_MODULES = [
  {
    icon: 'fa-user-graduate',
    title: 'Student Enrollment',
    desc: 'Manage BSIT, ADP Commerce, I.Com, D.Com and DIT student records, roll numbers, sections and student files.',
  },
  {
    icon: 'fa-school',
    title: 'Programs & Semesters',
    desc: 'Organised by programs (BSIT, ADP Commerce, I.Com, D.Com, DIT), semesters 1 to 8 / annual parts, and morning/evening sections.',
  },
  {
    icon: 'fa-clipboard-check',
    title: 'Lecture Attendance',
    desc: 'Daily lecture-wise attendance marking with date filtering and real-time student percentage reports.',
  },
  {
    icon: 'fa-calendar-days',
    title: 'Academic Timetable',
    desc: 'Complete period schedules, lecture timings, faculty allocation and classroom management.',
  },
  {
    icon: 'fa-file-pen',
    title: 'Coursework & Study Material',
    desc: 'Professors share lecture outlines, reference slides and syllabus progress for every enrolled class.',
  },
  {
    icon: 'fa-bullhorn',
    title: 'College Notice Board',
    desc: 'Official administrative notifications, schedules, holidays and departmental announcements.',
  },
  {
    icon: 'fa-clock-rotate-left',
    title: 'Attendance History & Search',
    desc: 'Dedicated historical register to filter attendance records by date, semester, class, and roll number.',
  },
  {
    icon: 'fa-shield-halved',
    title: 'Secure Access Control',
    desc: 'Role-based authentication protecting student data, staff records and administrative logs.',
  },
  {
    icon: 'fa-chalkboard-user',
    title: 'Faculty & Staff',
    desc: 'Professor profiles, subject allocation, department management and faculty directory.',
  },
]

const CAMPUS_STRENGTHS = [
  { icon: 'account_balance', label: 'Public Sector HED' },
  { icon: 'school', label: 'UOG Affiliated' },
  { icon: 'verified', label: 'BISE & PBTE' },
  { icon: 'desktop_windows', label: 'Computer Labs' },
  { icon: 'menu_book', label: 'Commerce Library' },
  { icon: 'wb_sunny', label: 'Morning & Evening' },
  { icon: 'language', label: 'Online Portal' },
]

const ROLE_CARDS = [
  {
    icon: 'fa-user-tie',
    title: 'Principal / Admin',
    desc: 'Full oversight, analytics, user management and college-wide notices.',
  },
  {
    icon: 'fa-chalkboard-user',
    title: 'Faculty / Teachers',
    desc: 'Lecture attendance marking, timetable schedules and class student lists.',
  },
  {
    icon: 'fa-id-badge',
    title: 'College Staff',
    desc: 'Student enrollment, sections allocation, timetable management and office tasks.',
  },
  {
    icon: 'fa-user-graduate',
    title: 'Students',
    desc: 'Check personal attendance percentage, timetable, profile, and campus notices.',
  },
]

const FACILITIES = [
  {
    icon: 'fa-book-bookmark',
    title: 'Library',
    desc: 'Extensive commerce textbooks, reference volumes, journals and reading hall.',
  },
  {
    icon: 'fa-computer',
    title: 'Computer Lab',
    desc: 'Modern PCs for practical IT lectures, accounting packages and research.',
  },
  {
    icon: 'fa-chalkboard',
    title: 'Classrooms',
    desc: 'Spacious, airy lecture rooms equipped for morning and evening sessions.',
  },
  {
    icon: 'fa-futbol',
    title: 'Sports & Grounds',
    desc: 'Cricket, badminton and athletic activities encouraging physical fitness.',
  },
  {
    icon: 'fa-mosque',
    title: 'Prayer Area',
    desc: 'Dedicated, serene prayer hall on campus for faculty and students.',
  },
  {
    icon: 'fa-utensils',
    title: 'Cafeteria',
    desc: 'Hygienic and affordable refreshments during break hours.',
  },
  {
    icon: 'fa-wifi',
    title: 'Internet & Wi-Fi',
    desc: 'High-speed connectivity across computer labs and academic blocks.',
  },
  {
    icon: 'fa-people-group',
    title: 'Societies',
    desc: 'Commerce club, debate teams, and annual literary & sports events.',
  },
]

const NOTICES = [
  {
    month: 'NOV',
    day: '18',
    title: 'Admissions Open — BSIT, ADP Commerce, I.Com, D.Com & DIT',
    desc: 'Eligible candidates can apply online or visit the admission office in person.',
    badge: 'New',
    badgeClass: 'bg-emerald-100 text-emerald-800',
    badgeIcon: 'fa-circle fa-fade text-[8px]',
  },
  {
    month: 'NOV',
    day: '20',
    title: 'Attendance Minimum 75% Requirement',
    desc: 'Students below 75% lecture attendance must immediately contact their class advisor.',
    badge: 'Important',
    badgeClass: 'bg-secondary-container text-on-secondary-container',
    badgeIcon: 'fa-triangle-exclamation',
  },
  {
    month: 'DEC',
    day: '01',
    title: 'Mid-Term Academic Review',
    desc: 'Departmental review meeting for UOG (BSIT & ADP Commerce), BISE Gujranwala (I.Com) and PBTE Lahore (D.Com & DIT) classes.',
    badge: 'Schedule',
    badgeClass: 'bg-primary/10 text-primary',
    badgeIcon: 'fa-clock',
  },
]

const ADMISSION_STEPS = [
  { icon: 'fa-user-plus', title: '1. Register', desc: 'Create your student account on the portal.' },
  { icon: 'fa-file-lines', title: '2. Apply', desc: 'Fill the admission form and select your program.' },
  { icon: 'fa-folder-open', title: '3. Documents', desc: 'Submit previous result card, CNIC/B-Form and photos.' },
  { icon: 'fa-circle-check', title: '4. Confirm', desc: 'Fee confirmation and issuance of college roll number.' },
]

const REQUIRED_DOCUMENTS = [
  'Attested copy of Matric / Intermediate result card',
  'Copy of Student CNIC or B-Form',
  "Father's / Guardian's CNIC copy",
  'Recent passport-size photographs (blue background)',
  'Character certificate from last attended institution',
  'Domicile certificate (where required)',
]

const FAQS = [
  {
    icon: 'fa-key',
    q: 'How do I get my portal login?',
    a: "Register as a new student through the registration page, or contact the administration office. Faculty and staff accounts are set up and managed by the Principal's administration office.",
  },
  {
    icon: 'fa-percent',
    q: 'What is the minimum attendance required?',
    a: 'Students must maintain at least 75% attendance in each course subject according to Punjab Higher Education / UOG / BISE / PBTE regulations. You can check your live lecture-wise percentage directly in the student dashboard.',
  },
  {
    icon: 'fa-book-open',
    q: 'Which programs are currently offered?',
    a: 'We offer BSIT (4-Year) and ADP Commerce (2-Year) affiliated with University of Gujrat (UOG), I.Com (1st Year & 2nd Year) affiliated with BISE Gujranwala, and D.Com (2-Year) & DIT (1-Year) affiliated with Punjab Board of Technical Education (PBTE), Lahore.',
  },
  {
    icon: 'fa-sun',
    q: 'Are there morning and evening shifts?',
    a: 'Yes, academic classes are organized into Morning and Evening shifts. You can select your preferred shift during enrollment subject to merit and seat availability.',
  },
]

export default function Landing() {
  const [activeTab, setActiveTab] = useState('t1')
  const [openFaqs, setOpenFaqs] = useState({ 0: true })
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [scrollProgress, setScrollProgress] = useState(0)
  const [showToTop, setShowToTop] = useState(false)
  const [toastMsg, setToastMsg] = useState('')
  const counts = { programs: 5, semesters: 8, shifts: 2, roles: 4 }

  useLandingEnhance()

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

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('show')
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.1 }
    )

    document.querySelectorAll('.reveal, .reveal-left, .reveal-right').forEach((el) => {
      observer.observe(el)
    })

    return () => {
      window.removeEventListener('scroll', handleScroll)
      observer.disconnect()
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

  const selectedProgram = PROGRAMS_DATA.find((p) => p.id === activeTab) || PROGRAMS_DATA[0]

  return (
    <div className="landing-page min-h-screen flex flex-col bg-surface text-on-surface">
      {/* Scroll progress bar */}
      <div
        id="progress"
        className="fixed top-0 left-0 h-1 bg-secondary z-[70] transition-all duration-75"
        style={{ width: `${scrollProgress}%` }}
      />

      {/* Top info bar */}
      <div className="top-info-bar bg-[#041326] text-on-primary/90 text-xs border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-2 flex flex-wrap gap-x-6 gap-y-1 items-center">
          <span>
            <i className="fa-solid fa-location-dot mr-1.5 text-secondary"></i>
            Kamoke, District Gujranwala, Punjab
          </span>
          <span>
            <i className="fa-solid fa-clock mr-1.5 text-secondary"></i>
            Mon – Sat • 8:00 AM – 2:00 PM
          </span>
          <span className="ml-auto hidden sm:inline-flex items-center">
            <i className="fa-solid fa-building-columns mr-1.5 text-secondary"></i>
            Higher Education Department, Govt. of the Punjab
          </span>
        </div>
      </div>

      {/* Stitch Sticky Dark Navy Header */}
      <header className="stitch-header sticky top-0 z-50 bg-primary text-on-primary">
        <div className="max-w-7xl mx-auto px-4 md:px-6">
          <div className="flex items-center justify-between min-h-[76px] gap-4">
            {/* College Crest & Title */}
            <a
              href="#home"
              className="stitch-brand flex items-center gap-3 shrink-0 rounded-lg py-1 focus-visible:ring-2 focus-visible:ring-secondary"
            >
              <CollegeLogo className="w-11 h-11 rounded-lg shadow-md border-2 border-secondary/60" />
              <div className="flex flex-col min-w-0">
                <span className="brand-title font-headline text-sm sm:text-base md:text-lg font-bold text-on-primary tracking-wide leading-tight">
                  Govt. Graduate College of Commerce
                </span>
                <span className="brand-subtitle font-label text-[11px] text-secondary tracking-wider font-semibold mt-1 leading-none">
                  KAMOKE, GUJRANWALA • STUDENT PORTAL
                </span>
              </div>
            </a>

            {/* Portal Actions */}
            <div className="flex items-center gap-2.5 shrink-0">
              <Link
                to="/login"
                className="hidden sm:inline-flex items-center gap-1.5 text-xs xl:text-sm font-semibold text-on-primary/95 hover:text-secondary px-3.5 py-2 rounded-md border border-white/25 hover:border-secondary transition whitespace-nowrap"
              >
                <i className="fa-solid fa-right-to-bracket"></i>
                <span>Sign In</span>
              </Link>
              <Link
                to="/register"
                className="hidden sm:inline-flex items-center gap-1.5 text-xs xl:text-sm font-bold bg-secondary text-on-secondary hover:bg-secondary-container px-4 py-2 rounded-md shadow-sm transition whitespace-nowrap"
              >
                <i className="fa-solid fa-user-graduate"></i>
                <span>Student Portal</span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                aria-label={mobileMenuOpen ? 'Close portal menu' : 'Open portal menu'}
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-nav-drawer"
                className="sm:hidden inline-flex items-center justify-center w-10 h-10 rounded-md border border-white/25 text-on-primary hover:bg-primary-container hover:border-secondary transition"
              >
                <i className={`fa-solid ${mobileMenuOpen ? 'fa-xmark' : 'fa-bars'} text-lg`}></i>
              </button>
            </div>
          </div>

          {/* Mobile Drawer */}
          {mobileMenuOpen && (
            <nav
              id="mobile-nav-drawer"
              aria-label="Mobile navigation"
              className="sm:hidden pb-4 pt-3 border-t border-white/15"
            >
              <div className="flex flex-col gap-2">
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded border border-white/25 text-on-primary text-sm font-semibold hover:bg-primary-container transition"
                >
                  <i className="fa-solid fa-right-to-bracket text-secondary"></i>Sign In
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-secondary text-on-secondary text-sm font-bold hover:bg-secondary-container transition"
                >
                  <i className="fa-solid fa-user-graduate"></i>Open Student Portal
                </Link>
              </div>
            </nav>
          )}
        </div>
      </header>

      {/* Notice Marquee */}
      <div className="overflow-hidden marquee-wrap">
        <div className="max-w-7xl mx-auto flex items-center">
          <span className="bg-primary text-secondary text-xs font-bold px-3.5 py-2 shrink-0 flex items-center border-r border-secondary/40">
            <i className="fa-solid fa-bullhorn fa-shake mr-1.5"></i> LATEST
          </span>
          <div className="overflow-hidden flex-1">
            <div className="marquee-track text-sm text-primary font-medium py-2">
              <span className="mx-8">
                <i className="fa-solid fa-circle-info mr-1.5 text-secondary"></i> Admissions open for BSIT &amp; ADP Commerce (UOG), I.Com (BISE Gujranwala), D.Com &amp; DIT (PBTE Lahore)
              </span>
              <span className="mx-8">
                <i className="fa-solid fa-calendar-check mr-1.5 text-secondary"></i> Attendance minimum requirement: 75%
              </span>
              <span className="mx-8">
                <i className="fa-solid fa-file-pen mr-1.5 text-secondary"></i> Daily lecture attendance tracked live on the portal
              </span>
              <span className="mx-8">
                <i className="fa-solid fa-id-card mr-1.5 text-secondary"></i> Students must carry their college ID card on campus
              </span>
              <span className="mx-8">
                <i className="fa-solid fa-circle-info mr-1.5 text-secondary"></i> Admissions open for BSIT &amp; ADP Commerce (UOG), I.Com (BISE Gujranwala), D.Com &amp; DIT (PBTE Lahore)
              </span>
              <span className="mx-8">
                <i className="fa-solid fa-calendar-check mr-1.5 text-secondary"></i> Attendance minimum requirement: 75%
              </span>
              <span className="mx-8">
                <i className="fa-solid fa-file-pen mr-1.5 text-secondary"></i> Daily lecture attendance tracked live on the portal
              </span>
              <span className="mx-8">
                <i className="fa-solid fa-id-card mr-1.5 text-secondary"></i> Students must carry their college ID card on campus
              </span>
            </div>
          </div>
        </div>
      </div>

      <main className="flex-1">
        {/* Stitch Hero Section */}
        <section id="home" className="relative bg-primary overflow-hidden">
          <img
            src={CAMPUS_PHOTO_URL}
            alt="Govt. Graduate College of Commerce, Kamoke campus building"
            className="absolute inset-0 w-full h-full object-cover object-center stitch-kenburns"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#061B35] via-[#061B35]/90 to-[#061B35]/55"
            aria-hidden="true"
          />

          <div className="relative z-10 max-w-7xl mx-auto px-4 md:px-6 py-12 md:py-20">
            <div className="max-w-3xl flex flex-col gap-3 a-fadeleft">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-primary-container/90 border border-secondary/50 text-secondary rounded-full text-xs font-semibold w-fit stitch-breathe">
                <i className="fa-solid fa-building-columns"></i> Higher Education Department Punjab
              </div>
              <p className="font-headline text-lg md:text-xl font-semibold text-on-primary/90 mt-1">Welcome to</p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-on-primary tracking-tight leading-[1.12]">
                Govt. Graduate College of Commerce{' '}
                <span className="stitch-text-gold-shimmer">Kamoke</span>
              </h1>
              <p className="font-title text-base sm:text-lg font-semibold text-secondary">
                Learn • Account • Lead — Commerce &amp; IT Education
              </p>
              <p className="font-body text-sm sm:text-base text-on-primary/90 max-w-2xl leading-relaxed">
                Official student and academic management portal for BSIT &amp; ADP Commerce (UOG), I.Com (BISE Gujranwala), and D.Com &amp; DIT (Punjab Board of Technical Education, Lahore). Admissions, attendance, timetable, and campus notices.
              </p>
            </div>

            {/* 5 White Feature Cards (Stitch Reference Layout) */}
            <div
              id="hero-features"
              className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5 md:gap-4 max-w-4xl mt-8 items-stretch a-faderight"
            >
              {HERO_FEATURES.map((feat) =>
                feat.isRoute ? (
                  <Link
                    key={feat.label}
                    to={feat.to}
                    className="stitch-hero-card p-4 flex flex-col items-center justify-center text-center gap-2 min-h-[114px]"
                  >
                    <span
                      className="material-symbols-outlined hero-card-icon text-3xl text-primary"
                      aria-hidden="true"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      {feat.icon}
                    </span>
                    <span className="font-title text-sm font-semibold text-primary leading-tight">
                      {feat.label}
                    </span>
                  </Link>
                ) : (
                  <a
                    key={feat.label}
                    href={feat.to}
                    className="stitch-hero-card p-4 flex flex-col items-center justify-center text-center gap-2 min-h-[114px]"
                  >
                    <span
                      className="material-symbols-outlined hero-card-icon text-3xl text-primary"
                      aria-hidden="true"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      {feat.icon}
                    </span>
                    <span className="font-title text-sm font-semibold text-primary leading-tight">
                      {feat.label}
                    </span>
                  </a>
                )
              )}
            </div>

            {/* Action Buttons (Stitch Reference Layout + Preserved Routes) */}
            <div className="hero-actions flex flex-wrap items-center gap-3 mt-7">
              <Link
                to="/login"
                className="stitch-shimmer inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-primary-container border border-white/25 text-on-primary font-label text-sm font-semibold transition hover:-translate-y-0.5 hover:border-secondary"
              >
                <i className="fa-solid fa-right-to-bracket text-secondary"></i>
                <span>Sign In to Portal</span>
              </Link>

              <Link
                to="/register"
                className="stitch-shimmer inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-secondary text-on-secondary font-label text-sm font-bold shadow-md transition hover:-translate-y-0.5 hover:bg-secondary-container"
              >
                <i className="fa-solid fa-user-plus"></i>
                <span>New Student Registration</span>
              </Link>
            </div>

            <div className="mt-6 flex items-center gap-2.5 text-xs text-on-primary/80">
              <i className="fa-solid fa-shield-halved text-secondary text-sm"></i>
              <span>Role-based access control for Principal, Faculty, Staff and Students</span>
            </div>
          </div>
        </section>

        {/* Academic Statistics Band */}
        <section className="grad-anim text-white border-y border-secondary/30">
          <div className="max-w-7xl mx-auto px-4 md:px-6 py-10 grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8 text-center">
            <div className="reveal">
              <i className="fa-solid fa-user-graduate text-2xl sm:text-3xl mb-2 text-secondary"></i>
              <div className="text-3xl sm:text-4xl font-bold font-display">{counts.programs}</div>
              <div className="text-xs sm:text-sm text-on-primary/85 mt-1">Academic Programs</div>
            </div>
            <div className="reveal">
              <i className="fa-solid fa-layer-group text-2xl sm:text-3xl mb-2 text-secondary"></i>
              <div className="text-3xl sm:text-4xl font-bold font-display">{counts.semesters}</div>
              <div className="text-xs sm:text-sm text-on-primary/85 mt-1">Semesters (BS)</div>
            </div>
            <div className="reveal">
              <i className="fa-solid fa-sun text-2xl sm:text-3xl mb-2 text-secondary"></i>
              <div className="text-3xl sm:text-4xl font-bold font-display">{counts.shifts}</div>
              <div className="text-xs sm:text-sm text-on-primary/85 mt-1">Shifts: Morning / Evening</div>
            </div>
            <div className="reveal">
              <i className="fa-solid fa-user-shield text-2xl sm:text-3xl mb-2 text-secondary"></i>
              <div className="text-3xl sm:text-4xl font-bold font-display">{counts.roles}</div>
              <div className="text-xs sm:text-sm text-on-primary/85 mt-1">Portal Roles</div>
            </div>
          </div>
        </section>

        {/* About the College (Stitch Layout + Existing Affiliation Highlights) */}
        <section id="about" className="bg-surface-container-low py-16 md:py-20">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Left: Real Campus Building Photo + Affiliations */}
              <div className="lg:col-span-5 reveal-left space-y-4">
                <div className="rounded-xl overflow-hidden shadow-md bg-surface border border-primary/10">
                  <img
                    src={CAMPUS_PHOTO_URL}
                    alt="Govt. Graduate College of Commerce, Kamoke building and campus lawn"
                    className="w-full aspect-[4/3] object-cover"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="card p-3.5 text-center">
                    <i className="fa-solid fa-landmark text-xl text-primary"></i>
                    <div className="font-semibold text-sm mt-1.5 text-primary">Public Sector</div>
                    <div className="text-xs text-on-surface-variant">Govt. of the Punjab</div>
                  </div>
                  <div className="card p-3.5 text-center">
                    <i className="fa-solid fa-award text-xl text-primary"></i>
                    <div className="font-semibold text-sm mt-1.5 text-primary">UOG Affiliated</div>
                    <div className="text-xs text-on-surface-variant">BSIT &amp; ADP Commerce</div>
                  </div>
                  <div className="card p-3.5 text-center">
                    <i className="fa-solid fa-school text-xl text-primary"></i>
                    <div className="font-semibold text-sm mt-1.5 text-primary">BISE Gujranwala</div>
                    <div className="text-xs text-on-surface-variant">I.Com (Intermediate)</div>
                  </div>
                  <div className="card p-3.5 text-center">
                    <i className="fa-solid fa-microchip text-xl text-primary"></i>
                    <div className="font-semibold text-sm mt-1.5 text-primary">PBTE Lahore</div>
                    <div className="text-xs text-on-surface-variant">D.Com &amp; DIT Programs</div>
                  </div>
                </div>
              </div>

              {/* Right: Introduction, Vision & Mission */}
              <div className="lg:col-span-7 reveal-right flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-0.5 bg-secondary inline-block" aria-hidden="true"></span>
                    <span className="font-label text-xs font-bold text-primary tracking-wider uppercase">
                      ABOUT THE COLLEGE
                    </span>
                  </div>
                  <h2 className="font-headline text-2xl sm:text-3xl font-bold text-primary leading-tight">
                    A premier public-sector college for commerce &amp; business education
                  </h2>
                </div>

                <p className="font-body text-on-surface-variant leading-relaxed">
                  Govt. Graduate College of Commerce, Kamoke is a public-sector institution in Kamoke, Gujranwala District, operating under the Higher Education Department, Government of the Punjab. The college offers BSIT and ADP Commerce affiliated with the University of Gujrat (UOG), Intermediate in Commerce (I.Com) affiliated with BISE Gujranwala, and technical/commerce diplomas (DIT &amp; D.Com) affiliated with the Punjab Board of Technical Education (PBTE), Lahore.
                </p>
                <p className="font-body text-on-surface-variant leading-relaxed">
                  This portal digitises daily academic operations: student records, lecture attendance, timetables, coursework and official notices, all in one secure place.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
                  <div className="card p-4 flex flex-col gap-2">
                    <div className="flex items-center gap-3">
                      <span className="w-10 h-10 rounded-full bg-secondary text-on-secondary flex items-center justify-center shrink-0 shadow-sm">
                        <i className="fa-solid fa-eye"></i>
                      </span>
                      <h3 className="font-title text-base font-bold text-primary">Vision</h3>
                    </div>
                    <p className="text-sm text-on-surface-variant leading-relaxed">
                      Produce skilled, ethical commerce graduates ready for industry and higher study.
                    </p>
                  </div>

                  <div className="card p-4 flex flex-col gap-2">
                    <div className="flex items-center gap-3">
                      <span className="w-10 h-10 rounded-full bg-secondary text-on-secondary flex items-center justify-center shrink-0 shadow-sm">
                        <i className="fa-solid fa-bullseye"></i>
                      </span>
                      <h3 className="font-title text-base font-bold text-primary">Mission</h3>
                    </div>
                    <p className="text-sm text-on-surface-variant leading-relaxed">
                      Quality, affordable and accessible education with modern, transparent administration.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Principal's Information & Message */}
        <section id="principal" className="bg-surface py-16 md:py-20 border-b border-outline-variant/40">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <div className="card p-6 sm:p-10 bg-surface border border-primary/15 shadow-lg relative overflow-hidden reveal">
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-primary via-secondary to-primary" aria-hidden="true" />
              <div className="flex flex-col md:flex-row items-center gap-8">
                <div className="relative shrink-0">
                  <div className="w-44 h-44 sm:w-52 sm:h-52 rounded-2xl overflow-hidden border-4 border-secondary/70 shadow-md bg-surface-container-low">
                    <PrincipalPhoto className="w-full h-full" />
                  </div>
                  <div className="absolute -bottom-3 -right-3 rounded-xl shadow-lg border-2 border-secondary bg-white">
                    <CollegeLogo className="w-14 h-14 rounded-xl" />
                  </div>
                </div>

                <div className="flex-1 text-center md:text-left">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary text-secondary text-xs font-semibold">
                    <i className="fa-solid fa-user-tie"></i> College Leadership
                  </div>
                  <h2 className="mt-3 text-2xl sm:text-3xl font-bold text-primary font-headline">
                    {PRINCIPAL_INFO.name}
                  </h2>
                  <p className="text-sm font-semibold text-on-surface-variant mt-1">
                    {PRINCIPAL_INFO.designation} • {PRINCIPAL_INFO.college}
                  </p>
                  <p className="mt-4 text-on-surface-variant leading-relaxed max-w-2xl">
                    “Our mission at Govt. Graduate College of Commerce, Kamoke is to cultivate disciplined, knowledgeable, and ethical commerce graduates equipped for modern industry and higher education. Through this digital portal, students, faculty, and administration stay seamlessly connected.”
                  </p>
                  <div className="principal-contact-pills mt-5 flex flex-wrap items-center justify-center md:justify-start gap-3 text-xs text-primary">
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-low border border-outline-variant/60 font-medium">
                      <i className="fa-solid fa-building-columns text-secondary"></i> Higher Education Department, Punjab
                    </span>
                    <a
                      href={`mailto:${COLLEGE_CONTACT.email}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-low border border-outline-variant/60 font-medium hover:border-secondary hover:bg-primary hover:text-white transition"
                    >
                      <i className="fa-solid fa-envelope text-secondary"></i> {COLLEGE_CONTACT.email}
                    </a>
                    <a
                      href={COLLEGE_CONTACT.phoneHref}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-low border border-outline-variant/60 font-medium hover:border-secondary hover:bg-primary hover:text-white transition"
                    >
                      <i className="fa-solid fa-phone text-secondary"></i> {COLLEGE_CONTACT.phone}
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Academic Programs (Stitch Navy Cards + Preserved Detailed Tabs) */}
        <section id="programs" className="bg-surface-container-low py-16 md:py-20">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <div className="text-center flex flex-col items-center gap-2 reveal">
              <span className="text-primary font-semibold text-xs tracking-wider uppercase">
                <i className="fa-solid fa-graduation-cap text-secondary mr-1.5"></i>PROGRAMS
              </span>
              <h2 className="font-headline text-2xl sm:text-3xl font-bold text-primary uppercase tracking-wide">
                Degrees &amp; Programs Offered
              </h2>
              <div className="w-14 h-0.5 bg-secondary mt-1" aria-hidden="true"></div>
            </div>

            {/* 5 Program Cards Grid (Stitch Visual Style) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mt-10 items-stretch reveal">
              {PROGRAMS_DATA.map((prog) => {
                const isSelected = activeTab === prog.id
                return (
                  <button
                    key={prog.id}
                    type="button"
                    onClick={() => setActiveTab(prog.id)}
                    className={`stitch-program-card text-left flex flex-col h-full ${
                      isSelected ? 'is-selected' : ''
                    }`}
                  >
                    <div className="px-4 py-4 bg-primary-container/80 border-b border-white/10 flex items-center justify-between">
                      <span className="w-10 h-10 rounded-lg bg-secondary text-on-secondary flex items-center justify-center shadow-sm">
                        <i className={`fa-solid ${prog.icon} text-lg`}></i>
                      </span>
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white/10 text-secondary border border-secondary/30">
                        {prog.boardShort}
                      </span>
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <h3 className="font-title text-base font-bold text-on-primary">{prog.title}</h3>
                        <p className="text-xs text-on-primary/75 mt-1">{prog.subtitle}</p>
                      </div>
                      <div className="pt-2 text-xs font-semibold text-secondary flex items-center gap-1">
                        <span>{isSelected ? 'Selected Details Below' : 'View Details'}</span>
                        <i className="fa-solid fa-arrow-right text-[10px]"></i>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Interactive Program Tabs */}
            <div className="program-tabs-row mt-10 flex flex-wrap justify-center gap-3 reveal">
              {PROGRAMS_DATA.map((prog) => (
                <button
                  key={prog.id}
                  type="button"
                  onClick={() => setActiveTab(prog.id)}
                  className={`tab-btn px-5 py-2.5 rounded-full border text-sm font-semibold transition ${
                    activeTab === prog.id ? 'active' : 'bg-surface hover:bg-surface-container'
                  }`}
                >
                  <i className={`fa-solid ${prog.icon} mr-2`}></i>
                  {prog.shortTitle}
                </button>
              ))}
            </div>

            {/* Selected Program Details Card */}
            <div className="mt-14 max-w-4xl mx-auto">
              <div key={selectedProgram.id} className="tab-pane a-zoom">
                <div className="card p-7 sm:p-9 min-h-[300px] flex flex-col justify-between shadow-sm border border-primary/15">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-5 mb-5 border-b border-outline-variant/40">
                      <div>
                        <h3 className="text-xl font-bold text-primary font-headline">
                          {selectedProgram.title}
                        </h3>
                        <div className="flex flex-wrap gap-x-6 gap-y-2.5 text-sm mt-3 text-on-surface-variant font-medium">
                          <span>
                            <i className="fa-solid fa-hourglass-half text-secondary mr-1.5"></i>
                            {selectedProgram.duration}
                          </span>
                          <span>
                            <i className="fa-solid fa-layer-group text-secondary mr-1.5"></i>
                            {selectedProgram.structure}
                          </span>
                          <span>
                            <i className="fa-solid fa-building-columns text-secondary mr-1.5"></i>
                            {selectedProgram.affiliation}
                          </span>
                        </div>
                      </div>
                    </div>
                    <p className="text-on-surface-variant leading-7">
                      {selectedProgram.description}
                    </p>
                  </div>
                  <div className="mt-7 pt-2 flex flex-wrap gap-2.5 text-xs font-semibold">
                    {selectedProgram.tags.map((tag) => (
                      <span
                        key={tag.label}
                        className="bg-primary/5 border border-primary/15 text-primary px-3.5 py-2 rounded-full"
                      >
                        <i className={`fa-solid ${tag.icon} text-secondary mr-1.5`}></i>
                        {tag.label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Academic Modules */}
        <section id="modules" className="bg-surface py-16 md:py-20">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <div className="text-center flex flex-col items-center gap-2 reveal">
              <span className="text-primary font-semibold text-xs tracking-wider uppercase">
                <i className="fa-solid fa-cubes text-secondary mr-1.5"></i>PORTAL MODULES
              </span>
              <h2 className="font-headline text-2xl sm:text-3xl font-bold text-primary uppercase tracking-wide">
                Core Academic Modules
              </h2>
              <div className="w-14 h-0.5 bg-secondary mt-1" aria-hidden="true"></div>
              <p className="text-sm text-on-surface-variant mt-2 max-w-xl">
                Designed specifically for college operations and intermediate/semester workflows.
              </p>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5 mt-10">
              {CORE_MODULES.map((mod) => (
                <div key={mod.title} className="card p-6 reveal">
                  <div className="ico w-12 h-12 rounded-xl grid place-items-center mb-4 text-lg">
                    <i className={`fa-solid ${mod.icon}`}></i>
                  </div>
                  <h3 className="font-title font-bold text-base text-primary">{mod.title}</h3>
                  <p className="text-sm text-on-surface-variant mt-1.5 leading-relaxed">{mod.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Role-Based Access & Institutional Strengths (Stitch Dark Navy Section) */}
        <section id="roles" className="relative bg-primary text-on-primary py-16 md:py-20 overflow-hidden">
          <img
            src={CAMPUS_PHOTO_URL}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-10 pointer-events-none"
          />
          <div className="relative z-10 max-w-7xl mx-auto px-4 md:px-6">
            <div className="text-center flex flex-col items-center gap-2 reveal">
              <h2 className="font-headline text-2xl sm:text-3xl font-bold text-on-primary tracking-wide uppercase">
                <i className="fa-solid fa-user-lock text-secondary mr-2"></i>Role-Based Access
              </h2>
              <div className="w-14 h-0.5 bg-secondary" aria-hidden="true"></div>
              <p className="text-on-primary/80 text-sm mt-1">
                Everyone sees only what they need with clear role permissions.
              </p>
            </div>

            {/* 4 Role Cards */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-10">
              {ROLE_CARDS.map((rc) => (
                <div
                  key={rc.title}
                  className="reveal bg-primary-container/90 border border-white/15 rounded-xl p-6 hover:border-secondary hover:-translate-y-1 transition text-center backdrop-blur-sm shadow-md"
                >
                  <div className="w-14 h-14 mx-auto rounded-full bg-white/10 border border-secondary/40 flex items-center justify-center mb-3">
                    <i className={`fa-solid ${rc.icon} text-2xl text-secondary`}></i>
                  </div>
                  <h3 className="font-title font-bold text-base text-on-primary">{rc.title}</h3>
                  <p className="text-xs text-on-primary/80 mt-2 leading-relaxed">{rc.desc}</p>
                </div>
              ))}
            </div>

            {/* 7-Pillar Highlights Strip (Stitch Why-Choose-Us Visual Motif) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-y-6 mt-12 pt-10 border-t border-white/15 reveal">
              {CAMPUS_STRENGTHS.map((item, idx) => (
                <div
                  key={item.label}
                  className={`flex flex-col items-center text-center gap-2 px-3 ${
                    idx < CAMPUS_STRENGTHS.length - 1 ? 'lg:border-r lg:border-white/15' : ''
                  }`}
                >
                  <span
                    className="material-symbols-outlined text-3xl text-secondary"
                    aria-hidden="true"
                    style={{ fontVariationSettings: "'FILL' 0, 'wght' 300" }}
                  >
                    {item.icon}
                  </span>
                  <span className="font-title text-xs sm:text-sm font-semibold text-on-primary leading-snug">
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Campus Facilities */}
        <section id="facilities" className="bg-surface-container-low py-16 md:py-20">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <div className="text-center flex flex-col items-center gap-2 reveal">
              <span className="text-primary font-semibold text-xs tracking-wider uppercase">
                <i className="fa-solid fa-building text-secondary mr-1.5"></i>CAMPUS
              </span>
              <h2 className="font-headline text-2xl sm:text-3xl font-bold text-primary uppercase tracking-wide">
                Campus Facilities
              </h2>
              <div className="w-14 h-0.5 bg-secondary mt-1" aria-hidden="true"></div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 mt-10">
              {FACILITIES.map((fac) => (
                <div key={fac.title} className="card p-5 text-center reveal">
                  <div className="ico w-12 h-12 mx-auto rounded-xl grid place-items-center text-xl">
                    <i className={`fa-solid ${fac.icon}`}></i>
                  </div>
                  <h3 className="font-title font-bold text-primary mt-3 text-sm sm:text-base">
                    {fac.title}
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-1.5 leading-relaxed">{fac.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Latest College Notices */}
        <section id="notices" className="bg-surface py-16 md:py-20 border-y border-outline-variant/40">
          <div className="max-w-5xl mx-auto px-4 md:px-6">
            <div className="text-center flex flex-col items-center gap-2 reveal">
              <span className="text-primary font-semibold text-xs tracking-wider uppercase">
                <i className="fa-solid fa-bell text-secondary mr-1.5"></i>NOTICE BOARD
              </span>
              <h2 className="font-headline text-2xl sm:text-3xl font-bold text-primary uppercase tracking-wide">
                Latest College Notices
              </h2>
              <div className="w-14 h-0.5 bg-secondary mt-1" aria-hidden="true"></div>
            </div>

            <div className="mt-10 space-y-3.5">
              {NOTICES.map((n) => (
                <div
                  key={n.title}
                  className="notice-item reveal-left flex flex-wrap sm:flex-nowrap gap-4 items-start p-4 sm:p-5 rounded-xl border border-outline-variant/60 bg-surface-container-low/60"
                >
                  <div className="w-14 shrink-0 text-center bg-primary text-on-primary rounded-lg py-1.5 border border-secondary/40">
                    <div className="text-[11px] text-secondary font-bold tracking-wider">{n.month}</div>
                    <div className="font-bold text-lg leading-tight">{n.day}</div>
                  </div>
                  <div className="flex-1 min-w-[200px]">
                    <div className="font-bold text-primary">{n.title}</div>
                    <p className="text-sm text-on-surface-variant mt-0.5">{n.desc}</p>
                  </div>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-semibold shrink-0 ${n.badgeClass}`}>
                    <i className={`fa-solid ${n.badgeIcon} mr-1`}></i>
                    {n.badge}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Admissions & Required Documents */}
        <section id="admission" className="bg-surface-container-low py-16 md:py-20">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <div className="text-center flex flex-col items-center gap-2 reveal">
              <span className="text-primary font-semibold text-xs tracking-wider uppercase">
                <i className="fa-solid fa-door-open text-secondary mr-1.5"></i>ADMISSIONS
              </span>
              <h2 className="font-headline text-2xl sm:text-3xl font-bold text-primary uppercase tracking-wide">
                How to Get Admission
              </h2>
              <div className="w-14 h-0.5 bg-secondary mt-1" aria-hidden="true"></div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mt-12">
              {ADMISSION_STEPS.map((st) => (
                <div key={st.title} className="reveal text-center">
                  <div className="w-16 h-16 mx-auto rounded-full bg-primary text-secondary border-2 border-secondary grid place-items-center text-2xl shadow-md">
                    <i className={`fa-solid ${st.icon}`}></i>
                  </div>
                  <div className="font-title font-bold mt-3 text-primary">{st.title}</div>
                  <p className="text-xs sm:text-sm text-on-surface-variant mt-1">{st.desc}</p>
                </div>
              ))}
            </div>

            <div className="mt-10 card p-6 sm:p-7 reveal bg-surface">
              <div className="font-title font-bold text-primary mb-4 flex items-center text-base sm:text-lg">
                <i className="fa-solid fa-list-check text-secondary mr-2.5 text-xl"></i>
                Documents Required for Admission
              </div>
              <ul className="grid sm:grid-cols-2 gap-3 text-sm text-on-surface-variant">
                {REQUIRED_DOCUMENTS.map((doc) => (
                  <li key={doc} className="flex items-start gap-2.5">
                    <i className="fa-solid fa-circle-check text-secondary mt-0.5 shrink-0"></i>
                    <span>{doc}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Frequently Asked Questions */}
        <section id="faq" className="bg-surface py-16 md:py-20 border-y border-outline-variant/40">
          <div className="max-w-3xl mx-auto px-4 md:px-6">
            <div className="text-center flex flex-col items-center gap-2 reveal">
              <span className="text-primary font-semibold text-xs tracking-wider uppercase">
                <i className="fa-solid fa-circle-question text-secondary mr-1.5"></i>FAQ
              </span>
              <h2 className="font-headline text-2xl sm:text-3xl font-bold text-primary uppercase tracking-wide">
                Frequently Asked Questions
              </h2>
              <div className="w-14 h-0.5 bg-secondary mt-1" aria-hidden="true"></div>
            </div>

            <div className="mt-10 space-y-3">
              {FAQS.map((item, idx) => (
                <div key={item.q} className={`acc card reveal ${openFaqs[idx] ? 'open' : ''}`}>
                  <button
                    type="button"
                    onClick={() => toggleFaq(idx)}
                    className="w-full flex justify-between items-center p-4 sm:p-5 text-left font-semibold text-primary"
                  >
                    <span className="flex items-center gap-2.5">
                      <i className={`fa-solid ${item.icon} text-secondary`}></i>
                      <span>{item.q}</span>
                    </span>
                    <i className="fa-solid fa-chevron-down acc-arrow text-on-surface-variant shrink-0 ml-2"></i>
                  </button>
                  <div className="acc-body px-4 sm:px-5 pb-4 text-sm text-on-surface-variant leading-relaxed">
                    {item.a}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Contact Information & Inquiry Form */}
        <section id="contact" className="bg-surface-container-low py-16 md:py-20">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <div className="text-center flex flex-col items-center gap-2 reveal">
              <span className="text-primary font-semibold text-xs tracking-wider uppercase">
                <i className="fa-solid fa-envelope text-secondary mr-1.5"></i>CONTACT
              </span>
              <h2 className="font-headline text-2xl sm:text-3xl font-bold text-primary uppercase tracking-wide">
                Get in Touch
              </h2>
              <div className="w-14 h-0.5 bg-secondary mt-1" aria-hidden="true"></div>
            </div>

            <div className="grid lg:grid-cols-2 gap-8 mt-10">
              <div className="space-y-4 reveal-left">
                <div className="card p-5 flex gap-4 items-center">
                  <span className="w-12 h-12 rounded-full bg-primary text-secondary grid place-items-center shrink-0">
                    <i className="fa-solid fa-location-dot"></i>
                  </span>
                  <div>
                    <div className="font-bold text-primary">Address</div>
                    <div className="text-sm text-on-surface-variant">
                      Govt. Graduate College of Commerce, Kamoke, District Gujranwala, Punjab, Pakistan
                    </div>
                  </div>
                </div>

                <div className="card p-5 flex gap-4 items-center">
                  <span className="w-12 h-12 rounded-full bg-primary text-secondary grid place-items-center shrink-0">
                    <i className="fa-solid fa-phone"></i>
                  </span>
                  <div>
                    <div className="font-bold text-primary">Phone</div>
                    <div className="text-sm text-on-surface-variant">
                      <a href={COLLEGE_CONTACT.phoneHref} className="hover:text-primary font-semibold transition">
                        {COLLEGE_CONTACT.phone}
                      </a>{' '}
                      / Official Admission Desk
                    </div>
                  </div>
                </div>

                <div className="card p-5 flex gap-4 items-center">
                  <span className="w-12 h-12 rounded-full bg-primary text-secondary grid place-items-center shrink-0">
                    <i className="fa-solid fa-envelope"></i>
                  </span>
                  <div>
                    <div className="font-bold text-primary">Email</div>
                    <div className="text-sm text-on-surface-variant">
                      <a href={`mailto:${COLLEGE_CONTACT.email}`} className="hover:text-primary font-semibold transition">
                        {COLLEGE_CONTACT.email}
                      </a>
                    </div>
                  </div>
                </div>

                <div className="card p-5 flex gap-4 items-center">
                  <span className="w-12 h-12 rounded-full bg-primary text-secondary grid place-items-center shrink-0">
                    <i className="fa-solid fa-clock"></i>
                  </span>
                  <div>
                    <div className="font-bold text-primary">Office Hours</div>
                    <div className="text-sm text-on-surface-variant">Monday – Saturday, 8:00 AM – 2:00 PM</div>
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <a
                    href={COLLEGE_CONTACT.facebookUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Facebook"
                    className="w-11 h-11 rounded-full bg-primary text-on-primary border border-secondary/50 grid place-items-center hover:bg-secondary hover:text-primary transition shadow"
                  >
                    <i className="fa-brands fa-facebook-f"></i>
                  </a>
                  <a
                    href={COLLEGE_CONTACT.whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="WhatsApp"
                    className="w-11 h-11 rounded-full bg-primary text-on-primary border border-secondary/50 grid place-items-center hover:bg-secondary hover:text-primary transition shadow"
                  >
                    <i className="fa-brands fa-whatsapp"></i>
                  </a>
                  <a
                    href="https://youtube.com"
                    target="_blank"
                    rel="noreferrer"
                    aria-label="YouTube"
                    className="w-11 h-11 rounded-full bg-primary text-on-primary border border-secondary/50 grid place-items-center hover:bg-secondary hover:text-primary transition shadow"
                  >
                    <i className="fa-brands fa-youtube"></i>
                  </a>
                  <a
                    href="https://instagram.com"
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Instagram"
                    className="w-11 h-11 rounded-full bg-primary text-on-primary border border-secondary/50 grid place-items-center hover:bg-secondary hover:text-primary transition shadow"
                  >
                    <i className="fa-brands fa-instagram"></i>
                  </a>
                </div>
              </div>

              <form className="card p-6 sm:p-7 reveal-right space-y-4" onSubmit={handleContactSubmit}>
                <div className="font-title font-bold text-lg text-primary flex items-center">
                  <i className="fa-solid fa-paper-plane text-secondary mr-2"></i>Send us a message
                </div>
                <div className="relative">
                  <i className="fa-solid fa-user absolute left-3.5 top-3.5 text-on-surface-variant"></i>
                  <input
                    required
                    placeholder="Your name"
                    className="w-full border rounded-lg pl-10 pr-3 py-3 text-sm border-outline-variant bg-surface"
                  />
                </div>
                <div className="relative">
                  <i className="fa-solid fa-envelope absolute left-3.5 top-3.5 text-on-surface-variant"></i>
                  <input
                    required
                    type="email"
                    placeholder="Email address"
                    className="w-full border rounded-lg pl-10 pr-3 py-3 text-sm border-outline-variant bg-surface"
                  />
                </div>
                <div className="relative">
                  <i className="fa-solid fa-message absolute left-3.5 top-3.5 text-on-surface-variant"></i>
                  <textarea
                    required
                    rows={4}
                    placeholder="Your message or inquiry..."
                    className="w-full border rounded-lg pl-10 pr-3 py-3 text-sm border-outline-variant bg-surface"
                  ></textarea>
                </div>
                <button type="submit" className="landing-btn-primary w-full">
                  <i className="fa-solid fa-paper-plane"></i>
                  <span>Send Message</span>
                </button>
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* Stitch Navy & Gold Footer */}
      <footer className="bg-primary text-on-primary pt-14 pb-6 border-t-4 border-secondary">
        <div className="max-w-7xl mx-auto px-4 md:px-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 pb-10 border-b border-white/15">
            {/* College Identity & Contact */}
            <div className="lg:col-span-4 flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <CollegeLogo className="w-11 h-11 rounded-lg border-2 border-secondary/60" />
                <div>
                  <div className="font-headline font-bold text-base text-on-primary leading-tight">
                    GGCC Kamoke
                  </div>
                  <div className="text-[11px] text-secondary font-semibold">
                    Govt. Graduate College of Commerce
                  </div>
                </div>
              </div>
              <p className="text-xs sm:text-sm text-on-primary/80 leading-relaxed mt-1">
                Official student and academic management portal of Govt. Graduate College of Commerce, Kamoke (Gujranwala). Higher Education Department, Punjab.
              </p>
              <ul className="flex flex-col gap-2 text-xs sm:text-sm text-on-primary/90 mt-1">
                <li className="flex items-center gap-2">
                  <i className="fa-solid fa-location-dot text-secondary shrink-0"></i>
                  <span>Kamoke, District Gujranwala, Punjab</span>
                </li>
                <li className="flex items-center gap-2">
                  <i className="fa-solid fa-phone text-secondary shrink-0"></i>
                  <a href={COLLEGE_CONTACT.phoneHref} className="hover:text-secondary transition">
                    {COLLEGE_CONTACT.phone}
                  </a>
                </li>
                <li className="flex items-center gap-2">
                  <i className="fa-solid fa-envelope text-secondary shrink-0"></i>
                  <a href={`mailto:${COLLEGE_CONTACT.email}`} className="hover:text-secondary transition break-all">
                    {COLLEGE_CONTACT.email}
                  </a>
                </li>
              </ul>
            </div>

            {/* Quick Navigation */}
            <div className="lg:col-span-3 flex flex-col gap-3">
              <h3 className="font-title text-sm font-bold text-secondary uppercase tracking-wider">
                QUICK LINKS
              </h3>
              <ul className="grid grid-cols-2 sm:grid-cols-1 gap-y-2 gap-x-4 text-sm text-on-primary/85">
                <li>
                  <a className="hover:text-secondary transition inline-flex items-center gap-1.5" href="#home">
                    <i className="fa-solid fa-chevron-right text-[10px] text-secondary"></i>Home
                  </a>
                </li>
                <li>
                  <a className="hover:text-secondary transition inline-flex items-center gap-1.5" href="#about">
                    <i className="fa-solid fa-chevron-right text-[10px] text-secondary"></i>About College
                  </a>
                </li>
                <li>
                  <a className="hover:text-secondary transition inline-flex items-center gap-1.5" href="#programs">
                    <i className="fa-solid fa-chevron-right text-[10px] text-secondary"></i>Academic Programs
                  </a>
                </li>
                <li>
                  <a className="hover:text-secondary transition inline-flex items-center gap-1.5" href="#modules">
                    <i className="fa-solid fa-chevron-right text-[10px] text-secondary"></i>Portal Modules
                  </a>
                </li>
                <li>
                  <a className="hover:text-secondary transition inline-flex items-center gap-1.5" href="#notices">
                    <i className="fa-solid fa-chevron-right text-[10px] text-secondary"></i>Notice Board
                  </a>
                </li>
                <li>
                  <a className="hover:text-secondary transition inline-flex items-center gap-1.5" href="#admission">
                    <i className="fa-solid fa-chevron-right text-[10px] text-secondary"></i>Admissions
                  </a>
                </li>
              </ul>
            </div>

            {/* Student & Staff Portal */}
            <div className="lg:col-span-3 flex flex-col gap-3">
              <h3 className="font-title text-sm font-bold text-secondary uppercase tracking-wider">
                STUDENT &amp; STAFF PORTAL
              </h3>
              <ul className="space-y-2.5 text-sm text-on-primary/85">
                <li>
                  <Link to="/login" className="hover:text-secondary transition inline-flex items-center gap-2">
                    <i className="fa-solid fa-right-to-bracket text-secondary"></i>Sign In to Portal
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-secondary transition inline-flex items-center gap-2">
                    <i className="fa-solid fa-user-plus text-secondary"></i>New Student Registration
                  </Link>
                </li>
                <li>
                  <Link to="/privacy" className="hover:text-secondary transition inline-flex items-center gap-2">
                    <i className="fa-solid fa-lock text-secondary"></i>Privacy &amp; Data Security
                  </Link>
                </li>
                <li>
                  <Link to="/support" className="hover:text-secondary transition inline-flex items-center gap-2">
                    <i className="fa-solid fa-headset text-secondary"></i>Help &amp; Support
                  </Link>
                </li>
              </ul>
            </div>

            {/* Follow Us & Watermark Crest */}
            <div className="lg:col-span-2 flex flex-col justify-between gap-4">
              <div className="flex flex-col gap-3">
                <h3 className="font-title text-sm font-bold text-secondary uppercase tracking-wider">
                  FOLLOW US
                </h3>
                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={COLLEGE_CONTACT.facebookUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="GGCC Kamoke on Facebook"
                    className="w-9 h-9 rounded-full border border-white/35 flex items-center justify-center text-on-primary hover:border-secondary hover:text-secondary transition"
                  >
                    <i className="fa-brands fa-facebook-f text-sm"></i>
                  </a>
                  <a
                    href={COLLEGE_CONTACT.whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="GGCC Kamoke on WhatsApp"
                    className="w-9 h-9 rounded-full border border-white/35 flex items-center justify-center text-on-primary hover:border-secondary hover:text-secondary transition"
                  >
                    <i className="fa-brands fa-whatsapp text-sm"></i>
                  </a>
                  <a
                    href="https://youtube.com"
                    target="_blank"
                    rel="noreferrer"
                    aria-label="GGCC Kamoke on YouTube"
                    className="w-9 h-9 rounded-full border border-white/35 flex items-center justify-center text-on-primary hover:border-secondary hover:text-secondary transition"
                  >
                    <i className="fa-brands fa-youtube text-sm"></i>
                  </a>
                  <a
                    href="https://instagram.com"
                    target="_blank"
                    rel="noreferrer"
                    aria-label="GGCC Kamoke on Instagram"
                    className="w-9 h-9 rounded-full border border-white/35 flex items-center justify-center text-on-primary hover:border-secondary hover:text-secondary transition"
                  >
                    <i className="fa-brands fa-instagram text-sm"></i>
                  </a>
                </div>
              </div>

              <div className="hidden lg:flex items-center justify-end opacity-20" aria-hidden="true">
                <CollegeLogo className="w-20 h-20 rounded-xl" />
              </div>
            </div>
          </div>

          <div className="pt-5 text-center text-xs text-on-primary/75 flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-3">
            <span>© 2026 Govt. Graduate College of Commerce, Kamoke (Gujranwala). All rights reserved.</span>
            <span className="hidden sm:inline text-white/30">•</span>
            <span className="text-on-primary/90">
              Founder: <strong className="text-secondary font-semibold">Muhammad Jawad</strong>
            </span>
          </div>
        </div>
      </footer>

      {/* Back to top */}
      <button
        id="toTop"
        type="button"
        className={`fixed bottom-6 right-6 w-12 h-12 rounded-full shadow-xl z-50 grid place-items-center transition-all duration-300 ${
          showToTop ? 'show opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        aria-label="Back to top"
      >
        <i className="fa-solid fa-arrow-up"></i>
      </button>

      {/* Toast alert */}
      {toastMsg && (
        <div className="fixed top-5 right-5 z-[100] bg-primary text-on-primary border border-secondary px-4 py-3 rounded-xl shadow-xl flex items-center gap-2.5">
          <i className="fa-solid fa-circle-check text-secondary"></i>
          <span className="text-sm font-medium">{toastMsg}</span>
        </div>
      )}
    </div>
  )
}
