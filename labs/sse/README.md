# SSE 流式推送示例

在仓库根目录执行（只需要 Python 3，无需安装依赖）：

```bash
python3 labs/sse/server.py
```

在浏览器打开 `http://127.0.0.1:8765`，点击「开始」。页面会逐条显示五次进度更新，并在收到 `done` 事件后主动关闭连接。也可以点「停止」提前断开。

查看原始事件流：

```bash
curl --no-buffer http://127.0.0.1:8765/events
```

`GET /events` 返回 `text/event-stream`。每帧包含 `event:` 和 JSON 格式的 `data:`，以空行结束；服务端每写一帧就刷新输出，客户端无需等整个响应结束。浏览器使用 `EventSource` 按事件名处理消息。本示例在连接出错时停止，不自动重试。
