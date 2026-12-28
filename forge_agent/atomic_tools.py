"""Atomic tools built purely on Python stdlib (subprocess, os, urllib, pathlib)."""

import ipaddress
import os
import subprocess
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

WORKSPACE_ROOT = Path(os.environ.get("FORGE_WORKSPACE", ".")).resolve()


def _safe_path(rel_path: str) -> Path:
    target = (WORKSPACE_ROOT / (rel_path or ".")).resolve()
    if WORKSPACE_ROOT not in target.parents and target != WORKSPACE_ROOT:
        raise ValueError(f"Path escapes workspace root: {rel_path}")
    return target


def bash(command: str, timeout: int = 20) -> dict:
    try:
        proc = subprocess.run(
            command,
            shell=True,
            cwd=str(WORKSPACE_ROOT),
            capture_output=True,
            text=True,
            timeout=max(1, min(int(timeout), 60)),
        )
        return {
            "ok": proc.returncode == 0,
            "exit_code": proc.returncode,
            "stdout": proc.stdout[-12000:],
            "stderr": proc.stderr[-8000:],
        }
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": f"Command timed out after {timeout}s"}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def read_file(path: str) -> dict:
    try:
        p = _safe_path(path)
        if not p.is_file():
            return {"ok": False, "error": f"File not found: {path}"}
        text = p.read_text(encoding="utf-8", errors="replace")
        return {"ok": True, "path": path, "bytes": p.stat().st_size, "content": text[:20000]}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def write_file(path: str, content: str) -> dict:
    try:
        p = _safe_path(path)
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content, encoding="utf-8")
        return {"ok": True, "path": path, "bytes": p.stat().st_size}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def list_dir(path: str = ".") -> dict:
    try:
        p = _safe_path(path)
        if not p.is_dir():
            return {"ok": False, "error": f"Not a directory: {path}"}
        entries = []
        for child in sorted(p.iterdir()):
            entries.append({
                "name": child.name,
                "type": "dir" if child.is_dir() else "file",
                "size": child.stat().st_size if child.is_file() else 0,
            })
        return {"ok": True, "path": path, "entries": entries[:200]}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def _is_private_host(hostname: str) -> bool:
    h = (hostname or "").lower()
    if not h or h in ("localhost", "::1", "0.0.0.0") or h.endswith((".local", ".internal")):
        return True
    try:
        ip = ipaddress.ip_address(h)
        return ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved
    except ValueError:
        return False


def http_get(url: str, timeout: int = 12) -> dict:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in ("http", "https"):
        return {"ok": False, "error": "Only http/https URLs are allowed"}
    if _is_private_host(parsed.hostname or ""):
        return {"ok": False, "error": "Private or local host blocked"}
    req = urllib.request.Request(url, headers={"User-Agent": "ForgeAgent/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read(60000).decode("utf-8", errors="replace")
            return {
                "ok": 200 <= resp.status < 400,
                "status": resp.status,
                "url": resp.geturl(),
                "body": body[:20000],
            }
    except urllib.error.HTTPError as exc:
        return {"ok": False, "status": exc.code, "error": str(exc)}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}
