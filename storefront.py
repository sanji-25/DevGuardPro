import json
import threading
import webbrowser
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parent
PRODUCTS = [
    {"id": 101, "name": "Canvas tote", "price": 500, "available": True},
    {"id": 102, "name": "Notebook", "price": 249, "available": True},
]


def quote(total, broken):
    delivery = 0 if total >= (501 if broken else 500) else 40
    discount = total // 10 if total >= 1000 else 0
    return {
        "subtotal": total,
        "shipping": delivery,
        "discount": discount,
        "total": total + delivery - discount,
    }


def dispatch(method, uri, body, broken):
    endpoint = urlsplit(uri)
    path = endpoint.path
    if method == "GET":
        if path == "/health":
            return 200, {"status": "ok"}
        if path == "/products":
            return 200, {"items": PRODUCTS, "count": len(PRODUCTS)}
        for product in PRODUCTS:
            if path == f"/products/{product['id']}":
                return 200, product
        if path == "/shipping":
            value = parse_qs(endpoint.query).get("subtotal", [""])[0]
            if not value.isascii() or not value.isdigit() or len(value) > 7:
                return 400, {"error": "invalid subtotal"}
            return 200, quote(int(value), broken)
    if method == "POST" and path == "/checkout/preview":
        if (
            isinstance(body, dict)
            and type(body.get("quantity")) is int
            and 1 <= body["quantity"] <= 50
        ):
            for product in PRODUCTS:
                if body.get("productId") == product["id"]:
                    return 200, quote(product["price"] * body["quantity"], broken)
        return 422, {"error": "invalid cart"}
    return 404, {"error": "not found"}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_bytes(self, status, data, content_type):
        self.send_response(status)
        self.send_header("Content-Type", content_type + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        self.wfile.write(data)

    def handle_request(self):
        if self.headers.get("Host") not in [
            f"{host}:{self.server.server_port}" for host in ("127.0.0.1", "localhost")
        ]:
            return self.send_error(400)
        uri = self.path
        if self.command == "GET" and uri == "/":
            page = (ROOT / "DevGuardPro.html").read_text(encoding="utf-8")
            page = page.replace("const hosted = false;", "const hosted = true;", 1)
            return self.send_bytes(200, page.encode(), "text/html")
        broken = self.server.broken
        for prefix, mode in [("/v1/", True), ("/v2/", False)]:
            if uri.startswith(prefix):
                uri = uri[len(prefix) - 1 :]
                broken = mode
                break
        body = None
        if self.command == "POST":
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size <= 65536:
                    return self.send_error(413)
                body = json.loads(self.rfile.read(size))
            except (ValueError, RecursionError):
                return self.send_error(400)
        status, payload = dispatch(self.command, uri, body, broken)
        self.send_bytes(status, json.dumps(payload).encode(), "application/json")

    do_GET = do_POST = handle_request


@contextmanager
def local_app(port=0, broken=False):
    with ThreadingHTTPServer(("127.0.0.1", port), Handler) as server:
        server.broken = broken
        thread = threading.Thread(target=server.serve_forever, args=(0.05,), daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            thread.join()


def serve(port, launch):
    with local_app(port) as base:
        print("DevGuard Pro    " + base + "/", flush=True)
        if launch:
            webbrowser.open(base + "/")
        try:
            threading.Event().wait()
        except KeyboardInterrupt:
            return 0
