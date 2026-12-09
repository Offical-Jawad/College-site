import { useEffect } from 'react'

/**
 * GGCC Portal — enhancement JS v2 (React lifecycle-safe wrapper).
 * Progressive: Landing page works fully without it, and cleans up on unmount / StrictMode.
 */
export function useLandingEnhance() {
  useEffect(() => {
    const D = document
    const R = D.documentElement
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) return undefined

    const cleanups = []
    const timeouts = new Set()
    const rafIds = new Set()

    const safeTimeout = (fn, ms) => {
      const id = window.setTimeout(() => {
        timeouts.delete(id)
        fn()
      }, ms)
      timeouts.add(id)
      return id
    }

    /* ---- back-to-top with progress ring + header shadow + hero parallax ---- */
    const topBtn = D.createElement('button')
    topBtn.id = 'e-top'
    topBtn.type = 'button'
    topBtn.setAttribute('aria-label', 'Back to top')
    topBtn.innerHTML = '<span>↑</span>'
    D.body.appendChild(topBtn)
    topBtn.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' })
    cleanups.push(() => topBtn.remove())

    let tick = false
    const onScroll = () => {
      if (tick) return
      tick = true
      const id = window.requestAnimationFrame(() => {
        rafIds.delete(id)
        const y = window.scrollY
        const h = R.scrollHeight - window.innerHeight
        topBtn.style.setProperty('--p', `${h > 0 ? (y / h) * 100 : 0}%`)
        topBtn.classList.toggle('show', y > 500)
        const hd = D.querySelector('.landing-page .stitch-header')
        if (hd) hd.classList.toggle('is-stuck', y > 20)
        tick = false
      })
      rafIds.add(id)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    cleanups.push(() => window.removeEventListener('scroll', onScroll))

    /* ---- scroll reveal (hide only elements that start below the fold) ---- */
    const io = new IntersectionObserver(
      (es) => {
        es.forEach((e) => {
          if (!e.isIntersecting) return
          const t = e.target
          t.classList.add('e-in-view')
          if (t.classList.contains('reveal') || t.classList.contains('reveal-left') || t.classList.contains('reveal-right')) {
            t.classList.add('show')
          }
          if (t.classList.contains('e-pre')) {
            t.classList.remove('e-pre', 'e-l', 'e-r', 'e-s')
            t.classList.add('e-done')
            safeTimeout(() => {
              t.style.transitionDelay = ''
            }, 1400)
          }
          io.unobserve(t)
        })
      },
      { threshold: 0.12, rootMargin: '0px 0px -50px 0px' }
    )
    cleanups.push(() => io.disconnect())

    const vh = window.innerHeight
    const prep = (el, cls, delay) => {
      const r = el.getBoundingClientRect()
      if (r.top < vh * 0.92 && r.bottom > 0) {
        el.classList.add('e-in-view')
        if (el.classList.contains('reveal') || el.classList.contains('reveal-left') || el.classList.contains('reveal-right')) {
          el.classList.add('show')
        }
        return
      }
      el.classList.add('e-pre')
      if (cls) el.classList.add(cls)
      if (delay) el.style.transitionDelay = `${delay}ms`
      io.observe(el)
    }

    D.querySelectorAll('.landing-page main > section').forEach((s) => io.observe(s))
    D.querySelectorAll('.landing-page .reveal-left').forEach((el) => prep(el, 'e-l'))
    D.querySelectorAll('.landing-page .reveal-right').forEach((el) => prep(el, 'e-r'))
    D.querySelectorAll('.landing-page section .grid').forEach((g) => {
      if (g.id === 'hero-features') return
      Array.prototype.forEach.call(g.children, (c, i) => {
        if (c.classList.contains('reveal-left') || c.classList.contains('reveal-right')) return
        prep(c, 'e-s', Math.min(i, 8) * 90)
      })
    })
    D.querySelectorAll('.landing-page .reveal').forEach((el) => {
      if (el.classList.contains('e-pre') || el.classList.contains('e-done')) return
      const par = el.parentElement
      if (par && par.classList.contains('grid') && par.id !== 'hero-features') return
      prep(el)
    })

    /* ---- ripple ---- */
    const onPointerDown = (e) => {
      const b =
        e.target.closest &&
        e.target.closest(
          '.landing-page a[class*="bg-secondary"], .landing-page button[class*="bg-secondary"], .landing-page .landing-btn-primary, .landing-page .tab-btn, .landing-page .stitch-program-card'
        )
      if (!b) return
      const r = b.getBoundingClientRect()
      const s = Math.max(r.width, r.height)
      const d = D.createElement('span')
      d.className = 'e-ripple'
      d.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`
      if (getComputedStyle(b).position === 'static') b.style.position = 'relative'
      b.appendChild(d)
      safeTimeout(() => d.remove(), 750)
    }
    D.addEventListener('pointerdown', onPointerDown)
    cleanups.push(() => D.removeEventListener('pointerdown', onPointerDown))

    /* ---- hero particles ---- */
    const hero = D.getElementById('home')
    const particles = []
    if (hero) {
      const n = window.innerWidth < 700 ? 9 : 20
      for (let i = 0; i < n; i += 1) {
        const p = D.createElement('span')
        const s = 3 + Math.random() * 7
        p.className = 'e-particle'
        p.style.cssText = `left:${Math.random() * 100}%;width:${s}px;height:${s}px;animation-duration:${9 + Math.random() * 12}s;animation-delay:${-Math.random() * 15}s;--dx:${Math.random() * 90 - 45}px`
        hero.appendChild(p)
        particles.push(p)
      }
    }
    cleanups.push(() => particles.forEach((p) => p.remove()))

    return () => {
      timeouts.forEach((id) => window.clearTimeout(id))
      rafIds.forEach((id) => window.cancelAnimationFrame(id))
      cleanups.forEach((fn) => fn())
    }
  }, [])
}
