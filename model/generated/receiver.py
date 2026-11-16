"""Local receiver for browser-driven SFX generation.

The Overchat page can reach the generator worker; a raw HTTP client from this
machine gets rate-limited. So the page does the generating and posts each WAV
here. This server also tells the page which jobs are still missing, which makes
the in-page driver restartable.
"""
import json
import time
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

DIR = Path(__file__).resolve().parent
OUT = DIR / "overchat"
PROMPTS = DIR / "prompts.json"
STATE = DIR / "page-status.json"
PORT = 8799

ALLOWED = {"https://overchat.ai", "https://www.overchat.ai"}


def pending_jobs():
    prompts = json.loads(PROMPTS.read_text(encoding="utf-8"))
    jobs = []
    for item in prompts:
        base = item["file"][:-4] if item["file"].lower().endswith(".wav") else item["file"]
        target = OUT / f"oc-{base}.wav"
        if target.exists() and target.stat().st_size > 10000:
            continue
        jobs.append({"name": base, "prompt": item["prompt"]})
    return jobs


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        print(f"{datetime.now():%H:%M:%S} {fmt % args}", flush=True)

    def _cors(self):
        origin = self.headers.get("Origin", "")
        self.send_header("Access-Control-Allow-Origin", origin if origin in ALLOWED else "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Vary", "Origin")

    def _json(self, payload, status=200):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        route = urlparse(self.path).path
        if route == "/jobs":
            self._json(pending_jobs())
        elif route == "/status":
            if STATE.exists():
                self._json(json.loads(STATE.read_text(encoding="utf-8")))
            else:
                self._json({"state": "none"})
        else:
            self._json({"error": "not found"}, 404)

    def do_POST(self):
        parsed = urlparse(self.path)
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length else b""

        if parsed.path == "/save":
            name = (parse_qs(parsed.query).get("name") or [""])[0]
            if not name or "/" in name or "\\" in name or ".." in name:
                return self._json({"error": "bad name"}, 400)
            OUT.mkdir(parents=True, exist_ok=True)
            target = OUT / f"oc-{name}.wav"
            target.write_bytes(body)
            with (DIR / "downloads.jsonl").open("a", encoding="utf-8") as fh:
                fh.write(json.dumps({"t": datetime.now().isoformat(timespec="seconds"), "name": name,
                                     "bytes": len(body), "head": body[:4].decode("latin1", "replace")}) + "\n")
            print(f"SAVED {name} ({len(body)} bytes)", flush=True)
            self._json({"saved": str(target), "bytes": len(body)})

        elif parsed.path == "/status":
            payload = json.loads(body.decode("utf-8")) if body else {}
            payload["updated"] = datetime.now().isoformat(timespec="seconds")
            STATE.write_text(json.dumps(payload, indent=1), encoding="utf-8")
            self._json({"ok": True})

        else:
            self._json({"error": "not found"}, 404)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    print(f"receiver on http://127.0.0.1:{PORT} -> {OUT}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
