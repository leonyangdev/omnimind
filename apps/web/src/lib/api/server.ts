import "server-only";

import { createApiClient } from "./client";

export function createServerApi() {
  // 真正接入后端后，Server Component 可以直连它，不必先绕到本站的 /api。
  const baseUrl = process.env.OMNIMIND_API_BASE_URL;
  if (!baseUrl) throw new Error("OMNIMIND_API_BASE_URL is not configured");
  return createApiClient(baseUrl);
}
