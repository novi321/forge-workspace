"""High-leverage pro tools for Forge Agent (100% Python stdlib, zero new deps)."""

import html
import json
import os
import py_compile
import re
import shutil
import subprocess
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

from atomic_tools import WORKSPACE_ROOT, _is_private_host, _safe_path

SKIP_DIRS = {".git", "node_modules", "__pycache__", ".venv", "venv", "dist", "build"}


def read_file_lines(path: str, start_line: int = 1, end_line: int = 120) -> dict:
    """Read a numbered slice of lines from a file so the model edits precisely."""
    try:
        p = _safe_path(path)
        if not p.is_file():
            return {"ok": False, "error": f"File not found: {path}"}
        lines = p.read_text(encoding="utf-8", errors="replace").splitlines()
        total = len(lines)
        s = max(1, int(start_line))
        e = min(total, max(s, int(end_line)))
        numbered = [f"{i}: {lines[i - 1]}" for i in range(s, e + 1)]
        return {
            "ok": True,
            "path": path,
            "start_line": s,
            "end_line": e,
            "total_lines": total,
            "content": "\n".join(numbered)[:20000],
        }
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def edit_file(path: str, target: str, replacement: str, replace_all: bool = False) -> dict:
    """Surgical find-and-replace edit so large files are never rewritten blindly."""
    try:
        p = _safe_path(path)
        if not p.is_file():
            return {"ok": False, "error": f"File not found: {path}"}
        if not target:
            return {"ok": False, "error": "target text cannot be empty"}
        text = p.read_text(encoding="utf-8", errors="replace")
        count = text.count(target)
        if count == 0:
            return {"ok": False, "error": "target snippet not found in file"}
        if count > 1 and not replace_all:
            return {
                "ok": False,
                "error": f"target appears {count} times; provide more context or set replace_all=true",
            }
        updated = text.replace(target, replacement) if replace_all else text.replace(target, replacement, 1)
        p.write_text(updated, encoding="utf-8")
        return {"ok": True, "path": path, "replacements": count if replace_all else 1}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def delete_file(path: str) -> dict:
    """Delete a single file inside the workspace (never directories)."""
    try:
        p = _safe_path(path)
        if p == WORKSPACE_ROOT:
            return {"ok": False, "error": "Refusing to delete workspace root"}
        if not p.is_file():
            return {"ok": False, "error": f"File not found: {path}"}
        p.unlink()
        return {"ok": True, "deleted": path}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def find_files(pattern: str = "*", path: str = ".", max_results: int = 100) -> dict:
    """Glob search for files inside the workspace, skipping build/vendor dirs."""
    try:
        root = _safe_path(path)
        if not root.is_dir():
            return {"ok": False, "error": f"Not a directory: {path}"}
        matches = []
        limit = max(1, min(int(max_results), 300))
        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = [d for d in sorted(dirnames) if d not in SKIP_DIRS]
            for fn in sorted(filenames):
                full = Path(dirpath) / fn
                rel = str(full.relative_to(WORKSPACE_ROOT))
                if full.match(pattern) or fn.lower() == pattern.lower():
                    matches.append(rel)
                    if len(matches) >= limit:
                        return {"ok": True, "pattern": pattern, "matches": matches, "truncated": True}
        return {"ok": True, "pattern": pattern, "matches": matches, "truncated": False}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def grep_search(pattern: str, path: str = ".", case_sensitive: bool = False, max_results: int = 60) -> dict:
    """Regex search across UTF-8 workspace files returning path, line number, and snippet."""
    try:
        root = _safe_path(path)
        flags = 0 if case_sensitive else re.IGNORECASE
        regex = re.compile(pattern, flags)
        hits = []
        limit = max(1, min(int(max_results), 200))
        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = [d for d in sorted(dirnames) if d not in SKIP_DIRS]
            for fn in sorted(filenames):
                full = Path(dirpath) / fn
                try:
                    if full.stat().st_size > 1_000_000:
                        continue
                    text = full.read_text(encoding="utf-8", errors="ignore")
                except Exception:
                    continue
                rel = str(full.relative_to(WORKSPACE_ROOT))
                for lineno, line in enumerate(text.splitlines(), 1):
                    if regex.search(line):
                        hits.append({"path": rel, "line": lineno, "text": line.strip()[:200]})
                        if len(hits) >= limit:
                            return {"ok": True, "pattern": pattern, "hits": hits, "truncated": True}
        return {"ok": True, "pattern": pattern, "hits": hits, "truncated": False}
    except re.error as exc:
        return {"ok": False, "error": f"Invalid regex: {exc}"}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def python_eval(code: str, timeout: int = 15) -> dict:
    """Run a Python snippet inside the workspace for verified math, parsing, and tests."""
    try:
        proc = subprocess.run(
            ["python3", "-c", code],
            cwd=str(WORKSPACE_ROOT),
            capture_output=True,
            text=True,
            timeout=max(1, min(int(timeout), 30)),
        )
        return {
            "ok": proc.returncode == 0,
            "exit_code": proc.returncode,
            "stdout": proc.stdout[-12000:],
            "stderr": proc.stderr[-8000:],
        }
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": f"Python execution timed out after {timeout}s"}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def check_syntax(path: str) -> dict:
    """Validate syntax for .py, .js, .json, or .xml files before delivering."""
    try:
        p = _safe_path(path)
        if not p.is_file():
            return {"ok": False, "error": f"File not found: {path}"}
        ext = p.suffix.lower()
        if ext == ".py":
            py_compile.compile(str(p), doraise=True)
            return {"ok": True, "path": path, "checker": "py_compile"}
        if ext == ".json":
            json.loads(p.read_text(encoding="utf-8"))
            return {"ok": True, "path": path, "checker": "json"}
        if ext == ".xml":
            ET.fromstring(p.read_text(encoding="utf-8"))
            return {"ok": True, "path": path, "checker": "xml"}
        if ext in (".js", ".mjs", ".cjs"):
            node = shutil.which("node")
            if not node:
                return {"ok": False, "error": "node runtime not available in environment"}
            proc = subprocess.run([node, "--check", str(p)], capture_output=True, text=True, timeout=10)
            return {
                "ok": proc.returncode == 0,
                "path": path,
                "checker": "node --check",
                "stderr": proc.stderr[-4000:],
            }
        return {"ok": False, "error": f"No syntax checker for extension: {ext or '(none)'}"}
    except Exception as exc:
        return {"ok": False, "path": path, "error": str(exc)}


