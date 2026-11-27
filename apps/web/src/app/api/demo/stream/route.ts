import { setTimeout as delay } from "node:timers/promises";

export const runtime = "nodejs";

const chunks = [
  "已连接到 OmniMind 演示流。\n",
  "每个片段都是预设文本，未调用模型。\n",
  "浏览器逐段接收事件，并即时更新界面。\n",
  "传输完成。",
];

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (
    typeof body !== "object" ||
    !body ||
    !("mode" in body) ||
    (body.mode !== "success" && body.mode !== "error")
  ) {
    return Response.json({ message: "Invalid demo mode" }, { status: 400 });
  }

  const mode = body.mode;
  const encoder = new TextEncoder();
  const cancellation = new AbortController();
  const signal = AbortSignal.any([request.signal, cancellation.signal]);
  let nextChunk = 0;
  const encodeEvent = (event: string, value: string) =>
    encoder.encode(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`);

  const stream = new ReadableStream<Uint8Array>({
    // 由 ReadableStream 按需拉取事件；断开后会取消等待中的定时器。
    async pull(controller) {
      try {
        await delay(450, undefined, { signal });
      } catch (error) {
        if (!signal.aborted) throw error;
        if (!cancellation.signal.aborted) controller.close();
        return;
      }

      if (mode === "error" && nextChunk === 1) {
        controller.enqueue(
          encodeEvent("failure", "演示：服务端发送了一个模拟错误。"),
        );
        controller.close();
        return;
      }

      const chunk = chunks[nextChunk++];
      if (chunk === undefined) {
        controller.enqueue(encodeEvent("done", ""));
        controller.close();
      } else {
        controller.enqueue(encodeEvent("delta", chunk));
      }
    },
    cancel() {
      cancellation.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
