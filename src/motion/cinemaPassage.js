/**
 * A camera move coupled to ordinary document scrolling. It never changes scrollY,
 * intercepts an input event, or runs a frame loop at rest. Cache layout only
 * when sizes change; each scroll frame writes to the two decorative scenes.
 */
export const clampUnit = value => Math.max(0, Math.min(1, value))

export function mountCinemaPassage(root) {
  const hero = root?.querySelector('.dock-entrance')
  const gallery = root?.querySelector('.vessel-gallery')
  const preference = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  if (!hero || !gallery || !preference || typeof window.requestAnimationFrame !== 'function')
    return () => {}
  let frame = 0,
    top = 0,
    height = 1,
    entry = 0,
    viewport = 1
  let lastExit = '',
    lastArrival = '',
    resize
  function paint() {
    frame = 0
    const y = window.scrollY
    const exit = clampUnit((y - top) / height).toFixed(3)
    const arrival = clampUnit((y + viewport - entry) / (viewport * 1.35)).toFixed(3)
    if (exit !== lastExit) hero.style.setProperty('--cinema-exit', (lastExit = exit))
    if (arrival !== lastArrival)
      gallery.style.setProperty('--cinema-arrival', (lastArrival = arrival))
  }
  function queue() {
    if (!frame && !document.hidden) frame = window.requestAnimationFrame(paint)
  }
  function measure() {
    const rect = hero.getBoundingClientRect()
    top = rect.top + window.scrollY
    height = Math.max(1, rect.height)
    entry = gallery.getBoundingClientRect().top + window.scrollY
    viewport = Math.max(1, window.innerHeight)
    queue()
  }
  function stop() {
    window.removeEventListener('scroll', queue)
    window.removeEventListener('resize', measure)
    document.removeEventListener('visibilitychange', queue)
    resize?.disconnect()
    if (frame) window.cancelAnimationFrame(frame)
    frame = 0
    lastExit = lastArrival = ''
    hero.style.removeProperty('--cinema-exit')
    gallery.style.removeProperty('--cinema-arrival')
  }
  function sync() {
    stop()
    if (preference.matches) return
    window.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('resize', measure, { passive: true })
    document.addEventListener('visibilitychange', queue)
    if (typeof ResizeObserver === 'function') {
      resize = new ResizeObserver(measure)
      resize.observe(hero)
    }
    measure()
  }
  sync()
  preference.addEventListener?.('change', sync)
  return () => {
    preference.removeEventListener?.('change', sync)
    stop()
  }
}
