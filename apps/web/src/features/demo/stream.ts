import { createParser } from "eventsource-parser";

export type StreamMode = "success" | "error";

export async function readDemoStream(
  response: Response,
  onChunk: (text: string) => void,
) {
  const contentType = response.headers
    .get("Content-Type")
    ?.split(";")[0]
    ?.trim()
    .toLowerCase();
  if (!response.ok || contentType !== "text/event-stream" || !response.body) {
    throw new Error(`无法连接 SSE（HTTP ${response.status}）。`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let completed = false;
  const parser = createParser({
    onEvent({ event, data }) {
      if (completed) return;
      if (event === "done") {
        completed = true;
        return;
      }
      if (event !== "delta" && event !== "failure") return;
      const value: unknown = JSON.parse(data);
      if (typeof value !== "string") throw new Error("SSE 数据格式不正确。");
      if (event === "failure") throw new Error(value);
      onChunk(value);
    },
  });

  try {
    // 网络分块可能截断中文字符，也可能截断一条 SSE 消息：两层分别增量解析。
    while (!completed) {
      const { value, done } = await reader.read();
      if (done) {
        parser.feed(decoder.decode());
        break;
      }
      parser.feed(decoder.decode(value, { stream: true }));
    }
    if (!completed) throw new Error("连接在收到完成事件前关闭。");
  } finally {
    // 即使解析失败，也应通知上游停止产生数据。
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export async function startDemoStream(
  mode: StreamMode,
  signal: AbortSignal,
  onChunk: (text: string) => void,
) {
  // 使用 fetch 是为了发送 POST 请求体与主动取消；此类流式写操作不会自动重试。
  const response = await fetch("/api/demo/stream", {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify({ mode }),
  });
  return readDemoStream(response, onChunk);
}
