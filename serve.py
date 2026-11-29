#!/usr/bin/env python3
"""
Battlegrounds Strategy Canvas ローカル起動用サーバー（標準ライブラリのみ・Node不要）。
- 静的ファイルの配信（ES Modules / JSON 適切な MIME タイプ対応）
- /api/img-proxy エンドポイント（PNG書き出し時の外部カード画像CORS回避＆ローカルキャッシュ）
- /api/latest-power-log エンドポイント（ローカルPC内の最新 Power.log 自動検出＆ストリーミング配信）
"""

import argparse
import glob
import hashlib
import http.server
import json
import mimetypes
import os
import socket
import socketserver
import sys
import urllib.error
import urllib.parse
import urllib.request
import webbrowser

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
IMG_CACHE_DIR = os.path.join(ROOT_DIR, ".cache", "images")
ALLOWED_IMAGE_PREFIX = "https://art.hearthstonejson.com/"

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("application/json", ".json")
mimetypes.add_type("text/css", ".css")


def find_latest_power_log():
    """環境変数または Windows / macOS の標準インストール先から最新の Power.log を自動検出する"""
    candidate_dirs = []
    env_dir = os.environ.get("HEARTHSTONE_LOG_DIR")
    if env_dir:
        candidate_dirs.append(os.path.expanduser(env_dir))

    if os.name == "nt":
        candidate_dirs.extend([
            r"C:\Program Files (x86)\Hearthstone\Logs",
            r"C:\Program Files\Hearthstone\Logs",
        ])
    elif sys.platform == "darwin":
        candidate_dirs.extend([
            "/Applications/Hearthstone/Logs",
            os.path.expanduser("~/Library/Preferences/Blizzard/Hearthstone/Logs"),
        ])
    else:
        candidate_dirs.extend([
            r"C:\Program Files (x86)\Hearthstone\Logs",
            "/Applications/Hearthstone/Logs",
        ])

    logs = []
    for base_dir in candidate_dirs:
        if not base_dir:
            continue
        logs.extend(glob.glob(os.path.join(base_dir, "Hearthstone_*", "Power.log")))
        direct_log = os.path.join(base_dir, "Power.log")
        if os.path.isfile(direct_log):
            logs.append(direct_log)

    valid_logs = [p for p in logs if os.path.isfile(p) and os.path.getsize(p) > 0]
    if not valid_logs:
        return None
    return max(valid_logs, key=os.path.getmtime)


class StrategyCanvasHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT_DIR, **kwargs)

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/img-proxy":
            self._handle_image_proxy(parsed.query)
            return
        if parsed.path == "/api/latest-power-log":
            self._handle_latest_power_log(parsed.query)
            return
        if parsed.path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        super().do_GET()

    def _send_json(self, obj: dict, status: int = 200):
        raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _handle_latest_power_log(self, query_str: str):
        qs = urllib.parse.parse_qs(query_str)
        meta_only = (qs.get("meta") or [""])[0] == "1"
        latest = find_latest_power_log()

        if meta_only:
            if not latest:
                self._send_json({"found": False})
                return
            parent_folder = os.path.basename(os.path.dirname(latest))
            display_label = (
                f"{parent_folder}/Power.log" if parent_folder else os.path.basename(latest)
            )
            self._send_json({
                "found": True,
                "label": display_label,
                "size": os.path.getsize(latest),
                "mtime": int(os.path.getmtime(latest)),
            })
            return

        if not latest or not os.path.isfile(latest):
            self._send_json({"error": "PC内に Power.log が見つかりませんでした"}, status=404)
            return

        try:
            file_size = os.path.getsize(latest)
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(file_size))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            with open(latest, "rb") as f:
                remaining = file_size
                while remaining > 0:
                    chunk = f.read(min(1024 * 1024, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:
            self.send_error(500, str(e))

    def _handle_image_proxy(self, query_str: str):
        qs = urllib.parse.parse_qs(query_str)
        target_url = (qs.get("url") or [""])[0]
        if not target_url.startswith(ALLOWED_IMAGE_PREFIX):
            self.send_error(403, "Forbidden image host")
            return

        os.makedirs(IMG_CACHE_DIR, exist_ok=True)
        ext = ".jpg" if target_url.lower().endswith(".jpg") else ".png"
        content_type = "image/jpeg" if ext == ".jpg" else "image/png"
        cache_name = hashlib.sha256(target_url.encode("utf-8")).hexdigest() + ext
        cache_path = os.path.join(IMG_CACHE_DIR, cache_name)

        if os.path.isfile(cache_path):
            with open(cache_path, "rb") as f:
                data = f.read()
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "public, max-age=86400")
            self.end_headers()
            self.wfile.write(data)
            return

        try:
            req = urllib.request.Request(
                target_url,
                headers={"User-Agent": "Mozilla/5.0 (BG-Strategy-Canvas/1.0)"},
            )
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = resp.read()
                resp_ct = resp.headers.get("Content-Type") or content_type
            with open(cache_path, "wb") as f:
                f.write(data)

            self.send_response(200)
            self.send_header("Content-Type", resp_ct)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "public, max-age=86400")
            self.end_headers()
            self.wfile.write(data)
        except urllib.error.HTTPError as e:
            self.send_error(e.code, str(e))
        except Exception as e:
            self.send_error(502, str(e))

    def log_message(self, fmt, *args):
        first = str(args[0]) if args else ""
        if "/api/img-proxy" in first:
            return
        if sys.stderr is not None:
            super().log_message(fmt, *args)


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


def find_available_port(preferred: int) -> int:
    for port in range(preferred, preferred + 25):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(("127.0.0.1", port)) != 0:
                return port
    return preferred


def main():
    if sys.stdout is None:
        sys.stdout = open(os.devnull, "w", encoding="utf-8")
    elif hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if sys.stderr is None:
        sys.stderr = open(os.devnull, "w", encoding="utf-8")

    parser = argparse.ArgumentParser(description="Battlegrounds Strategy Canvas ローカルサーバー")
    parser.add_argument("--port", type=int, default=8765, help="待受ポート番号 (デフォルト: 8765)")
    parser.add_argument("--no-open", action="store_true", help="ブラウザを自動で開かない")
    args = parser.parse_args()

    port = find_available_port(args.port)
    url = f"http://127.0.0.1:{port}/"

    server = ThreadingHTTPServer(("127.0.0.1", port), StrategyCanvasHandler)
    print("====================================================")
    print("  Battlegrounds Strategy Canvas 起動完了")
    print(f"  URL: {url}")
    print("  終了するには Ctrl+C を押してください")
    print("====================================================")

    if not args.no_open:
        webbrowser.open(url)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nサーバーを停止しました。")
        server.server_close()


if __name__ == "__main__":
    main()