def _strip_html(raw: str) -> str:
    cleaned = re.sub(r"(?is)<(script|style|noscript|svg).*?>.*?</\1>", " ", raw)
    cleaned = re.sub(r"(?s)<[^>]+>", " ", cleaned)
    cleaned = html.unescape(cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def fetch_webpage(url: str, timeout: int = 12) -> dict:
    """Fetch an HTTP/HTTPS page and return clean readable text (HTML stripped)."""
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in ("http", "https"):
        return {"ok": False, "error": "Only http/https URLs are allowed"}
    if _is_private_host(parsed.hostname or ""):
        return {"ok": False, "error": "Private or local host blocked"}
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "Mozilla/5.0 (compatible; ForgeAgent/1.0)"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read(250_000).decode("utf-8", errors="replace")
            title_match = re.search(r"(?is)<title[^>]*>(.*?)</title>", raw)
            title = _strip_html(title_match.group(1))[:160] if title_match else ""
            text = _strip_html(raw)[:16000]
            return {"ok": True, "url": resp.geturl(), "status": resp.status, "title": title, "text": text}
    except urllib.error.HTTPError as exc:
        return {"ok": False, "status": exc.code, "error": str(exc)}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def web_search(query: str, max_results: int = 6) -> dict:
    """Search the web via DuckDuckGo HTML endpoint (no API key required)."""
    q = (query or "").strip()
    if not q:
        return {"ok": False, "error": "query required"}
    url = "https://html.duckduckgo.com/html/?q=" + urllib.parse.quote_plus(q)
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "Mozilla/5.0 (compatible; ForgeAgent/1.0)"},
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            raw = resp.read(250_000).decode("utf-8", errors="replace")
        links = re.findall(
            r'(?is)<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>(.*?)</a>',
            raw,
        )
        snippets = re.findall(
            r'(?is)<a[^>]*class="result__snippet"[^>]*>(.*?)</a>|<div[^>]*class="result__snippet"[^>]*>(.*?)</div>',
            raw,
        )
        results = []
        limit = max(1, min(int(max_results), 10))
        for idx, (href, title_html) in enumerate(links[:limit]):
            real_url = html.unescape(href)
            if "uddg=" in real_url:
                qs = urllib.parse.parse_qs(urllib.parse.urlparse(real_url).query)
                if qs.get("uddg"):
                    real_url = qs["uddg"][0]
            snip = ""
            if idx < len(snippets):
                snip = _strip_html(snippets[idx][0] or snippets[idx][1])
            results.append({"title": _strip_html(title_html), "url": real_url, "snippet": snip[:300]})
        return {"ok": True, "query": q, "results": results}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def git_status_diff(include_diff: bool = False) -> dict:
    """Return read-only git status and optional compact diff for self-review."""
    try:
        st = subprocess.run(
            ["git", "status", "--short"],
            cwd=str(WORKSPACE_ROOT),
            capture_output=True,
            text=True,
            timeout=10,
        )
        if st.returncode != 0:
            return {"ok": False, "error": st.stderr.strip() or "Not a git repository"}
        out = {"ok": True, "status": st.stdout.strip()}
        if include_diff:
            df = subprocess.run(
                ["git", "diff", "--no-color"],
                cwd=str(WORKSPACE_ROOT),
                capture_output=True,
                text=True,
                timeout=10,
            )
            out["diff"] = df.stdout[:12000]
        return out
    except Exception as exc:
        return {"ok": False, "error": str(exc)}
