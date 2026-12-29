"""Forge Agent Orchestrator Loop with parallel racing, cooldown tracking, and multi-model fallback."""

from concurrent.futures import ThreadPoolExecutor, as_completed
import os
import threading
import time
from google import genai
from google.genai import types

from memory_store import MemoryStore
from router import ToolRouter
from tool_registry import get_gemini_tools

PRIMARY_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
_ENV_MODELS = [m.strip() for m in os.environ.get("GEMINI_MODELS", "").split(",") if m.strip()]
FALLBACK_MODELS = list(dict.fromkeys(
    _ENV_MODELS or [PRIMARY_MODEL, "gemini-2.5-flash", "gemini-2.0-flash"]
))
MODEL = FALLBACK_MODELS[0]
COOLDOWN_SECONDS = 45.0
RACE_WIDTH = 3

_COOLDOWN: dict[tuple[str, str], float] = {}
_LOCK = threading.Lock()

SYSTEM_PROMPT = (
    "You are Forge Agent, a fast, careful engineering assistant. "
    "Use the provided tools when you need to inspect files, run commands, fetch URLs, "
    "or save/search persistent memory. Verify results before answering concisely."
)


def _collect_keys(primary_key: str | None = None) -> list[str]:
    candidates = [
        primary_key or "",
        os.environ.get("GEMINI_API_KEY", ""),
        os.environ.get("AI_KEY_1", ""),
        os.environ.get("AI_KEY_2", ""),
        os.environ.get("AI_KEY_3", ""),
        os.environ.get("AI_KEY_4", ""),
        os.environ.get("AI_KEY_5", ""),
        os.environ.get("AI_KEY_6", ""),
    ]
    seen = set()
    out = []
    for k in candidates:
        k = (k or "").strip()
        if k and k not in seen:
            seen.add(k)
            out.append(k)
    return out


def _is_ready(key: str, model: str) -> bool:
    with _LOCK:
        until = _COOLDOWN.get((key, model), 0.0)
    return time.monotonic() >= until


def _mark_cooldown(key: str, model: str, seconds: float = COOLDOWN_SECONDS) -> None:
    with _LOCK:
        _COOLDOWN[(key, model)] = time.monotonic() + seconds


def _clear_cooldown(key: str, model: str) -> None:
    with _LOCK:
        _COOLDOWN.pop((key, model), None)


def _ordered_ready_pairs(keys: list[str], models: list[str]) -> list[tuple[str, str]]:
    """Build (key, model) pairs prioritizing ready slots across diverse models first."""
    ready = []
    cooling = []
    # Interleave models across keys so a race immediately spans different models & accounts
    max_len = max(len(keys), len(models))
    pairs = []
    for m_idx, model in enumerate(models):
        for k_idx, key in enumerate(keys):
            pairs.append((k_idx + m_idx * 1000, keys[(k_idx + m_idx) % len(keys)], model))
    # Sort so each batch mixes models & keys
    interleaved = []
    for k_idx in range(len(keys)):
        for m_idx in range(len(models)):
            interleaved.append((keys[(k_idx + m_idx) % len(keys)], models[m_idx]))
    # Deduplicate preserving order
    seen = set()
    for pair in interleaved:
        if pair in seen:
            continue
        seen.add(pair)
        if _is_ready(pair[0], pair[1]):
            ready.append(pair)
        else:
            cooling.append(pair)
    return ready if ready else cooling


class ForgeOrchestrator:
    def __init__(self, api_key: str | None = None, db_path: str = "forge_memory.db", max_steps: int = 8):
        self.keys = _collect_keys(api_key)
        if not self.keys:
            raise RuntimeError("Set GEMINI_API_KEY or AI_KEY_1..AI_KEY_6 in environment.")
        self.models = list(FALLBACK_MODELS)
        self._clients = {k: genai.Client(api_key=k) for k in self.keys}
        self.client = self._clients[self.keys[0]]
        self.memory = MemoryStore(db_path=db_path)
        self.router = ToolRouter(self.memory)
        self.max_steps = max_steps

    def _generate_ready_wins(self, contents, config):
        """Race up to RACE_WIDTH ready (key, model) pairs concurrently; first response wins."""
        pairs = _ordered_ready_pairs(self.keys, self.models)
        last_err = None

        def _call(pair: tuple[str, str]):
            k, m = pair
            return pair, self._clients[k].models.generate_content(
                model=m,
                contents=contents,
                config=config,
            )

        for i in range(0, len(pairs), RACE_WIDTH):
            batch = pairs[i:i + RACE_WIDTH]
            pool = ThreadPoolExecutor(max_workers=len(batch))
            try:
                fut_to_pair = {pool.submit(_call, p): p for p in batch}
                for fut in as_completed(fut_to_pair):
                    pair = fut_to_pair[fut]
                    try:
                        (win_k, win_m), resp = fut.result()
                        _clear_cooldown(win_k, win_m)
                        pool.shutdown(wait=False, cancel_futures=True)
                        return resp
                    except Exception as exc:
                        last_err = exc
                        msg = str(exc)
                        if any(code in msg for code in ("503", "UNAVAILABLE", "429", "RESOURCE_EXHAUSTED", "404")):
                            _mark_cooldown(pair[0], pair[1], COOLDOWN_SECONDS)
            finally:
                pool.shutdown(wait=False, cancel_futures=True)

        raise last_err or RuntimeError("All AI keys and fallback models are temporarily unavailable.")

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
            response = self._generate_ready_wins(contents=contents, config=config)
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