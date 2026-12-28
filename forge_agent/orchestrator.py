"""Forge Agent Orchestrator Loop using google-genai SDK + tool calling + live thinking."""

import os
from google import genai
from google.genai import types

from memory_store import MemoryStore
from router import ToolRouter
from tool_registry import get_gemini_tools

MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
SYSTEM_PROMPT = (
    "You are Forge Agent, a fast, careful engineering assistant. "
    "Use the provided tools when you need to inspect files, run commands, fetch URLs, "
    "or save/search persistent memory. Verify results before answering concisely."
)


class ForgeOrchestrator:
    def __init__(self, api_key: str | None = None, db_path: str = "forge_memory.db", max_steps: int = 8):
        key = api_key or os.environ.get("GEMINI_API_KEY") or os.environ.get("AI_KEY_1")
        if not key:
            raise RuntimeError("Set GEMINI_API_KEY or AI_KEY_1 in environment.")
        self.client = genai.Client(api_key=key)
        self.memory = MemoryStore(db_path=db_path)
        self.router = ToolRouter(self.memory)
        self.max_steps = max_steps

    def run(self, user_prompt: str, session_id: str = "default", on_event=None) -> str:
        """Run the tool-calling loop until the model emits a final text response."""
        emit = on_event or (lambda kind, data: None)
        state = self.memory.load_session(session_id)
        contents = [types.Content(role="user", parts=[types.Part.from_text(text=user_prompt)])]

        config = types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            tools=get_gemini_tools(),
            thinking_config=types.ThinkingConfig(include_thoughts=True),
            temperature=0.3,
        )

        final_answer = ""
        for _step in range(self.max_steps):
            response = self.client.models.generate_content(
                model=MODEL,
                contents=contents,
                config=config,
            )
            cand = response.candidates[0] if response.candidates else None
            if not cand or not cand.content:
                break

            contents.append(cand.content)
            fn_calls = []

            for part in cand.content.parts or []:
                if getattr(part, "function_call", None):
                    fn_calls.append(part.function_call)
                elif getattr(part, "text", None):
                    if getattr(part, "thought", False):
                        emit("thinking", part.text)
                    else:
                        final_answer += part.text
                        emit("answer", part.text)

            if not fn_calls:
                break

            tool_parts = []
            for fc in fn_calls:
                name = fc.name
                args = dict(fc.args) if fc.args else {}
                emit("tool_call", {"name": name, "args": args})
                result = self.router.dispatch(name, args)
                emit("tool_result", {"name": name, "result": result})
                tool_parts.append(
                    types.Part.from_function_response(name=name, response=result)
                )

            contents.append(types.Content(role="user", parts=tool_parts))

        # Persist compact session metadata
        state["turns"] = state.get("turns", 0) + 1
        state.setdefault("messages", []).append({"role": "user", "text": user_prompt[:500]})
        state["messages"].append({"role": "assistant", "text": final_answer[:1000]})
        state["messages"] = state["messages"][-20:]
        self.memory.save_session(session_id, state)

        return final_answer.strip()


if __name__ == "__main__":
    def _printer(kind, data):
        if kind == "thinking":
            print(f"[THINK] {data}")
        elif kind == "tool_call":
            print(f"[TOOL ->] {data['name']}({data['args']})")
        elif kind == "tool_result":
            print(f"[TOOL <-] {data['name']}: ok={data['result'].get('ok')}")
        elif kind == "answer":
            print(data, end="", flush=True)

    agent = ForgeOrchestrator()
    prompt = input("Forge> ").strip()
    if prompt:
        agent.run(prompt, on_event=_printer)
        print()
