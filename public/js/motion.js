// Crisp mechanical 2D GSAP choreography (0% idle CPU).
// Zero RAF loops, zero scroll listeners, zero pointermove spotlight/magnetic repaints, zero ambient repeats.

const _svgCache = new Map()
const _svgInflight = new Map()

function g() {
  return window.gsap || null
}

export function prefersReducedMotion() {
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

// Lightweight compatibility stubs (zero background listeners / zero RAF loops)
export function initSmoothScroll() {}
export function pauseSmoothScroll() {}
export function resumeSmoothScroll() {}
export function refreshScrollTriggers() {}

// Pure 2D mechanical CSS press/hover physics runs with 0% idle CPU (no spotlight/wobble JS overhead).
export function attachHeroSpotlight() {
  return () => {}
}

export function attachCardInteractions() {
  return () => {}
}

export function attachMagnetic() {
  return () => {}
}

let _wipeTl = null

export function triggerRouteWipe() {
  const gsap = g()
  const el = document.getElementById('route-wipe')
  if (!gsap || !el || prefersReducedMotion()) return
  if (_wipeTl) {
    _wipeTl.kill()
    _wipeTl = null
  }
  gsap.set(el, { transformOrigin: 'left center', scaleX: 0, opacity: 1 })
  _wipeTl = gsap.timeline({
    onComplete: () => {
      gsap.set(el, { scaleX: 0, opacity: 0, transformOrigin: 'left center' })
      _wipeTl = null
    },
  })
  _wipeTl
    .to(el, { scaleX: 1, duration: 0.17, ease: 'power3.out' })
    .set(el, { transformOrigin: 'right center' })
    .to(el, { scaleX: 0, duration: 0.18, ease: 'power2.in' })
}

export function animateCardLaunch(card) {
  const gsap = g()
  if (!gsap || !card || prefersReducedMotion()) return
  gsap.killTweensOf(card)
  gsap.fromTo(
    card,
    { scale: 0.97, x: 2, y: 2 },
    { scale: 1, x: 0, y: 0, duration: 0.14, ease: 'power3.out', clearProps: 'transform' }
  )
}

export function animateToolEnter(container) {
  const gsap = g()
  if (!gsap || !container || prefersReducedMotion()) return
  const crumb = container.querySelector('.breadcrumb')
  const header = container.querySelector('.tool-header')
  const icon = container.querySelector('.tool-header-icon')
  const illus = container.querySelector('.tool-header-illus')
  if (crumb) {
    gsap.fromTo(crumb, { opacity: 0, x: -10 }, { opacity: 1, x: 0, duration: 0.18, ease: 'power3.out', clearProps: 'transform,opacity' })
  }
  if (header) {
    gsap.fromTo(header, { opacity: 0, y: 16, scale: 0.985 }, { opacity: 1, y: 0, scale: 1, duration: 0.28, ease: 'back.out(1.25)', clearProps: 'transform,opacity' })
  }
  if (icon) {
    gsap.fromTo(icon, { scale: 0.82, rotate: -6 }, { scale: 1, rotate: 0, duration: 0.26, delay: 0.04, ease: 'back.out(1.6)', clearProps: 'transform' })
  }
  if (illus) {
    gsap.fromTo(illus, { opacity: 0, scale: 0.9, y: 8, rotate: -2 }, { opacity: 1, scale: 1, y: 0, rotate: 0, duration: 0.3, delay: 0.05, ease: 'back.out(1.35)', clearProps: 'transform,opacity' })
  }
}

export function animateToolPanels(root) {
  const gsap = g()
  if (!gsap || !root || prefersReducedMotion()) return
  const items = root.querySelectorAll(':scope > .panel, :scope > .grid-2, :scope > .grid-3, :scope > .notice')
  const targets = items.length ? items : [root]
  gsap.fromTo(
    targets,
    { opacity: 0, y: 16 },
    { opacity: 1, y: 0, duration: 0.26, stagger: 0.055, ease: 'power3.out', clearProps: 'transform,opacity' }
  )
}

export function animatePageEnter(container) {
  const gsap = g()
  if (!gsap || !container || prefersReducedMotion()) return
  gsap.fromTo(
    container,
    { opacity: 0, y: 8 },
    { opacity: 1, y: 0, duration: 0.2, ease: 'power3.out', clearProps: 'transform,opacity' }
  )
}

const HERO_CHOREO_SELECTORS = [
  '.hero-eyebrow',
  '.hero-editorial h1',
  '.hero-editorial > div > p',
  '.hero-actions',
  '.quick-launch-row',
  '.hero-spec-strip',
  '.hero-dropbay',
]

export function animateBentoHero(root) {
  const gsap = g()
  if (!gsap || !root || prefersReducedMotion()) return () => {}
  const targets = []
  const seen = new Set()
  for (const selector of HERO_CHOREO_SELECTORS) {
    for (const el of root.querySelectorAll(selector)) {
      if (!seen.has(el)) {
        seen.add(el)
        targets.push(el)
      }
    }
  }
  if (!targets.length) return () => {}
  const tween = gsap.fromTo(
    targets,
    { opacity: 0, y: 10 },
    { opacity: 1, y: 0, duration: 0.22, stagger: 0.025, ease: 'power3.out', clearProps: 'transform,opacity' }
  )
  return () => {
    tween.kill()
  }
}

export function animateCardsStagger(cards) {
  const gsap = g()
  if (!gsap || !cards || !cards.length || prefersReducedMotion()) return
  // Keep card reveal snappy and cap stagger total so large lists never lag
  const sample = [...cards].slice(0, 12)
  gsap.fromTo(
    sample,
    { opacity: 0.01, y: 8 },
    { opacity: 1, y: 0, duration: 0.2, stagger: 0.016, ease: 'power3.out', clearProps: 'transform,opacity' }
  )
}

export function animateCardsOnScroll(container) {
  if (!container) return () => {}
  const cards = container.querySelectorAll('.tool-card')
  if (cards.length) animateCardsStagger(cards)
  return () => {}
}

export function animateFilterFlip(catalogHost, renderFn) {
  if (typeof renderFn === 'function') renderFn()
  if (catalogHost) animatePageEnter(catalogHost)
}

export function moveFilterGlider(pillsContainer, activeBtn, immediate = false) {
  if (!pillsContainer || !activeBtn) return
  const glider = pillsContainer.querySelector('.filter-glider')
  if (!glider) return

  const left = activeBtn.offsetLeft
  const top = activeBtn.offsetTop
  const width = activeBtn.offsetWidth
  const height = activeBtn.offsetHeight
  glider.style.top = '0px'
  glider.style.left = '0px'

  const gsap = g()
  if (immediate || !gsap || prefersReducedMotion()) {
    if (gsap) gsap.set(glider, { x: left, y: top, width, height })
    else {
      glider.style.transform = `translate3d(${left}px, ${top}px, 0)`
      glider.style.width = `${width}px`
      glider.style.height = `${height}px`
    }
    return
  }

  gsap.to(glider, {
    x: left,
    y: top,
    width,
    height,
    duration: 0.18,
    ease: 'power3.out',
    overwrite: true,
  })
}

export function animateDrawerOpen(drawer, backdrop) {
  if (!drawer || !backdrop) return
  const gsap = g()
  backdrop.classList.add('open')
  drawer.classList.add('open')
  if (!gsap || prefersReducedMotion()) {
    backdrop.style.opacity = '1'
    drawer.style.transform = 'translateX(0%)'
    return
  }
  gsap.killTweensOf([drawer, backdrop])
  gsap.fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.16, ease: 'power3.out' })
  gsap.fromTo(drawer, { x: '100%' }, { x: '0%', duration: 0.22, ease: 'power3.out' })
}

