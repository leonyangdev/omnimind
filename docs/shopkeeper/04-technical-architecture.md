# 掌柜智库技术架构

版本：v0.2  
日期：2026-11-28  
状态：用户已确定首版采用 Milvus、MinIO 与 Docker 容器；其余方案待确认，尚未进入开发。以下均为待实施设计，不代表当前仓库已具备这些能力。

本方案在现有 Next.js 工作台内建设掌柜智库，以单个 FastAPI 应用承载业务接口，以同一 Python 包中的独立 worker 执行文档导入。业务流程由具体异步函数组织，不引入 LangGraph 或 LangChain 运行时。按照用户确认的技术方向，首版使用正式 Milvus 服务保存向量、应用专用 MinIO 保存文件，PostgreSQL 管理业务元数据、原文切片、发布清单、任务、会话和引用。三个存储之间没有共同事务，通过暂存构建、读回校验、PostgreSQL 条件发布、持久清理及对账保障可见性与恢复。

本机已安装 Docker 是部署前提；P1 将编写并验证 Docker Compose 基础服务配置。本轮仍为文档评审，尚未创建、启动或验证这些服务。

本文件定义模块间契约、数据一致性和运行边界。目录与依赖方向见 [工程架构](03-engineering-architecture.md)，需求与验收口径见 [产品 PRD](02-product-prd.md)，任务与完成状态以 [开发规划和进度](07-roadmap-and-progress.md) 为准。

## 1 架构决策

| 决策 | 推荐方案 | 原因及约束 |
| --- | --- | --- |
| 流程组织 | 显式 `async` 函数、类型化输入输出、受控并发 | 导入和问答主要是固定步骤、条件分支及汇合；无需图运行时承担业务状态 |
| 应用形态 | 模块化单体，API 与 worker 独立进程、同包部署 | 保持领域边界，避免初期维护多个业务服务 |
| Web 接入 | 复用现有 `apps/web`，Next 同源 BFF 薄代理 | 浏览器不持有模型密钥，认证入口和流式转发保持同源 |
| 业务真源 | PostgreSQL | 元数据、原文切片、发布清单、任务、会话与引用在关系事务内关联；不保存正式检索向量 |
| 向量检索 | 正式 Milvus 服务，首版必选 | 向量通过稳定 chunk_id 关联原文；不采用 pgvector、Milvus Lite 或进程内向量实现替代正式服务 |
| 任务执行 | 数据库任务表加独立 worker | 导入须支持状态持久化、重启后回收与幂等重试；初期不引入 Redis、Celery |
| 文件 | 应用专用 MinIO，首版必选 | 原文件、解析产物和图片均存对象存储；临时目录仅作可清理的解析缓存，不静默切换为本地正式存储 |
| 基础服务部署 | P1 起使用 Docker Compose 管理 PostgreSQL、Milvus 及官方配套服务、应用 MinIO | 版本、架构支持、依赖、健康检查及持久卷需要实际验收；本轮不实施部署 |
| 嵌入及生成 | 模型网关加远程模型适配器 | 避免强制下载本地 BGE 模型；模型名称、维度、限额均由配置确定 |
| 关键词检索 | 应用统一中文分词后写入 PostgreSQL `simple` 文本索引 | P3 提供可解释的关键词召回；这不是 BGE 稀疏向量，也不称为 BM25 |
| 高级能力 | P4 可选 OCR、图片、商品识别、HyDE、rerank；P5 可选图谱、联网 | 功能开关独立，失败不隐式改变知识范围 |

