"""Pure branching router dispatching tool calls to client, sandbox, or server."""

import atomic_tools
import build_tools
import pro_tools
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
            handlers = {
                "bash": atomic_tools.bash,
                "read_file": atomic_tools.read_file,
                "read_file_lines": pro_tools.read_file_lines,
                "write_file": atomic_tools.write_file,
                "edit_file": pro_tools.edit_file,
                "delete_file": "delete_file": pro_tools.delete_file,
                "list_dir": atomic_tools.list_dir,
                "find_files": pro_tools.find_files,
                "grep_search": pro_tools.grep_search,
                "python_eval": pro_tools.python_eval,
                "check_syntax": pro_tools.check_syntax,
                "git_status_diff": pro_tools.git_status_diff,
                "run_tests": build_tools.run_tests,
                "symbol_outline": build_tools.symbol_outline,
                "snapshot_file": build_tools.snapshot_file,
                "undo_edit": build_tools.undo_edit,
                "package_zip": build_tools.package_zip,
                "extract_zip": build_tools.extract_zip,
                "scaffold_project": build_tools.scaffold_project,
                "git_checkpoint": build_tools.git_checkpoint,
                "install_deps": build_tools.install_deps,
            }
            if name in handlers:
                return handlers[name](**args)

        if target == "server":
            if name == "http_get":
                return atomic_tools.http_get(**args)
            if name == "fetch_webpage":
                return pro_tools.fetch_webpage(**args)
            if name == "web_search":
                return pro_tools.web_search(**args)
            if name == "memory_save":
                return self.memory.save_memory(**args)
            if name == "memory_search":
                return self.memory.search_memory(**args)

        return {"ok": False, "error": f"Unrouted tool: {name}"}
