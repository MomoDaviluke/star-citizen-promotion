/**
 * @file Vite 构建配置
 * @description 配置 Vue 3 项目的开发服务器、构建选项和路径别名
 *              支持开发/生产环境差异化配置，集成 Vue DevTools
 * @module vite.config
 * @requires @vitejs/plugin-vue
 * @requires vite-plugin-vue-devtools
 */

import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { VitePWA } from 'vite-plugin-pwa'
import { staticRoutePages } from './src/config/staticRoutePages.js'

/**
 * Vite 配置导出
 * @description 根据当前模式（development/production）加载对应的环境变量
 *              返回完整的构建配置对象
 * @param {Object} param - 配置参数
 * @param {string} param.mode - 当前构建模式
 * @returns {import('vite').UserConfig} Vite 配置对象
 */
export default defineConfig(({ mode }) => {
  /**
   * 加载环境变量
   * @description 从项目根目录的 .env 文件中加载环境变量
   *              空字符串前缀表示加载所有环境变量（不限于 VITE_ 前缀）
   */
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const scopeIds = new Map()

  return {
    // 仅裁剪 Sentry SDK 的开发调试日志，保留错误、追踪和 Replay。
    define: mode === 'production' ? { __SENTRY_DEBUG__: false } : {},
    /**
     * Vite 插件配置
     * @description vue(): 提供 Vue 单文件组件（SFC）支持
     *              vueDevTools(): 仅在非生产环境启用 Vue DevTools 调试工具
     */
    plugins: [
      vue({
        features: {
          // 生产包缩短重复出现的 scoped CSS 标识，冲突时阻止构建。
          componentIdGenerator(filepath, source, production, hash) {
            if (!production) return hash(filepath)
            const id = parseInt(hash(filepath + source), 16).toString(36).slice(-4)
            if (scopeIds.has(id) && scopeIds.get(id) !== filepath) {
              throw new Error('Scoped CSS ID collision: ' + filepath + ' / ' + scopeIds.get(id))
            }
            scopeIds.set(id, filepath)
            return id
          }
        }
      }),
      staticRoutePages(),
      ...(mode !== 'production' ? [vueDevTools()] : []),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'favicon.svg', 'pwa-icon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: '第四舰队 · Stellar Nexus',
          short_name: '第四舰队',
          description: '面向星际公民玩家的专业团队门户',
          theme_color: '#030810',
          background_color: '#030810',
          display: 'standalone',
          orientation: 'portrait-primary',
          scope: '/',
          start_url: '/',
          icons: [
            {
              src: '/pwa-icon-192.png',
              sizes: '192x192',
              type: 'image/png'
            },
            {
              src: '/pwa-icon-512.png',
              sizes: '512x512',
              type: 'image/png'
            },
            {
              src: '/pwa-icon.svg',
              sizes: 'any',
              type: 'image/svg+xml',
              purpose: 'any maskable'
            }
          ],
          categories: ['games', 'community'],
          lang: 'zh-CN',
          dir: 'ltr'
        },
        workbox: {
          importScripts: ['pwa-retire-api-cache.js'],
          maximumFileSizeToCacheInBytes: 1024 * 1024,
          // Cache the shell and its responsive hero, not the entire ship gallery.
          globIgnores: ['**/vendor-sentry-*.js'],
          globPatterns: [
            'index.html',
            'assets/*.{js,css,woff2}',
            'images/sc/expedition-{mobile,1056,1920}.webp',
            'images/voyage/port-mobile.webp',
            'dockyard-static.css'
          ],
          runtimeCaching: [
            {
              // API responses can be account-specific, even on GET routes.
              urlPattern: ({ url }) => /^\/(?:api|ai)(?:\/|$)/i.test(url.pathname),
              handler: 'NetworkOnly'
            },
            {
              urlPattern: ({ sameOrigin, request }) => sameOrigin && request?.destination === 'image',
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'image-cache',
                expiration: { maxEntries: 100, maxAgeSeconds: 86400 * 30 }
              }
            },
            {
              urlPattern: ({ sameOrigin, request }) => sameOrigin && request?.destination === 'font',
              handler: 'CacheFirst',
              options: {
                cacheName: 'font-cache',
                expiration: { maxEntries: 20, maxAgeSeconds: 86400 * 180 }
              }
            }
          ],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/(?:api|ai)(?:[/?]|$)/i]
        }
      })
    ],

    /**
     * 路径解析配置
     * @description 配置模块导入别名，简化深层路径引用
     *              @ 指向 src 目录，避免使用相对路径 ../../../
     */
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    },

    /**
     * 开发服务器配置
     * @description 配置本地开发服务器的端口、主机和代理规则
     */
    server: {
      /** 服务器端口，优先从环境变量读取，默认 3000 */
      port: parseInt(env.VITE_SERVER_PORT || '3000', 10),
      /** 服务器主机，明确绑定到 0.0.0.0 以支持 IPv4 访问 */
      host: '0.0.0.0',
      /** 启动时自动打开浏览器 */
      open: false,
      /** 启用 CORS，允许跨域请求 */
      cors: true,
      /**
       * 代理配置
       * @description 将 /api 和 /ai 开头的请求转发到后端服务
       *              解决开发环境的跨域问题
       */
      proxy: {
        '/api': {
          /** 后端 API 服务地址 */
          target: env.VITE_BACKEND_URL || 'http://localhost:3001',
          /** 修改请求头中的 origin，使其与目标服务器一致 */
          changeOrigin: true
        },
        '/ai': {
          /** AI 服务地址 */
          target: env.VITE_AI_SERVICE_URL || 'http://localhost:3002',
          changeOrigin: true
        }
      }
    },

    /**
     * 预览服务器配置
     * @description 配置生产构建预览服务器（npm run preview）
     *              与 dev server 保持一致的 proxy 配置，确保 E2E 测试
     *              能通过 /api 前缀访问后端 API
     */
    preview: {
      /** 预览端口，Playwright webServer 期望 4173 */
      port: 4173,
      /** 绑定 0.0.0.0 支持 CI 容器内访问 */
      host: '0.0.0.0',
      /** 复用 dev server 的代理规则，保证 E2E 测试环境一致 */
      proxy: {
        '/api': {
          target: env.VITE_BACKEND_URL || 'http://localhost:3001',
          changeOrigin: true
        },
        '/ai': {
          target: env.VITE_AI_SERVICE_URL || 'http://localhost:3002',
          changeOrigin: true
        }
      }
    },

    /**
     * 生产构建配置
     * @description 优化构建输出，提升生产环境性能
     */
    build: {
      /** 目标浏览器环境，使用 ES 模块 */
      target: ['es2020', 'safari15'],
      /** 使用 Oxc 压缩代码 */
      minify: 'oxc',
      /** 非生产环境生成 source map，便于调试 */
      sourcemap: mode !== 'production',
      /** esbuild 配置 */
      esbuild: {
        /** 生产环境移除 console 和 debugger 语句，减少代码体积 */
        drop: mode === 'production' ? ['console', 'debugger'] : []
      },
      /**
       * Rollup 打包配置
       * @description 配置代码分割策略，优化缓存和加载性能
       */
      rollupOptions: {
        output: {
          /**
           * 手动代码分割
           * @description 将 Vue 核心库单独打包，利用浏览器缓存
           */
          manualChunks(id) {
            if (id.includes('node_modules/@sentry') || id.endsWith('/src/services/sentrySdk.ts')) {
              return 'vendor-sentry'
            }
            if (id.includes('node_modules/vue') || id.includes('node_modules/vue-router')) {
              return 'vendor-vue'
            }
            if (id.includes('node_modules/gsap')) {
              return 'vendor-gsap'
            }
          }
        }
      }
    },

    /**
     * 依赖预构建配置
     * @description 预构建常用依赖，提升开发服务器启动速度和页面加载性能
     */
    optimizeDeps: {
      include: ['vue', 'vue-router']
    }
  }
})
