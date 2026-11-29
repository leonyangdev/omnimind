import{_ as s,o as n,c as p,a2 as e}from"./chunks/framework.Cm25_uss.js";const h=JSON.parse('{"title":"目录结构与源码入口","description":"","frontmatter":{},"headers":[],"relativePath":"platform/repository.md","filePath":"platform/repository.md","lastUpdated":1795915933000}'),t={name:"platform/repository.md"};function o(d,a,c,l,r,i){return n(),p("div",null,[...a[0]||(a[0]=[e(`<h1 id="目录结构与源码入口" tabindex="-1">目录结构与源码入口 <a class="header-anchor" href="#目录结构与源码入口" aria-label="Permalink to &quot;目录结构与源码入口&quot;">​</a></h1><p>以下路径从仓库根目录查找。阅读时先确定改动涉及页面、业务模块还是运行基础设施，再进入相应目录。</p><div class="language-text vp-adaptive-theme"><button title="Copy Code" class="copy"></button><span class="lang">text</span><pre class="shiki shiki-themes github-light github-dark vp-code" tabindex="0"><code><span class="line"><span>omnimind/</span></span>
<span class="line"><span>├── apps/</span></span>
<span class="line"><span>│   ├── web/                        # Next.js 工作台</span></span>
<span class="line"><span>│   │   └── src/</span></span>
<span class="line"><span>│   │       ├── app/                 # 页面与同源 API 路由</span></span>
<span class="line"><span>│   │       ├── components/          # 公共布局、导航和 UI</span></span>
<span class="line"><span>│   │       ├── features/            # 应用交互与业务组件</span></span>
<span class="line"><span>│   │       └── lib/                 # API 客户端及前端基础封装</span></span>
<span class="line"><span>│   └── api/                         # FastAPI 工程</span></span>
<span class="line"><span>│       ├── migrations/              # 数据库迁移</span></span>
<span class="line"><span>│       ├── src/omnimind/</span></span>
<span class="line"><span>│       │   ├── core/               # 配置、日志、错误、资源生命周期</span></span>
<span class="line"><span>│       │   ├── db/                 # 会话、表模型、数据库基础</span></span>
<span class="line"><span>│       │   ├── modules/            # 按应用组织业务</span></span>
<span class="line"><span>│       │   └── workers/            # 后台任务进程与任务存储</span></span>
<span class="line"><span>│       └── tests/                   # 单元与真实服务集成测试</span></span>
<span class="line"><span>├── docs/</span></span>
<span class="line"><span>│   ├── handbook/                    # 文档站正文</span></span>
<span class="line"><span>│   └── .vitepress/                  # 站点配置和主题</span></span>
<span class="line"><span>├── dev-docs/                        # 各应用工程基线与任务台账</span></span>
<span class="line"><span>├── infra/docker/                    # Docker Compose 与镜像构建</span></span>
<span class="line"><span>├── scripts/                         # 运行入口、文档检查、契约生成</span></span>
<span class="line"><span>├── labs/                            # 独立技术实验</span></span>
<span class="line"><span>└── model-connection/                # 独立模型连接示例</span></span></code></pre></div><h2 id="常见问题与定位路径" tabindex="-1">常见问题与定位路径 <a class="header-anchor" href="#常见问题与定位路径" aria-label="Permalink to &quot;常见问题与定位路径&quot;">​</a></h2><table tabindex="0"><thead><tr><th>想找到什么</th><th>首先打开</th></tr></thead><tbody><tr><td>工作台从哪里显示项目</td><td><code>apps/web/src/app/(workspace)/page.tsx</code> 与 <code>apps/web/src/components/workspace-nav.tsx</code></td></tr><tr><td>某个页面对应哪个应用</td><td><code>apps/web/src/app/(workspace)/&lt;app_key&gt;/page.tsx</code>，有业务交互时继续读 <code>apps/web/src/features/&lt;app_key&gt;/</code></td></tr><tr><td>FastAPI 从哪里装载</td><td><code>apps/api/src/omnimind/main.py</code>，然后读 <code>modules/&lt;app_key&gt;/api/</code></td></tr><tr><td>任务如何领取与收尾</td><td><code>apps/api/src/omnimind/workers/store.py</code> 与 <code>workers/runner.py</code></td></tr><tr><td>本机启动哪些容器</td><td><code>infra/docker/compose.yml</code> 的服务、端口与卷定义</td></tr><tr><td>运行命令实际执行什么</td><td><code>scripts/dev.py</code> 的命令映射</td></tr></tbody></table><h2 id="新应用在仓库中的位置" tabindex="-1">新应用在仓库中的位置 <a class="header-anchor" href="#新应用在仓库中的位置" aria-label="Permalink to &quot;新应用在仓库中的位置&quot;">​</a></h2><p>为应用确定稳定的 <code>app_key</code>。从工作台路由进入，交互代码按 <code>features/&lt;app_key&gt;</code> 放置；API 侧通过 <code>modules/&lt;app_key&gt;</code> 组织接口和业务。只有确有复用的能力才进入公共层。添加应用时同步建立工程需求与任务台账、站点章节、运行入口与验收记录。<a href="./documentation.html">文档维护</a></p>`,7)])])}const _=s(t,[["render",o]]);export{h as __pageData,_ as default};
