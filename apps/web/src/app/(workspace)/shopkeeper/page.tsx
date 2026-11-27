import { Button } from "@/components/ui/button";
import { BookOpen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/page-heading";

export const metadata: Metadata = { title: "掌柜智库" };

export default function ShopkeeperPage() {
  return (
    <>
      <PageHeading
        eyebrow="PROJECT / 01"
        title="掌柜智库"
        description="OmniMind 工作台中的第一个 AI 项目入口。"
      />
      <section className="panel empty-panel" aria-labelledby="pending-title">
        <span className="feature-icon">
          <BookOpen aria-hidden="true" />
        </span>
        <span className="status-pill">尚未接入</span>
        <h2 id="pending-title">这里只预留了项目入口</h2>
        <p>
          当前不支持导入文档、检索或问答。想试用前端请求与流式交互，可以前往技术演示。
        </p>
        <Button asChild>
          <Link href="/demo">打开技术演示</Link>
        </Button>
      </section>
    </>
  );
}
