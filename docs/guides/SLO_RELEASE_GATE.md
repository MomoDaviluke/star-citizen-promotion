# Stellar Nexus 发布准入与回滚

Compose 仍用于单机部署。集群轨道使用 Helm 3、支持 NetworkPolicy 的 CNI、Metrics Server、Ingress 控制器和外部数据服务。以下命令在仓库根目录执行。样例中的地址、信任网段、镜像和存储名称均需按环境替换。

## 准备集群

1. 预建 `stellar-staging` 和 `stellar-production` 命名空间，配置最小权限发布账号、私有 GHCR 拉取 Secret、Ingress TLS Secret 和数据服务。为迁移任务提前放行 DNS 和 MySQL。默认数据层在 `data`，Pod 的 `app.kubernetes.io/name` 分别为 mysql、postgres、redis。核实 DNS、Ingress 及 Prometheus 的命名空间和 Pod 标签。额外 HTTPS、SMTP、OTLP 目的地按实际地址逐项授权。
2. 在各命名空间通过企业密钥系统预置 `stellar-migration`，只需 `DB_PASSWORD`，对应 `migrate.user` 的 DDL 账号。安装前 Hook 在普通资源之前运行，内联本次数据库配置，使用默认服务账号且不挂载令牌。迁移镜像来自 backend-builder。迁移只向前，升级前先验证备份可恢复和旧版本兼容新表结构。
3. 默认预置 `stellar-runtime`，键为 JWT_SECRET、DB_PASSWORD、PG_PASSWORD、MFA_ENCRYPTION_KEY。启用只读库、邮件、MCP、OIDC 时按需在 `optionalKeys` 声明对应键。生产示例需要支持 v1beta1 的 External Secrets Operator 和 ClusterSecretStore。Vault KV、AWS Secrets Manager 或阿里云 KMS 的远端对象应包含同名属性。启用后让控制器管理运行时 Secret，不要另设同名所有者。轮换后滚动重启 API 和 Worker。
4. 运行时从 `/run/secrets/stellar/<键名>` 读取，环境变量仅存 `*_FILE` 路径。禁止在 ConfigMap、HELM_VALUES、命令行或 Git 中填写凭据。Redis 示例仅适用隔离网络和无密码 URL。Prometheus 抓取 /metrics 还需配置 METRICS_ALLOWED_IPS。NetworkPolicy 只能限制来源和端口，不能按路径授权。示例入口开放 /api、/ws 和 /health/live，静态站点另配前端域名或 CDN。
5. API 按 CPU、内存扩缩，默认 2–10，生产示例 3–12。HPA 开启时由它管理副本数。Worker 独立定容，无 HTTP 探针。强制反亲和时须预留可调度节点容纳额外一个滚动副本。若节点不足，先调整容量。

```powershell
$chart = 'deploy/helm/stellar-nexus'
helm lint $chart --strict
helm lint $chart --strict -f "$chart/values-prod.example.yaml"
helm template stellar-nexus $chart -f "$chart/values-prod.example.yaml" | kubeconform -strict -ignore-missing-schemas -summary
kubectl -n stellar-staging get hpa,pdb,externalsecret
```

## 容量基线和准入

只在隔离的可写预发布副本执行，准备专用测试账号和数据。每次使用新的工作目录，保留原始 reports、镜像摘要、节点规格、并发、限流及缓存设置。固定同一已预热 API Pod 采集 RSS，期间不得重启。通过端口转发在本机访问服务，另设 LOADTEST_NGINX、LOADTEST_FRONTEND 和 LOADTEST_WS 指向测试入口。切勿把生产业务库作为压测目标。

```powershell
kubectl -n stellar-staging port-forward service/stellar-nexus-api 3001:3001
# 在另一个终端运行
$env:LOADTEST_TARGET = 'http://127.0.0.1:3001'
npm run test:load
# 单项复查
npm run test:load:l1
node load-tests/scenarios/l1-baseline/write-endpoints.mjs
node load-tests/scenarios/l1-baseline/auth-flow.mjs
npm run test:load:l2
npm run test:load:l4
node load-tests/scenarios/l4-policy/cache-hit-miss.mjs
# 等待限流窗口恢复后执行长跑
npm run test:load:l3
npm run test:load:l5
node load-tests/scenarios/l5-e2e/ws-burst.mjs
node load-tests/scenarios/l5-e2e/through-nginx.mjs
```

