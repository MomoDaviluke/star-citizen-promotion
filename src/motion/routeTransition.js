import { flightSurface } from './flightArrival'

const routes = {
  '/': [0, 'ice', '00', 'FLIGHT LOG'],
  '/about': [1, 'warm', '01', 'FLEET ARCHIVE'],
  '/projects': [1.5, 'ice', '01', 'OPERATIONS'],
  '/calendar': [1.7, 'ice', '01', 'FLIGHT SCHEDULE'],
  '/fleet': [2, 'steel', '02', 'SHIP HANGAR'],
  '/members': [3, 'ice', '03', 'CREW ROSTER'],
  '/join': [4, 'warm', '04', 'ENLISTMENT'],
  '/application-status': [4.5, 'ice', '04', 'RECEIPT CHECK'],
  '/contact': [5, 'steel', '05', 'COMMS CHANNEL'],
  '/login': [6, 'ice', '06', 'PILOT ACCESS'],
  '/register': [6.2, 'ice', '06', 'PILOT ACCESS'],
  '/profile': [6.5, 'ice', '06', 'PILOT ACCESS']
}

function normalize(path) {
  return (path || '').split(/[?#]/)[0].replace(/\/+$/, '') || '/'
}

function position(path) {
  if (path.startsWith('/fleet/')) return [2, 'steel', '02', 'VESSEL DOSSIER', 2]
  if (path.startsWith('/admin')) return [10, 'calm', 'ADM', 'COMMAND DECK']
  return routes[path] || routes['/']
}

export function resolveRouteTransition(fromPath, toPath) {
  const from = normalize(fromPath)
  const to = normalize(toPath)
  const surface = flightSurface(to)
  const [source, , , , sourceDepth = 1] = position(from)
  const [target, tone, index, code, depth = 1] = position(to)
  let direction = 'none'
  if (fromPath && from !== to) {
    if (surface === 'admin') direction = 'calm'
    else if (target === source) direction = depth > sourceDepth ? 'depth' : 'backward'
    else direction = target > source ? 'forward' : 'backward'
  }
  return { direction, tone, surface, index, code }
}
