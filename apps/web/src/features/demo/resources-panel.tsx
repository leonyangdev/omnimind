"use client";

import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { FileText, RefreshCw } from "lucide-react";
import { browserApi } from "@/lib/api/browser";
import { demoResourceKey } from "./query";

export function ResourcesPanel() {
  // 与服务端预取使用相同的 query key；点击刷新才需要立即向浏览器接口发请求。
  const resources = useQuery({
    queryKey: demoResourceKey,
    queryFn: ({ signal }) => browserApi.listDemoResources(signal),
    retry: false,
  });

  return (
    <section className="panel demo-panel" aria-labelledby="resources-title">
      <div className="demo-panel-header">
        <span className="feature-icon">
          <FileText size={20} aria-hidden="true" />
        </span>
        <div>
          <p className="eyebrow">01 / JSON REQUEST</p>
          <h2 id="resources-title">请求与缓存</h2>
        </div>
      </div>
      <p>首屏由服务端预取。点击「刷新列表」，观察浏览器向同源 API 发起请求。</p>
      <ul className="resource-list" aria-label="模拟资源">
        {resources.data?.items.map((item) => (
          <li key={item.id}>
            <FileText size={16} aria-hidden="true" />
            <span>{item.name}</span>
            <small>{item.kind}</small>
          </li>
        ))}
      </ul>
      {resources.isError && (
        <p role="alert" className="error-text">
          资源请求失败，请重试。
        </p>
      )}
      {resources.isSuccess && !resources.data.items.length && (
        <p>没有模拟资源。</p>
      )}
      <div className="demo-footer">
        <Button
          type="button"
          variant="outline"
          onClick={() => void resources.refetch()}
          disabled={resources.isFetching}
        >
          <RefreshCw aria-hidden="true" /> 刷新列表
        </Button>
        <span className="subtle-label" role="status" aria-live="polite">
          {resources.isFetching
            ? "请求中…"
            : resources.isSuccess
              ? `${resources.data.items.length} 条模拟资源`
              : ""}
        </span>
      </div>
    </section>
  );
}
