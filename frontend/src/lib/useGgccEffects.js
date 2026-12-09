import { useEffect } from 'react'

let initialLoaderShown = false

/**
 * React lifecycle-safe integration of GGCC Portal extra effects (V2 + V3 + V4 + V5 + V6):
 * loader, cursor glow, custom dot+ring cursor, sparkle trail, click burst,
 * magnetic buttons, 3D tilt, ripple, counters, header shrink, side section dots,
 * hero parallax & scroll hint, tooltips, and login/register/support/privacy extras.
 */
export function useGgccEffects(pathname) {
  useEffect(() => {
    const D = document
    const root = D.documentElement
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches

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

    /* 1. Initial Loader (once per session load) */
    if (!initialLoaderShown && !reduce) {
      initialLoaderShown = true
      const loader = D.createElement('div')
      loader.id = 'fx-loader'
      loader.innerHTML = '<div class="fx-ring"></div><div class="fx-txt">GGCC Kamoke</div>'
      ;(D.body || root).appendChild(loader)

      let loaderHidden = false
      const hideLoader = () => {
        if (loaderHidden) return
        loaderHidden = true
        loader.classList.add('fx-hide')
        safeTimeout(() => loader.remove(), 900)
      }

      if (D.readyState === 'complete') {
        safeTimeout(hideLoader, 350)
      } else {
        const onLoad = () => safeTimeout(hideLoader, 350)
        window.addEventListener('load', onLoad, { once: true })
        cleanups.push(() => window.removeEventListener('load', onLoad))
      }
      safeTimeout(hideLoader, 4000)
      cleanups.push(() => loader.remove())
    }

    safeTimeout(() => {
      try {
        /* 2. Ripple on buttons / cards */
        const onRippleClick = (e) => {
          if (reduce) return
          const b = e.target.closest && e.target.closest('button,a.bg-secondary,a.bg-primary,.stitch-hero-card,.stitch-program-card,.stitch-pill-hover')
          if (!b) return
          b.classList.add('fx-ripple-host')
          const r = b.getBoundingClientRect()
          const s = Math.max(r.width, r.height)
          const d = D.createElement('span')
          d.className = 'fx-ripple'
          d.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`
          b.appendChild(d)
          safeTimeout(() => d.remove(), 700)
        }
        D.addEventListener('click', onRippleClick)
        cleanups.push(() => D.removeEventListener('click', onRippleClick))

        /* 3. Top scroll progress bar */
        if (!reduce) {
          const bar = D.createElement('div')
          bar.id = 'fx-scroll-progress'
          bar.setAttribute('aria-hidden', 'true')
          D.body.appendChild(bar)
          const updateScrollBar = () => {
            const docH = D.documentElement.scrollHeight - window.innerHeight
            const pct = docH > 0 ? Math.min(100, Math.max(0, (window.scrollY / docH) * 100)) : 0
            bar.style.width = `${pct}%`
          }
          window.addEventListener('scroll', updateScrollBar, { passive: true })
          window.addEventListener('resize', updateScrollBar, { passive: true })
          updateScrollBar()
          cleanups.push(() => {
            window.removeEventListener('scroll', updateScrollBar)
            window.removeEventListener('resize', updateScrollBar)
            bar.remove()
          })
        }

        /* 4. Animated counters in stats band & portal dashboard stats */
        const animateStatCounter = (el) => {
          if (el.dataset.fxCounted) return
          const raw = (el.textContent || '').trim()
          const match = raw.match(/^(\d+)(%?)$/)
          if (!match) return
          const end = parseInt(match[1], 10)
          const suffix = match[2] || ''
          el.dataset.fxCounted = '1'
          if (end === 0 || reduce) return
          const t0 = performance.now()
          const dur = 950
          const step = (t) => {
            const p = Math.min((t - t0) / dur, 1)
            const ease = 1 - Math.pow(1 - p, 3)
            el.textContent = `${Math.round(end * ease)}${suffix}`
            if (p < 1) {
              const id = window.requestAnimationFrame(step)
              rafIds.add(id)
            } else {
              el.textContent = `${end}${suffix}`
            }
          }
          const id = window.requestAnimationFrame(step)
          rafIds.add(id)
        }

        const observeCounters = () => {
          const stats = D.querySelectorAll('.grad-anim .font-display, .dashboard-content .stat .value')
          if (!stats.length) return
          if ('IntersectionObserver' in window) {
            const io = new IntersectionObserver(
              (es) => {
                es.forEach((en) => {
                  if (!en.isIntersecting) return
                  io.unobserve(en.target)
                  animateStatCounter(en.target)
                })
              },
              { threshold: 0.3 }
            )
            stats.forEach((s) => {
              if (!s.dataset.fxCounted) io.observe(s)
            })
            cleanups.push(() => io.disconnect())
          } else {
            stats.forEach(animateStatCounter)
          }
        }
        observeCounters()
        const counterRoot = D.getElementById('root')
        if (counterRoot && 'MutationObserver' in window) {
          const cntMo = new MutationObserver(observeCounters)
          cntMo.observe(counterRoot, { childList: true, subtree: true })
          cleanups.push(() => cntMo.disconnect())
        }

        /* 6. Header shrink on scroll (V2) */
        const onHeaderScroll = () => {
          const h = D.querySelector('.stitch-header')
          if (h) h.classList.toggle('fx-scrolled', window.scrollY > 40)
        }
        window.addEventListener('scroll', onHeaderScroll, { passive: true })
        onHeaderScroll()
        cleanups.push(() => {
          window.removeEventListener('scroll', onHeaderScroll)
          const h = D.querySelector('.stitch-header')
          if (h) h.classList.remove('fx-scrolled')
        })

        /* 7. Side section dots (V2, desktop Landing) */
        const secs = Array.prototype.slice.call(D.querySelectorAll('.landing-page section[id]'))
        if (secs.length && window.innerWidth >= 1024) {
          const nav = D.createElement('nav')
          nav.id = 'fx-dots'
          nav.setAttribute('aria-label', 'Sections')
          secs.forEach((s) => {
            const a = D.createElement('a')
            a.href = `#${s.id}`
            a.dataset.label = s.id.charAt(0).toUpperCase() + s.id.slice(1)
            a.addEventListener('click', (e) => {
              e.preventDefault()
              s.scrollIntoView({ behavior: 'smooth' })
            })
            nav.appendChild(a)
          })
          D.body.appendChild(nav)
          const dots = nav.querySelectorAll('a')
          const so = new IntersectionObserver(
            (es) => {
              es.forEach((en) => {
                if (en.isIntersecting) {
                  const i = secs.indexOf(en.target)
                  dots.forEach((d, j) => d.classList.toggle('fx-active', i === j))
                }
              })
            },
            { rootMargin: '-45% 0px -50% 0px' }
          )
          secs.forEach((s) => so.observe(s))
          cleanups.push(() => {
            so.disconnect()
            nav.remove()
          })
        }

        /* Tooltips for contact / social links */
        D.querySelectorAll('a[href^="tel:"]').forEach((a) => a.setAttribute('data-tip', 'Call now'))
        D.querySelectorAll('a[href^="mailto:"]').forEach((a) => a.setAttribute('data-tip', 'Send email'))
        D.querySelectorAll('footer a.rounded-full').forEach((a) => {
          const i = a.querySelector('i')
          if (!i) return
          const m = i.className.match(/fa-(facebook|instagram|youtube|twitter|whatsapp|tiktok|linkedin)/)
          if (m) a.setAttribute('data-tip', m[1].charAt(0).toUpperCase() + m[1].slice(1))
        })
        const tt = D.getElementById('toTop') || D.querySelector('button[aria-label="Back to top"]')
        if (tt) tt.setAttribute('data-tip', 'Back to top')

        /* ===================== V4: Login page extras ===================== */
        const page = D.querySelector('.login-page')
        if (page) {
          /* Caps-Lock warning pill inside password field */
          const pass = D.getElementById('pass')
          if (pass && pass.parentElement && !pass.parentElement.querySelector('.fx-caps')) {
            const tag = D.createElement('span')
            tag.className = 'fx-caps'
            tag.textContent = 'CAPS LOCK'
            pass.parentElement.appendChild(tag)
            const chk = (e) => {
              if (e.getModifierState) tag.classList.toggle('fx-on', e.getModifierState('CapsLock'))
            }
            const onBlur = () => tag.classList.remove('fx-on')
            pass.addEventListener('keydown', chk)
            pass.addEventListener('keyup', chk)
            pass.addEventListener('blur', onBlur)
            cleanups.push(() => {
              pass.removeEventListener('keydown', chk)
              pass.removeEventListener('keyup', chk)
              pass.removeEventListener('blur', onBlur)
              tag.remove()
            })
          }

          /* 3. Shake card when submit is clicked with empty fields */
          const form = page.querySelector('form.stitch-card')
          const btn = form && form.querySelector('.login-btn-primary')
          if (btn) {
            const onBtnClick = () => {
              const em = D.getElementById('email')
              const pw = D.getElementById('pass')
              if ((em && !em.value) || (pw && !pw.value)) {
                form.classList.remove('fx-shake')
                void form.offsetWidth
                form.classList.add('fx-shake')
                ;(em && !em.value ? em : pw).focus()
              }
            }
            btn.addEventListener('click', onBtnClick)
            cleanups.push(() => btn.removeEventListener('click', onBtnClick))
          }

          /* 4. Tooltip hints */
          const eye = form && form.querySelector('.login-field button')
          if (eye) eye.setAttribute('data-tip', 'Show / hide password')
          const forgotBtn = form && form.querySelector('button.text-primary.font-semibold')
          if (forgotBtn) forgotBtn.setAttribute('data-tip', 'Reset your password')

          /* 5. Role buttons pop on switch */
          page.querySelectorAll('.role-btn').forEach((b) => {
            const onRoleClick = () => {
              b.style.animation = 'none'
              void b.offsetWidth
              b.style.animation = ''
            }
            b.addEventListener('click', onRoleClick)
            cleanups.push(() => b.removeEventListener('click', onRoleClick))
          })
        }

        /* ===================== V5: Register page extras ===================== */
        const regPage = D.querySelector('.register-page')
        if (regPage) {
          /* 1. Scroll card to top & pulse progress bar when wizard step changes */
          const regForm = regPage.querySelector('form.stitch-card')
          let lastWidth = null
          const onStep = () => {
            const bar = regForm && regForm.querySelector('.bar')
            if (!bar) return
            const w = bar.style.width
            if (w === lastWidth) return
            if (lastWidth !== null) {
              const r = regForm.getBoundingClientRect()
              if (r.top < 0 || r.top > 120) {
                regForm.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
              }
              if (bar.animate) {
                bar.animate([{ filter: 'brightness(1.6)' }, { filter: 'none' }], { duration: 700 })
              }
            }
            lastWidth = w
          }
          if (regForm && 'MutationObserver' in window) {
            const stepMo = new MutationObserver(onStep)
            stepMo.observe(regForm, { subtree: true, attributes: true, attributeFilter: ['style'], childList: true })
            onStep()
            cleanups.push(() => stepMo.disconnect())
          }

          /* 3. Shake card when Next is clicked and step doesn't advance */
          if (regForm) {
            const onNextClick = (e) => {
              const b = e.target.closest && e.target.closest('.reg-btn-primary')
              if (!b) return
              const beforeBar = regForm.querySelector('.bar')
              const before = beforeBar && beforeBar.style.width
              safeTimeout(() => {
                const bar = regForm.querySelector('.bar')
                const after = bar && bar.style.width
                if (before === after && /next|continue/i.test(b.textContent)) {
                  regForm.classList.remove('fx-shake')
                  void regForm.offsetWidth
                  regForm.classList.add('fx-shake')
                }
              }, 250)
            }
            regForm.addEventListener('click', onNextClick)
            cleanups.push(() => regForm.removeEventListener('click', onNextClick))
          }

          /* 4. Tooltips on step dots */
          const stepNames = ['Personal details', 'Contact & guardian', 'Account & program', 'Review & submit']
          regPage.querySelectorAll('.dot').forEach((d, i) => {
            d.setAttribute('data-tip', `Step ${i + 1}: ${stepNames[i] || ''}`)
          })

          /* 5. CNIC / mobile hint tooltips */
          const cnic = D.getElementById('cnic')
          if (cnic && cnic.parentElement) cnic.parentElement.setAttribute('data-tip', 'Format: 12345-1234567-1')
          const mob = D.getElementById('mobile')
          if (mob && mob.parentElement) mob.parentElement.setAttribute('data-tip', 'Format: 0300-1234567')
        }

      } catch (err) {
        console.warn('ggcc-effects:', err)
      }
    }, 60)

    return () => {
      timeouts.forEach((id) => window.clearTimeout(id))
      rafIds.forEach((id) => window.cancelAnimationFrame(id))
      cleanups.forEach((fn) => {
        try {
          fn()
        } catch {
          /* ignore cleanup errors */
        }
      })
    }
  }, [pathname])
}
