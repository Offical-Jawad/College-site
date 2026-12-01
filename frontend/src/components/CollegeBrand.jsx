import { Link } from 'react-router-dom'

export const COLLEGE_LOGO_URL = '/images/ggcc-logo.jpg'

export const PRINCIPAL_INFO = {
  name: 'Rana Sarfraz Nawaz',
  designation: 'Principal',
  college: 'Govt. Graduate College of Commerce, Kamoke',
  photoUrl: '/images/principal-rana-sarfraz-nawaz.jpg',
}

export const COLLEGE_CONTACT = {
  email: 'ranasarfraznawaz@gmail.com',
  phone: '0301-6625414',
  phoneHref: 'tel:+923016625414',
  facebookUrl: 'https://www.facebook.com/share/1A8FPFh3dp/',
  whatsappUrl: 'https://wa.me/923016625414',
}

/**
 * Renders the official Govt. Graduate College of Commerce, Kamoke crest logo.
 */
export function CollegeLogo({ className = 'w-11 h-11 rounded-xl', imgClassName = 'w-full h-full object-contain p-0.5' }) {
  return (
    <div className={`bg-white overflow-hidden shrink-0 flex items-center justify-center ${className}`}>
      <img
        src={COLLEGE_LOGO_URL}
        alt="Govt. Graduate College of Commerce, Kamoke Logo"
        className={imgClassName}
      />
    </div>
  )
}

/**
 * Renders Principal Rana Sarfraz Nawaz's portrait photo with top-aligned framing.
 */
export function PrincipalPhoto({ className = 'w-16 h-16 rounded-full' }) {
  return (
    <img
      src={PRINCIPAL_INFO.photoUrl}
      alt={`${PRINCIPAL_INFO.name} — ${PRINCIPAL_INFO.designation}`}
      className={`object-cover object-top shrink-0 ${className}`}
    />
  )
}

/**
 * Renders a top-left navigation button with icons returning to the home page.
 */
export function BackHomeButton({ variant = 'light', className = '' }) {
  const styles =
    variant === 'glass'
      ? 'bg-white/15 hover:bg-white/25 border-white/25 text-white backdrop-blur-sm'
      : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
  return (
    <Link
      to="/"
      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold shadow-sm transition w-fit ${styles} ${className}`}
    >
      <i className="fa-solid fa-arrow-left"></i>
      <i className="fa-solid fa-house"></i>
      <span>Back to Home</span>
    </Link>
  )
}
