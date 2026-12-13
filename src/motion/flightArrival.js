// A progressive enhancement: the DOM stays in its final, readable state without JS,
// IntersectionObserver, Web Animations or a motion-capable media preference.
const landmarks = 'h1,h2,[data-flight-reveal],.route-scene__mark,.route-scene__frame,.route-scene__vista'
const cards = '.dossier-card,.timeline-node,.ship-card,.member-card,.project-card,.channel-card,.data-panel,.account-scene__body'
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

function revealVista(el, direction) {
  const depth = direction === 'depth'
  const backward = direction === 'backward'
  const clipPath = depth ? 'inset(10% 0 0 0)' : backward
    ? 'polygon(0 0, 86% 0, 96% 100%, 0 100%)'
    : 'polygon(14% 0, 100% 0, 100% 100%, 4% 100%)'
  return el.animate([
    { clipPath, scale: depth ? '1.05' : '1.06', translate: depth ? '0 10px' : backward ? '-16px 0' : '16px 0', opacity: 0.72 },
    { clipPath: depth ? 'inset(0)' : 'polygon(0 0, 100% 0, 100% 100%, 0 100%)', scale: '1', translate: '0 0', opacity: 1 }
  ], { duration: 380, easing: 'cubic-bezier(.18,.82,.22,1)' })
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
  const calm = surface === 'admin' || direction === 'calm'
  const traveling = !calm && direction !== 'none'
  const selector = calm ? '.admin-header h1,.admin-content h2' : traveling ? landmarks + ',' + cards : landmarks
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
    let batchIdx = 0
    for (const { isIntersecting, target: el } of entries) {
      if (!isIntersecting || seen.has(el) || !root.contains(el)) continue
      seen.add(el)
      intersections.unobserve(el)
      if (el.matches('input,.route-scene') || el.closest(skip)) continue
      if (el.contains(document.activeElement) || typeof el.animate !== 'function') continue
      let animation
      if (el.matches('.route-scene__vista')) {
        if (!traveling) continue
        animation = revealVista(el, direction)
      } else if (traveling && el.matches(cards)) {
        animation = el.animate(
          [{ translate: '0 14px', opacity: 0.68 }, { translate: '0 0', opacity: 1 }],
          { duration: 350, delay: Math.min(batchIdx++, 5) * 38, fill: 'backwards', easing: 'ease-out' }
        )
      } else {
        const mark = el.matches('.route-scene__mark')
        const edge = el.matches('.route-scene__frame')
        const title = traveling && el.matches('h1')
        const entry = direction === 'depth' ? '0 14px' : direction === 'backward' ? '-14px 0' : '14px 0'
        const offset = title ? entry : mark ? '-9px 0' : edge ? '12px 0' : calm ? '0 4px' : '0 7px'
        animation = journalArrival(el) ?? el.animate(
          [
            { translate: offset, opacity: title ? 0.78 : mark || edge ? 0.38 : calm ? 0.94 : 0.84 },
            { translate: '0 0', opacity: 1 }
          ],
          {
            duration: title ? 340 : calm ? 210 : edge ? 380 : 310,
            ...(traveling && (edge || title) ? { delay: 90, fill: 'backwards' } : {}),
            easing: 'cubic-bezier(.18,.82,.22,1)'
          }
        )
      }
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
