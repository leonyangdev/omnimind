"use client";

import { createApiClient } from "./client";

// 浏览器只访问同源的 Next.js 路由，未来的后端地址不会进入客户端 bundle。
export const browserApi = createApiClient("/api");
