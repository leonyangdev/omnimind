# 掌柜智库工程架构

版本：v0.2  
日期：2026-11-28  
状态：待用户确认；本文描述的新增目录和能力均为规划，尚未实现。

掌柜智库在当前 OmniMind 仓库中开发，沿用现有工作台，新增一个 Python 后端应用。采用模块化单体与普通异步函数编排，先交付文档导入和有来源的问答闭环，再逐阶段增加复杂解析和检索能力。

## 1 当前工程基线

| 位置 | 已有内容 | 后续处理 |
| --- | --- | --- |
| `apps/web` | Next.js 工作台、共享布局、OpenAPI 客户端、TanStack Query、SSE 演示和测试 | 继续作为前端应用 |
| `apps/web/src/app/(workspace)/shopkeeper/page.tsx` | 掌柜智库占位页 | 逐阶段替换为真实产品入口 |
| `apps/web/src/features/demo` 与 `/api/demo` | 可运行的模拟资源与流式演示 | 独立保留，不改成业务依赖 |
| `labs/sse` | Python 标准库 SSE 教学示例 | 保留独立运行方式 |
| `model-connection` | 多个模型提供商的调用示例 | 保留为实验，不被生产模块导入 |

前端现有依赖版本、脚本和锁文件是实施起点。后端尚未建立，本文中的 Python 工程、数据库、worker、接口和部署结构都在 P1 及后续阶段创建。原项目作为功能与流程参考，不整体复制其目录、配置和存储依赖。

## 2 工程组织原则

1. 一个仓库管理前后端、文档和基础设施，前后端分别管理依赖。
2. API 与导入 worker 使用同一个 Python 包，分别启动进程；避免拆成两套导入和查询服务。
3. 以掌柜智库业务模块隔离功能，核心业务不依赖 Web 框架、ORM 或模型 SDK。
4. 使用有类型的函数组合、显式条件和受控并行，不引入 LangGraph，也不自建通用工作流框架。
5. PostgreSQL 保存元数据、任务、会话、规范化切片与引用真源；Milvus 是首版必选的独立向量存储；MinIO 是首版必选的应用对象存储。知识图谱和联网搜索按阶段增加适配器。
6. 每个阶段都应有可演示结果、验收证据和回归检查，避免只完成无法使用的底层组件。
7. P1 使用 Docker Compose 建立必需基础服务；前后端可在本机热更新，或在后续阶段容器化。容器、网络和数据卷限定到本项目，保留已有本机环境。

## 3 规划目录

以下为目标结构，目录按实际阶段需要创建，不提前生成空模块。

```text
omnimind/
├── apps/
│   ├── web/
│   │   ├── openapi/
│   │   │   ├── demo.json                    # 已有演示契约
│   │   │   └── shopkeeper.json              # 规划：业务契约快照
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── (workspace)/shopkeeper/   # 页面与路由组织
│   │   │   │   └── api/shopkeeper/           # 浏览器同源代理
│   │   │   ├── features/shopkeeper/
│   │   │   │   ├── knowledge-bases/
│   │   │   │   ├── documents/
│   │   │   │   ├── chat/
│   │   │   │   └── tasks/
│   │   │   ├── components/                  # 共享 UI
│   │   │   └── lib/api/
│   │   │       ├── schema.d.ts              # 已有演示生成类型
│   │   │       └── shopkeeper-schema.d.ts   # 规划：业务生成类型
│   │   └── tests/e2e/
│   └── api/
│       ├── pyproject.toml
│       ├── uv.lock
│       ├── .env.example
│       ├── src/omnimind/
│       │   ├── main.py
│       │   ├── core/                        # 配置、日志、错误、生命周期
│       │   ├── db/                          # 连接、会话、ORM 基础设施
│       │   ├── modules/shopkeeper/
│       │   │   ├── domain/
│       │   │   ├── application/
│       │   │   ├── pipelines/
│       │   │   ├── ports/
│       │   │   ├── adapters/
│       │   │   └── api/
│       │   └── workers/                     # 任务领取、租约和执行入口
│       ├── migrations/                      # Alembic 迁移
│       └── tests/
│           ├── unit/
│           └── integration/
├── docs/shopkeeper/                         # 评审基线与持续进度
├── infra/                                  # Docker Compose、镜像与部署配置
├── scripts/                                # 可重复的开发和运维操作
├── labs/sse/                               # 已有实验，保持独立
└── model-connection/                       # 已有实验，保持独立
```

