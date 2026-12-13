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
  expect(resolveRouteTransition(from, to)).toEqual({ direction, tone, surface })
})
