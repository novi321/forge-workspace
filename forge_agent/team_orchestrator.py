"""Multi-agent coder crew (Architect -> Coder -> Reviewer) using AI_KEY_1..AI_KEY_5."""

import os
from orchestrator import ForgeOrchestrator


def load_api_keys() -> list[str]:
    """Collect unique API keys from GEMINI_API_KEY and AI_KEY_1..AI_KEY_5."""
    names = ["GEMINI_API_KEY", "AI_KEY_1", "AI_KEY_2", "AI_KEY_3", "AI_KEY_4", "AI_KEY_5"]
    keys = []
    for n in names:
        val = (os.environ.get(n) or "").strip()
        if val and val not in keys:
            keys.append(val)
    if not keys:
        raise RuntimeError("Set at least GEMINI_API_KEY or AI_KEY_1 in environment.")
    return keys


class CoderTeam:
    def __init__(self, db_path: str = "forge_memory.db"):
        keys = load_api_keys()
        # Distribute roles across available keys (round-robin if fewer than 3 keys)
        self.architect = ForgeOrchestrator(api_key=keys[0 % len(keys)], db_path=db_path, max_steps=4)
        self.coder = ForgeOrchestrator(api_key=keys[1 % len(keys)], db_path=db_path, max_steps=8)
        self.reviewer = ForgeOrchestrator(api_key=keys[2 % len(keys)], db_path=db_path, max_steps=6)
        self.key_count = len(keys)

    def build(self, task: str, session_id: str = "team", on_event=None) -> dict:
        emit = on_event or (lambda role, kind, data: None)

        plan = self.architect.run(
            f"ROLE: Senior Software Architect.\n"
            f"Create a concise, concrete implementation plan (file list + key functions) for:\n{task}",
            session_id=f"{session_id}_arch",
            on_event=lambda k, d: emit("architect", k, d),
        )

        implementation = self.coder.run(
            f"ROLE: Lead Software Engineer.\n"
            f"Implement this task using your workspace tools (write_file, read_file, list_dir, bash).\n"
            f"Task: {task}\n\nArchitect Plan:\n{plan}",
            session_id=f"{session_id}_coder",
            on_event=lambda k, d: emit("coder", k, d),
        )

        review = self.reviewer.run(
            f"ROLE: Code Reviewer & QA Engineer.\n"
            f"Inspect the workspace files with list_dir/read_file and run syntax checks with bash. "
            f"Fix any bugs directly with write_file, then summarize what passed.\n\n"
            f"Original Task: {task}\nCoder Summary:\n{implementation}",
            session_id=f"{session_id}_review",
            on_event=lambda k, d: emit("reviewer", k, d),
        )

        return {"keys_used": self.key_count, "plan": plan, "implementation": implementation, "review": review}


if __name__ == "__main__":
    def _log(role, kind, data):
        if kind == "tool_call":
            print(f"[{role.upper()} ->] {data['name']}({data['args']})")
        elif kind == "tool_result":
            print(f"[{role.upper()} <-] {data['name']}: ok={data['result'].get('ok')}")
        elif kind == "answer":
            print(data, end="", flush=True)

    team = CoderTeam()
    print(f"CoderTeam ready ({team.key_count} API key(s) loaded).")
    user_task = input("Build task> ").strip()
    if user_task:
        team.build(user_task, on_event=_log)
        print()
