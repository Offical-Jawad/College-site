import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { COLLEGE_CONTACT } from '../components/CollegeBrand'
import { PublicHeader, PublicFooter } from '../components/PublicShell'
import './Landing.css'
import './Privacy.css'

const TOC_ITEMS = [
  { id: 'collect', icon: 'fa-database', label: 'Information we collect' },
  { id: 'use', icon: 'fa-gears', label: 'How we use it' },
  { id: 'access', icon: 'fa-user-shield', label: 'Who can see your data' },
  { id: 'security', icon: 'fa-shield-halved', label: 'Security' },
  { id: 'password', icon: 'fa-key', label: 'Password safety' },
  { id: 'cookies', icon: 'fa-cookie-bite', label: 'Cookies & sessions' },
  { id: 'retention', icon: 'fa-box-archive', label: 'Data retention' },
  { id: 'rights', icon: 'fa-scale-balanced', label: 'Your rights' },
  { id: 'changes', icon: 'fa-pen-to-square', label: 'Policy changes' },
  { id: 'contact', icon: 'fa-envelope', label: 'Contact us' }
]

const PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  left: `${(i * 5.7 + 3) % 100}%`,
  size: 4 + (i % 8) * 1.5,
  duration: 8 + (i % 6) * 2,
  delay: (i * 0.5) % 6
}))

