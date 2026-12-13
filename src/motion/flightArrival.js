// A progressive enhancement: the DOM stays in its final, readable state without JS,
// IntersectionObserver, Web Animations or a motion-capable media preference.
const landmarks = 'h1,h2,[data-flight-reveal],.route-scene__mark,.route-scene__frame,.route-scene__vista'
const skip = '[data-flight-skip], dialog, [role="dialog"]'

// Animate the artwork and copy separately so links stay under the pointer.
function journalArrival(el) {
  const cue = el.dataset.flightReveal
  if (cue === 'route') {
    return el.animate([{ strokeDashoffset: '110' }, { strokeDashoffset: '0' }], {
      duration: 2200,
      easing: 'ease-out'
    })
  }
  const timing = { easing: 'cubic-bezier(.16,.84,.24,1)', fill: 'backwards' }
  if (cue === 'hull') {
    return el.animate(
      [{ clipPath: 'inset(0 32% 0 0)', opacity: 0.38 }, { clipPath: 'inset(0)', opacity: 1 }],
      { ...timing, duration: 1000, delay: 90 }
    )
  }
  const delay = { journal: 0, plate: 50, ticket: 100, vessel: 0, specs: 180 }[cue]
  if (delay === undefined) return
  const hangar = cue === 'vessel' || cue === 'specs'
  return el.animate(
    [{ translate: hangar ? '0 24px' : '0 16px', opacity: 0.58 }, { translate: '0 0', opacity: 1 }],
    { ...timing, duration: hangar ? 820 : 570, delay }
  )
}

export function flightSurface(path) {
  if (path === '/admin' || path.startsWith('/admin/')) return 'admin'
  if (['/login', '/register', '/profile', '/application-status', '/join'].includes(path))
    return 'account'
  return 'public'
}

export function installFlightArrival(root, surface = 'public', options = {}) {
  const direction = options.direction || 'none'
  if (!root || typeof IntersectionObserver !== 'function') return () => {}
  const preference = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const calm = surface === 'admin'
  const selector = calm ? '.admin-header h1,.admin-content h2' : landmarks
  const active = new Set()
  const seen = new WeakSet()
  let intersections, additions, reduced

  function collect(node) {
    if (!node || node.nodeType !== 1 || node.closest(skip)) return
    const observe = el => {
      if (!seen.has(el) && !el.closest(skip)) intersections?.observe(el)
    }
    if (node.matches(selector)) observe(node)
    node.querySelectorAll(selector).forEach(observe)
  }

  function arrive(entries, observer) {
    // Queued records can arrive after unmount or a mid-navigation preference change.
    if (!intersections || (observer && observer !== intersections)) return
    for (const { isIntersecting, target: el } of entries) {
      if (!isIntersecting || seen.has(el) || !root.contains(el)) continue
      seen.add(el)
      intersections.unobserve(el)
      if (el.contains(document.activeElement) || typeof el.animate !== 'function') continue
      const vista = el.matches('.route-scene__vista')
      const directed = !calm && direction !== 'none' && (vista || el.matches('h1'))
      if (vista && !directed) continue
      const mark = el.matches('.route-scene__mark')
      const edge = el.matches('.route-scene__frame')
      const shift = vista ? 18 : 14
      const entry = direction === 'depth' ? (vista ? '0 10px' : '0 14px')
        : `${direction === 'backward' ? -shift : shift}px 0`
      const offset = directed ? entry : mark ? '-9px 0' : edge ? '12px 0' : calm ? '0 4px' : '0 7px'
      const animation = journalArrival(el) ?? el.animate(
        [
          { translate: offset, opacity: directed ? (vista ? 0.72 : 0.78) : mark || edge ? 0.38 : calm ? 0.94 : 0.84 },
          { translate: '0 0', opacity: 1 }
        ],
        {
          duration: directed ? (vista ? 360 : 340) : calm ? 210 : edge ? 380 : 310,
          easing: 'cubic-bezier(.18,.82,.22,1)'
        }
      )
      animation.id = 'flight-arrival-' + surface
      active.add(animation)
      animation.finished.then(
        () => active.delete(animation),
        () => active.delete(animation)
      )
    }
  }

  function stop() {
    intersections?.disconnect()
    additions?.disconnect()
    intersections = additions = null
    active.forEach(anim => anim.cancel())
    active.clear()
  }
  function sync() {
    const next = preference?.matches || document.body.classList.contains('reduce-motion')
    if (next === reduced) return
    reduced = next
    stop()
    if (reduced) return
    intersections = new IntersectionObserver(arrive, { threshold: 0.12 })
    collect(root)
    if (typeof MutationObserver !== 'undefined') {
      additions = new MutationObserver(records => {
        for (const record of records) for (const node of record.addedNodes) collect(node)
      })
      additions.observe(root, { childList: true, subtree: true })
    }
  }
  // Save-data mode can be applied by App after its child has already mounted.
  const bodyClasses = typeof MutationObserver === 'function' ? new MutationObserver(sync) : null
  bodyClasses?.observe(document.body, { attributes: true, attributeFilter: ['class'] })
  sync()
  preference?.addEventListener?.('change', sync)
  return () => {
    bodyClasses?.disconnect()
    preference?.removeEventListener?.('change', sync)
    stop()
  }
}
