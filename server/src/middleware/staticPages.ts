import express from 'express'
import path from 'node:path'
import { existsSync } from 'node:fs'

/** Match Vite's per-route heads without redirecting /join to /join/. */
export function staticPages(directory: string): express.Router {
  const router = express.Router()
  const root = path.resolve(directory)
  const hasRouteHeads = existsSync(path.join(root, '404.html'))
  router.use(express.static(root, { redirect: false }))
  router.get('*', (req, res, next) => {
    if (/^\/(?:api|health)(?:\/|$)/i.test(req.path)) return next()
    if (!hasRouteHeads) return res.sendFile('index.html', { root })
    const notFound = () => res.status(404).sendFile('404.html', { root })
    const slug = req.path.replace(/^\//, '').replace(/\/$/, '')
    if (!/^[\w-]+(?:\/[\w-]+)*$/.test(slug)) return notFound()
    res.sendFile(`${slug}/index.html`, { root }, error => {
      if ((error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT') notFound()
      else if (error) next(error)
    })
  })
  return router
}
