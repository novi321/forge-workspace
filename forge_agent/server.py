"""Zero-dependency HTTP API server for Forge Python Agent (stdlib http.server)."""

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from orchestrator import MODEL, ForgeOrchestrator
from team_orchestrator import CoderTeam, load_api_keys


class ForgeHandler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, payload: dict) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()
        self.wfile.write(raw)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length") or "0")
        if length <= 0:
            return {}
        return json.loads(self.rfile.read(length).decode("utf-8"))

    def do_OPTIONS(self) -> None:
        self._send_json(200, {"ok": True})

    def do_GET(self) -> None:
        if self.path in ("/", "/health", "/api/health"):
            try:
                key_count = len(load_api_keys())
            except Exception:
                key_count = 0
            return self._send_json(200, {"ok": True, "model": MODEL, "keys": key_count})
        self._send_json(404, {"ok": False, "error": "Not found"})

    def do_POST(self) -> None:
        try:
            body = self._read_json()
        except Exception as exc:
            return self._send_json(400, {"ok": False, "error": f"Invalid JSON: {exc}"})

        if self.path == "/api/agent":
            prompt = str(body.get("prompt") or body.get("message") or "").strip()
            session_id = str(body.get("session_id") or "default")
            if not prompt:
                return self._send_json(400, {"ok": False, "error": "prompt required"})
            events = []
            try:
                agent = ForgeOrchestrator()
                answer = agent.run(
                    prompt,
                    session_id=session_id,
                    on_event=lambda k, d: events.append({"type": k, "data": d}),
                )
                return self._send_json(200, {"ok": True, "answer": answer, "events": events})
            except Exception as exc:
                return self._send_json(502, {"ok": False, "error": str(exc)})

        if self.path == "/api/team":
            task = str(body.get("task") or body.get("prompt") or "").strip()
            session_id = str(body.get("session_id") or "team")
            if not task:
                return self._send_json(400, {"ok": False, "error": "task required"})
            events = []
            try:
                team = CoderTeam()
                result = team.build(
                    task,
                    session_id=session_id,
                    on_event=lambda r, k, d: events.append({"role": r, "type": k, "data": d}),
                )
                result["ok"] = True
                result["events"] = events
                return self._send_json(200, result)
            except Exception as exc:
                return self._send_json(502, {"ok": False, "error": str(exc)})

        self._send_json(404, {"ok": False, "error": "Not found"})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "10000"))
    server = ThreadingHTTPServer(("0.0.0.0", port), ForgeHandler)
    print(f"Forge Agent API live on port {port} (model={MODEL})")
    server.serve_forever()
