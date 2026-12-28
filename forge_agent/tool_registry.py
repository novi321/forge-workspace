"""Tool registry + pure JSON/dict schemas for Gemini function calling."""

TOOL_TARGETS = {
    "bash": "sandbox",
    "read_file": "sandbox",
    "read_file_lines": "sandbox",
    "write_file": "sandbox",
    "edit_file": "sandbox",
    "delete_file": "sandbox",
    "list_dir": "sandbox",
    "find_files": "sandbox",
    "grep_search": "sandbox",
    "python_eval": "sandbox",
    "check_syntax": "sandbox",
    "git_status_diff": "sandbox",
    "run_tests": "sandbox",
    "symbol_outline": "sandbox",
    "snapshot_file": "sandbox",
    "undo_edit": "sandbox",
    "package_zip": "sandbox",
    "extract_zip": "sandbox",
    "scaffold_project": "sandbox",
    "git_checkpoint": "sandbox",
    "install_deps": "sandbox",
    "http_get": "server",
    "fetch_webpage": "server",
    "web_search": "server",
    "memory_save": "server",
    "memory_search": "server",
    "client_notify": "client",
    "client_open_preview": "client",
}

TOOL_SCHEMAS = [
    {
        "name": "bash",
        "description": "Run a shell command inside the workspace sandbox and return stdout, stderr, and exit code.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "command": {"type": "STRING", "description": "Shell command to execute."},
                "timeout": {"type": "INTEGER", "description": "Timeout in seconds (default 20)."},
            },
            "required": ["command"],
        },
    },
    {
        "name": "read_file",
        "description": "Read a UTF-8 text file inside the workspace.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "path": {"type": "STRING", "description": "Relative path to the file."},
            },
            "required": ["path"],
        },
    },
    {
        "name": "read_file_lines",
        "description": "Read a numbered slice of lines from a file inside the workspace.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "path": {"type": "STRING", "description": "Relative path to the file."},
                "start_line": {"type": "INTEGER", "description": "1-indexed start line (default 1)."},
                "end_line": {"type": "INTEGER", "description": "1-indexed end line (default 120)."},
            },
            "required": ["path"],
        },
    },
    {
        "name": "write_file",
        "description": "Write UTF-8 content to a file inside the workspace (creates parent dirs).",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "path": {"type": "STRING", "description": "Relative path to write."},
                "content": {"type": "STRING", "description": "Text content to write."},
            },
            "required": ["path", "content"],
        },
    },
    {
        "name": "edit_file",
        "description": "Surgically replace an exact target snippet inside a file without rewriting the whole file.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "path": {"type": "STRING", "description": "Relative path to edit."},
                "target": {"type": "STRING", "description": "Exact existing snippet to match."},
                "replacement": {"type": "STRING", "description": "New text to replace target with."},
                "replace_all": {"type": "BOOLEAN", "description": "Replace all occurrences (default false)."},
            },
            "required": ["path", "target", "replacement"],
        },
    },
    {
        "name": "delete_file",
        "description": "Delete a single file inside the workspace.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "path": {"type": "STRING", "description": "Relative path to delete."},
            },
            "required": ["path"],
        },
    },
    {
        "name": "list_dir",
        "description": "List files and directories inside a workspace path.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "path": {"type": "STRING", "description": "Relative directory path (default '.')."},
            },
        },
    },
    {
        "name": "find_files",
        "description": "Find files matching a glob pattern across the workspace (skips vendor/build dirs).",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "pattern": {"type": "STRING", "description": "Filename pattern like '*.py' or 'server.js'."},
                "path": {"type": "STRING", "description": "Starting directory (default '.')."},
                "max_results": {"type": "INTEGER", "description": "Max matches (default 100)."},
            },
        },
    },
    {
        "name": "grep_search",
        "description": "Search workspace files with a regex pattern and return path, line number, and snippet.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "pattern": {"type": "STRING", "description": "Regex or plain text to search for."},
                "path": {"type": "STRING", "description": "Directory or file to search (default '.')."},
                "case_sensitive": {"type": "BOOLEAN", "description": "Case sensitive match (default false)."},
                "max_results": {"type": "INTEGER", "description": "Max hits (default 60)."},
            },
            "required": ["pattern"],
        },
    },
    {
        "name": "python_eval",
        "description": "Run a Python 3 snippet for verified calculations, parsing, regex tests, or quick checks.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "code": {"type": "STRING", "description": "Python 3 code to execute."},
                "timeout": {"type": "INTEGER", "description": "Timeout in seconds (default 15)."},
            },
            "required": ["code"],
        },
    },
    {
        "name": "check_syntax",
        "description": "Validate syntax of a .py, .js, .json, or .xml file before finishing.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "path": {"type": "STRING", "description": "Relative path to check."},
            },
            "required": ["path"],
        },
    },
    {
        "name": "git_status_diff",
        "description": "Inspect read-only git status and optional git diff for self-review.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "include_diff": {"type": "BOOLEAN", "description": "Include diff text (default false)."},
            },
        },
    },
    {
        "name": "run_tests",
        "description": "Auto-detect and run pytest, unittest, or npm test and return pass/fail output.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "command": {"type": "STRING", "description": "Optional custom test command."},
                "path": {"type": "STRING", "description": "Directory to run tests in (default '.')."},
                "timeout": {"type": "INTEGER", "description": "Timeout in seconds (default 60)."},
            },
        },
    },
    {
        "name": "symbol_outline",
        "description": "List classes, functions, methods, and line numbers in a Python or JS/TS file.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "path": {"type": "STRING", "description": "Relative file path."},
            },
            "required": ["path"],
        },
    },
    {
        "name": "snapshot_file",
        "description": "Save a backup snapshot of a file before making risky edits.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "path": {"type": "STRING", "description": "Relative file path to back up."},
            },
            "required": ["path"],
        },
    },
    {
        "name": "undo_edit",
        "description": "Restore a file from its last saved snapshot backup.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "path": {"type": "STRING", "description": "Relative file path to restore."},
            },
            "required": ["path"],
        },
    },
    {
        "name": "package_zip",
        "description": "Bundle a workspace directory into a downloadable zip archive.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "source_dir": {"type": "STRING", "description": "Directory to zip (default '.')."},
                "output_zip": {"type": "STRING", "description": "Output zip filename (default 'project.zip')."},
            },
        },
    },
    {
        "name": "extract_zip",
        "description": "Safely extract a zip archive into a workspace directory.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "zip_path": {"type": "STRING", "description": "Relative path to zip archive."},
                "dest_dir": {"type": "STRING", "description": "Destination directory (default '.')."},
            },
            "required": ["zip_path"],
        },
    },
    {
        "name": "scaffold_project",
        "description": "Create a starter multi-file project ('web', 'python_cli', or 'node_api').",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "template": {"type": "STRING", "description": "Template name: web, python_cli, or node_api."},
                "target_dir": {"type": "STRING", "description": "Directory to create files in (default '.')."},
            },
            "required": ["template"],
        },
    },
    {
        "name": "git_checkpoint",
        "description": "Stage all workspace changes and create a local git commit checkpoint.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "message": {"type": "STRING", "description": "Short commit message."},
            },
            "required": ["message"],
        },
    },
    {
        "name": "install_deps",
        "description": "Install pip or npm packages with timeout and concise output.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "manager": {"type": "STRING", "description": "'pip' or 'npm'."},
                "packages": {"type": "STRING", "description": "Space-separated package names."},
                "timeout": {"type": "INTEGER", "description": "Timeout in seconds (default 90)."},
            },
            "required": ["manager", "packages"],
        },
    },
    {
        "name": "http_get",
        "description": "Perform a safe HTTP/HTTPS GET request and return raw status and body snippet.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "url": {"type": "STRING", "description": "Target http:// or https:// URL."},
            },
            "required": ["url"],
        },
    },
    {
        "name": "fetch_webpage",
        "description": "Fetch a webpage and strip HTML/scripts into clean readable text with its title.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "url": {"type": "STRING", "description": "Target http:// or https:// URL."},
            },
            "required": ["url"],
        },
    },
    {
        "name": "web_search",
        "description": "Search the web and return titles, URLs, and snippets (no API key needed).",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "query": {"type": "STRING", "description": "Search query."},
                "max_results": {"type": "INTEGER", "description": "Max results (default 6)."},
            },
            "required": ["query"],
        },
    },
    {
        "name": "memory_save",
        "description": "Save a persistent key-value memory note in SQLite.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "key": {"type": "STRING", "description": "Short unique memory key."},
                "value": {"type": "STRING", "description": "Fact or note to remember."},
                "tags": {"type": "STRING", "description": "Optional comma-separated tags."},
            },
            "required": ["key", "value"],
        },
    },
    {
        "name": "memory_search",
        "description": "Search persistent SQLite memories by keyword.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "query": {"type": "STRING", "description": "Search keyword (empty returns recent)."},
                "limit": {"type": "INTEGER", "description": "Max rows to return (default 10)."},
            },
        },
    },
    {
        "name": "client_notify",
        "description": "Show a short toast notification in the user's client UI.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "message": {"type": "STRING", "description": "Notification text."},
            },
            "required": ["message"],
        },
    },
    {
        "name": "client_open_preview",
        "description": "Ask the client UI to open a live HTML preview for a workspace file or URL.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "target": {"type": "STRING", "description": "Relative HTML file path or URL."},
            },
            "required": ["target"],
        },
    },
]


def get_target(tool_name: str) -> str:
    return TOOL_TARGETS.get(tool_name, "unknown")


def get_gemini_tools() -> list[dict]:
    """Return function_declarations wrapper accepted by google-genai."""
    return [{"function_declarations": TOOL_SCHEMAS}]
