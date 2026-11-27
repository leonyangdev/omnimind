import json
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


class DemoHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/events":
            self.stream_events()
        elif path == "/":
            page = Path(__file__).with_name("index.html").read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(page)))
            self.end_headers()
            self.wfile.write(page)
        else:
            self.send_error(404)

    def stream_events(self):
        try:
            self.send_response(200)
            # 告诉浏览器把同一个 HTTP 响应当作事件流，而不是等响应结束再处理。
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()

            total = 5
            for step in range(1, total + 1):
                self.send_event("progress", {"step": step, "total": total})
                if step < total:
                    # 模拟耗时任务，让浏览器能看出进度是逐条到达的。
                    time.sleep(1)

            self.send_event("done", {"message": "任务完成"})
        except (BrokenPipeError, ConnectionResetError):
            # 用户点击停止或关闭页面时，下一次写入可能发现连接已断开。
            return

    def send_event(self, event, payload):
        data = json.dumps(payload, ensure_ascii=False)
        # event 指定事件名，data 携带 JSON；末尾的空行标记一条事件结束。
        frame = f"event: {event}\ndata: {data}\n\n"
        self.wfile.write(frame.encode("utf-8"))
        # 每条事件写完就刷新，不等后续事件一起发出。
        self.wfile.flush()


if __name__ == "__main__":
    address = ("127.0.0.1", 8765)
    with ThreadingHTTPServer(address, DemoHandler) as server:
        print(f"SSE demo: http://{address[0]}:{address[1]}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
