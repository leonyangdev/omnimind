import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { readDemoResources } from "@/features/demo/fixtures";
import { demoResourceKey } from "@/features/demo/query";
import { ResourcesPanel } from "@/features/demo/resources-panel";
import { StreamPanel } from "@/features/demo/stream-panel";
import { createQueryClient } from "@/lib/query-client";

export const metadata: Metadata = { title: "技术演示" };

export default async function DemoPage() {
  const client = createQueryClient();
  // 服务端直读模拟数据、而非请求自己的 Route Handler，再把预取缓存交给浏览器。
  await client.prefetchQuery({
    queryKey: demoResourceKey,
    queryFn: readDemoResources,
  });

  return (
    <>
      <PageHeading
        eyebrow="WORKSPACE / DEMO"
        title="技术演示"
        description="动手体验同源请求、客户端缓存和流式传输。所有资源与事件均为模拟数据。"
      />
      <div className="demo-grid">
        <HydrationBoundary state={dehydrate(client)}>
          <ResourcesPanel />
        </HydrationBoundary>
        <StreamPanel />
      </div>
    </>
  );
}
