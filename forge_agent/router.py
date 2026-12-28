"""Pure branching router dispatching tool calls to client, sandbox, or server."""

import atomic_tools
from client_handlers import handle_client_tool
from memory_store import MemoryStore
from tool_registry import get_target


class ToolRouter:
    def __init__(self, memory: MemoryStore):
        self.memory = memory

    def dispatch(self, name: str, args: dict) -> dict:
        args = args or {}
        target = get_target(name)

        if target == "client":
            return handle_client_tool(name, args)

        if target == "sandbox":
            if name == "bash":
                return atomic_tools.bash(**args)
            if name == "read_file":
                return atomic_tools.read_file(**args)
            if name == "write_file":
                return atomic_tools.write_file(**args)
            if name == "list_dir":
                return atomic_tools.list_dir(**args)

        if target == "server":
            if name == "http_get":
                return atomic_tools.http_get(**args)
            if name == "memory_save":
                return self.memory.save_memory(**args)
            if name == "memory_search":
                return self.memory.search_memory(**args)

        return {"ok": False, "error": f"Unrouted tool: {name}"}