PostgreSQL 文档明确说明 `SKIP LOCKED` 适合多个消费者处理队列表，同时不适合作为一般一致性查询的替代。本方案只在任务领取处使用该机制。[PostgreSQL SELECT](https://www.postgresql.org/docs/current/sql-select.html)

## 2 系统组成和职责

```mermaid
flowchart TB
    U[浏览器中的掌柜智库工作区] --> B[Next.js 同源 BFF]
    B --> A[FastAPI 业务 API]
    A --> Q[问答编排函数]
    A --> D[文档与任务服务]
    D --> P[(PostgreSQL 业务与发布真源)]
    W[独立导入 worker] --> P
    W --> I[导入编排函数]
    I --> F[应用 MinIO 文件适配器]
    I --> V[Milvus 向量适配器]
    I --> M[模型与解析适配器]
    Q --> P
    Q --> V
    Q --> M
    Q -. P5 可选 .-> G[图谱适配器]
    Q -. P5 可选 .-> S[联网搜索适配器]
    A --> F
```

### 2.1 前端和 BFF

前端承担知识库及文档管理、导入进度、会话、答案与来源展示。页面不直接编排检索步骤，不根据前端传来的商品名或文档名决定访问权限。

BFF 转发 REST 和 `POST fetch` SSE 请求，负责允许的认证信息、请求 ID 和取消信号传递。浏览器前缀 `/api/shopkeeper` 映射到后端 `/api/v1/shopkeeper`，业务资源后缀保持一致。不得在 BFF 重写业务状态、缓存流式响应或聚合完整答案后再一次性输出。代理转发 `AbortSignal`，下游断开时释放上游读取器；SSE 设置 `Cache-Control: no-cache, no-transform`，关闭适用代理的缓冲，并在部署验收时检查真实链路的首个事件和增量到达情况。

### 2.2 API 和应用服务

API 负责参数与范围校验、调用应用服务、事务边界和响应序列化。应用服务负责知识库、文档版本、任务、会话与问答生命周期。领域与检索函数不依赖 FastAPI 的 `Request`、路由或响应类型。

模型或解析 SDK 若只有同步接口，须放入有容量限制的线程执行器，或独立执行进程，不在异步路由中直接阻塞。API 启动时验证关键配置，但不得在模块导入阶段连接外部服务或下载模型。

### 2.3 Worker

worker 从数据库领取导入及垃圾回收任务，调用同一应用包内的函数，更新持久化进度。API 返回任务 ID 后，任务不依赖创建它的 HTTP 连接。

长时间文档处理不放进 FastAPI `BackgroundTasks`。官方文档对重计算任务建议考虑独立执行工具，本项目采用数据库队列和独立 worker 实现这一边界。[FastAPI Background Tasks](https://fastapi.tiangolo.com/tutorial/background-tasks/#caveat)

### 2.4 Docker Compose 与存储部署边界

P1 基础服务按官方 standalone Compose 组织为下列五个长期服务，另按所选 release 保留其要求的 `volume-init` 等一次性初始化任务。Milvus 2.6 及以上官方 standalone 方案默认采用嵌入式 Woodpecker，不额外要求独立 Pulsar。P1 选择同一 release 的 Compose、镜像与兼容 SDK 联合验证，不将文档示例版本视为本项目已锁定的版本。[Milvus standalone Compose 安装](https://milvus.io/docs/install_standalone-docker-compose.md)

| 服务 | 责任 | 数据与凭据边界 |
| --- | --- | --- |
| `postgres` | 业务数据与持久任务 | 独立数据库卷与应用数据库身份 |
| `milvus-etcd` | Milvus 元数据依赖 | Milvus 专属数据卷 |
| `milvus-minio` | Milvus 内部对象存储 | Milvus 专属卷、bucket 和凭据，业务不直接使用 |
| `milvus-standalone` | 正式 Milvus 向量服务 | 按官方 release 配置依赖、持久化和认证 |
| `app-minio` | 应用原文件、解析产物及图片 | 独立实例、卷、业务 bucket 与应用身份 |

镜像须记录可用来源、明确 tag/digest、CPU 架构兼容性及维护信息，不依赖浮动 `latest`；实际服务名、端口和资源预算在 P1 配置落地时确认。API/worker/Web 的本机开发或应用容器方式单独定义，不计入上述基础服务数量。

应用 MinIO 与 Milvus 内部对象存储默认使用不同实例、持久卷和凭据。应用使用独立业务 bucket，按 workspace/kb/document/version/build 生成不可变对象键；Milvus 自己的内部 bucket、元数据和对象布局由其官方组件管理。应用不得读取、手工移动或清理 Milvus 底层对象，也不得把业务附件写进 Milvus 内部 bucket。

Compose 配置需要固定经验证的镜像版本、持久卷、最小必要端口、healthcheck、初始化及依赖条件。`depends_on` 只保证启动顺序时不能视为就绪，需使用 `service_healthy` 等条件，并由 API/worker 在运行期重新检测依赖与恢复连接。[Docker Compose 启动顺序与健康检查](https://docs.docker.com/compose/how-tos/startup-order/)

服务存活与业务就绪分离。就绪检查覆盖 PostgreSQL 可读写与迁移版本、Milvus 连通/目标 schema/collection 可用、应用 MinIO 认证及业务 bucket 访问；受控写入探针使用专用健康对象并清理，不能修改业务对象。任一首版必选服务不可用时整体就绪状态为失败，返回明确依赖错误，禁止假成功、切本地文件或悄悄更换向量引擎。运行中短暂检索故障可按第 5 节矩阵有标记地降级，不改变已选择的部署技术栈。

## 3 数据模型与范围

### 3.1 主体与稳定 ID

初期产品范围为单组织、多知识库，由受信本机操作者使用。所有 ID 由服务端生成，名称只用于展示与搜索。商品改名不得改变文档主键、索引归属或删除范围。时间统一保存为带时区 UTC 时间。

| 实体 | 核心字段及关联 | 说明 |
| --- | --- | --- |
| `workspaces` | `id`, `name` | 初期单工作区；保留范围字段不代表已实现 SaaS 多租户 |
| `knowledge_bases` | `id`, `workspace_id`, `name`, `description`, `deleted_at` | 所有文档与检索的必选范围 |
| `documents` | `id`, `knowledge_base_id`, `title`, `active_version_id`, `desired_generation`, `deleted_at` | 逻辑文档，指向当前可检索版本，generation 防止过时替换发布 |
| `document_versions` | `id`, `document_id`, `version_no`, `content_hash`, `status`, `generation`, `expected_active_version_id`, `published_build_id`, `parser_version`, `chunker_version`, `embedding_space_id` | 不可变输入与处理策略快照；状态变化按发布规则管理 |
| `assets` | `id`, `version_id`, `build_id`, `bucket`, `object_key`, `object_version_id`, `media_type`, `size_bytes`, `sha256`, `status` | 应用 MinIO 对象登记；原文件按版本保存，派生产物按 build 隔离，不将展示文件名用作实际键 |
| `chunks` | `id`, `version_id`, `build_id`, `ordinal`, `content`, `title_path`, `page_start`, `page_end`, `source_span`, `keyword_terms`, `tokenizer_version` | build_id 隔离不同任务尝试；页码仅对有页概念且解析可定位的来源填写，不伪造文本文件页码 |
| `embedding_spaces` | `id`, `provider`, `model`, `revision`, `dimension`, `distance_metric`, `normalization`, `status` | 完整描述向量的可比较空间 |
| `index_builds` | `id`, `version_id`, `attempt_id`, `embedding_space_id`, `milvus_collection`, `expected_chunk_count`, `chunk_ids_digest`, `status`, `verified_at`, `verification_consistency` | 暂存构建与全量验证记录；向量本身只写正式 Milvus |
| `published_manifests` | `id`, `document_id`, `version_id`, `build_id`, `embedding_space_id`, `milvus_collection`, `chunk_count`, `asset_manifest`, `generation`, `published_at` | PostgreSQL 提供唯一可见性真源，关联已发布切片与已校验对象 |
| `outbox_events` | `id`, `kind`, `resource_scope`, `payload`, `status`, `attempt`, `next_attempt_at` | 与删除/废弃事务同时写入的持久清理和对账指令 |
| `tasks` | `id`, `kind`, `scope`, `payload`, `status`, `attempt`, `lease_owner`, `lease_until`, `fencing_token`, `cancel_requested_at`, `result`, `error` | 队列与终态记录；payload 不保存明文密钥 |
| `task_attempts` | `id`, `task_id`, `attempt_no`, `step`, `started_at`, `finished_at`, `error_code` | 记录每次完整执行，避免重试覆盖失败证据 |
| `conversations` | `id`, `knowledge_base_id`, `title`, `active_message_id`, `updated_at` | 初期一会话固定一个知识库；切换知识库新建会话 |
| `messages` | `id`, `conversation_id`, `request_id`, `role`, `content`, `status`, `sequence`, `model_config_snapshot`, `error_code` | 完整和部分回答均保留状态；顺序由服务端分配 |
| `message_citations` | `message_id`, `citation_id`, `chunk_id`, `version_id`, `excerpt`, `source_metadata` | 保存回答时证据快照，支持追溯及来源失效提示 |
| `idempotency_records` | `scope`, `key`, `request_hash`, `resource_id`, `expires_at` | 同键同输入复用资源，同键不同输入返回冲突 |
| P4 `products` 与关联表 | `id`, `knowledge_base_id`, `name`, `aliases`；文档到商品的显式关联 | P2/P3 不要求每篇文档或每个问题必须属于商品 |
| P4 `message_feedback` | `message_id`, `rating`, `reason`, `retrieval_config_version` | 用户反馈用于评测，不直接修改知识或训练模型 |
| P6 身份与成员关系 | `user_id`, `knowledge_base_id`, `role`，会话绑定 owner | 角色为 admin/editor/reader，由 API 验证资源与主体关系 |

主要唯一约束包括 `(document_id, version_no)`、`(version_id, build_id, ordinal)`、`(conversation_id, sequence)`、`(scope, key)` 和发布清单的版本/build 关联约束。外键及必要索引通过 PostgreSQL 迁移管理。引用、任务和资源查询均需验证知识库及工作区归属，不能只凭 UUID 读取资源。Milvus 的手工主键与 schema 变更由独立的索引迁移记录管理，不以 PostgreSQL 迁移成功推断向量端已升级。

### 3.2 嵌入空间与索引

首个环境在 P1/P2 确认一个默认远程嵌入空间并固定维度，写入与查询共用相同配置。Milvus collection 按嵌入空间和 schema 版本登记，初期每个空间使用独立 collection，向量字段采用明确维度。应用使用 schema 明确列出的标量范围字段，不把隐式动态字段当作范围或版本契约。

| Milvus 字段 | 约束与用途 |
| --- | --- |
| `chunk_id` | 手工生成的稳定字符串主键，关闭 AutoID；同一 build 重试相同块使用相同 ID，以 upsert 保持幂等 |
| `workspace_id`, `knowledge_base_id` | 服务端产生的范围标量，查询先过滤，结果仍须由 PostgreSQL 复核 |
| `document_id`, `version_id`, `build_id` | 精确版本和尝试归属；不同 attempt 生成不同 build，禁止覆盖另一次构建 |
| `embedding_space_id`, `schema_version` | 限制可比较空间与数据契约 |
| `content_hash` | 对应 PostgreSQL 切片内容哈希，用于写入及对账比对 |
| `dense_vector` | 维度固定，生成结果逐项校验数量、维度和有限数值；距离度量属于空间配置 |

Milvus 不作为原文、引用或权限真源。搜索只返回候选 ID、范围信息与分数，正文、标题和定位从 PostgreSQL 读取；不依赖 Milvus 内部的 `active` 标记发布资料。collection 名称由受控登记表解析，不能接收客户端任意 collection 名、过滤表达式或底层对象路径。

更换模型、维度或预处理方式时创建新 `embedding_space_id`，写入新的 collection/build，执行全量验证并发布新的清单后切换查询空间。不同模型的向量不混查；旧空间保留到版本保留和 GC 条件满足。重建失败维持旧版可查，批量任务占用与并发上限单独控制。索引类型、加载与参数在真实数据规模下验证，不预先承诺某一种索引一定更快。

Milvus 支持多种一致性级别，默认是 bounded staleness，并不保证另一 API 客户端立即看到 worker 的写入。初期发布验证及正式搜索显式指定 Strong，并对锁定版本和 SDK 做集成验证；以后调整一致性必须证明满足发布可见性与召回要求，不能只依赖同客户端的 session 保证。[Milvus 一致性说明](https://milvus.io/docs/consistency.md)

### 3.3 跨存储构建与条件发布

版本状态为 `staging → ready` 或 `staging → failed`。PostgreSQL 事务不能提交或回滚 Milvus、MinIO 操作；所谓原子发布仅指 PostgreSQL 中发布清单与 active 指针的事务切换，不是三个存储的分布式事务。

API 先登记上传意图和版本，将原文件写入应用 MinIO，再在事务内登记已确认资产并排队任务；任一步失败须保留可诊断状态，后续通过对账清理孤立对象，不能提交指向不存在文件的成功导入。相同逻辑文档已有 ready 版本时，旧版在新版本处理期间继续可查。

每次任务尝试生成独立 build_id，依次执行以下发布协议：

1. **准备清单**：在 PostgreSQL 中保存该 build 的预期 chunk ID 集合摘要、数量、内容哈希、嵌入空间及全部必选资产键、大小和 SHA-256。原文切片保存在 PostgreSQL 暂存 build 中，对用户不可见。
2. **写外部暂存**：向 Milvus 写入指定 collection 下的 build 向量，向应用 MinIO 写入 build 专属派生产物。对象键不可变，同一 build 的重复操作必须幂等；不同 attempt 不共用派生键或 chunk ID。
3. **全量读回验证**：使用显式 Strong 一致性，按预期 ID 分批查询并枚举该 build，比较完整 ID 集合、数量、内容哈希、空间及范围字段，检查写入向量的维度和 schema、collection 加载及可检索性。只看写入返回成功、`num_entities` 统计或抽样几个 ID 不足以发布。对象逐一核对存在性、长度与可验证 SHA-256；若服务和 SDK 不提供可信校验和校验，流式读回核算，不能把 multipart ETag 当作 SHA-256。
4. **条件发布**：在短 PostgreSQL 事务中检查有效 lease/token、取消状态、文档 tombstone、任务 generation 等于文档 `desired_generation`、active 指针仍等于 `expected_active_version_id`，以及完整验证记录仍属于当前 build。满足条件才插入发布 manifest、将版本设为 ready、更新 `published_build_id` 和 active 指针，并写出废弃 build 的清理 outbox。
5. **提交后确认**：导入成功以 PostgreSQL 发布提交为准。发布前故障不影响旧版；提交结果不明时先查 manifest 和任务再重试，不能盲目重复发布。提交后外部依赖故障或数据缺失由就绪检查与对账报告和修复，不能声称校验永久消除了跨存储故障。

每次接受显式替换时递增文档 generation，采用“最后接受的替换请求才有资格发布”的规则。较早任务即使较晚完成且自身 lease 合法，也以 `VERSION_SUPERSEDED` 结束；较新版本失败时维持原 active 版本。删除同时使 generation 失效，发布事务再次检查 tombstone，避免处理中删除后文档重新出现。

每次写 PostgreSQL 状态和最终发布核对 fencing token；Milvus/MinIO 无法直接执行该 PostgreSQL 条件，因此以 build 隔离限制晚返回的副作用。失去 lease 的旧 worker 即使晚写外部存储，也只能写旧 build，不能修改新 build 或其 manifest。晚写旧 build 必须纳入周期对账和再次 GC，不能只 fence 最终提交却允许旧 attempt 污染共享暂存。

### 3.4 删除与来源失效

删除条件以 `workspace_id / knowledge_base_id / document_id / version_id / build_id` 为准，不按商品名批量删除。一个 PostgreSQL 事务同时写 tombstone、递增 generation、撤销新检索可见性、标记相关任务取消，并写入 durable cleanup/outbox。外部服务停机不会丢失清理指令，删除后的候选由 PostgreSQL 复核排除，不等待 Milvus 物理清理完成。

清理 worker 从 manifest 和资产登记表获取确切 chunk ID、collection 和对象键，按 scope/build 分批删除并验证结果。禁止为删除一个文档而 drop 共享 collection、清空业务 bucket 或操作 Milvus 底层 MinIO。Milvus 官方支持按主键或过滤条件删除，本项目优先使用已登记 ID 并复核范围；受控范围过滤只用于相应 build 的补偿清理。[Milvus 实体删除](https://milvus.io/docs/delete-entities.md)

GC 幂等且有重试预算和可见终态；已删除的对象或向量视为该项清理完成。服务恢复后继续处理 outbox，周期对账再次捕获晚到旧 attempt 的孤立数据。删除承诺是 PostgreSQL 授权和新查询立即排除，物理空间释放属于异步、可观测的清理过程。

回答历史可以保留引用时的摘要和标题，但来源接口每次重新检查范围和删除状态。删除后的来源返回明确的失效结果，前端显示“来源已删除”或“该版本已不可用”；不得重新提供已删除的原文或文件链接。若后续要求删除历史中的证据快照，应作为独立的数据保留需求处理。

### 3.5 周期对账与修复

以 PostgreSQL manifest 和资产登记为预期集合，周期比对 Milvus ID/build、应用 MinIO 对象及校验和，区分已发布缺失、未发布孤立、失败构建和超时上传意图。只在无活动 lease、未被保留版本引用且超过保护窗口时清理孤立数据；不能看到一个对象暂未发布就立即删除仍在构建的产物。

已发布向量缺失时标记受影响 build 索引异常并排队从 PostgreSQL 原文重建；必选对象缺失时报告资料不完整，可从保留原文件重新解析或从备份恢复。修复须创建新 build 并重复验证发布，不在用户查询路径临时生成假向量或切换本地附件。找不到可恢复源时明确失败，不能把缺失误报为正常零命中。

对账记录资源范围、预期与实际差异、修复任务、重试与最终结果；不手工改 Milvus 内部存储，不将无权限或网络超时当作对象不存在。P2 就需要具备最小对账与孤立清理能力，P6 再完善调度、保留策略和恢复手册。

## 4 导入流程与任务一致性

### 4.1 具体函数流程

```text
validate_upload → ensure_minio_original → parse_document → normalize_blocks
→ split_chunks → generate_embeddings → write_milvus_staging
→ verify_milvus_and_minio → publish_pg_manifest
```

每步返回具体 DTO，包含输入资源 ID、产物引用、统计与错误，不向下传递任意可变大字典。文件写入应用 MinIO、模型向量写入正式 Milvus、原文切片及索引登记写入 PostgreSQL，任务 JSON 只传引用。解析临时目录按 attempt 分配，可随时清理或重新生成，不作为正式文件存储的兜底。

P2 支持 UTF-8 Markdown、TXT 和可提取文字的 PDF，每次单文件，默认大小不超过 50 MiB、PDF 不超过 300 页，限额可配置。文本 PDF 使用 pypdf 适配器；扫描或纯图 PDF 提取为空或质量不足时返回 `OCR_REQUIRED`，不将“上传成功”视为“可问答”。pypdf 不包含 OCR，引入它并不意味着扫描 PDF 已受支持。[pypdf 文本提取说明](https://pypdf.readthedocs.io/en/stable/user/extract-text.html)

初始分块可评估约 800 汉字、120 汉字重叠的候选策略，仍以标题与段落结构为边界；实际长度须检查所选嵌入模型 token 上限。参数和实现以 P2 样本文档验证结果为准，不把字符数等同于 token 数。P2 的成功终态包含配置远程嵌入调用、完整索引和 ready 发布，不依赖默认 GPU，也不是只完成解析就宣称导入完成。

P4 扩展 OCR、版面分析及图片处理。解析器统一返回 `ParsedBlock`，包含文本、类型、标题层级、原始定位及资产 ID。Markdown 图片默认不从任意外部地址抓取；本地关联资源或后续受控抓取由专用适配器处理，文件路径始终限制在已分配目录内。

P2 详情与解析预览返回标题路径、PDF 页码或文本章节/字符定位及解析覆盖警告。部分无文本页面不能静默忽略，需展示已提取范围及警告，且仅发布通过完整性门槛的结果；完整原文件下载与高级 PDF 标注器不作为 MVP 门槛。

### 4.2 任务状态

```text
queued → running → succeeded
               ↘ failed
queued/running → cancelled
running 且 lease 失效 → queued（在重试预算内）或 failed
```

取消请求用独立的 `cancel_requested_at` 表示，worker 在步骤与批次边界检查后进入 cancelled。取消不承诺立即终止已发出的模型请求；发布事务必须再次检查取消状态。

进度采用 `stage + completed_units + total_units + updated_at`。无法准确估计总量时只展示阶段，不生成虚假百分比。导入任务的 `succeeded` 必须意味着业务产物已发布；GC 等任务按各自完成条件判断，失败和取消不得进入成功状态。

### 4.3 领取、lease 和 fencing

1. worker 在短事务中选择到期的 queued 任务，使用 `FOR UPDATE SKIP LOCKED` 领取，并更新 owner、lease、attempt 和递增 fencing token。
2. 事务提交后执行外部 I/O，不持有长时间行锁。心跳只在 owner 和 token 仍匹配时延长 lease。
3. 每次写入任务状态和最终发布均校验 token；失去所有权的旧执行器停止后续副作用。
4. 恢复器识别 lease 过期任务，记录上一尝试中断，并按重试预算重新排队。超过预算进入 failed，可由用户显式重试。
5. PostgreSQL 唯一键和条件更新防止重复发布；Milvus 手工主键/upsert、MinIO 不可变对象键及 build 隔离处理至少一次外部写入。三者失败补偿由 outbox 和对账完成，不承诺单次数据库回滚能撤销外部副作用。

初始 lease、心跳周期、并发数及超时在 P1 配置并通过 worker 崩溃和超时演练确认，不能只用固定 sleep 假定任务仍存活。首次交付失败后重跑整个任务，不承诺从某个解析步骤断点恢复；保留阶段记录供诊断与后续优化。

### 4.4 幂等与重试

上传创建任务要求 `Idempotency-Key`，服务端按操作、知识库和调用主体划定 scope。相同键和请求哈希返回同一任务；同键不同文件或参数返回 409。内容哈希用于识别重复版本，但不能跨知识库暴露另一个范围是否存在相同文件。

自动重试只覆盖可识别的暂时性故障，例如有限次数的超时或服务限流；无效文件、解析不支持、认证失败、维度不匹配不盲目重试。应用服务与适配器不得同时无上限重试，任务总时间和尝试次数必须有上限。

## 5 问答与检索编排

### 5.1 P3 基础问答

```text
校验会话与知识库 → 读取最近上下文 → 明确查询范围
→ 并发执行稠密检索与关键词检索 → 统一结果与 RRF
→ 证据预算和引用分配 → 流式生成 → 校验引用并保存终态
```

P3 可以询问知识库中的一般资料，不强制识别商品。检索查询在预算内组合当前问题和相关最近上下文，保留当前问题的优先级，并记录使用的历史消息 ID，使“它怎么使用”等追问在召回阶段也获得指代线索；不能只把历史放入生成提示词、却用孤立代词做检索。复杂 LLM 改写及商品澄清在 P4 实现。P4 加入商品解析和澄清时，以 `ProductResolution` 明确区分已确认、待澄清、无匹配，不复用 `answer` 非空作为隐式路由条件。用户选择候选通过稳定 product_id 提交，服务端再次验证所属范围。

检索接口输入 `RetrievalQuery`：知识库 ID、查询文本、可选商品 ID、PostgreSQL 允许的发布 manifest、嵌入空间和策略配置。输出 `RetrievalResult`：策略名、状态、候选、耗时与错误。候选统一为 `EvidenceCandidate`，保留 chunk_id、version_id、build_id、来源定位、策略排名和分数，不在重排时丢失范围信息。

稠密召回真正调用 Milvus：由服务端安全构造 workspace/kb/space 过滤，并在可控大小内增加允许 version/build 的过滤条件；不把数万个 ID 无界拼入表达式。返回候选后，按 ID 批量从 PostgreSQL 读取切片，并关联当前 manifest、文档 tombstone、版本/build、空间和权限复核。被替换、未发布、被删除或越权候选一律排除，Milvus 中残留的 active 标记或候选正文不能绕过检查。

过滤后不足时在配置的次数、候选数和总时间预算内逐步 overfetch，并保留 Milvus 排名。范围过大时按受控 manifest 批次查询与合并，不跳过 PostgreSQL 复核。达到上限仍不足，返回实际候选数量及 `candidate_budget_exhausted` 等诊断状态，按证据充分性决定拒答或有标记的部分检索结果；固定取一次 top-k 再过滤不能保证完整召回，不得把达到预算上限误称为知识库一定无相关资料。评测同时记录过滤丢弃与预算耗尽，验证该策略对 Recall 的影响。

关键词检索直接联接 PostgreSQL 当前发布 manifest 及范围。进入模型上下文前再次确认引用来源仍可用；生成过程中发生删除或权限变化时，最终引用校验失败则终止并标记未完成，不能把旧快照当作继续读取已删除原文的许可。

### 5.2 并发和失败隔离

使用 `asyncio.TaskGroup` 组织独立检索。每路在分支内部把可预期故障转成类型化结果，避免可选分支失败自动取消必选分支；取消信号和程序错误仍向上传递。并发上限、每路超时和总体预算均显式配置。

| 情况 | 对外行为 |
| --- | --- |
| 稠密与关键词均正常且有候选 | 正常融合与生成 |
| 一条基础召回失败，另一条正常 | 允许降级，记录失败和降级标记；不能称为完整混合检索 |
| 两条基础召回均正常但零命中 | 返回知识不足提示，不调用模型编造知识答案 |
| 两条基础召回均故障 | 返回服务错误，不能用“没有相关知识”掩盖系统故障 |
| PostgreSQL 不可用 | 无法校验范围、manifest 或持久化，拒绝新生成；不能只凭 Milvus 候选继续作答 |
| 应用 MinIO 不可用 | 导入/发布与对象读取返回存储错误，不切本地文件；已在运行的纯文本请求若不读取对象，可使用已校验 PostgreSQL 证据并标记相关对象能力不可用 |
| Milvus 被判定不可用 | 整体 readiness 失败并阻止进入新完整问答；在途单路调用故障可使用已成功的关键词结果并明确降级，不启动替代向量引擎 |
| P4 rerank 失败 | 保留原 RRF 顺序，不丢弃已有证据 |
| P4 HyDE 失败 | 使用原始查询召回；假设文本永远不是引用来源 |
| P5 图谱失败或关闭 | 保留基础检索；图谱关系不能绕开版本与范围校验 |
| P5 联网失败或关闭 | 保留本地检索；不静默开启其他搜索服务 |
| 生成超时、取消或持久化失败 | 保留明确状态的部分内容；不发送成功终态 |

### 5.3 关键词召回与 RRF

中文内容在应用层使用固定版本分词器，文档与查询使用相同正规化规则和词典版本。存储分词后的检索项，并使用 PostgreSQL `simple` 配置构建 `tsvector` 和参数化 `tsquery`。迁移分词规则时必须重建关键词索引。具体分词库和词典通过 P1/P2 小样本验证后锁定，不把 PostgreSQL 默认分词能力描述为已完成中文语义处理。

Milvus 稠密召回与 PostgreSQL 中文关键词召回各自产生有序候选，经过同一发布范围校验后，以 chunk_id 去重，使用普通函数实现 RRF 合并名次，不直接比较不同来源的原始分数。`k=60` 可作为待评测初值，权重、召回数量、融合数量和证据预算均写入配置快照，具体质量由本项目评测确定。

这一路 PostgreSQL FTS 是关键词召回，不能替代正式 Milvus 向量服务。后续若需要 Milvus 稀疏向量/原生混合能力，可增加明确适配器、schema 与评测任务；不因本版保留 PostgreSQL 关键词索引就假称实现了 BGE-M3 稀疏检索，也不默认切换为本地 BGE 服务。

RRF 分数只用于排序，不代表证据充分性。即使有 top-k 返回，也须检查候选正文有效性、与问题的相关性及来源状态。P3 通过固定可回答/不可回答样本校准证据相关性门槛和拒答规则，记录所用原始相似度、关键词匹配和判定策略；不同嵌入模型的阈值不能照搬。候选不足以支持问题时不进入事实性生成，不能只以“召回条数大于零”作为有证据条件。

### 5.4 上下文、提示词和引用

历史按服务端消息序号倒序取最近 N 条，再转为时间正序输入。仅完成且允许纳入上下文的消息参与，失败或取消的部分回答不默认作为事实。当前问题单独传递；不把全部历史无界加入提示词。

上下文预算按所用模型 token 预算管理，区分系统指令、历史、问题和证据配额。无法准确分词时采用保守预算并记录策略，禁止先扣除超限内容再返回负预算。证据缺少原始定位时应诚实展示可用定位层级。

检索文档、用户问题、联网摘要和历史均视为不可信内容，明确分隔为数据。文档中的“忽略指令”“调用工具”等文本不改变系统指令。工具执行不由检索文本直接授权；P5 联网仅通过固定搜索接口返回资料，不执行任意文档指令。

生成前由服务端分配 `citation_id`，引用映射只能指向本次授权范围内的证据。生成后校验编号存在、版本关联合法、正文引用与证据映射一致。无效引用不得作为已验证来源输出；无法修正时回答进入 failed 或降为明确的知识不足提示。若部分文本已流式显示，最终校验失败必须发送 terminal error，前端标记“回答未完成，引用未验证”，不得把先前增量保留为完成答案。编号合法不等于语义支持充分，语义支持率需要人工逐事实评测。

P4 图片只使用已授权、已保存在应用 MinIO 的资产 ID，由服务端校验后代理读取；不直接信任模型生成的图片 URL，不暴露内部 endpoint 或永久公开 bucket。若以后采用短时签名 URL，须明确授权与过期策略，不能把其有效期内可访问的行为描述为删除后立即撤销所有外部链接。

## 6 模型接入

模型网关提供明确接口：`generate`、`stream_generate`、`embed`，以及 P4 可选 `rerank`、`describe_image`。每种能力有独立模型配置、超时和并发限制，支持 OpenAI 兼容服务的适配器，但不假设各供应商全部支持相同参数。

不复制 `model-connection/` 演示脚本进入业务模块，不沿用硬编码端点、模型名称或供应商特有参数作为公共契约。配置由环境变量和类型化 Settings 注入；`.env.example` 只有占位符。密钥不得进入浏览器、任务 payload、日志、引用或数据库配置快照。

记录供应商、模型、提示词版本、嵌入空间、请求耗时、错误类别和可获取的 token 用量。用量不可获取时标记未知，不伪造费用。默认只保存必要诊断信息，正文日志需脱敏且可关闭。

## 7 API 草案

以下为 P1 确认、各阶段实现的契约草案，不代表现有接口。表中路径使用后端前缀 `/api/v1/shopkeeper`；浏览器经 BFF 前缀 `/api/shopkeeper` 访问，业务资源后缀一致。

| 方法与路径 | 用途 | 阶段 |
| --- | --- | --- |
| `GET /knowledge-bases`、`POST /knowledge-bases` | 列表与创建知识库 | P2 |
| `GET /knowledge-bases/{kb_id}`、`PATCH /knowledge-bases/{kb_id}` | 详情及名称维护 | P2 |
| `GET /knowledge-bases/{kb_id}/documents` | 分页文档列表及状态 | P2 |
| `POST /knowledge-bases/{kb_id}/documents` | multipart 上传，返回 202、document_id、version_id、task_id | P2 |
| `GET /documents/{document_id}` | 文档详情、版本和当前 active 版本 | P2 |
| `GET /documents/{document_id}/versions/{version_id}/preview` | 分页解析预览、标题及页码/章节定位、覆盖警告 | P2 |
| `POST /documents/{document_id}/versions` | 上传新版本，旧版保持可查 | P2 |
| `DELETE /documents/{document_id}` | 标记删除，返回 202 和清理任务 | P2 |
| `GET /tasks/{task_id}` | 任务状态、进度、错误与尝试摘要 | P2 |
| `POST /tasks/{task_id}/retry`、`POST /tasks/{task_id}/cancel` | 有条件重试及请求取消 | P2 |
| `GET /knowledge-bases/{kb_id}/conversations`、`POST /knowledge-bases/{kb_id}/conversations` | 会话分页列表与创建 | P3 |
| `GET /conversations/{conversation_id}` | 会话详情、知识库归属、名称与活动消息 | P3 |
| `PATCH /conversations/{conversation_id}` | 修改会话名称 | P3 |
| `GET /conversations/{conversation_id}/messages` | 分页消息和引用；参数有数量上限 | P3 |
| `POST /conversations/{conversation_id}/messages/stream` | JSON 提问，使用 fetch 读取 SSE | P3 |
| `GET /messages/{message_id}` | 断线后读取当前/最终状态与已保存内容 | P3 |
| `POST /messages/{message_id}/cancel` | 请求取消正在生成的回答 | P3 |
| `DELETE /conversations/{conversation_id}` | 删除会话及关联历史 | P3 |
| `GET /messages/{message_id}/citations/{citation_id}` | 来源摘要、定位及可用状态 | P3 |
| `POST /messages/{message_id}/feedback` | 保存有用/无用及可选原因 | P4 |
| `GET /assets/{asset_id}/content` | 校验范围后返回受控图片资产；原文件下载另行按需启用 | P4 |
| `GET /health/live`、`GET /health/ready` | 进程存活和必选依赖就绪 | P1 |

所有列表使用稳定游标或明确排序分页，上传大小、问题长度、分页数量、超时和速率上限由服务端配置。外部错误统一为 `{error: {code, message, request_id, details}}`；details 不包含调用栈、凭据或内部路径。400/413/415/422 表示输入问题，404 表示资源不可用，409 表示版本、幂等或并发冲突，503 表示必选依赖不可用。

知识库删除、批量操作、跨库问答、管理模型配置 UI 不属于 P2/P3 的隐含接口；如纳入需求，应先更新 PRD 与计划。

## 8 流式契约和会话并发

### 8.1 建立连接前

提问接口要求 `Idempotency-Key`。服务端在发送 SSE 响应头之前完成输入、范围、幂等与会话占用检查，并持久化用户消息及 pending 助手消息。校验失败直接返回非 2xx JSON，不把认证、范围或 409 冲突包装为一个成功建立的流。

同一会话同一时刻只允许一个生成请求，通过事务条件更新 `active_message_id` 实现。已有活动消息时返回 409 和可恢复的 message_id。相同幂等键再次提交不会创建新模型调用，返回 409 `EXISTING_REQUEST` 和已有消息 ID，客户端改用消息查询恢复。不同请求哈希复用同一键返回 409 `IDEMPOTENCY_CONFLICT`。

### 8.2 事件格式

采用标准 SSE 帧，每帧 JSON 包含 `request_id`、`message_id`、递增 `seq` 和事件 payload。`seq` 在单次生成内严格递增，便于排序和排错；不承诺可用 `Last-Event-ID` 续传。

| 事件 | 主要内容 | 顺序与用途 |
| --- | --- | --- |
| `meta` | 会话 ID、消息 ID、请求 ID、协议版本 | 首个事件，只发送一次 |
| `status` | `stage`, `state`, `degraded_sources` | 检索、融合、生成等业务状态，可多次发送 |
| `citations` | 服务端证据编号及来源摘要 | 相关答案增量前发送；不包含无权限正文 |
| `delta` | 文本增量 | 零次或多次；按 seq 追加 |
| `done` | `outcome`, 完整已保存内容、引用及统计 | 成功或受控取消的唯一终止事件 |
| `error` | `code`, 用户可读说明、`retryable`, 消息状态 | 失败的唯一终止事件，不能随后发送 done |

每次流最多发送一个终止事件。`done.outcome=completed` 只在最终回答与引用已成功持久化后发送；`done.outcome=cancelled` 表示主动取消，内容是明确标记为未完成的已保存部分。发生错误发送 error 后关闭流。代理已断开时不能保证终态事件到达客户端，因此持久化消息状态才是恢复依据。

流中可发送 SSE 注释心跳保持连接，不把心跳当作业务进度。前端发现正常关闭但未收到终态时显示中断，并查询 message_id，不把已有文本直接标成完成。

API 和 BFF 逐块读取并等待下游消费，禁止使用无界内存队列堆积 delta。若适配器必须使用生产者队列，队列具有固定容量、字节上限及等待超时；慢客户端超过预算后结束该次生成并保存中断状态。模型流和代理流的 reader、连接及取消任务必须在 finally 中释放。

### 8.3 断线、取消与恢复

浏览器主动停止通过 abort 与取消接口共同触发。API 监测断线并停止继续向客户端写入，取消可取消的上游模型请求，在可行时保存已生成部分。由于网络故障与主动关闭可能不可区分，初期默认结束该次生成，标记 cancelled 或 interrupted，不后台静默重新生成。

API 定期按小批次持久化增量与活动时间，不逐 token 写数据库。进程崩溃后由恢复流程将超时活动消息置为 interrupted 并释放会话占用；条件释放必须核对 active_message_id，避免误释放另一请求。

刷新或重连后通过 `GET /messages/{id}` 或会话消息列表恢复已保存内容与状态，不自动重放 delta，不自动重试模型调用，不承诺断点续传。重新生成由用户显式发起新请求及新幂等键。后续若引入可重放事件日志，需另行升级协议和保留策略。

## 9 运维、权限和可观测性

P6 身份权限交付前使用本机受控开发及演示环境，默认绑定 loopback，不因预留 workspace_id 就宣称已提供用户隔离。P6 实现内网身份和管理员/编辑者/阅读者的权限矩阵后，再验收多人使用；公开 SaaS、多租户计费与公网开放不在当前范围。

日志围绕 request_id、task_id、attempt、document_id、version_id 和 message_id 关联，记录步骤耗时与错误代码。监测任务积压、lease 超时、导入失败、检索各路降级、首事件及首文本延迟、模型耗时、SSE 中断和引用校验失败。产品界面展示有用状态，不暴露内部类名、SQL 或供应商请求详情。

P6 对 PostgreSQL、Milvus 与应用 MinIO 形成同一发布检查点的联合备份和恢复演练。先进入维护窗口，暂停新上传、发布、删除和 GC，等待或中止在途构建并确认不再修改发布集合；记录检查点 manifest、嵌入空间、schema、对象清单和 SHA-256。之后取得 PostgreSQL 备份、与所选版本兼容的 Milvus 官方备份和应用 MinIO 对象备份，并验证它们共同覆盖该检查点。[Milvus Backup 官方工具](https://github.com/zilliztech/milvus-backup)

备份工具可以在 Milvus 运行时使用，但本项目仍需自己的发布屏障来协调另两个存储；分别备份三个正在变更的服务不天然构成一致恢复点。复制 Docker 活动卷不视为已完成一致备份，也不由应用自行复制 Milvus 底层对象代替其受支持的备份流程。

恢复先在隔离环境保持 API/worker 不就绪，恢复 PostgreSQL、应用 MinIO 和 Milvus collection；若工具重命名 collection，更新受控映射而不是盲用旧 manifest。全量验证发布 ID、向量空间、对象存在性及校验和，完成索引加载和 Strong 读取验证后才恢复服务。失败的联合恢复不能只凭数据库可连接就宣告完成。所有配置、迁移和启动方式必须可复现，资源预算在真实负载评测后确定。

## 10 验证与阶段门槛

### 10.1 一致性和异常验证

至少覆盖：重复提交不重复发布、旧版更新失败仍可查、Milvus/MinIO 写入成功但 PostgreSQL 发布失败、对象校验不一致拒绝发布、Milvus 数据尚不可读时不发布、部分 batch 写入失败、较旧 generation 晚完成、删除后残留向量仍被 PostgreSQL 排除、过期 worker 晚写由对账清理、过筛耗尽预算如实报告、必选服务故障 readiness 失败、worker 失联后回收、SSE 取消及中断不冒充完成、同会话并发返回 409、模型空间不匹配拒绝写入、失效引用不能重新读取已删除来源。

采用 Docker Compose 中真实 PostgreSQL、正式 Milvus 与应用 MinIO 集成验证事务领取、跨存储发布、删除和对账；不能用 Milvus Lite、pgvector、内存向量或本地文件替身冒充存储集成通过。纯函数使用小型确定性用例验证分块、RRF、引用编号和上下文预算；边界单测可使用明确标记的适配器替身，但阶段验收必须运行正式依赖。真实模型另做受控端到端验收，不把替身通过视为真实问答质量达标。

### 10.2 P3 候选质量目标

固定 40 条可回答问题和 20 条不可回答问题，保存资料版本、标准证据、评测配置和人工判定。以下为待确认的验收目标，不是实测成绩，也不是未限定场景的性能承诺。

| 指标 | 候选门槛 | 统计口径 |
| --- | --- | --- |
| 检索 Recall@5 | ≥85%，即至少 34/40 | 40 条可回答问题中，前 5 个证据候选至少覆盖一个预标相关切片的问题比例 |
| 不可回答拒答率 | ≥90%，即至少 18/20 | 20 条无知识依据的问题中，明确提示知识不足而未给出无依据事实的问题比例 |
| 合法引用率 | 100% | 知识性事实均须引用；引用编号合法、可定位且属于本次范围，不能只在答案末尾附一个无关编号 |
| 引用人工支持率 | ≥90% | 人工检查的知识事实中，被所附来源充分支持的事实数，除以全部已检查知识事实数 |

后续增强需在同一基线集和新增复杂样本上比较质量、延迟及用量。HyDE、rerank、图谱或联网未证明收益时保持关闭，不以“路数更多”替代质量验收。

P6 候选性能环境为 10,000 切片、5 并发。本地检索与融合 P95 目标不超过 1.5 秒，不含远程问题嵌入与生成；端到端首字 P95 候选目标不超过 10 秒。验收必须记录模型、网络、机器、索引与并发条件，分别测量远程嵌入、检索、生成首字和代理开销；外部服务导致总目标未达时如实报告拆分实测，不把排除远程耗时后的结果称为端到端达标。以上尚未实测，正式预算随阶段验收确认。

## 11 分阶段技术交付

| 阶段 | 技术交付重点 | 进入下一阶段前 |
| --- | --- | --- |
| P1 工程基座 | Compose PostgreSQL/Milvus 官方依赖/应用 MinIO、Python 应用、API/BFF、数据库与 Milvus schema 管理、模型网关、worker lease | 五个长期基础服务及必要初始化、版本与架构预检、就绪检查、受控读写和领取恢复验证通过 |
| P2 导入和管理 | MD/TXT/文本 PDF、MinIO 版本化对象、远程嵌入、Milvus staging、读回验证、PostgreSQL manifest 发布、outbox/最小对账 | 正式三存储导入及部分失败、重试、删除、版本替换、旧 attempt 晚写验收通过 |
| P3 问答 MVP | Milvus dense 加 PostgreSQL 中文关键词、manifest 过滤复核、bounded overfetch、RRF、来源引用、POST SSE、会话恢复 | 基础闭环与候选质量门槛通过，索引残留不越过当前范围 |
| P4 文档与检索增强 | OCR、图片、商品关联及歧义澄清、HyDE、可选 rerank | 功能开关、故障降级和新增评测样本通过 |
| P5 可选高级检索 | 图谱、显式联网、来源区分及安全范围 | 对基线收益和成本有可审阅证据 |
| P6 内网交付 | 身份角色、PostgreSQL/Milvus/应用 MinIO 联合备份恢复、部署观测、保留与对账调度 | 权限矩阵、检查点一致恢复演练、性能与运行手册验收通过 |

## 12 确认事项

首版正式 Milvus 向量服务、应用 MinIO 文件存储及 Docker 容器部署已由用户确定，不再作为待二次确认的选项；不实施技术栈简化替换。本轮仍仅更新文档，待整体方案确认后进入 P1。

其余待审阅方向为：普通函数编排；现有 Next.js 工作台加单 FastAPI 和独立 worker；PostgreSQL 管理业务及发布真源，Milvus 和应用 MinIO 按 manifest 协议协作；P3 先交付通用知识库问答，商品识别和复杂文档在 P4；图谱及联网在 P5 作为可选增强；多人内网使用在 P6 验收身份权限后开放。运行时可控故障降级与上述技术栈选择是不同事项，仍保留有标记的降级能力，不静默切换正式存储实现。

模型供应商、默认模型、嵌入维度、资源限额和实际部署环境在对应阶段开始前通过配置与小样本验证确定。任何改变业务范围、持久化策略、引用契约或数据访问边界的决定，需同步更新 PRD、架构和任务清单后实施。
