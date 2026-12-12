#!/usr/bin/env python3
"""Small, local-only Gaia gateway for Ollama discovery and chat.

This first milestone deliberately exposes inference, not shell execution or
arbitrary tool invocation. It uses only the Python standard library.
"""
from __future__ import annotations

import argparse
import json
import mimetypes
import shutil
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
LLM_DIR = Path(__file__).resolve().parent
DEFAULT_OLLAMA = "http://127.0.0.1:11434"
MAX_BODY = 1_000_000


def http_json(url: str, payload: dict[str, Any] | None = None, timeout: int = 120) -> dict[str, Any]:
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        url, data=data, headers={"Content-Type": "application/json"} if data is not None else {}
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8"))


def runtime_inventory(ollama_url: str) -> dict[str, Any]:
    commands = {
        "ollama": shutil.which("ollama"),
        "codex": shutil.which("codex"),
        "python3": shutil.which("python3"),
        "git": shutil.which("git"),
    }
    result: dict[str, Any] = {
        "host": "OptiPlex",
        "commands": {name: {"available": bool(path), "path": path} for name, path in commands.items()},
        "ollama": {"available": False, "version": None, "error": None},
    }
    try:
        version = http_json(ollama_url.rstrip("/") + "/api/version", timeout=3)
        result["ollama"] = {"available": True, "version": version.get("version"), "error": None}
    except Exception as exc:  # service can be stopped while the binary remains installed
        result["ollama"]["error"] = str(exc)
    return result


class GatewayHandler(BaseHTTPRequestHandler):
    server_version = "GaiaLLMGateway/0.1"

    def log_message(self, fmt: str, *args: Any) -> None:
        print("[gaia-llm] " + (fmt % args))

    @property
    def ollama_url(self) -> str:
        return self.server.ollama_url  # type: ignore[attr-defined]

    def send_json(self, payload: Any, status: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        path = self.path.split("?", 1)[0]
        if path == "/api/health":
            self.send_json({"ok": True, "runtime": runtime_inventory(self.ollama_url)})
            return
        if path == "/api/models":
            try:
                data = http_json(self.ollama_url.rstrip("/") + "/api/tags", timeout=8)
                self.send_json({"ok": True, "models": data.get("models", [])})
            except Exception as exc:
                self.send_json({"ok": False, "error": str(exc), "models": []}, 503)
            return
        if path in ("/", "/llm", "/llm/", "/llm/index.html"):
            target = LLM_DIR / "index.html"
        elif path in ("/llm/models.json", "/llm/tools.json", "/llm/README.md", "/llm/ARCHITECTURE.md"):
            target = LLM_DIR / Path(path).name
        else:
            self.send_error(404, "Not found")
            return
        try:
            body = target.read_bytes()
        except OSError:
            self.send_error(404, "Not found")
            return
        content_type = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
        if content_type.startswith("text/") or content_type in ("application/javascript", "application/json"):
            content_type += "; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self) -> None:
        if self.path != "/api/chat":
            self.send_error(404, "Not found")
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 1 or length > MAX_BODY:
                self.send_json({"ok": False, "error": "Request body must be between 1 byte and 1 MB."}, 413)
                return
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            model = str(payload.get("model", "")).strip()
            messages = payload.get("messages")
            if not model or not isinstance(messages, list) or not messages:
                self.send_json({"ok": False, "error": "A model and non-empty messages array are required."}, 400)
                return
            if len(messages) > 40:
                self.send_json({"ok": False, "error": "Maximum 40 messages per request."}, 400)
                return
            safe_messages = []
            for item in messages:
                if not isinstance(item, dict) or item.get("role") not in ("system", "user", "assistant"):
                    self.send_json({"ok": False, "error": "Only system, user, and assistant messages are accepted."}, 400)
                    return
                content = str(item.get("content", ""))
                if len(content) > 30000:
                    self.send_json({"ok": False, "error": "A message exceeds the 30,000 character limit."}, 400)
                    return
                safe_messages.append({"role": item["role"], "content": content})
            available = http_json(self.ollama_url.rstrip("/") + "/api/tags", timeout=8).get("models", [])
            names = {item.get("name") for item in available}
            if model not in names:
                self.send_json({"ok": False, "error": "That model is not currently installed in Ollama."}, 400)
                return
            answer = http_json(
                self.ollama_url.rstrip("/") + "/api/chat",
                {"model": model, "messages": safe_messages, "stream": False},
                timeout=180,
            )
            self.send_json({"ok": True, "model": model, "message": answer.get("message", {})})
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", "replace")[:2000]
            self.send_json({"ok": False, "error": detail or str(exc)}, 502)
        except Exception as exc:
            self.send_json({"ok": False, "error": str(exc)}, 500)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the local Gaia LLM Workbench gateway.")
    parser.add_argument("--host", default="127.0.0.1", help="Bind address (default: loopback only).")
    parser.add_argument("--port", type=int, default=8788)
    parser.add_argument("--ollama", default=DEFAULT_OLLAMA, help="Ollama API base URL.")
    args = parser.parse_args()
    if args.host not in ("127.0.0.1", "localhost", "::1"):
        parser.error("Remote binding is disabled in this first milestone; use 127.0.0.1.")
    server = ThreadingHTTPServer((args.host, args.port), GatewayHandler)
    server.ollama_url = args.ollama  # type: ignore[attr-defined]
    print(f"Gaia LLM Workbench: http://{args.host}:{args.port}/")
    print(f"Ollama API: {args.ollama}")
    print("Safety: loopback only; model inference only; no shell/tool execution. Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping Gaia LLM Workbench.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
