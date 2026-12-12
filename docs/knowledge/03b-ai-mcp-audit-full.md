# 03b AI/MCP 深度审计全文（独立视角，与 03 互为印证）

> 来源：深度勘察子代理 c8618da4 完整交付（2026-10-20 补达，零删节归档）。lead 三轮抽验与本文/03 三方一致：routes/ai.ts:138-158 事件名 token/metadata/done/error、recruiterService['sessionStore'] 方括号访问、SSE headers :133-136、ingest sourceType 四类（ship/event/guild_info/faq）、ARCHITECTURE.md:585-587 确写 delta/profile/done（文档失真实锤）、requestTimeoutMs/embeddingDim 全仓零消费。§13 的 21 条新发现与 5e8aebbd《03》坑表 A–S 独立重合 ≥15 条——两条不同代理不同预算制下的交叉验证，可按"已证实"采信。路径相对仓库根。全程只读未改文件。

## 1. AI-SLOT 槽位制 `server/src/config/ai.ts`
- ProviderType/ProviderConfig/RoutingConfig/AiConfig 定义 :10,12-17,20-24,26-39
- `buildSlot(prefix)` :45-49：`enabled=Boolean(apiKey && baseURL)`；未启用不进 registry，被 routeWithFallback 跳过（providers/index.ts:45）
- 四槽位 :66-80：chat/embed/fallback（LLM_CHAT_*|LLM_EMBED_*|LLM_FALLBACK_*）+claude（ANTHROPIC_API_KEY+ANTHROPIC_BASE_URL 手写不复用）
- 降级链 :81-85：chat/chatStream={primary:'chat',fallback:['fallback','claude']}；embed={primary:'embed',fallback:['fallback']}（不含 claude）
- 模型标量 :86-96：deepseek-chat / LLM_CHAT_STREAM_MODEL 回退 / bge-m3 / 1024 / PGVECTOR_URL 三级 / redis://localhost:6379 / 86400 / 30000
- pgVectorUrl 三级 :57-64（SEC-01/DBG-25 修复）；⚠️ 根 .env.example 无 AI 段，源头只在 server/.env.example:66-91；VITE_AI_SERVICE_URL=:3002 的 /ai 代理**无对应后端**（误导项）

## 2. Provider 层
**types.ts**：UserRole :7；ChatMessage{role,content} :8；RoutingHint 'cost'|'quality'|'cn' :20；ChatOpts{model,temperature,maxTokens,routingHint,signal} :21；ChatResponse{content,usage{3 字段},provider,model} :24-33；LLMProvider{name,chat,chatStream,embed} :39-58；ProviderError(message,provider,statusCode?,retryable=true) :63-73
**openaiCompatible.ts**：去尾斜杠 :17；chat /chat/completions temp??0.7 max_tokens??1024 stream:false :21-29；chatStream \n\n 切块/`data: `/[DONE]/choices[0].delta.content :46-79；embed **直读 env LLM_EMBEDDING_MODEL 绕 aiConfig、不接受 signal** :81-89；可重试=5xx||429 :105
**anthropic.ts**：version '2023-06-01' :14；默认模型 'claude-sonnet-4-5-20250929' :25,56；chat /v1/messages system 独立+content filter join :24-42；stream 识别 content_block_delta/message_stop :82-85；transformMessages :107-116；embed 抛 retryable=false :93-101；头 x-api-key+anthropic-version :123-124
**index.ts**：createProviders 仅 enabled 入 registry :18-29；routeWithFallback :37-58（未注册 continue/retryable=false 立即抛/链尽 'No provider available in chain' :57）；getRegistry 懒加载 :61-67

## 3. llmService / redisClient / pgPool
- LlmService :12-21 构造注入 registry+CacheAdapter；chat 缓存链 :23-39（读写各 .catch 静默）；chatStream 不缓存 :41-48；cacheKey=sha256(model:content:temp:maxTokens:routingHint)[0:32] `llm:chat:${model}:${hash}`，signal 排除 :50-58
- redisClient :13-25 单例 **maxRetriesPerRequest:3**（DBG-18 根因旋钮）、enableReadyCheck、非 lazyConnect；cacheSet SET+EX :30-33；cacheGet parse 失败→null :38-47
- pgPool :12-17 **模块加载即 new Pool**{max:10,idle 30s,conn 5s}
- 降级路径汇总（10 行表）：全无配置 throw :57｜Redis 挂缓存透明 :26,36｜pg 挂 retriever[] :76-80｜embed 失败 ingester 保留旧 :62-69｜ProviderError 包装 embedder :26-41｜anthropic embed 直抛 :95-100｜路由 500 'AI 服务暂时不可用' :86｜SSE 中途 error 事件 :158,245｜Agent 未注入 503 :196｜MCP 发现失败 mcpDisabled 永久 :94-98

