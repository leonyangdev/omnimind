import createClient from "openapi-fetch";
import type { components, paths } from "./schema";

export type ResourceList = components["schemas"]["ResourceList"];

export class ApiError extends Error {
  constructor(public readonly status: number) {
    super(`HTTP ${status}`);
    this.name = "ApiError";
  }
}

export function createApiClient(baseUrl: string) {
  const client = createClient<paths>({ baseUrl });
  return {
    async listDemoResources(signal?: AbortSignal): Promise<ResourceList> {
      const { data, response } = await client.GET("/demo/resources", {
        signal,
        cache: "no-store",
      });
      // fetch 对 HTTP 错误不会自动抛异常；在传输层统一转换，交给调用方处理。
      if (!response.ok || !data) throw new ApiError(response.status);
      return data;
    },
  };
}
