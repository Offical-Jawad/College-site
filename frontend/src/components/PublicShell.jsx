import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CollegeLogo, COLLEGE_CONTACT } from './CollegeBrand'

const PUBLIC_NAV_LINKS = [
  { id: 'home', to: '/', label: 'HOME' },
  { id: 'programs', to: '/#programs', label: 'PROGRAMS', isHash: true },
  { id: 'admissions', to: '/admissions', label: 'ADMISSIONS' },
  { id: 'privacy', to: '/privacy', label: 'PRIVACY' },
  { id: 'support', to: '/support', label: 'SUPPORT' },
]

/**
 * Shared Stitch Navy & Gold sticky header matching the Home Page (Landing.jsx).
 */
export function PublicHeader({ active = '' }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <header className="sticky top-0 z-50 bg-primary text-on-primary border-b border-secondary/35 stitch-header">
      <div className="max-w-7xl mx-auto px-4 md:px-6">
        <div className="flex items-center justify-between gap-4 py-3">
          {/* Brand Crest */}
          <Link to="/" className="flex items-center gap-3 shrink-0 group">
            <CollegeLogo className="w-11 h-11 rounded-lg shadow-sm border border-secondary/40 group-hover:scale-105 transition" />
            <div className="min-w-0">
              <div className="font-headline font-bold text-base md:text-lg leading-tight tracking-tight text-on-primary">
                GGCC Kamoke
              </div>
              <div className="text-[11px] text-secondary font-medium tracking-wide truncate max-w-[200px] sm:max-w-none">
                Govt. Graduate College of Commerce
              </div>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-6">
            {PUBLIC_NAV_LINKS.map((item) =>
              item.isHash ? (
                <a
                  key={item.id}
                  href={item.to}
                  className={`stitch-nav-link font-label text-[13px] font-semibold tracking-wide whitespace-nowrap ${
                    active === item.id ? 'is-active' : ''
                  }`}
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.id}
                  to={item.to}
                  className={`stitch-nav-link font-label text-[13px] font-semibold tracking-wide whitespace-nowrap ${
                    active === item.id ? 'is-active' : ''
                  }`}
                >
                  {item.label}
                </Link>
              )
            )}
          </nav>

          {/* Portal Actions & Mobile Hamburger */}
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/login"
              className="hidden sm:inline-flex items-center gap-1.5 text-xs xl:text-sm font-semibold text-on-primary/90 hover:text-secondary px-3 py-2 rounded border border-white/20 hover:border-secondary transition whitespace-nowrap"
            >
              <i className="fa-solid fa-right-to-bracket"></i>
              <span>Sign In</span>
            </Link>
            <Link
              to="/register"
              className="stitch-shimmer hidden sm:inline-flex items-center gap-1.5 text-xs xl:text-sm font-bold bg-secondary text-on-secondary hover:bg-secondary-container px-3.5 py-2 rounded shadow-sm transition whitespace-nowrap"
            >
              <i className="fa-solid fa-user-graduate"></i>
              <span>Student Portal</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded border border-white/25 text-on-primary hover:bg-primary-container hover:border-secondary transition"
            >
              <i className={`fa-solid ${mobileMenuOpen ? 'fa-xmark' : 'fa-bars'} text-lg`}></i>
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden pb-4 pt-3 border-t border-white/15"
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {PUBLIC_NAV_LINKS.map((item) =>
                item.isHash ? (
                  <a
                    key={item.id}
                    href={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2 rounded font-label text-xs font-semibold tracking-wide text-on-primary/90 hover:bg-primary-container hover:text-secondary transition"
                  >
                    {item.label}
                  </a>
                ) : (
                  <Link
                    key={item.id}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`px-3 py-2 rounded font-label text-xs font-semibold tracking-wide transition ${
                      active === item.id
                        ? 'bg-primary-container text-secondary border-l-2 border-secondary'
                        : 'text-on-primary/90 hover:bg-primary-container hover:text-secondary'
                    }`}
                  >
                    {item.label}
                  </Link>
                )
              )}
            </div>
            <div className="mt-3 pt-3 border-t border-white/10 flex flex-col sm:flex-row gap-2">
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
  )
}

/**
 * Shared Stitch Navy & Gold footer matching the Home Page (Landing.jsx).
 */
export function PublicFooter() {
  return (
    <footer className="bg-primary text-on-primary border-t-4 border-secondary">
      <div className="max-w-7xl mx-auto px-4 md:px-6 pt-12 pb-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 pb-10 border-b border-white/15">
          {/* College Identity */}
          <div className="lg:col-span-4 flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <CollegeLogo className="w-12 h-12 rounded-xl border border-secondary/40 shadow" />
              <div>
                <div className="font-headline font-bold text-base text-on-primary">
                  Govt. Graduate College of Commerce
                </div>
                <div className="text-xs text-secondary font-semibold">
                  Kamoke, District Gujranwala
                </div>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-on-primary/80 leading-relaxed mt-1">
              Higher Education Department, Government of the Punjab. Offering BSIT &amp; ADP Commerce (UOG), I.Com (BISE Gujranwala), and D.Com &amp; DIT (PBTE Lahore).
            </p>
            <div className="space-y-1.5 text-xs text-on-primary/85 mt-1">
              <div className="flex items-center gap-2">
                <i className="fa-solid fa-location-dot text-secondary w-4 text-center"></i>
                <span>Kamoke, District Gujranwala, Punjab</span>
              </div>
              <div className="flex items-center gap-2">
                <i className="fa-solid fa-phone text-secondary w-4 text-center"></i>
                <a href={COLLEGE_CONTACT.phoneHref} className="hover:text-secondary transition">
                  {COLLEGE_CONTACT.phone}
                </a>
              </div>
              <div className="flex items-center gap-2">
                <i className="fa-solid fa-envelope text-secondary w-4 text-center"></i>
                <a href={`mailto:${COLLEGE_CONTACT.email}`} className="hover:text-secondary transition break-all">
                  {COLLEGE_CONTACT.email}
                </a>
              </div>
            </div>
          </div>

          {/* Quick Links */}
          <div className="lg:col-span-3 flex flex-col gap-3">
            <h3 className="font-title text-sm font-bold text-secondary uppercase tracking-wider">
              QUICK LINKS
            </h3>
            <ul className="space-y-2.5 text-sm text-on-primary/85">
              <li>
                <Link className="hover:text-secondary transition inline-flex items-center gap-1.5" to="/">
                  <i className="fa-solid fa-chevron-right text-[10px] text-secondary"></i>Home Page
                </Link>
              </li>
              <li>
                <a className="hover:text-secondary transition inline-flex items-center gap-1.5" href="/#about">
                  <i className="fa-solid fa-chevron-right text-[10px] text-secondary"></i>About College
                </a>
              </li>
              <li>
                <a className="hover:text-secondary transition inline-flex items-center gap-1.5" href="/#programs">
                  <i className="fa-solid fa-chevron-right text-[10px] text-secondary"></i>Academic Programs
                </a>
              </li>
              <li>
                <a className="hover:text-secondary transition inline-flex items-center gap-1.5" href="/#modules">
                  <i className="fa-solid fa-chevron-right text-[10px] text-secondary"></i>Portal Modules
                </a>
              </li>
              <li>
                <a className="hover:text-secondary transition inline-flex items-center gap-1.5" href="/#admission">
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
  )
}
