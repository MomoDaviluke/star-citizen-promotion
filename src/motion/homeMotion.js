// One frame per input burst. The fixed controls sit outside both moving layers.
export function installHomeMotion(root) {
  const hero = root.querySelector('.journal-cover')
  const plate = root.querySelector('.hull-frame .journal-plate')
  const desktop = window.matchMedia?.(
    '(min-width: 761px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
  )
  if (!desktop || !hero || !plate || typeof MutationObserver !== 'function') return

  const seams = [
    ['.flight-journey', '--journey-seam'],
    ['.vessel-gallery', '--deck-seam'],
    ['#enlist', '--enlist-seam']
  ].map(([selector, key]) => [root.querySelector(selector), key]).filter(([node]) => node)

  let frame, pointer, enabled
  function paint() {
    frame = null
    const cover = hero.getBoundingClientRect()
    const ship = plate.getBoundingClientRect()
    const progressBySeam = seams.map(([node]) =>
      Math.max(0, Math.min(1, (innerHeight - node.getBoundingClientRect().top) / (innerHeight * 0.65)))
    )
    seams.forEach(([node, key], i) => node.style.setProperty(key, progressBySeam[i]))
    if (cover.bottom > 0 && cover.top < innerHeight) {
      const x = pointer ? 0.5 - (pointer.clientX - cover.left) / cover.width : 0
      const y = pointer ? 0.5 - (pointer.clientY - cover.top) / cover.height : 0
      hero.style.setProperty('--look-x', Math.max(-14, Math.min(14, 28 * x)) + 'px')
      hero.style.setProperty('--look-y', Math.max(-8, Math.min(8, 16 * y)) + 'px')
      hero.style.setProperty('--drift', Math.min(16, Math.max(0, -cover.top * 0.05)) + 'px')
    }
    if (ship.bottom > 0 && ship.top < innerHeight) {
      const progress = (innerHeight - ship.top) / (innerHeight + ship.height)
      plate.style.setProperty('--hull-shift', 6 * progress - 3 + '%')
    }
  }
  function schedule() {
    if (frame == null) frame = requestAnimationFrame(paint)
  }
  function look(event) {
    if (hero.querySelector('.is-opening, .is-developing')) return
    pointer = event.type === 'pointermove' && event.pointerType === 'mouse' ? event : null
    schedule()
  }
  function stop() {
    hero.removeEventListener('pointermove', look)
    hero.removeEventListener('pointerleave', look)
    window.removeEventListener('scroll', schedule)
    window.removeEventListener('resize', schedule)
    if (frame != null) cancelAnimationFrame(frame)
    frame = null
    pointer = null
    for (const key of ['--look-x', '--look-y', '--drift']) hero.style.removeProperty(key)
    for (const [node, key] of seams) node.style.removeProperty(key)
    plate.style.removeProperty('--hull-shift')
  }
  function sync() {
    const next = desktop.matches && !document.body.classList.contains('reduce-motion')
    if (enabled === next) return
    enabled = next
    if (!enabled) return stop()
    hero.addEventListener('pointermove', look)
    hero.addEventListener('pointerleave', look)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    schedule()
  }
  const observer = new MutationObserver(sync)
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] })
  desktop.addEventListener?.('change', sync)
  sync()
  return () => {
    observer.disconnect()
    desktop.removeEventListener?.('change', sync)
    stop()
  }
}
