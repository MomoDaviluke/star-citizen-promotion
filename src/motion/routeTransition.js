import { flightSurface } from './flightArrival'

const routes = {
  '/': [0, 'ice'],
  '/about': [1, 'warm'],
  '/projects': [1.5, 'ice'],
  '/calendar': [1.7, 'ice'],
  '/fleet': [2, 'steel'],
  '/members': [3, 'ice'],
  '/join': [4, 'warm'],
  '/application-status': [4.5, 'ice'],
  '/contact': [5, 'steel'],
  '/login': [6, 'ice'],
  '/register': [6.2, 'ice'],
  '/profile': [6.5, 'ice']
}

function normalize(path) {
  return (path || '').split(/[?#]/)[0].replace(/\/+$/, '') || '/'
}

function position(path) {
  if (path.startsWith('/fleet/')) return [2, 'steel', 2]
  if (path.startsWith('/admin')) return [10, 'calm']
  return routes[path] || routes['/']
}

export function resolveRouteTransition(fromPath, toPath) {
  const from = normalize(fromPath)
  const to = normalize(toPath)
  const surface = flightSurface(to)
  const [source, , sourceDepth = 1] = position(from)
  const [target, tone, depth = 1] = position(to)
  let direction = 'none'
  if (fromPath && from !== to) {
    if (surface === 'admin') direction = 'calm'
    else if (target === source) direction = depth > sourceDepth ? 'depth' : 'backward'
    else direction = target > source ? 'forward' : 'backward'
  }
  return { direction, tone, surface }
}
