import { expect, test } from "vitest";
import { readDemoStream } from "./stream";

function sseResponse(wire: string, byteSize = 12) {
  const bytes = new TextEncoder().encode(wire);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let offset = 0; offset < bytes.length; offset += byteSize) {
        controller.enqueue(bytes.slice(offset, offset + byteSize));
      }
      controller.close();
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8" },
  });
}

test("可以还原跨字节的中文内容与多条事件", async () => {
  const response = sseResponse(
    'event: delta\ndata: "你好"\n\nevent: delta\ndata: "再见"\n\nevent: done\ndata: ""\n\n',
    1,
  );
  const chunks: string[] = [];
  await readDemoStream(response, (chunk) => chunks.push(chunk));
  expect(chunks).toEqual(["你好", "再见"]);
});

test("流提前关闭时不会标记为完成", async () => {
  await expect(
    readDemoStream(sseResponse('event: delta\ndata: "片段"\n\n'), () => {}),
  ).rejects.toThrow("收到完成事件前关闭");
});

test("解析出错时取消未结束的底层流", async () => {
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(
        new TextEncoder().encode('event: failure\ndata: "模拟错误"\n\n'),
      );
    },
    cancel() {
      cancelled = true;
    },
  });
  await expect(
    readDemoStream(
      new Response(body, { headers: { "Content-Type": "text/event-stream" } }),
      () => {},
    ),
  ).rejects.toThrow("模拟错误");
  expect(cancelled).toBe(true);
});

test("拒绝非 SSE 响应", async () => {
  await expect(
    readDemoStream(
      Response.json({ message: "bad request" }, { status: 400 }),
      () => {},
    ),
  ).rejects.toThrow("HTTP 400");
});