export default function Privacy() {
  const [activeSection, setActiveSection] = useState('collect')
  const [scrollProgress, setScrollProgress] = useState(0)
  const [showToTop, setShowToTop] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      const h = document.documentElement
      const winScroll = document.body.scrollTop || h.scrollTop
      const height = h.scrollHeight - h.clientHeight
      const scrolled = height > 0 ? (winScroll / height) * 100 : 0
      setScrollProgress(scrolled)
      setShowToTop(winScroll > 400)

      let currentId = 'collect'
      TOC_ITEMS.forEach(({ id }) => {
        const el = document.getElementById(id)
        if (el) {
          const rect = el.getBoundingClientRect()
          if (rect.top <= 180) {
            currentId = id
          }
        }
      })
      setActiveSection(currentId)
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    handleScroll()
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return (
    <div className="privacy-page bg-surface-container-low text-on-surface min-h-screen flex flex-col">
      {/* Scroll progress bar */}
      <div
        className="fixed top-0 left-0 h-1 bg-secondary z-[60] transition-all duration-150"
        style={{ width: `${scrollProgress}%` }}
      />

      <PublicHeader active="privacy" />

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
        <i className="fa-solid fa-shield-halved absolute top-10 right-[12%] text-7xl text-white/10 a-float pointer-events-none"></i>
        <i
          className="fa-solid fa-user-lock absolute bottom-6 right-[28%] text-5xl text-white/10 a-float pointer-events-none"
          style={{ animationDelay: '1.5s' }}
        ></i>

        <div className="relative max-w-7xl mx-auto px-4 md:px-6 py-14 md:py-16">
          <span className="inline-flex items-center gap-2 px-3 py-1 bg-primary-container/90 rounded-full text-xs font-semibold border border-secondary/50 text-secondary">
            <i className="fa-solid fa-lock"></i>PRIVACY &amp; DATA SECURITY
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold mt-4 leading-tight font-display">
            Privacy <span className="stitch-text-gold-shimmer">Policy</span>
          </h1>
          <p className="mt-3 text-on-primary/85 max-w-2xl">
            How the Govt. Graduate College of Commerce, Kamoke portal collects, uses and protects your information.
          </p>
          <div className="mt-5 flex flex-wrap gap-4 text-xs text-secondary">
            <span><i className="fa-regular fa-calendar mr-1"></i>Last updated: November 23, 2026</span>
            <span><i className="fa-solid fa-clock mr-1"></i>Reading time: ~4 min</span>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 md:px-6 py-10 grid lg:grid-cols-4 gap-8">
        {/* Table of Contents */}
        <aside className="lg:col-span-1 print:hidden">
          <div className="lg:sticky lg:top-24 bg-white border border-primary/10 rounded-xl p-4 shadow-sm">
            <div className="text-xs font-bold text-primary uppercase mb-3 px-2 tracking-wider font-title">
              On this page
            </div>
            <nav className="space-y-1">
              {TOC_ITEMS.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium border-l-[3px] transition ${
                    activeSection === item.id
                      ? 'bg-primary text-on-primary border-secondary font-semibold'
                      : 'text-on-surface-variant border-transparent hover:bg-surface-container-low hover:text-primary'
                  }`}
                >
                  <i className={`fa-solid ${item.icon} w-4 text-center text-secondary`}></i>
                  <span>{item.label}</span>
                </a>
              ))}
            </nav>
            <button
              onClick={() => window.print()}
              className="mt-4 w-full py-2 px-3 rounded-lg border border-primary/20 text-xs font-semibold text-primary hover:bg-primary hover:text-white transition flex items-center justify-center gap-1.5"
            >
              <i className="fa-solid fa-print text-secondary"></i>Print this page
            </button>
          </div>
        </aside>

        {/* Content Column */}
        <div className="lg:col-span-3 space-y-6">
          <div className="flex gap-3 p-4 rounded-xl bg-[#FFF9E6] border border-secondary/50 text-sm text-primary">
            <i className="fa-solid fa-triangle-exclamation mt-0.5 text-secondary"></i>
            <div>
              <b>Draft for review.</b> This is a sample policy written to match the portal's features. The college administration should review and approve the final wording before publishing.
            </div>
          </div>

          {/* 1. Information we collect */}
          <section id="collect" className="p-6 sm:p-7">
            <h2 className="text-lg sm:text-xl font-bold text-primary flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-primary text-secondary grid place-items-center text-sm shrink-0">
                <i className="fa-solid fa-database"></i>
              </span>
              Information we collect
            </h2>
            <p className="mt-3 text-sm text-on-surface-variant leading-relaxed">
              When you register and use the portal we may collect the following information:
            </p>
            <ul className="mt-4 space-y-2.5 text-sm text-on-surface-variant">
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-secondary mt-2"></i>
                <span><b>Personal details:</b> full name, father/guardian name, date of birth, gender, CNIC / B-Form number.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-secondary mt-2"></i>
                <span><b>Contact details:</b> mobile number, college email, residential address, guardian name and contact.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-secondary mt-2"></i>
                <span><b>Academic details:</b> program, semester / year, section, shift and roll number.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-secondary mt-2"></i>
                <span><b>Portal activity:</b> lecture attendance, assignment submissions, sign-in time and device/browser type.</span>
              </li>
            </ul>
          </section>

          {/* 2. How we use your information */}
          <section id="use" className="p-6 sm:p-7">
            <h2 className="text-lg sm:text-xl font-bold text-primary flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-primary text-secondary grid place-items-center text-sm shrink-0">
                <i className="fa-solid fa-gears"></i>
              </span>
              How we use your information
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-on-surface-variant">
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-secondary mt-2"></i>
                <span>To create and manage your student account and roll number.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-secondary mt-2"></i>
                <span>To record lecture attendance and show your attendance percentage.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-secondary mt-2"></i>
                <span>To publish timetables, assignments, datesheets and official notices.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-secondary mt-2"></i>
                <span>To contact you or your guardian about academic matters.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-secondary mt-2"></i>
                <span>To keep the portal secure and prevent unauthorised access.</span>
              </li>
            </ul>
            <p className="mt-4 text-sm font-semibold text-primary flex items-center">
              <i className="fa-solid fa-ban text-rose-500 mr-2"></i>We do not sell your personal information and do not use it for advertising.
            </p>
          </section>

          {/* 3. Who can see your data */}
          <section id="access" className="p-6 sm:p-7">
            <h2 className="text-lg sm:text-xl font-bold text-primary flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-primary text-secondary grid place-items-center text-sm shrink-0">
                <i className="fa-solid fa-user-shield"></i>
              </span>
              Who can see your data
            </h2>
            <p className="mt-3 text-sm text-on-surface-variant leading-relaxed">
              Access to the portal is <b>role-based</b>. Each person sees only what their role requires:
            </p>
            <div className="grid sm:grid-cols-3 gap-3.5 mt-4">
              <div className="p-4 rounded-xl bg-surface-container-low border border-primary/10 text-center">
                <i className="fa-solid fa-user-tie text-primary text-2xl"></i>
                <div className="font-semibold text-sm mt-2 text-primary">Principal / Admin</div>
                <div className="text-xs text-on-surface-variant mt-1">Full records, reports and approvals.</div>
              </div>
              <div className="p-4 rounded-xl bg-surface-container-low border border-primary/10 text-center">
                <i className="fa-solid fa-chalkboard-user text-primary text-2xl"></i>
                <div className="font-semibold text-sm mt-2 text-primary">Faculty</div>
                <div className="text-xs text-on-surface-variant mt-1">Their own classes: attendance and coursework.</div>
              </div>
              <div className="p-4 rounded-xl bg-surface-container-low border border-primary/10 text-center">
                <i className="fa-solid fa-user-graduate text-primary text-2xl"></i>
                <div className="font-semibold text-sm mt-2 text-primary">Student</div>
                <div className="text-xs text-on-surface-variant mt-1">Only their own profile and records.</div>
              </div>
            </div>
          </section>

          {/* 4. Security */}
          <section id="security" className="p-6 sm:p-7">
            <h2 className="text-lg sm:text-xl font-bold text-primary flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-primary text-secondary grid place-items-center text-sm shrink-0">
                <i className="fa-solid fa-shield-halved"></i>
              </span>
              Security
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-on-surface-variant">
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-secondary mt-2"></i>
                <span>Accounts are protected by encrypted passwords and role-based permissions.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-secondary mt-2"></i>
                <span>Data is accessed only by authorised college staff for official academic purposes.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-secondary mt-2"></i>
                <span>No online system is 100% secure, so please follow the password tips below.</span>
              </li>
            </ul>
          </section>

          {/* 5. Password safety */}
          <section id="password" className="p-6 sm:p-7">
            <h2 className="text-lg sm:text-xl font-bold text-primary flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-primary text-secondary grid place-items-center text-sm shrink-0">
                <i className="fa-solid fa-key"></i>
              </span>
              Password safety
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-on-surface-variant">
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-check text-secondary mt-1"></i>
                <span><b>Never share your password</b> with anyone, including friends and classmates. The college office will never ask for it.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-check text-secondary mt-1"></i>
                <span>Use a strong password: mix letters, numbers and symbols, at least 8 characters.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-check text-secondary mt-1"></i>
                <span>Do not tick "Remember me" on shared or public computers.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-check text-secondary mt-1"></i>
                <span>Sign out after each session, and report any suspicious activity to the college administration.</span>
              </li>
            </ul>
          </section>

          {/* 6. Cookies & sessions */}
          <section id="cookies" className="p-6 sm:p-7">
            <h2 className="text-lg sm:text-xl font-bold text-primary flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-primary text-secondary grid place-items-center text-sm shrink-0">
                <i className="fa-solid fa-cookie-bite"></i>
              </span>
              Cookies &amp; sessions
            </h2>
            <p className="mt-3 text-sm text-on-surface-variant leading-relaxed">
              The portal uses small session data stored securely in your browser (tokens and storage) to keep you signed in and to remember the "Remember me" option. You can clear this data anytime from your browser settings; you will simply need to sign in again.
            </p>
          </section>

          {/* 7. Data retention */}
          <section id="retention" className="p-6 sm:p-7">
            <h2 className="text-lg sm:text-xl font-bold text-primary flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-primary text-secondary grid place-items-center text-sm shrink-0">
                <i className="fa-solid fa-box-archive"></i>
              </span>
              Data retention
            </h2>
            <p className="mt-3 text-sm text-on-surface-variant leading-relaxed">
              Student records are kept for as long as you are enrolled and for the period required by college regulations and Higher Education Department rules. Records that are no longer needed may be archived or removed by the administration.
            </p>
          </section>

          {/* 8. Your rights */}
          <section id="rights" className="p-6 sm:p-7">
            <h2 className="text-lg sm:text-xl font-bold text-primary flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-primary text-secondary grid place-items-center text-sm shrink-0">
                <i className="fa-solid fa-scale-balanced"></i>
              </span>
              Your rights
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-on-surface-variant">
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-secondary mt-2"></i>
                <span>Ask to view the personal information the college holds about you.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-secondary mt-2"></i>
                <span>Ask the college office to correct incorrect details (name, phone, address, etc.).</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-secondary mt-2"></i>
                <span>Ask questions about how your academic and personal data is used.</span>
              </li>
            </ul>
            <p className="mt-3 text-xs text-on-surface-variant">
              * Official records (such as attendance and results) can only be amended by the college administration after verification.
            </p>
          </section>

          {/* 9. Policy changes */}
          <section id="changes" className="p-6 sm:p-7">
            <h2 className="text-lg sm:text-xl font-bold text-primary flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-primary text-secondary grid place-items-center text-sm shrink-0">
                <i className="fa-solid fa-pen-to-square"></i>
              </span>
              Policy changes
            </h2>
            <p className="mt-3 text-sm text-on-surface-variant leading-relaxed">
              We may update this policy from time to time. The "Last updated" date at the top shows when it last changed. Important changes will be announced on the college notice board.
            </p>
          </section>

          {/* 10. Contact us */}
          <section id="contact" className="p-6 sm:p-7">
            <h2 className="text-lg sm:text-xl font-bold text-primary flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-primary text-secondary grid place-items-center text-sm shrink-0">
                <i className="fa-solid fa-envelope"></i>
              </span>
              Contact us
            </h2>
            <p className="mt-3 text-sm text-on-surface-variant leading-relaxed">
              Questions about privacy? Contact the college office:
            </p>
            <ul className="mt-4 space-y-2.5 text-sm text-primary">
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-location-dot text-secondary mt-1"></i>
                <span>Govt. Graduate College of Commerce, Kamoke, District Gujranwala, Punjab</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-clock text-secondary mt-1"></i>
                <span>Mon–Sat, 8:00 AM – 2:00 PM</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-phone text-secondary mt-1"></i>
                <a href={COLLEGE_CONTACT.phoneHref} className="hover:text-secondary font-semibold transition">
                  {COLLEGE_CONTACT.phone}
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-envelope text-secondary mt-1"></i>
                <a href={`mailto:${COLLEGE_CONTACT.email}`} className="hover:text-secondary font-semibold transition">
                  {COLLEGE_CONTACT.email}
                </a>
              </li>
            </ul>

            <div className="mt-6 flex flex-wrap gap-3 print:hidden">
              <Link
                to="/support"
                className="stitch-shimmer bg-primary hover:bg-primary-container text-on-primary font-semibold text-sm px-5 py-2.5 rounded-lg border border-primary hover:border-secondary shadow transition inline-flex items-center gap-2"
              >
                <i className="fa-solid fa-headset text-secondary"></i>Visit Support
              </Link>
              <Link
                to="/login"
                className="px-5 py-2.5 rounded-lg border-2 border-primary text-primary font-semibold text-sm hover:bg-primary hover:text-white transition inline-flex items-center gap-2"
              >
                <i className="fa-solid fa-arrow-left text-secondary"></i>Back to Sign In
              </Link>
            </div>
          </section>
        </div>
      </main>

      <PublicFooter />

      {/* Back to top button */}
      <button
        className={`fixed bottom-6 right-6 w-12 h-12 rounded-full shadow-lg z-50 grid place-items-center transition-all duration-300 ${
          showToTop ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        aria-label="Back to top"
      >
        <i className="fa-solid fa-arrow-up"></i>
      </button>
    </div>
  )
}
