"""High-leverage building tools for Forge Agent (100% Python stdlib, zero new deps)."""

import ast
import os
import re
import shutil
import subprocess
import zipfile
from pathlib import Path

from atomic_tools import WORKSPACE_ROOT, _safe_path

SNAPSHOT_DIR = ".forge_snapshots"
SKIP_DIRS = {".git", "node_modules", "__pycache__", ".venv", "venv", SNAPSHOT_DIR}


def run_tests(command: str = "", path: str = ".", timeout: int = 60) -> dict:
    """Auto-detect and run pytest, unittest, or npm test and return pass/fail summary."""
    try:
        cwd = _safe_path(path)
        if not cwd.is_dir():
            return {"ok": False, "error": f"Not a directory: {path}"}
        cmd = (command or "").strip()
        if not cmd:
            if (cwd / "package.json").is_file() and shutil.which("npm"):
                cmd = "npm test -- --watchAll=false"
            elif shutil.which("pytest"):
                cmd = "pytest -q"
            else:
                cmd = "python3 -m unittest discover"
        proc = subprocess.run(
            cmd,
            shell=True,
            cwd=str(cwd),
            capture_output=True,
            text=True,
            timeout=max(5, min(int(timeout), 120)),
        )
        return {
            "ok": proc.returncode == 0,
            "command": cmd,
            "exit_code": proc.returncode,
            "stdout": proc.stdout[-12000:],
            "stderr": proc.stderr[-8000:],
        }
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": f"Tests timed out after {timeout}s"}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def symbol_outline(path: str) -> dict:
    """Extract classes, functions, and line numbers using AST (Python) or regex (JS/TS)."""
    try:
        p = _safe_path(path)
        if not p.is_file():
            return {"ok": False, "error": f"File not found: {path}"}
        text = p.read_text(encoding="utf-8", errors="replace")
        ext = p.suffix.lower()
        symbols = []

        if ext == ".py":
            tree = ast.parse(text, filename=path)
            for node in tree.body:
                if isinstance(node, ast.ClassDef):
                    methods = [n.name for n in node.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]
                    symbols.append({"kind": "class", "name": node.name, "line": node.lineno, "methods": methods})
                elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    args = [a.arg for a in node.args.args]
                    symbols.append({"kind": "function", "name": node.name, "line": node.lineno, "args": args})
            return {"ok": True, "path": path, "language": "python", "symbols": symbols}

        if ext in (".js", ".mjs", ".cjs", ".ts", ".jsx", ".tsx"):
            patterns = [
                ("class", re.compile(r"^\s*(?:export\s+)?class\s+([A-Za-z0-9_$]+)")),
                ("function", re.compile(r"^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_$]+)")),
                ("arrow", re.compile(r"^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z0-9_$]+)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>")),
            ]
            for lineno, line in enumerate(text.splitlines(), 1):
                for kind, pat in patterns:
                    m = pat.search(line)
                    if m:
                        symbols.append({"kind": kind, "name": m.group(1), "line": lineno})
                        break
            return {"ok": True, "path": path, "language": "javascript", "symbols": symbols}

        return {"ok": False, "error": f"Unsupported extension for outline: {ext or '(none)'}"}
    except Exception as exc:
        return {"ok": False, "path": path, "error": str(exc)}


def snapshot_file(path: str) -> dict:
    """Save a backup copy of a file under .forge_snapshots/ before risky edits."""
    try:
        p = _safe_path(path)
        if not p.is_file():
            return {"ok": False, "error": f"File not found: {path}"}
        rel = p.relative_to(WORKSPACE_ROOT)
        snap = (WORKSPACE_ROOT / SNAPSHOT_DIR / rel).resolve()
        snap.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, snap)
        return {"ok": True, "path": str(rel), "snapshot": str(snap.relative_to(WORKSPACE_ROOT))}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def undo_edit(path: str) -> dict:
    """Restore a file from its last .forge_snapshots/ backup."""
    try:
        p = _safe_path(path)
        rel = p.relative_to(WORKSPACE_ROOT)
        snap = (WORKSPACE_ROOT / SNAPSHOT_DIR / rel).resolve()
        if not snap.is_file():
            return {"ok": False, "error": f"No snapshot found for: {path}"}
        p.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(snap, p)
        return {"ok": True, "restored": str(rel), "bytes": p.stat().st_size}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def package_zip(source_dir: str = ".", output_zip: str = "project.zip") -> dict:
    """Bundle a workspace directory into a zip archive, skipping vendor/build/git dirs."""
    try:
        src = _safe_path(source_dir)
        out = _safe_path(output_zip)
        if not src.is_dir():
            return {"ok": False, "error": f"Not a directory: {source_dir}"}
        out.parent.mkdir(parents=True, exist_ok=True)
        count = 0
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
            for dirpath, dirnames, filenames in os.walk(src):
                dirnames[:] = [d for d in sorted(dirnames) if d not in SKIP_DIRS]
                for fn in sorted(filenames):
                    full = Path(dirpath) / fn
                    if full.resolve() == out:
                        continue
                    zf.write(full, arcname=str(full.relative_to(src)))
                    count += 1
        return {"ok": True, "zip": str(out.relative_to(WORKSPACE_ROOT)), "files": count, "bytes": out.stat().st_size}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def extract_zip(zip_path: str, dest_dir: str = ".") -> dict:
    """Safely extract a zip archive inside the workspace (blocks zip-slip paths)."""
    try:
        zp = _safe_path(zip_path)
        dst = _safe_path(dest_dir)
        if not zp.is_file():
            return {"ok": False, "error": f"Zip not found: {zip_path}"}
        dst.mkdir(parents=True, exist_ok=True)
        extracted = []
        with zipfile.ZipFile(zp, "r") as zf:
            for member in zf.infolist():
                target = (dst / member.filename).resolve()
                if dst not in target.parents and target != dst:
                    return {"ok": False, "error": f"Blocked unsafe zip entry: {member.filename}"}
            zf.extractall(dst)
            extracted = [m.filename for m in zf.infolist()][:100]
        return {"ok": True, "dest": dest_dir, "count": len(extracted), "files": extracted}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


