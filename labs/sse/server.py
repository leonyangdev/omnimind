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
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()

            total = 5
            for step in range(1, total + 1):
                self.send_event("progress", {"step": step, "total": total})
                if step < total:
                    time.sleep(1)

            self.send_event("done", {"message": "任务完成"})
        except (BrokenPipeError, ConnectionResetError):
            return

    def send_event(self, event, payload):
        data = json.dumps(payload, ensure_ascii=False)
        frame = f"event: {event}\ndata: {data}\n\n"
        self.wfile.write(frame.encode("utf-8"))
        self.wfile.flush()


if __name__ == "__main__":
    address = ("127.0.0.1", 8765)
    with ThreadingHTTPServer(address, DemoHandler) as server:
        print(f"SSE demo: http://{address[0]}:{address[1]}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