| 检查 | 硬门槛与取数 |
| --- | --- |
| L1 核心读 | 7 个公开端点各测 1、10、50、100 并发，最慢一组 P95 < 100 ms，QPS ≥ 50 |
| L1 核心写 | PUT /api/auth/profile 测 1、5 并发，最慢一组 P95 < 250 ms。登录单独统计 |
| L1、L2、L3 | 每组 5xx 响应数 / 响应总数 < 0.001。单独核对 429、连接失败与业务成功数，禁止用被限流的结果证明容量 |
| L2 | 80% 读、20% 写，混合 P95 < 300 ms |
| L3 | ≥ 1800 秒，每 5 秒采样，至少 350 份有效 RSS。末 12 次均值相对首 12 次增长 ≤ 0%，heap 增长 < 30%，事件循环 P95 < 50 ms |
| L4、L5 | 核对限流与缓存行为、WebSocket、代理开销和前端报告。LCP < 2500 ms、CLS < 0.1、INP < 200 ms、FPS ≥ 50 |

完整编排成功后执行 `node load-tests/release-report.mjs $env:API_IMAGE`。API_IMAGE 取当次 GitHub Summary 中的 API 完整摘要引用。将输出 JSON 存入 production 环境变量 SLO_REPORT，审批人须逐项核对原始报告、采样连续性、重启次数与摘要。报告缺失、摘要不符或越界均禁止晋级。短时间 smoke 只检查连通性。首次实测结果作为后续同规格比较基线，当前未记录真实集群容量。

## 发布和回滚

- [ ] 保护版本标签和手动发布权限。在 GitHub Environments 创建 staging、production，production 配置必需审核人并禁止自审。各自设置非敏感 HELM_VALUES 覆盖 YAML，以及原始 kubeconfig 文本 Secret KUBECONFIG_STAGING、KUBECONFIG_PRODUCTION。缺失集群凭据时只渲染，预发布未部署则禁止生产晋级。
- [ ] 标签 v*.*.* 或手动触发。确认前后端门禁、OpenAPI 同步、Helm、Kubeconform、Trivy 全绿。Trivy 默认不识别 Actions，另用 deploy/trivy/release.rego 检查 YAML 权限、固定 SHA 和晋级依赖。
- [ ] 核对 GHCR api、migrate、nginx、backup 双架构扫描、Cosign 签名、CycloneDX 证明和构建来源。候选标签只用于扫描，集群仅使用通过检查的 API、迁移摘要。核验签名时将证书身份限定到本仓库 release.yml 和对应版本引用，OIDC 发行者限定为 GitHub Actions。
- [ ] 预发布通过内部 /health/ready 和 /api/v1/stats 响应契约后执行压测，归档基线并审批。可先在独立灰度命名空间使用同一摘要、独立主机和只读验证流量，禁用重复迁移与 Worker，避免重复消费。确认 SLO 后按滚动策略放量。

```powershell
$ns = 'stellar-production'
helm history stellar-nexus -n $ns
helm upgrade --install stellar-nexus $chart -n $ns -f $env:VALUES_PATH --set-string "image=$env:API_IMAGE" --set-string "migrate.image=$env:MIGRATE_IMAGE" --atomic --timeout 5m
kubectl -n $ns rollout status deployment/stellar-nexus-api
kubectl -n $ns get hpa,pdb,pods
# 从 history 选上一个成功版本
helm rollback stellar-nexus $env:PREVIOUS_REVISION -n $ns --wait --timeout 5m
```

升级失败由 Helm 原子回退。部署后 Smoke 失败时流水线回退到先前修订，首次安装则卸载本次发布。应用回退不会撤销已执行的数据库迁移。复查就绪、业务契约、错误率、延迟和 Worker 消费情况。
