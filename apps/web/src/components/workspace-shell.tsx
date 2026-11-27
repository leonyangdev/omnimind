import { Boxes, Code2 } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { WorkspaceNav } from "./workspace-nav";

export function WorkspaceShell({ children }: { children: ReactNode }) {
  return (
    <div className="workspace">
      <a className="skip-link" href="#main-content">
        跳到主要内容
      </a>
      <aside className="sidebar" aria-label="工作台侧边栏">
        <Link href="/" className="brand" aria-label="OmniMind 首页">
          <span className="brand-mark">
            <Boxes size={22} aria-hidden="true" />
          </span>
          <span>
            <strong>OmniMind</strong>
            <small>AI LEARNING WORKSPACE</small>
          </span>
        </Link>
        <WorkspaceNav />
        <div className="sidebar-footer">
          <Code2 size={16} aria-hidden="true" />
          <div>
            <strong>学习工作区</strong>
            <small>前端架构演示</small>
          </div>
        </div>
      </aside>
      <div className="workspace-body">
        <header className="topbar">
          <span className="topbar-title">
            <span className="topbar-index" aria-hidden="true">
              01
            </span>{" "}
            OmniMind 工作区
          </span>
          <span className="environment">
            <span aria-hidden="true" /> DEMO 环境
          </span>
        </header>
        <main id="main-content" className="main-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
