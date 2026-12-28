"""Tool registry + pure JSON/dict schemas for Gemini function calling."""

TOOL_TARGETS = {
    "bash": "sandbox",
    "read_file": "sandbox",
    "write_file": "sandbox",
    "list_dir": "sandbox",
    "http_get": "server",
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
        "name": "http_get",
        "description": "Perform a safe HTTP/HTTPS GET request and return status and body snippet.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "url": {"type": "STRING", "description": "Target http:// or https:// URL."},
            },
            "required": ["url"],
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
