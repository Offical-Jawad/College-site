import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useGgccEffects } from '../lib/useGgccEffects'

/**
 * Global Stitch Navy & Gold motion controller.
 * Runs across every route to orchestrate:
 *  - Route transition progress bar & page entrance animations
 *  - Staggered directional/spring scroll-reveal animations
 *  - Table row cascade animations
 *  - Cursor gold spotlight tracking on cards
 *  - Tactile click ripple effects on buttons
 */
export default function StitchEffectsController() {
  const { pathname, hash } = useLocation()
  const [routeKey, setRouteKey] = useState(0)

  useGgccEffects(pathname)

  useEffect(() => {
    setRouteKey((k) => k + 1)

    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'auto' })
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const targetsSelector =
      '.stitch-reveal, .sale-invoices-page .page-heading, .sale-invoices-page .filter-card, .sale-invoices-page .table-card, .panel, .stat, .stitch-card'

    const io =
      !prefersReduced && 'IntersectionObserver' in window
        ? new IntersectionObserver(
            (entries) => {
              entries.forEach((entry) => {
                if (entry.isIntersecting) {
                  entry.target.classList.add('is-visible')
                  io.unobserve(entry.target)
                }
              })
            },
            { threshold: 0.04, rootMargin: '80px 0px' }
          )
        : null

    let indexCounter = 0

    const registerElements = () => {
      const pageContainers = document.querySelectorAll(
        '.sale-invoices-page, .dashboard-content, main > section:first-child, .login-page form, .register-page form'
      )
      pageContainers.forEach((el) => {
        if (!el.dataset.stitchEntered) {
          el.dataset.stitchEntered = '1'
          el.classList.add('stitch-page-enter')
        }
      })

      const elements = document.querySelectorAll(targetsSelector)
      elements.forEach((el) => {
        if (el.dataset.stitchObserved) return
        el.dataset.stitchObserved = '1'

        if (prefersReduced) {
          el.classList.add('is-visible')
          return
        }

        const delay = (indexCounter % 6) * 55
        indexCounter += 1
        el.style.setProperty('--stitch-delay', `${delay}ms`)
        el.classList.add('stitch-reveal')

        if (el.classList.contains('stat')) {
          el.classList.add('stitch-motion-spring')
        } else if (el.classList.contains('filter-card')) {
          el.classList.add('stitch-motion-blur')
        } else if (el.classList.contains('stitch-card')) {
          el.classList.add('stitch-motion-flip')
        }

        const rect = el.getBoundingClientRect()
        const inViewport = rect.top < window.innerHeight + 80
        if (inViewport || !io) {
          requestAnimationFrame(() => {
            el.classList.add('is-visible')
          })
        } else {
          io.observe(el)
        }
      })

      // Ambient rising gold particles in Dashboard Hero & Page Headings
      if (!prefersReduced) {
        document.querySelectorAll('.dashboard-content .hero, .sale-invoices-page .page-heading').forEach((banner) => {
          if (banner.dataset.stitchParticles) return
          banner.dataset.stitchParticles = '1'
          for (let i = 0; i < 6; i += 1) {
            const p = document.createElement('span')
            p.className = 'stitch-ambient-particle'
            const size = 4 + (i % 3) * 3
            p.style.width = `${size}px`
            p.style.height = `${size}px`
            p.style.left = `${10 + i * 15}%`
            p.style.animationDuration = `${6 + (i % 4) * 2.2}s`
            p.style.animationDelay = `${i * 0.7}s`
            p.setAttribute('aria-hidden', 'true')
            banner.appendChild(p)
          }
        })
      }

      // Staggered row entrance for visible table rows
      if (!prefersReduced) {
        document.querySelectorAll('table tbody tr').forEach((row, idx) => {
          if (!row.dataset.stitchRow && idx < 18) {
            row.dataset.stitchRow = '1'
            row.style.setProperty('--row-delay', `${idx * 28}ms`)
            row.classList.add('stitch-row-in')
          }
        })
      }
    }

    const timer = setTimeout(registerElements, 30)

    const mo =
      'MutationObserver' in window
        ? new MutationObserver(() => {
            registerElements()
          })
        : null

    const rootEl = document.getElementById('root')
    if (mo && rootEl) {
      mo.observe(rootEl, { childList: true, subtree: true })
    }

    // Interactive click ripple handler
    const handlePointerDown = (e) => {
      if (prefersReduced) return
      const btn = e.target.closest(
        '.btn, .btn-primary, .btn-gold, .btn-show, .btn-create, .login-btn-primary, .reg-btn-primary, .landing-btn-primary, .landing-btn-gold, .tab-btn, .stitch-shimmer'
      )
      if (!btn) return
      const rect = btn.getBoundingClientRect()
      const wave = document.createElement('span')
      wave.className = 'stitch-ripple-wave'
      wave.style.left = `${e.clientX - rect.left}px`
      wave.style.top = `${e.clientY - rect.top}px`
      btn.appendChild(wave)
      setTimeout(() => wave.remove(), 650)
    }

    document.addEventListener('pointerdown', handlePointerDown, { passive: true })

    // Safety fallback so dynamically scrolled elements are always visible
    const fallbackTimer = setTimeout(() => {
      document.querySelectorAll('.stitch-reveal:not(.is-visible)').forEach((el) => {
        const rect = el.getBoundingClientRect()
        if (rect.top < window.innerHeight + 120) {
          el.classList.add('is-visible')
        }
      })
    }, 650)

    return () => {
      clearTimeout(timer)
      clearTimeout(fallbackTimer)
      document.removeEventListener('pointerdown', handlePointerDown)
      if (io) io.disconnect()
      if (mo) mo.disconnect()
    }
  }, [pathname, hash])

  return <div key={routeKey} className="stitch-route-bar" aria-hidden="true" />
}
