import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { CollegeLogo, COLLEGE_CONTACT } from '../components/CollegeBrand'
import './Landing.css'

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
    <div className="bg-slate-50 text-slate-800 min-h-screen font-['Inter',sans-serif]">
      {/* Scroll progress bar */}
      <div
        className="fixed top-0 left-0 h-1 bg-emerald-600 z-[60] transition-all duration-150"
        style={{ width: `${scrollProgress}%` }}
      />

      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 py-3 flex items-center gap-3">
          <Link to="/" className="flex items-center gap-3">
            <CollegeLogo className="w-10 h-10 rounded-xl border border-emerald-100 shadow" />
            <div className="hidden sm:block">
              <div className="font-bold text-sm leading-tight text-slate-900">
                Govt. Graduate College of Commerce
              </div>
              <div className="text-[11px] text-slate-500">Kamoke, Gujranwala</div>
            </div>
          </Link>

          <nav className="ml-auto flex items-center gap-4 text-sm font-medium text-slate-600">
            <Link to="/" className="hover:text-emerald-700 transition flex items-center">
              <i className="fa-solid fa-house mr-1"></i>
              <span className="hidden sm:inline">College Home</span>
            </Link>
            <Link to="/privacy" className="text-emerald-700 font-semibold flex items-center">
              <i className="fa-solid fa-lock mr-1"></i>
              <span className="hidden sm:inline">Privacy</span>
            </Link>
            <Link to="/support" className="hover:text-emerald-700 transition flex items-center">
              <i className="fa-solid fa-headset mr-1"></i>
              <span className="hidden sm:inline">Support</span>
            </Link>
            <Link
              to="/login"
              className="bg-gradient-to-r from-emerald-700 to-teal-600 hover:from-emerald-800 hover:to-teal-700 text-white text-xs px-3.5 py-2 rounded-xl font-semibold shadow transition transform hover:-translate-y-0.5"
            >
              <i className="fa-solid fa-right-to-bracket mr-1"></i>Sign In
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="grad-anim text-white relative overflow-hidden">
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
        <div className="absolute -top-24 -right-24 w-80 h-80 bg-emerald-400/20 blur-3xl a-blob pointer-events-none"></div>
        <i className="fa-solid fa-shield-halved absolute top-10 right-[12%] text-7xl text-white/10 a-float pointer-events-none"></i>
        <i
          className="fa-solid fa-user-lock absolute bottom-6 right-[28%] text-5xl text-white/10 a-float pointer-events-none"
          style={{ animationDelay: '1.5s' }}
        ></i>

        <div className="relative max-w-6xl mx-auto px-6 py-14">
          <span className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 rounded-full text-xs font-semibold border border-white/15">
            <i className="fa-solid fa-lock"></i>Privacy
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold mt-4 leading-tight">
            Privacy Policy
          </h1>
          <p className="mt-3 text-emerald-100 max-w-2xl">
            How the Govt. Graduate College of Commerce, Kamoke portal collects, uses and protects your information.
          </p>
          <div className="mt-5 flex flex-wrap gap-4 text-xs text-emerald-100">
            <span><i className="fa-regular fa-calendar mr-1"></i>Last updated: November 23, 2026</span>
            <span><i className="fa-solid fa-clock mr-1"></i>Reading time: ~4 min</span>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-6 py-10 grid lg:grid-cols-4 gap-8">
        {/* Table of Contents */}
        <aside className="lg:col-span-1 print:hidden">
          <div className="lg:sticky lg:top-24">
            <div className="text-xs font-semibold text-slate-400 uppercase mb-2 px-3 tracking-wider">
              On this page
            </div>
            <nav className="space-y-1">
              {TOC_ITEMS.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium border-l-[3px] transition ${
                    activeSection === item.id
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-700 font-semibold'
                      : 'text-slate-600 border-transparent hover:bg-slate-100 hover:translate-x-1'
                  }`}
                >
                  <i className={`fa-solid ${item.icon} w-4 text-center ${activeSection === item.id ? 'text-emerald-700' : 'text-emerald-600'}`}></i>
                  <span>{item.label}</span>
                </a>
              ))}
            </nav>
            <button
              onClick={() => window.print()}
              className="mt-4 ml-3 text-xs text-slate-500 hover:text-emerald-700 transition flex items-center gap-1.5"
            >
              <i className="fa-solid fa-print"></i>Print this page
            </button>
          </div>
        </aside>

        {/* Content Column */}
        <div className="lg:col-span-3 space-y-6">
          <div className="flex gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
            <i className="fa-solid fa-triangle-exclamation mt-0.5 text-amber-600"></i>
            <div>
              <b>Draft for review.</b> This is a sample policy written to match the portal's features. The college administration should review and approve the final wording before publishing.
            </div>
          </div>

          {/* 1. Information we collect */}
          <section id="collect" className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center text-sm">
                <i className="fa-solid fa-database"></i>
              </span>
              Information we collect
            </h2>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              When you register and use the portal we may collect the following information:
            </p>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-emerald-600 mt-2"></i>
                <span><b>Personal details:</b> full name, father/guardian name, date of birth, gender, CNIC / B-Form number.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-emerald-600 mt-2"></i>
                <span><b>Contact details:</b> mobile number, college email, residential address, guardian name and contact.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-emerald-600 mt-2"></i>
                <span><b>Academic details:</b> program, semester / year, section, shift and roll number.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-emerald-600 mt-2"></i>
                <span><b>Portal activity:</b> lecture attendance, assignment submissions, sign-in time and device/browser type.</span>
              </li>
            </ul>
          </section>

          {/* 2. How we use your information */}
          <section id="use" className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center text-sm">
                <i className="fa-solid fa-gears"></i>
              </span>
              How we use your information
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-emerald-600 mt-2"></i>
                <span>To create and manage your student account and roll number.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-emerald-600 mt-2"></i>
                <span>To record lecture attendance and show your attendance percentage.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-emerald-600 mt-2"></i>
                <span>To publish timetables, assignments, datesheets and official notices.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-emerald-600 mt-2"></i>
                <span>To contact you or your guardian about academic matters.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-emerald-600 mt-2"></i>
                <span>To keep the portal secure and prevent unauthorised access.</span>
              </li>
            </ul>
            <p className="mt-4 text-sm font-semibold text-slate-700 flex items-center">
              <i className="fa-solid fa-ban text-rose-500 mr-2"></i>We do not sell your personal information and do not use it for advertising.
            </p>
          </section>

          {/* 3. Who can see your data */}
          <section id="access" className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center text-sm">
                <i className="fa-solid fa-user-shield"></i>
              </span>
              Who can see your data
            </h2>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              Access to the portal is <b>role-based</b>. Each person sees only what their role requires:
            </p>
            <div className="grid sm:grid-cols-3 gap-3.5 mt-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center">
                <i className="fa-solid fa-user-tie text-emerald-700 text-2xl"></i>
                <div className="font-semibold text-sm mt-2 text-slate-800">Principal / Admin</div>
                <div className="text-xs text-slate-500 mt-1">Full records, reports and approvals.</div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center">
                <i className="fa-solid fa-chalkboard-user text-emerald-700 text-2xl"></i>
                <div className="font-semibold text-sm mt-2 text-slate-800">Faculty</div>
                <div className="text-xs text-slate-500 mt-1">Their own classes: attendance and coursework.</div>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center">
                <i className="fa-solid fa-user-graduate text-emerald-700 text-2xl"></i>
                <div className="font-semibold text-sm mt-2 text-slate-800">Student</div>
                <div className="text-xs text-slate-500 mt-1">Only their own profile and records.</div>
              </div>
            </div>
          </section>

          {/* 4. Security */}
          <section id="security" className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center text-sm">
                <i className="fa-solid fa-shield-halved"></i>
              </span>
              Security
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-emerald-600 mt-2"></i>
                <span>Accounts are protected by encrypted passwords and role-based permissions.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-emerald-600 mt-2"></i>
                <span>Data is accessed only by authorised college staff for official academic purposes.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-emerald-600 mt-2"></i>
                <span>No online system is 100% secure, so please follow the password tips below.</span>
              </li>
            </ul>
          </section>

          {/* 5. Password safety */}
          <section id="password" className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center text-sm">
                <i className="fa-solid fa-key"></i>
              </span>
              Password safety
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-check text-emerald-600 mt-1"></i>
                <span><b>Never share your password</b> with anyone, including friends and classmates. The college office will never ask for it.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-check text-emerald-600 mt-1"></i>
                <span>Use a strong password: mix letters, numbers and symbols, at least 8 characters.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-check text-emerald-600 mt-1"></i>
                <span>Do not tick "Remember me" on shared or public computers.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-check text-emerald-600 mt-1"></i>
                <span>Sign out after each session, and report any suspicious activity to the college administration.</span>
              </li>
            </ul>
          </section>

          {/* 6. Cookies & sessions */}
          <section id="cookies" className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center text-sm">
                <i className="fa-solid fa-cookie-bite"></i>
              </span>
              Cookies &amp; sessions
            </h2>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              The portal uses small session data stored securely in your browser (tokens and storage) to keep you signed in and to remember the "Remember me" option. You can clear this data anytime from your browser settings; you will simply need to sign in again.
            </p>
          </section>

          {/* 7. Data retention */}
          <section id="retention" className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center text-sm">
                <i className="fa-solid fa-box-archive"></i>
              </span>
              Data retention
            </h2>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              Student records are kept for as long as you are enrolled and for the period required by college regulations and Higher Education Department rules. Records that are no longer needed may be archived or removed by the administration.
            </p>
          </section>

          {/* 8. Your rights */}
          <section id="rights" className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center text-sm">
                <i className="fa-solid fa-scale-balanced"></i>
              </span>
              Your rights
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-emerald-600 mt-2"></i>
                <span>Ask to view the personal information the college holds about you.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-emerald-600 mt-2"></i>
                <span>Ask the college office to correct incorrect details (name, phone, address, etc.).</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-circle text-[8px] text-emerald-600 mt-2"></i>
                <span>Ask questions about how your academic and personal data is used.</span>
              </li>
            </ul>
            <p className="mt-3 text-xs text-slate-500">
              * Official records (such as attendance and results) can only be amended by the college administration after verification.
            </p>
          </section>

          {/* 9. Policy changes */}
          <section id="changes" className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center text-sm">
                <i className="fa-solid fa-pen-to-square"></i>
              </span>
              Policy changes
            </h2>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              We may update this policy from time to time. The "Last updated" date at the top shows when it last changed. Important changes will be announced on the college notice board.
            </p>
          </section>

          {/* 10. Contact us */}
          <section id="contact" className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-6 shadow-sm">
            <h2 className="text-lg font-bold text-emerald-950 flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-emerald-700 text-white grid place-items-center text-sm">
                <i className="fa-solid fa-envelope"></i>
              </span>
              Contact us
            </h2>
            <p className="mt-3 text-sm text-slate-700 leading-relaxed">
              Questions about privacy? Contact the college office:
            </p>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-location-dot text-emerald-700 mt-1"></i>
                <span>Govt. Graduate College of Commerce, Kamoke, District Gujranwala, Punjab</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-clock text-emerald-700 mt-1"></i>
                <span>Mon–Sat, 8:00 AM – 2:00 PM</span>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-phone text-emerald-700 mt-1"></i>
                <a href={COLLEGE_CONTACT.phoneHref} className="hover:text-emerald-700 font-medium transition">
                  {COLLEGE_CONTACT.phone}
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <i className="fa-solid fa-envelope text-emerald-700 mt-1"></i>
                <a href={`mailto:${COLLEGE_CONTACT.email}`} className="hover:text-emerald-700 font-medium transition">
                  {COLLEGE_CONTACT.email}
                </a>
              </li>
            </ul>

            <div className="mt-6 flex flex-wrap gap-3 print:hidden">
              <Link
                to="/support"
                className="bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm px-4 py-2.5 rounded-xl shadow transition flex items-center gap-2"
              >
                <i className="fa-solid fa-headset"></i>Visit Support
              </Link>
              <Link
                to="/login"
                className="px-4 py-2 rounded-xl border-2 border-emerald-700 text-emerald-700 font-semibold text-sm hover:bg-emerald-700 hover:text-white transition flex items-center gap-2"
              >
                <i className="fa-solid fa-arrow-left"></i>Back to Sign In
              </Link>
            </div>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-400 text-xs mt-12">
        <div className="max-w-6xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-3">
          <span>© 2026 Govt. Graduate College of Commerce, Kamoke (Gujranwala). All rights reserved.</span>
          <span className="flex gap-4">
            <Link className="hover:text-white transition" to="/">College Home</Link>
            <Link className="hover:text-white transition" to="/privacy">Privacy</Link>
            <Link className="hover:text-white transition" to="/support">Support</Link>
          </span>
        </div>
      </footer>

      {/* Back to top button */}
      <button
        className={`fixed bottom-6 right-6 w-12 h-12 rounded-full bg-emerald-700 text-white shadow-lg z-50 grid place-items-center transition-all duration-300 ${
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
