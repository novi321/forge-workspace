"""Pure-code client tool handlers (emit structured UI actions for any frontend)."""


def handle_client_tool(name: str, args: dict) -> dict:
    if name == "client_notify":
        return {
            "ok": True,
            "ui_event": "notify",
            "message": str(args.get("message", "")),
        }
    if name == "client_open_preview":
        return {
            "ok": True,
            "ui_event": "open_preview",
            "target": str(args.get("target", "")),
        }
    return {"ok": False, "error": f"Unknown client tool: {name}"}