原始文件与需保留的解析产物进入应用 MinIO；本地临时目录只用作解析缓存，不作为持久文件存储或备份。容器数据卷、索引导出、缓存和日志不进入源码目录；相关运行数据必须被 Git 忽略。测试夹具只保留体积小、来源明确且不含敏感信息的样本。

## 4 后端模块职责

| 模块 | 应负责 | 不应负责 |
| --- | --- | --- |
| `domain` | 文档版本、任务状态、引用等业务类型、状态转换和不变量 | HTTP、SQLAlchemy、模型调用、文件 IO |
| `application` | 上传、重建索引、提问等用例；事务边界和权限入口 | 返回 FastAPI Response、实现提供商协议 |
| `pipelines` | 导入和检索问答的函数组合；阶段事件、条件与受控并行 | 持有 HTTP 请求、编写数据库 SQL、实现通用 DAG |
| `ports` | 持久化、模型、向量检索、解析和文件存储的最小接口 | 为每个函数创建没有替换需求的抽象 |
| `adapters` | PostgreSQL、Milvus、MinIO、模型 SDK、解析器和其他外部服务实现 | 决定产品流程或绕过用例修改业务状态 |
| `api` | 路由、请求校验、响应映射、依赖注入、SSE 传输 | 执行长耗时解析、拼装完整 RAG 业务流程 |
| `core` | 配置、结构化日志、错误映射、依赖装配与资源生命周期 | 掌柜智库专属业务规则 |
| `db` | 连接池、数据库会话、ORM 基础能力 | 成为可随意访问所有表的全局工具包 |
| `workers` | 持久任务领取、租约、恢复、重试和执行进程 | 引入与 API 分叉的业务实现 |

API、worker 在应用启动时装配依赖。`application` 和 `pipelines` 调用端口，适配器实现端口；依赖只能指向业务规则和契约。禁止业务模块从 `labs`、`model-connection` 或测试代码导入生产实现。

```mermaid
flowchart LR
    HTTP[FastAPI 路由] --> UC[Application 用例]
    Worker[Worker 入口] --> UC
    UC --> Flow[Pipelines 普通函数编排]
    UC --> Domain[Domain 业务规则]
    Flow --> Domain
    UC --> Ports[Ports 契约]
    Flow --> Ports
    Adapters[Adapters 数据库与外部服务] -.实现.-> Ports
```

## 5 两条业务流程的工程边界

### 5.1 导入

API 校验上传并将文件保存到应用 MinIO，创建文档版本与持久任务后返回任务标识。worker 从对象存储取得文件，在受控临时目录解析，执行规范化、分块、嵌入和发布。步骤函数返回有类型的结果，不通过任意可变字典隐式传值。

任务状态、规范化切片和引用真源写入 PostgreSQL，向量写入 Milvus，持久文件与产物写入应用 MinIO。三者不存在共同事务，不能用 PostgreSQL 提交成功宣称全部资源已经一致；写入、发布、补偿与恢复遵循[技术架构](04-technical-architecture.md)的运行契约。

重试依赖任务和文档版本的稳定标识，不能重复创建有效分块。新版本成功发布前，旧有效版本继续提供检索；失败产物可清理或重试，不能让半成品进入查询范围。数据库事务保持短小，外部解析和模型调用不在长事务中执行。

### 5.2 问答

问答用例验证知识库和会话范围，再执行检索、证据筛选及答案生成。Milvus 返回候选标识与分数，应用回到 PostgreSQL 检查当前版本、资料范围和原文证据，不能把向量存储的冗余字段当作引用真源。MVP 使用基础检索链路；HyDE、重排、图谱和联网等通过明确配置和条件增加，不能因可选组件缺失阻断基础问答。

独立检索可以受控并行，但每一路有超时与失败策略。生成过程中通过类型化事件向传输层输出，SSE 层只负责序列化、心跳和连接生命周期。问答流断开应传播取消；导入进度页面关闭只终止观察，不取消后台持久任务。

## 6 前端工程边界

- `app` 负责页面组合、路由和加载/错误边界；领域组件、查询键、表单和交互放在对应 `features/shopkeeper` 下。
- 首屏读取可由 Server Component 通过服务端客户端访问后端。浏览器请求走 `/api/shopkeeper` 同源代理，后端地址和密钥不进入客户端 bundle。
- TanStack Query 管理远端数据缓存；查询键包含知识库、文档或会话范围。临时输入与流式输出等局部状态留在组件或专用 hook 中。
- 前端 OpenAPI 类型从后端导出的业务快照生成至 `shopkeeper-schema.d.ts`。已有 `demo.json`、`schema.d.ts` 和演示客户端保持独立。
- 业务 SSE 采用独立事件契约与解析入口，可提取共享的底层解析能力，但不让产品代码依赖演示的 `success/error` 模式。

