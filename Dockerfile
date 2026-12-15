# ============================================
# 多阶段构建 Dockerfile
# @description 优化镜像体积和构建效率
#   - frontend-builder: 构建前端静态资源
#   - backend-builder: 编译后端 TypeScript（含 dev deps 用于编译）
#   - production: 最小化生产镜像（仅 dependencies）
# ============================================

# --------------------------------------------
# 前端构建阶段
# --------------------------------------------
FROM node:22-alpine AS frontend-builder

WORKDIR /app

# 利用 Docker 缓存：先复制依赖文件
COPY package*.json ./
# 前端构建需要 vite 等开发依赖，不能使用 --omit=dev
RUN npm ci --ignore-scripts

# 复制源代码并构建
COPY index.html vite.config.js ./
COPY src/ ./src/
COPY server/src/shared/chatAnalytics.js ./server/src/shared/chatAnalytics.js
COPY public/ ./public/
ARG VITE_SENTRY_DSN=""
ENV VITE_SENTRY_DSN=${VITE_SENTRY_DSN}
ARG VITE_RUM_ENABLED="true"
ENV VITE_RUM_ENABLED=${VITE_RUM_ENABLED}
ARG VITE_RUM_SAMPLE_RATE="1"
ENV VITE_RUM_SAMPLE_RATE=${VITE_RUM_SAMPLE_RATE}
RUN npm run build

# --------------------------------------------
# 后端构建阶段
# --------------------------------------------
FROM node:22-alpine AS backend-builder

WORKDIR /app/server

# 复制后端依赖文件
COPY server/package*.json ./
# 后端构建需要 TypeScript 等开发依赖进行编译
RUN npm ci --ignore-scripts

# 复制后端源码并编译
COPY server/tsconfig.json server/knexfile.js ./
COPY server/src/ ./src/
COPY server/migrations/ ./migrations/
RUN npm run build

# --------------------------------------------
# Resolve only the locked migration dependency tree, including the Knex CLI library.
FROM node:22-alpine AS migration-deps
WORKDIR /app/server
COPY server/package*.json ./
RUN node -e "const p=require('./package.json'); require('fs').writeFileSync('package.json', JSON.stringify({type:'module', dependencies:{knex:p.devDependencies.knex,mysql2:p.dependencies.mysql2,dotenv:p.dependencies.dotenv}}))" && \
    npm ci --omit=dev --ignore-scripts

FROM node:22-alpine AS migrate
RUN apk upgrade --no-cache && \
    addgroup -g 1001 -S nodejs && adduser -S -G nodejs -u 1001 nodejs && \
    rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
WORKDIR /app/server
COPY --from=migration-deps --chown=nodejs:nodejs /app/server/package.json ./
COPY --from=migration-deps --chown=nodejs:nodejs /app/server/node_modules ./node_modules
COPY --from=backend-builder --chown=nodejs:nodejs /app/server/dist/database/migrate.js /app/server/dist/database/schema.js ./dist/database/
COPY --from=backend-builder --chown=nodejs:nodejs /app/server/dist/config/environment.js ./dist/config/
COPY --from=backend-builder --chown=nodejs:nodejs /app/server/migrations ./migrations
COPY --from=backend-builder --chown=nodejs:nodejs /app/server/knexfile.js ./
ENV NODE_ENV=production
USER nodejs
CMD ["node", "dist/database/migrate.js"]

# 生产阶段 — 最小化镜像
# --------------------------------------------
FROM node:22-alpine AS production

WORKDIR /app

# 安装 wget 用于健康检查，创建非 root 用户
RUN apk upgrade --no-cache && apk add --no-cache wget ca-certificates && \
    addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# 复制 package.json 后重新安装生产依赖（仅 dependencies，不含 devDependencies）
# 关键：不能直接 COPY builder 的 node_modules，否则会带入 typescript/jest 等 dev 依赖
COPY --from=backend-builder /app/server/package*.json ./server/
WORKDIR /app/server
# 运行时只执行 node。
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force && \
    rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
WORKDIR /app

# 复制编译后的后端代码、迁移文件与 knex 配置
COPY --from=backend-builder /app/server/dist ./server/dist
COPY --from=backend-builder /app/server/migrations ./server/migrations
COPY --from=backend-builder /app/server/knexfile.js ./server/knexfile.js

# 前端构建产物（供 backend 直接 serve 兜底；nginx 服务通过 Dockerfile.nginx 单独引用）
COPY --from=frontend-builder /app/dist ./dist

# 创建数据目录并设置权限
RUN mkdir -p /app/server/data /app/logs && \
    chown -R nodejs:nodejs /app

# 切换到非 root 用户运行，提升安全性
USER nodejs

# 环境变量
ENV NODE_ENV=production
ENV PORT=3001
ENV STATIC_FILES_PATH=/app/dist
ENV LOG_FILE_ENABLED=true
ENV LOG_FILE_ERROR=/app/logs/error.log
ENV LOG_FILE_COMBINED=/app/logs/combined.log

# 暴露端口（后端 API）
EXPOSE 3001

# 健康检查
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null http://localhost:3001/health/live || exit 1

# 启动只验证数据库版本；必须先用 migrate 镜像执行迁移，不会隐式写入示例数据。
CMD ["node", "server/dist/index.js"]