_TEMPLATES = {
    "web": {
        "index.html": "<!doctype html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"utf-8\">\n  <meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n  <title>Forge App</title>\n  <link rel=\"stylesheet\" href=\"styles.css\">\n</head>\n<body>\n  <main id=\"app\"><h1>Hello Forge</h1></main>\n  <script src=\"app.js\"></script>\n</body>\n</html>\n",
        "styles.css": "* { box-sizing: border-box; }\nbody { margin: 0; font-family: system-ui, sans-serif; padding: 2rem; background: #0f172a; color: #f8fafc; }\n",
        "app.js": "console.log('Forge web app ready');\n",
    },
    "python_cli": {
        "main.py": "def greet(name: str) -> str:\n    return f'Hello, {name}!'\n\nif __name__ == '__main__':\n    print(greet('Forge'))\n",
        "test_main.py": "import unittest\nfrom main import greet\n\nclass TestMain(unittest.TestCase):\n    def test_greet(self):\n        self.assertEqual(greet('World'), 'Hello, World!')\n\nif __name__ == '__main__':\n    unittest.main()\n",
        "requirements.txt": "",
    },
    "node_api": {
        "package.json": "{\n  \"name\": \"forge-api\",\n  \"version\": \"1.0.0\",\n  \"main\": \"server.js\",\n  \"scripts\": { \"start\": \"node server.js\" }\n}\n",
        "server.js": "const http = require('http');\nconst port = process.env.PORT || 3000;\nhttp.createServer((req, res) => {\n  res.writeHead(200, { 'Content-Type': 'application/json' });\n  res.end(JSON.stringify({ ok: true, url: req.url }));\n}).listen(port, () => console.log('Listening on ' + port));\n",
    },
}


def scaffold_project(template: str, target_dir: str = ".") -> dict:
    """Create a starter multi-file project ('web', 'python_cli', or 'node_api')."""
    tpl = _TEMPLATES.get((template or "").strip().lower())
    if not tpl:
        return {"ok": False, "error": f"Unknown template: {template}. Use: {', '.join(_TEMPLATES)}"}
    try:
        root = _safe_path(target_dir)
        created = []
        for rel, content in tpl.items():
            fp = (root / rel).resolve()
            fp.parent.mkdir(parents=True, exist_ok=True)
            fp.write_text(content, encoding="utf-8")
            created.append(str(fp.relative_to(WORKSPACE_ROOT)))
        return {"ok": True, "template": template, "files": created}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def git_checkpoint(message: str) -> dict:
    """Stage tracked/untracked workspace changes and create a local git commit checkpoint."""
    msg = (message or "").strip()
    if not msg:
        return {"ok": False, "error": "commit message required"}
    try:
        add = subprocess.run(["git", "add", "-A"], cwd=str(WORKSPACE_ROOT), capture_output=True, text=True, timeout=15)
        if add.returncode != 0:
            return {"ok": False, "error": add.stderr.strip() or "git add failed"}
        cm = subprocess.run(["git", "commit", "-m", msg], cwd=str(WORKSPACE_ROOT), capture_output=True, text=True, timeout=15)
        return {
            "ok": cm.returncode == 0,
            "stdout": cm.stdout.strip()[:4000],
            "stderr": cm.stderr.strip()[:4000],
        }
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def install_deps(manager: str, packages: str, timeout: int = 90) -> dict:
    """Install dependencies via pip or npm with strict timeout and concise output."""
    mgr = (manager or "").strip().lower()
    pkgs = (packages or "").strip()
    if not pkgs:
        return {"ok": False, "error": "packages string required"}
    if not re.match(r"^[A-Za-z0-9._\-\s@/~=><,\[\]]+$", pkgs):
        return {"ok": False, "error": "Invalid characters in packages string"}
    if mgr == "pip":
        cmd = ["python3", "-m", "pip", "install", "--quiet", *pkgs.split()]
    elif mgr == "npm":
        cmd = ["npm", "install", "--no-audit", "--no-fund", *pkgs.split()]
    else:
        return {"ok": False, "error": "manager must be 'pip' or 'npm'"}
    try:
        proc = subprocess.run(
            cmd,
            cwd=str(WORKSPACE_ROOT),
            capture_output=True,
            text=True,
            timeout=max(10, min(int(timeout), 180)),
        )
        return {
            "ok": proc.returncode == 0,
            "manager": mgr,
            "packages": pkgs,
            "stdout": proc.stdout[-4000:],
            "stderr": proc.stderr[-4000:],
        }
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": f"{mgr} install timed out after {timeout}s"}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}