## 4. RAG
- embedder：embed=embedBatch[0] :14-17；空数组短路 :20；链 embed+fallback :21
- ingester：chunk maxChars??512/overlap??50 三 guard :22-28、滑窗 start=end-overlap :31-38；**幂等=embed 成功→DELETE(source_type,source_id)→逐条 INSERT** :56-95（embed 失败 return 保旧数据）；**无事务** :72-73；向量串绑 $6::vector :81-93；ingestBatch {success,failed} :100-113
- retriever SQL :41-65：`1-(embedding <=> $1) similarity` ORDER BY <=> LIMIT topK **默认 5 :36、无相似度阈值、异常→[] :76-80**
- promptBuilder：system :30-45（人设+5 规则含反注入+---{CONTEXT}---）；buildPrompt :50-66 `[n]` 渲染/空→'(暂无相关知识库内容)'/**replace 函数形规避 $& :56**/序 system→history→user
- ragService：query {content,sources,usage} :32-56；queryStream **无 sources** :58-76

## 5. 脚本与建表
- pgMigrate :22-32 文件名 sort 升序执行 server/migrations/pg/*.sql；无版本表靠 IF NOT EXISTS；dotenv 先于 pgPool→动态 import :10-17
- 001_init_knowledge_chunks.sql：vector 扩展 :2；表 :5-16（BIGSERIAL/source_type 32/source_id 64/chunk_index/content/metadata JSONB/**vector(1024) 硬编码 :12**/timestamptz×2）；**ivfflat vector_cosine_ops lists=100 :18-20**；source 双索引 :23,27
- ingest 四源 :109-114：guild_info(settings 四键 :57-73)/ship(:27-37)/event(start_time>NOW :42-52)/faq(**表未建 try/catch 跳过→恒 0 条** :79-92)；dotenv 按 NODE_ENV :16；实测 7/7 幂等（project_memory:36/TODO:41）

## 6. 招募官
- sessionStore：key `recruiter:${randomUUID()}` :48；TTL 86400 :30；history 12 :31（slice(-12) :78-80）；turnCount 仅 user+1 :73-75；updateProfile 浅合并 :91；**非线程安全注释 :39-43**；UserProfile{playStyle[],timeCommit,shipPref[],skillLevel} :10-21
- profileEngine：playStyle 四枚举关键词表 :15-20；timeCommit 正则→'每周N小时' :35,76-80；shipPref SHIP_NAMES 21 项**大小写敏感（includes 未 lower）** :22-27,84-88；skillLevel :29-33；只增不减 :53,62,75
- recruiterService :40-109：getSession→append(user)→extract→(变更)updateProfile→rag query/queryStream(history slice(-12))→append(assistant)；欢迎语 :11；GUILD_NAME env :60,98；getSuggestions playStyle 首条+default 补 3+turnCount≥3 '提交申请'→slice(0,4) :111-141
- SSE（recruiter/chat）：headers :133-136（含 X-Accel-Buffering:no）；`event: token data:{content}` :144；`metadata {profile,turnCount}` :153；`done {sessionId}` :154；`error 'AI 服务暂时不可用'` :158（lead 复核一致）

