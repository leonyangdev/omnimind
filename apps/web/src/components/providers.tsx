"use client";

import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { createQueryClient } from "@/lib/query-client";

let browserClient: QueryClient | undefined;

export function Providers({ children }: { children: ReactNode }) {
  // SSR 不跨请求共享缓存；浏览器复用一个实例，让同一次会话的查询保持一致。
  const client =
    typeof window === "undefined"
      ? createQueryClient()
      : (browserClient ??= createQueryClient());
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
