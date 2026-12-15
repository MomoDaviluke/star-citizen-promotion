import shipDatabase from '../data/shipDatabase.js'

const origin = 'https://star-citizen-team.cn'
const brand = '第四舰队 · 星际公民玩家组织'
const publicPages = {
  '/': [brand, '第四舰队是《星际公民》的非官方玩家组织。浏览舰船档案、活动记录与加入方式。'],
  '/about': ['关于第四舰队', '第四舰队的来历、发展记录和日常飞行活动。'],
  '/members': ['舰队成员', '认识第四舰队的队友，按职责寻找训练和飞行搭档。'],
  '/projects': ['活动档案', '翻阅第四舰队的新人训练和联飞记录。'],
  '/fleet': ['舰船档案', '查看第四舰队的舰船档案，按用途和制造商筛选。'],
  '/calendar': ['飞行日历', '查看第四舰队发布的活动安排。'],
  '/join': ['申请加入', '了解第四舰队的招募要求和加入流程。'],
  '/privacy': ['隐私说明', '了解第四舰队如何使用和保留申请、账号及访问数据，以及如何申请更正或删除。'],
  '/contact': ['联系舰队', '查看第四舰队的玩家社区和联系渠道。']
}
const privatePages = {
  '/login': '登录',
  '/register': '注册',
  '/profile': '个人中心',
  '/application-status': '申请进度',
  '/admin': '舰队管理',
  '/admin/dashboard': '管理仪表盘',
  '/admin/members': '成员管理',
  '/admin/projects': '项目管理',
  '/admin/pilots': '飞行员管理',
  '/admin/applications': '申请管理',
  '/admin/settings': '系统设置',
  '/admin/monitor': '系统监控'
}
const shipPaths = Object.keys(shipDatabase).map(slug => '/fleet/' + slug)
export const metadataPaths = [...Object.keys(publicPages), ...shipPaths, ...Object.keys(privatePages)]
export const indexablePaths = [...Object.keys(publicPages), ...shipPaths]

export function getRouteMetadata(path, currentShip) {
  const cleanPath = path.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/'
  const ship = currentShip !== undefined ? currentShip : cleanPath.startsWith('/fleet/') ? Object.getOwnPropertyDescriptor(shipDatabase, cleanPath.slice(7))?.value : null
  const page = Object.getOwnPropertyDescriptor(publicPages, cleanPath)?.value
  const privateTitle = Object.getOwnPropertyDescriptor(privatePages, cleanPath)?.value
  const title = cleanPath === '/' ? brand : (ship?.name || page?.[0] || privateTitle || '页面未找到') + ' | 第四舰队'
  const description = ship ? `${ship.name}：${ship.role}` : (page?.[1] || '')
  return {
    title, description,
    canonical: page || ship ? origin + cleanPath : null,
    image: page || ship ? new URL(ship?.image || '/og-cover.png', origin).href : null
  }
}

export function applyRouteMetadata(path, doc = document, currentShip) {
  const meta = getRouteMetadata(path, currentShip)
  doc.title = meta.title
  const set = (selector, element, attr, value) => {
    let node = doc.head.querySelector(selector)
    if (value == null) {
      node?.remove()
      return
    }
    if (!node) {
      node = doc.createElement(element)
      const key = selector.match(/\[(\w+)="([^"]+)"\]/)
      if (key) node.setAttribute(key[1], key[2])
      doc.head.append(node)
    }
    node.setAttribute(attr, value)
  }
  set('link[rel="canonical"]', 'link', 'href', meta.canonical)
  set('meta[name="description"]', 'meta', 'content', meta.description)
  set('meta[name="robots"]', 'meta', 'content', meta.canonical ? null : 'noindex,follow')
  set('meta[property="og:url"]', 'meta', 'content', meta.canonical)
  set('meta[property="og:image"]', 'meta', 'content', meta.image)
  set('meta[name="twitter:image"]', 'meta', 'content', meta.image)
  set('meta[property="og:title"]', 'meta', 'content', meta.title)
  set('meta[name="twitter:title"]', 'meta', 'content', meta.title)
  set('meta[property="og:description"]', 'meta', 'content', meta.description)
  set('meta[name="twitter:description"]', 'meta', 'content', meta.description)
}