## 7. ReAct Agent（mcpAgentService.ts）
- 标记 :21-24；Trace :33-40；Event 'token'|'tool_call'；Deps{llm,mcpClient|null,maxToolRounds} :48-56；常量 MAX_ROUNDS=3/DECISION_MAX_TOKENS=300/RESULT_PREVIEW_LIMIT=2000 :67-71（预览另用 truncate 500 :265）
- 解析 :129 `<tool_call>\s*([\s\S]*?)\s*非贪婪跨行；JSON.parse+name 非空 string+arguments 对象非数组否则 null 当文本 :132-146
- 系统提示词 :102-122（人设+工具清单+4 规则，含"每次最多一个工具调用"；tools=0 止于人设）
- 流程（chatStream :208-245）：①listAvailableTools 缓存/失败 mcpDisabled=true+[]（进程级）②messages=[system,...history,user] ③tools=0→直接 streamEmit（省决策轮）④循环≤3：决策轮 llm.chat{maxTokens:300,temperature:0,routingHint:'quality'}→parse→无 parsed→streamEmit return→executeTool→yield tool_call→push assistant 原文→push user `<tool_result> name="..."\n{≤2000}\n</tool_result>` :240 ⑤轮尽→最终 streamEmit
- 错误回填 :248-268（isError→ok=false 不抛；catch→'工具执行失败: '文本回填）；truncate 加'…(已截断,原长 N)' :288-291
- 降级四路 :88/:94-98/:256-259/:199-201；装配 index.ts:358-365（server 'stellar-nexus-mcp' v1.0.0，maxToolRounds 默认 3）

## 8. MCP 层
- types.ts：协议 2024-11-05 :10；错误码 -32700/-32600/-32601/-32602/-32603 :13-19；七接口 :21-80；toolErrorResult 文案'工具执行失败: X' isError:true :83-88；textResult :91-93
- tools.ts：clampLimit :30-34（非有限→default，min(floor,max)）；optionalString trim :37-39；三工具（query_fleet category+limit 5/20 :58-77；get_fleet_stats 无参 :92-99；query_events days 14/60+limit 5/20，窗 now→now+days*24h ISO :120-144）；deps 仅 Service 层 :16-20；handler try/catch 零抛 :74-76,96-98,141-143；注册表 Map 固定 3 :149-159
- mcpServer.ts：通知白名单[notifications/initialized,cancelled]→result:{} :27,66-68（**偏差：通知不应有 response**）；骨架校验 -32600 :47-52；initialize 直回己方版本**不协商** :56-63（listChanged:false）；ping→{} :71-73；tools/list :76-78；未知方法 -32601 :86-89；顶层 catch -32603 :90-95；handleToolCall 三层校验（name 非 string/未知工具 -32602+data.available/arguments 非法）:99-133
- mcpClient.ts：McpTransport{request}+InProcessTransport 直连 handleRequest :20-31；McpClientError{code,data?} :34-43；initialize 幂等 id:1 clientInfo 'stellar-nexus-agent' v1.0.0 **protocolVersion 写死字面量 :64**；listTools force 参数自动 init id:2 缓存 :80-94；callTool id:3 assertNoError/非法 content→-32603 :101-116；**isError 不抛原样返回 :98-99**；⚠️ id 硬编码 1/2/3——换 HttpTransport 并发即串号

## 9. HTTP 路由
- mcp.ts：GET /{server,transport:'http-json-rpc',usage} :38-44；POST / **mcpLimiter inline 30/min（SEC-12 CodeQL）** :23-29；body 非对象/数组→**HTTP 400**-32600 :54-65；正常 200（协议错在 body）:68-69；异常 500 -32603 :73-81；**显式拒 JSON-RPC 批量**
- ai.ts 六端点全表（无鉴权）：health :55-63 / retrieve :69-88 {question 非 string 400|history|sourceType，响应含 sources[].similarity} / session :94-106 / chat **10/min inline** :112-161 message≤500 / suggest :167-186 / agent/chat **6/min inline** :194-248 history 白名单 role∈{user,assistant}+slice(-12) :210-221；agent SSE 五事件示例（tool_call 载 ToolCallTrace/metadata 载 toolCalls 数组/done {ok:true}/error）；对比 admin.ts:25、applications.ts:24 确有 authenticate

## 10. 前端 AI 侧
- useMcpAgent(149 行)：API_BASE=VITE_AI_API_BASE||'' :15；HISTORY_LIMIT 12 :18；返回面 :141-148；消息模型含 role:'tool'+toolCall :31；history=除当前 user 外 filter(user|assistant).slice(-12).map({role,content}) :60-64；SSE fetch+ReadableStream 按 \n 切行 event: slice(7)/data: JSON.parse slice(6) :82-107；分派 token 累加/tool_call→摘 assistantMsg push tool 再 push 回 :113-116/metadata→toolCallCount/error :109-122
- useAiRecruiter(169 行)：session 状态面 :19-33；initSession+loadSuggestions :37-51；解析 token/profile→Object.assign+turnCount+loadSuggestions :95-108
- RecruiterTerminal(640 行)：mode 'chat'/'agent' :153-154；分段按钮 role=tablist :39-60；双 composable :156-166；active* 三 computed :169-171；AGENT 隐藏 ProfilePanel :85/QuickSuggestions :92；标题 :28/placeholder :102/maxlength 500 :105；埋点 agent_chat_turn :203/recruiter_chat_turn :210/prefill :216；预填 `router.push('/join?ai_profile='+encodeURIComponent(JSON.stringify(profile)))` :218-225；Escape :190-194
- ChatStream(419 行)：tool 气泡 v-if role==='tool'&&toolCall :28；name :32/ok ✓✗ :35,38/arguments :41-43/resultPreview `<details>` :44-47；formatArgs>80 截断 :105-108；打字指示 :110-113；rAF 滚动+onUnmounted 取消 :116-146
- ProfilePanel：消费四字段、styleLabels :78-80、aria-live :27

## 11. MCP_CLIENT_SETUP 要点
端点 POST /api/v1/mcp；五方法；30/min；**公开只读无 Token**；Claude Desktop 原生 http 配置+旧版 mcp-remote 桥接；Cursor v0.46+ Add MCP Server+`@stellar-nexus`；curl 四连（握手/发现/真实调用/未知工具 -32602+data.available）；双层错误模型；生产经 nginx 换域名；内部 InProcess 不走 HTTP。

## 12. 两条端到端数据流
（RAG 链与 Agent 链的逐步 ASCII 图——与《03》正文附录等价，此处存目： RecruiterTerminal:196/:201→useAiRecruiter:65/useMcpAgent:71→routes/ai.ts:112/:194→recruiterService:77/mcpAgentService:208→session/embed→retriever(pg <=>)/mcpClient(id3)→fleetService/eventService→prompt→llmService(缓存/stream)→SSE→useMcpAgent:109-116→ChatStream:28-47）

## 13. 已知缺陷
**编号条目**：SEC-01（ai.ts:52-64+记忆:36+CHANGELOG:141）｜DBG-25（dotenv 时序动态 import）｜AD-11（SSE 必 fetch+ReadableStream，EventSource 仅 GET）｜AD-08/AD-12/AD-13｜SEC-12（inline 限流三处）｜SEC-05（文档"降级限 2"与代码 3 元素链需对表——03 已裁定以代码为准）｜LLM-02（cacheKey 含参数）
**新发现 21 条（建议补录）**：
1 SSE 事件名文档 vs 实现（ARCHITECTURE:585-588 delta/profile/done ≠ routes/ai.ts:144-154 token/metadata/done）
2 embeddingDim 与 vector(1024) 零联动（改维必须同步 SQL+重建 ivfflat）
3 **requestTimeoutMs 死配置——LLM 无超时保护**（AI 侧最高优先级）
4 routingHint 未实现路由仅进 cacheKey
5 openaiCompatible.embed 双源 env+无 signal
6 流式"伪降级"（首包后错误不经降级链）
7 检索无相似度阈值
8 queryStream 丢 sources（SSE 链无引用展示）
9 mcpDisabled 进程级单向锁无回探、health 不可见
10 Agent 无服务端会话+tool 轨迹回传被过滤
11 ai.ts:140,148 方括号绕过 private
12 ingester 无事务（DELETE 成功+INSERT 失败留空洞）
13 clampLimit 静默吞非法值（limit=1000 实拿 20 无提示）
14 query_fleet offset 硬 0 无法翻页（>20 艘拿不全）
15 根 .env.example AI 缺失+3002 幽灵代理
16 shipPref 大小写敏感+' Buccaneer' 前导空格永不匹配+'Exploration' 双写污染
17 **AI/MCP 全端点无鉴权**（agent 6/min 是 LLM 成本唯一闸）
18 anthropic chatStream 未传 temperature（两路径不一致）
19 [DONE] 提前 return 不 flush 残留 buffer（不以 [DONE] 收尾则丢末块）
20 SessionStore 非线程安全+多标签页/直连 API 可互相覆盖
21 chunk 512/50 文档 vs 代码默认一致，但 ingest.ts 调用未传 chunkOpts（改默认须同步文档）

## 14. 新增 MCP 工具七步 checklist
①tools.ts：McpToolDeps 加 Service 签名（禁 DB）/snake_case 全局唯一（Map 重名静默覆盖 :156）/description 写明"何时调用"（进系统提示词）/inputSchema 每属性带 description/数值过 clampLimit 字符串过 optionalString/handler try-catch 零抛/成功只回 LLM 所需字段（≤2000 预览预算）/createToolRegistry 注册 →②index.ts:358-362 绑 Service →③评估 DECISION_MAX_TOKENS=300 是否够 →④MCP_CLIENT_SETUP 工具表+curl available 数组 →⑤三 mcp 测试+agent 测试回归 →⑥前端通用渲染零改动，特型才加 name 分支 →⑦typecheck（DBG-22）+npm test+curl 两验+前端 AGENT 实测。**加任何写能力前先上鉴权（坑 17）**

## 关键数字速查
dim1024｜vector(1024)｜ivfflat lists=100｜chunk 512/50｜topK5（无阈值）｜会话 86400s/12 条｜缓存 86400s｜timeout30000(死)｜轮次 3｜决策 300tok｜回填 2000/预览 500｜工具 limit 5/20 days 14/60 offset0｜限流 30/10/6 per min｜message≤500｜server 'stellar-nexus-mcp' v1.0.0｜client 'stellar-nexus-agent' v1.0.0｜协议 2024-11-05

## 测试覆盖索引
server/tests/mcp/{tools,mcpServer,mcpClient}、routes/{ai,aiAgent,mcp}、services/ai/{mcpAgentService,llmService,ragService,recruiterService,profileEngine,redisClient}、services/ai/rag/{4 件}、services/ai/providers/{index,openaiCompatible,anthropic}；前端 tests/composables/useMcpAgent.test.js(13)+components/ai/RecruiterTerminal.test.js(+6)
