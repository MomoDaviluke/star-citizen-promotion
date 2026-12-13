import { expect, it } from 'vitest'
import { resolveRouteTransition } from '@/motion/routeTransition'

it.each([
  [undefined, '/about', 'none', 'warm'],
  ['/fleet/?a=1', '/fleet#top', 'none', 'steel'],
  ['/about', '/projects', 'forward', 'ice'],
  ['/calendar', '/projects', 'backward', 'ice'],
  ['/fleet', '/fleet/42', 'depth', 'steel'],
  ['/fleet/42', '/fleet', 'backward', 'steel'],
  ['/members', '/join', 'forward', 'warm', 'account'],
  ['/profile', '/application-status', 'backward', 'ice', 'account'],
  ['/admin', '/contact', 'backward', 'steel'],
  ['/', '/admin/users', 'calm', 'calm', 'admin'],
  ['/login', '/register', 'forward', 'ice', 'account']
])('%s to %s', (from, to, direction, tone, surface = 'public') => {
  expect(resolveRouteTransition(from, to)).toMatchObject({ direction, tone, surface })
})

it.each([
  ['/', '00', 'FLIGHT LOG'],
  ['/about', '01', 'FLEET ARCHIVE'],
  ['/projects', '01', 'OPERATIONS'],
  ['/calendar', '01', 'FLIGHT SCHEDULE'],
  ['/fleet', '02', 'SHIP HANGAR'],
  ['/members', '03', 'CREW ROSTER'],
  ['/join', '04', 'ENLISTMENT'],
  ['/application-status', '04', 'RECEIPT CHECK'],
  ['/contact', '05', 'COMMS CHANNEL'],
  ['/login', '06', 'PILOT ACCESS'],
  ['/register', '06', 'PILOT ACCESS'],
  ['/profile', '06', 'PILOT ACCESS'],
  ['/fleet/42', '02', 'VESSEL DOSSIER'],
  ['/admin/users', 'ADM', 'COMMAND DECK']
])('identifies %s', (path, index, code) => {
  expect(resolveRouteTransition(null, path)).toMatchObject({ index, code })
})