export function animateDrawerClose(drawer, backdrop) {
  if (!drawer || !backdrop) return
  const gsap = g()
  if (!gsap || prefersReducedMotion()) {
    drawer.classList.remove('open')
    backdrop.classList.remove('open')
    return
  }
  gsap.killTweensOf([drawer, backdrop])
  gsap.to(backdrop, { opacity: 0, duration: 0.13, ease: 'power2.in' })
  gsap.to(drawer, {
    x: '100%',
    duration: 0.16,
    ease: 'power2.in',
    onComplete: () => {
      drawer.classList.remove('open')
      backdrop.classList.remove('open')
    },
  })
}

export function animateModalOpen(backdrop, modal) {
  if (!backdrop || !modal) return
  const gsap = g()
  backdrop.classList.add('open')
  if (!gsap || prefersReducedMotion()) {
    backdrop.style.opacity = '1'
    modal.style.transform = 'none'
    modal.style.opacity = '1'
    return
  }
  gsap.killTweensOf([backdrop, modal])
  gsap.fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.18, ease: 'power3.out' })
  gsap.fromTo(modal, { opacity: 0, scale: 0.96, y: -8 }, { opacity: 1, scale: 1, y: 0, duration: 0.22, ease: 'power3.out' })
}

export function animateModalClose(backdrop, modal) {
  if (!backdrop || !modal) return
  const gsap = g()
  if (!gsap || prefersReducedMotion()) {
    backdrop.classList.remove('open')
    return
  }
  gsap.killTweensOf([backdrop, modal])
  gsap.to(modal, { opacity: 0, scale: 0.97, y: -4, duration: 0.13, ease: 'power2.in' })
  gsap.to(backdrop, {
    opacity: 0,
    duration: 0.13,
    ease: 'power2.in',
    onComplete: () => backdrop.classList.remove('open'),
  })
}

