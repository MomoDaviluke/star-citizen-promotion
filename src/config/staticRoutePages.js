import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { getRouteMetadata, indexablePaths, metadataPaths } from './routeMetadata.js'

const escapeHtml = value => value.replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char])

function renderHead(template, path) {
  const meta = getRouteMetadata(path)
  const tag = (key, value) => {
    const type = key.startsWith('og:') ? 'property' : 'name'
    return `<meta ${type}="${key}" content="${escapeHtml(value)}">`
  }
  const dynamic = [
    `<title>${escapeHtml(meta.title)}</title>`,
    tag('description', meta.description), tag('og:title', meta.title),
    tag('og:description', meta.description), tag('twitter:title', meta.title),
    tag('twitter:description', meta.description),
    ...(meta.canonical ? [
      `<link rel="canonical" href="${escapeHtml(meta.canonical)}">`,
      tag('og:url', meta.canonical), tag('og:image', meta.image), tag('twitter:image', meta.image)
    ] : [tag('robots', 'noindex,follow')])
  ]
  return template
    .replace(/<title>[^<]*<\/title>/i, '')
    .replace(/<link\s+rel="canonical"[^>]*>/gi, '')
    .replace(/<meta\s+(?:name|property)="(?:description|robots|og:(?:title|description|image|url)|twitter:(?:title|description|image))"[^>]*>/gi, '')
    .replace('</head>', dynamic.join('\n    ') + '\n  </head>')
}

export function staticRoutePages() {
  return {
    name: 'static-route-pages',
    apply: 'build',
    async writeBundle(output) {
      if (!output.dir) return
      const shellPath = join(output.dir, 'index.html')
      const template = await readFile(shellPath, 'utf8')
      const routes = [
        ...metadataPaths.map(path => [path, path === '/' ? 'index.html' : path.slice(1) + '/index.html']),
        ['/__not-found__', '404.html']
      ]
      for (const [path, file] of routes) {
        const outputPath = join(output.dir, file)
        await mkdir(dirname(outputPath), { recursive: true })
        const shell = path === '/__not-found__' ? template.replace(
          /<noscript>\s*<main[\s\S]*?<\/noscript>/,
          '<noscript><main class="journal-static"><article><h1>这条航路不存在</h1><p><a href="/">返回第四舰队首页</a></p></article></main></noscript>'
        ) : template
        await writeFile(outputPath, renderHead(shell, path))
      }
      const entries = indexablePaths.map(path => '<url><loc>' +
        escapeHtml(getRouteMetadata(path).canonical) + '</loc></url>')
      await writeFile(join(output.dir, 'sitemap.xml'),
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        entries.join('\n') + '\n</urlset>\n')
    }
  }
}

