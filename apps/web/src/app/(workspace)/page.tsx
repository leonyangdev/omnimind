import { Button } from "@/components/ui/button";
import {
  BookOpen,
  FlaskConical,
  Layers3,
  Radio,
  Waypoints,
} from "lucide-react";
import Link from "next/link";

const layers = [
  {
    key: "01 / STRUCTURE",
    title: "应用与组件",
    text: "用 App Router 组织各个 AI 项目，共享布局、组件与主题。",
    icon: Layers3,
  },
  {
    key: "02 / DATA",
    title: "请求与缓存",
    text: "服务端预取首屏数据，浏览器通过同源接口刷新，TanStack Query 管理缓存。",
    icon: Waypoints,
  },
  {
    key: "03 / STREAM",
    title: "流式交互",
    text: "用 SSE 逐段接收内容，分别处理完成、取消和失败三种状态。",
    icon: Radio,
  },
];

export default function OverviewPage() {
  return (
    <>
      <section className="hero" aria-labelledby="overview-title">
        <div className="hero-content">
          <p className="eyebrow hero-eyebrow">
            <span aria-hidden="true" /> AI LEARNING WORKSPACE
          </p>
          <h1 id="overview-title">OmniMind AI 工作台</h1>
          <p>
            在同一个工作台里搭建、调试与扩展 AI
            项目。当前版本只包含前端骨架和可运行的技术演示。
          </p>
          <div className="hero-actions">
            <Button
              asChild
              className="bg-[#dcd6ff] text-[#292151] hover:bg-[#ece8ff]"
            >
              <Link href="/demo">
                <FlaskConical aria-hidden="true" /> 打开技术演示
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="border-white/25 bg-transparent text-white hover:bg-white/10"
            >
              <Link href="/shopkeeper">查看项目入口</Link>
            </Button>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <svg viewBox="0 0 390 234" fill="none" className="network-diagram">
            <defs>
              <linearGradient
                id="grid-ink"
                x1="0"
                x2="390"
                y1="0"
                y2="234"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#9790fd" stopOpacity=".05" />
                <stop offset=".55" stopColor="#aaa0ff" stopOpacity=".47" />
                <stop offset="1" stopColor="#9790fd" stopOpacity=".06" />
              </linearGradient>
            </defs>
            <g stroke="url(#grid-ink)">
              <path d="M12 137 180 52 375 136 204 224 12 137Z M54 116 247 202 M96 95 289 180 M138 74 332 158 M62 159 229 73 M108 180 278 94 M157 202 326 115" />
              <path d="M12 154 204 241 375 153 M12 137v17 M375 136v17 M204 224v17" />
            </g>
            <g stroke="#c2b5ff" strokeOpacity=".65" fill="#292530">
              <path
                d="M190 111v-26l-54-25h-30 M227 123l52-27h32 M165 151l-46 23H77 M217 162l30 18h51"
                fill="none"
              />
              <circle cx="106" cy="60" r="4" fill="#c2b5ff" />
              <circle cx="311" cy="96" r="4" fill="#c2b5ff" />
              <circle cx="77" cy="174" r="4" fill="#c2b5ff" />
              <circle cx="298" cy="180" r="4" fill="#c2b5ff" />
            </g>
            <path
              d="m147 123 46-23 49 22-47 24-48-23Z"
              fill="#7b68d9"
              stroke="#c4b8ff"
            />
            <path
              d="M147 123v31l48 23v-31l-48-23Z"
              fill="#493a94"
              stroke="#a99bf7"
            />
            <path
              d="M195 146v31l47-24v-31l-47 24Z"
              fill="#352c73"
              stroke="#a99bf7"
            />
            <path d="m177 122 16-8 18 8-17 9-17-9Z" fill="#ddd6ff" />
            <g
              fill="#d0c7ff"
              fontSize="9"
              fontFamily="monospace"
              letterSpacing="1.5"
            >
              <text x="54" y="55">
                UI
              </text>
              <text x="315" y="88">
                FETCH
              </text>
              <text x="40" y="195">
                SSE
              </text>
              <text x="293" y="200">
                RSC
              </text>
            </g>
          </svg>
        </div>
      </section>
      <section className="overview-section" aria-labelledby="projects-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">PROJECTS</p>
            <h2 id="projects-title">项目入口</h2>
          </div>
          <span className="subtle-label">01 个项目</span>
        </div>
        <Link href="/shopkeeper" className="panel project-card">
          <span className="feature-icon">
            <BookOpen aria-hidden="true" size={21} />
          </span>
          <div>
            <h3>掌柜智库</h3>
            <p>RAG 知识库项目 · 目前仅预留路由与页面</p>
          </div>
          <span className="status-pill">尚未接入</span>
        </Link>
      </section>
      <section className="overview-section" aria-labelledby="foundation-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">FOUNDATION</p>
            <h2 id="foundation-title">前端基础设施</h2>
          </div>
        </div>
        <div className="foundation-grid">
          {layers.map(({ key, title, text, icon: Icon }) => (
            <article className="panel foundation-card" key={key}>
              <div className="foundation-top">
                <span className="feature-icon">
                  <Icon aria-hidden="true" size={19} />
                </span>
                <span className="eyebrow">{key}</span>
              </div>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