export function animateToastIn(el) {
  const gsap = g()
  if (!gsap || prefersReducedMotion()) return
  gsap.fromTo(el, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.18, ease: 'power3.out' })
}

export function animateToastOut(el, onDone) {
  const gsap = g()
  if (!gsap || prefersReducedMotion()) {
    onDone?.()
    return
  }
  gsap.to(el, { opacity: 0, y: 6, duration: 0.14, ease: 'power2.in', onComplete: () => onDone?.() })
}

export function popElement(el) {
  const gsap = g()
  if (!gsap || !el || prefersReducedMotion()) return
  gsap.fromTo(
    el,
    { scale: 1 },
    { scale: 1.12, duration: 0.12, ease: 'power3.out', yoyo: true, repeat: 1, clearProps: 'transform' }
  )
}

export function snapPress(el) {
  const gsap = g()
  if (!gsap || !el || prefersReducedMotion()) return
  gsap.killTweensOf(el)
  gsap.fromTo(
    el,
    { scale: 0.96, y: 1.5 },
    { scale: 1, y: 0, duration: 0.18, ease: 'power3.out', clearProps: 'transform' }
  )
}

async function fetchSvgMarkup(url) {
  if (_svgCache.has(url)) return _svgCache.get(url)
  if (_svgInflight.has(url)) return _svgInflight.get(url)

  const promise = fetch(url, { credentials: 'same-origin' })
    .then((res) => (res.ok ? res.text() : ''))
    .then((text) => {
      const idx = text.indexOf('<svg')
      const clean = idx >= 0 ? text.slice(idx).replace(/<script[\s\S]*?<\/script>/gi, '') : ''
      if (clean) _svgCache.set(url, clean)
      _svgInflight.delete(url)
      return clean
    })
    .catch(() => {
      _svgInflight.delete(url)
      return ''
    })

  _svgInflight.set(url, promise)
  return promise
}

/**
 * Lazily hydrates [data-illus-src] slots with cached inline <svg> markup so CSS can
 * pause all off-hover SVG keyframe animations (0% idle CPU) while running on hover/tool-header.
 */
export function hydrateToolIllustrations(container) {
  if (!container) return () => {}
  const slots = [...container.querySelectorAll('.tool-illus-slot[data-illus-src]')]
  if (!slots.length) return () => {}

  let cancelled = false
  const loadSlot = async (slot) => {
    if (cancelled || !slot.isConnected || slot.dataset.hydrated === '1') return
    const src = slot.dataset.illusSrc
    if (!src || !src.startsWith('/assets/illustrations/')) return
    slot.dataset.hydrated = '1'
    const markup = await fetchSvgMarkup(src)
    if (cancelled || !slot.isConnected || !markup) return
    slot.innerHTML = markup
    const svg = slot.querySelector('svg')
    if (svg) {
      svg.classList.add('tool-illus-svg')
      svg.setAttribute('aria-hidden', 'true')
      svg.removeAttribute('width')
      svg.removeAttribute('height')
    }
  }

  if (typeof IntersectionObserver !== 'function') {
    slots.forEach(loadSlot)
    return () => { cancelled = true }
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          observer.unobserve(entry.target)
          loadSlot(entry.target)
        }
      }
    },
    { rootMargin: '220px 0px' }
  )

  for (const slot of slots) observer.observe(slot)
  return () => {
    cancelled = true
    observer.disconnect()
  }
}
