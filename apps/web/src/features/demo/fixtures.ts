import "server-only";

import type { ResourceList } from "@/lib/api/client";

export function readDemoResources(): ResourceList {
  return {
    items: [
      { id: "sample-01", name: "示例使用指南.md", kind: "markdown" },
      { id: "sample-02", name: "示例资料清单.pdf", kind: "pdf" },
      { id: "sample-03", name: "示例问答摘要.txt", kind: "text" },
    ],
  };
}
