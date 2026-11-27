"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function WorkspaceError({ retry }: { retry: () => void }) {
  return (
    <section className="panel empty-panel" role="alert">
      <h2>页面暂时无法加载</h2>
      <p>请重试。若问题持续存在，可以返回工作台总览。</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" onClick={retry}>
          重试
        </Button>
        <Button asChild variant="outline">
          <Link href="/">返回总览</Link>
        </Button>
      </div>
    </section>
  );
}
