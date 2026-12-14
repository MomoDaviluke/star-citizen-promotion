# 服务端升级说明

## 数据库门禁

迁移只操作已存在的 MySQL 8 数据库。首次部署先创建专用空库（utf8mb4）；Compose 的 MySQL 服务首次启动时按 DB_NAME 创建。先备份并在独立环境验证恢复，迁移期间停止旧版写入，只运行一个迁移任务。MySQL DDL 不能依赖事务完整回滚。

- 在 server 目录执行 `npm ci` 后运行 `npm run db:migrate`，然后 `npm run build`、`npm start`。迁移任务需要包含 devDependencies 的构建环境，不依赖既有 dist。`db:init` 是同一入口的别名。生产明确传入 DB_HOST、DB_PORT、DB_USER、DB_PASSWORD、DB_NAME，必要时 DB_SERVER_PUBLIC_KEY。迁移与 API 使用相同的环境文件选择（开发 .env.development、生产 .env.production，进程环境优先）。
- 两个 Compose 文件的 migrate 服务使用 Dockerfile 的 backend-builder 阶段运行相同命令，后端等它成功才启动。单独运行生产镜像时应先用同一版本的 backend-builder 单独执行迁移，不能用精简的运行镜像跑 Knex。生产镜像必须包含 server/migrations 下的全部编号文件。
- API 启动和后台初始化检查只读：账本顺序、必需的表、迁移锁状态和关键字段必须通过检查才能监听。不会建表、改表或自动插入示例。`npm run db:seed` 仅用于独立开发/测试库，在事务中写入，生产禁用；已有业务示例表数据则跳过。不要使用 `db:reset` 部署。
- 可自动升级对象：空库，或含连续且匹配的前 12 条以上 Knex 迁移及对应表的数据库。第 13 条兼容已有或缺少的审核备注；第 14 条创建私有回执摘要表，删除申请时级联删除相关凭据。不更改旧申请的业务内容。第 15 条为 users 添加 token_version，默认值为 1。该迁移只允许前进（forward-only），运行中的服务依赖该列。修正结构必须追加新迁移，禁止回滚删列。
- **缺账本、账本过短或存在缺口、锁未释放、关键表不全等一律停止。** 不对旧版自动建表库执行假基线、重跑 CREATE、盲目解锁、DROP 或 rollback。保留现库只读快照，先在隔离副本逐项核对字段、默认值、索引、外键和字符集。由数据库负责人制定并复核独立的数据迁移方案，例如向用当前迁移初始化的新空库按外键依赖顺序导入经核对的业务数据，校对条数、约束、审批备注和关键业务读写，再安排停写切换。不要复制或手写迁移账本。若迁移异常，在副本中评估已执行的 DDL 并从已验证的备份恢复，避免破坏新回执。

## 首次上线管理员引导

在包含 devDependencies 的 server 构建环境中，确认生产数据库目标并完成迁移后，选择一种方式。不要运行开发种子脚本。

- 已有账号时，先独立核实邮箱和账号归属，再执行 `npm run admin:bootstrap -- --promote admin@example.org`。找不到用户时退出，不会创建账号。提升会撤销原会话，已是管理员时重复执行无影响。
- 尚无管理员时，通过密钥管理工具向本次进程注入 ADMIN_EMAIL、ADMIN_USERNAME 和 ADMIN_PASSWORD，再执行 `npm run admin:bootstrap -- --create`。用户名为 3–20 个字母、数字、下划线或中文。密码至少 12 个字符且包含大小写字母和数字，bcrypt 输入最多 72 字节。不要把密码放入命令行、日志或版本库。已有管理员时拒绝创建。
- 检查退出码为 0，清除临时环境变量，重新登录并验证管理员权限。失败时先检查迁移、账号冲突及数据库连接。

## 前后端同步发布

第 15 条迁移上线后，旧 JWT 缺少版本号，所有用户需重新登录。注册、登录及刷新仅通过 HttpOnly Cookie 签发令牌，依赖 JSON token 的外部客户端需同步适配。退出撤销该用户全部会话，改密仅保留当前响应签发的新 Cookie。


必须同步升级公开前端、服务端与访问日志配置；旧客户端应提示刷新。确认站点、反向代理和外部监控不收集请求正文、URL 参数、来源页、回执和会话。此次更改不会清理历史日志或替换外部服务配置。

- `POST /api/v1/applications` 真正提交后以 HTTP 201 返回 `data: {id,status,createdAt,receipt}`。同邮箱 24 小时内重复提交仍返回 409，不会再次发放回执。姓名、邮箱、Discord、可用时间最大长度分别为 50、100、50、50。
- 64 位小写十六进制回执由 32 个随机字节产生，只在提交成功时显示一次。提醒申请人私下保存，勿贴到聊天、链接、工单或日志。数据库只保存 SHA-256 摘要，不支持找回原文。每份回执只查询一份申请，审核后仍可查；删除申请即失效。
- `POST /api/v1/applications/status` 请求体为 JSON `{receipt}`。凭据格式错误 400；格式正确但未找到返回 200 和 `data:null`；找到只返回 `data:{status,created_at}`。申请响应禁用缓存。GET by-email 对所有邮箱统一返回 410，按 ID 查看仅限管理员。旧申请、遗失回执或已提交但网络中断：指引私下联系招募组核实身份，不按邮箱直接披露进度，不要求重复提交。
- `POST /api/v1/ai/recruiter/suggest` 请求体为 JSON `{sessionId}`，不再将会话标识放进地址。转化埋点仅记录白名单事件名与数量，性能指标仅记录允许的指标和值。审计记录保留操作人/资源标识和结果，不再保存 IP 和浏览器头。报名请求在事务内串行检查活动状态；已取消、已结束或到达结束时间为 409，开放活动的重复请求返回现有参与记录。

## 隔离复测

仅在随测试销毁的独立 MySQL 8 实例运行。使用绑定本机 127.0.0.1 的非默认高端口，禁止连接业务库。创建三个全新空库 stellar_check_empty、stellar_check_history、stellar_check_untracked；显式指定 DB_HOST、DB_PORT、DB_USER、DB_PASSWORD 等连接参数及 NODE_ENV=test、DB_NAME=stellar_check_empty、DISPOSABLE_MYSQL=yes。在 server 目录运行 `node scripts/check-migration-paths.mjs`。分别演练全新初始化与重跑、历史 12 条升级与旧申请备注、无账本拒绝且业务数据与表清单不变。演练保留现场供核验，结束后销毁该专用实例。

真实业务回归另用同一临时 MySQL 环境内的独立空库 test_db，切换 DB_NAME=test_db、NODE_ENV=test，依次运行 `npm run db:migrate`、`npm run build`，设置 E2E_WRITE_TEST_DB=true 后运行 `node scripts/check-applications.mjs`。覆盖并发重复申请、分页审核、同一邮箱两份回执独立查询、级联失效、并发报名和关闭状态。单元回归使用 `npm test -- --runInBand`。不要针对线上域名、真实用户或现有数据库执行这些脚本。