## 7 依赖和运行单元

| 单元 | 建议基线 | 引入阶段 |
| --- | --- | --- |
| Web | 沿用现有 Next.js、React、TypeScript、pnpm 与锁文件 | 已存在，P1 核对 |
| Python 应用 | Python 3.12、uv、FastAPI、Pydantic、SQLAlchemy、Alembic | P1 验证兼容版本并锁定 |
| API 进程 | 同一 Python 包的 HTTP 入口 | P1 |
| Worker 进程 | 同一 Python 包的后台任务入口 | P1 建立与验证，P2 接入导入业务 |
| 必选关系数据库 | PostgreSQL；元数据、任务、会话、规范化切片与引用真源 | P1 建立，P2/P3 完善用途 |
| 必选向量存储 | Milvus 及锁定版本要求的官方依赖；独立于 PostgreSQL | P1 建立与验证，P2/P3 接入索引与检索 |
| 必选应用对象存储 | MinIO；通过 S3 兼容接口保存原始文件与持久产物 | P1 建立与验证，P2 接入文档产物 |
| 临时文件目录 | 仅解析缓存，设定边界、限额和清理策略 | P1 配置，P2 使用 |
| 基础服务部署 | 项目专用 Docker Compose、网络与持久卷 | P1 验证引擎、环境并建立 |
| 复杂解析、重排等 | 按功能增加适配器，可使用独立服务 | P4 |
| 图数据库、联网服务 | 可选，不作为 MVP 启动条件 | P5 |

用户已说明本机安装了 Docker；引擎运行状态、Compose 能力、CPU 架构、可用资源和端口尚需在 P1 验证。P1 按当时官方兼容要求锁定 Milvus、其依赖、PostgreSQL、应用 MinIO 和客户端 SDK 的精确版本，镜像不使用 `latest`。

规划以 Milvus standalone 官方 Compose 为基础：`milvus-etcd`、`milvus-minio`、`milvus-standalone` 为三个长期服务，再增加 `postgres` 与 `app-minio`，共至少五个长期基础服务。所选版本若包含 `milvus-volume-init` 等一次性初始化服务，按对应 release 保留其准备与完成检查。2.6 及后续版本的默认 Woodpecker 是嵌入式组件，不额外安排 Pulsar；P1 仍以最终选定版本的官方配置为准。[Milvus 官方 Compose 部署说明](https://milvus.io/docs/install_standalone-docker-compose.md)

`milvus-minio` 是 Milvus 内部存储，`app-minio` 保存应用资料；两者使用独立实例、凭据和数据卷，不混用资料桶。Milvus 内部 etcd、MinIO 仅容器网络访问，不向宿主机发布管理端口。

前后端在本机运行时通过绑定到 loopback 的端口访问基础服务；容器内通过服务名访问，不复用宿主机 `localhost` 地址。PostgreSQL `5432`、应用 MinIO `9000/9001`、Milvus `19530` 和调试时的 `9091` 仅为候选宿主机端口，P1 检查冲突后按需发布或改配，不能为占用默认端口而停止其他项目。

Compose 配置采用项目专用名称、独立网络和命名卷，持久数据不放在容器可写层。服务配置 `healthcheck`，启动依赖使用 `service_healthy`，应用就绪检查还需验证实际依赖能力；容器处于 running 状态不等于应用已就绪。启动顺序不替代运行中的重连、重试与故障处理。

P1 先只读查看已有容器、网络、卷和端口，避免误接入或删除其他项目资源。常规停止保留数据卷，不附带 `down -v`；升级与恢复记录相关卷、对象、Milvus 索引和 PostgreSQL 状态的关系。

本节是服务拓扑规划，当前未创建 Compose 配置或启动服务。具体版本、命令和环境变量在 P1 落成并验证后写入运行说明。

## 8 阶段落地与架构变更

P0 评审文档；P1 建立工程与数据基座；P2 完成导入管理；P3 完成 RAG 与 SSE 的 MVP；P4 增强多模态、商品识别、HyDE 和重排；P5 按价值验证知识图谱与联网；P6 完成身份和角色、备份、可观测性及内部试运行交付。

开发前先阅读当前阶段任务及验收标准。涉及必选基础设施、模块边界、外部数据访问、文档版本语义或 SSE 协议的改变，先更新架构决策和受影响任务，再实施。函数拆分、命名和适配器内部优化可按开发规范直接处理，无需为每个实现细节新增架构文档。
