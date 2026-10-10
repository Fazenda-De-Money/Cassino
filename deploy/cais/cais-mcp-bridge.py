#!/usr/bin/env python3
"""Bridge Stdio <-> HTTPS JSON-RPC 2.0 para o servidor MCP do CAIS com guardrail read-only."""

import json
import os
import pathlib
import ssl
import stat
import sys
import urllib.error
import urllib.request

DEFAULT_MCP_URL = "https://cais.in100tiva.com/mcp"
DEFAULT_TOKEN_FILE = os.path.expanduser("~/.config/core-zero/cais.token")
READ_ONLY_TOOLS = frozenset({
    "list_apps",
    "get_app",
    "get_deploy_logs",
    "get_app_runtime_logs",
    "list_databases",
    "get_host_health",
    "list_integrations",
})


def scrub_text(text: str, token: str) -> str:
    if token and token in text:
        return text.replace(token, "[REDACTED]")
    return text


def load_token() -> str:
    env_tok = os.environ.get("CAIS_API_TOKEN", "").strip()
    if env_tok:
        return env_tok
    token_path = pathlib.Path(os.environ.get("CAIS_TOKEN_FILE", DEFAULT_TOKEN_FILE)).expanduser()
    if not token_path.is_file():
        raise RuntimeError(f"arquivo de token ausente: {token_path}")
    mode = stat.S_IMODE(token_path.stat().st_mode)
    if mode & 0o077:
        raise RuntimeError(f"permissao insegura no arquivo de token ({oct(mode)}); esperado <= 0600")
    token = token_path.read_text(encoding="utf-8").strip()
    if not token:
        raise RuntimeError(f"arquivo de token vazio: {token_path}")
    return token


def check_tool_policy(tool_name: str, read_only: bool, allow_dangerous_wire: bool) -> tuple[bool, str]:
    if tool_name == "connect_database" and not allow_dangerous_wire:
        return False, "connect_database bloqueado (wire_to_app injeta postgres superuser; use Alternativa B)"
    if read_only and tool_name not in READ_ONLY_TOOLS:
        return False, f"tool '{tool_name}' bloqueada pelo guardrail read-only local (CAIS_MCP_READ_ONLY=true)"
    return True, ""


def forward_mcp(url: str, token: str, payload: dict, timeout_secs: float) -> dict:
    if not url.startswith("https://"):
        raise RuntimeError("CAIS_MCP_URL deve usar HTTPS com validacao TLS estrita")
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "core-zero-t02-cais-mcp-bridge/1.0",
        },
        method="POST",
    )
    ctx = ssl.create_default_context()
    try:
        with urllib.request.urlopen(req, timeout=timeout_secs, context=ctx) as resp:
            return json.loads(resp.read().decode("utf-8", errors="replace"))
    except urllib.error.HTTPError as exc:
        body = scrub_text(exc.read().decode("utf-8", errors="replace"), token)
        return {"jsonrpc": "2.0", "id": payload.get("id"), "error": {"code": -32001, "message": f"HTTP {exc.code}: {body}"}}
    except Exception as exc:
        return {"jsonrpc": "2.0", "id": payload.get("id"), "error": {"code": -32000, "message": scrub_text(str(exc), token)}}


def read_stdio_message() -> tuple[dict | None, bool]:
    first = sys.stdin.buffer.readline()
    if not first:
        return None, False
    text = first.decode("utf-8", errors="replace")
    if text.lower().startswith("content-length:"):
        length = int(text.split(":", 1)[1].strip())
        while True:
            hdr = sys.stdin.buffer.readline()
            if not hdr or hdr in (b"\r\n", b"\n"):
                break
        raw = sys.stdin.buffer.read(length)
        return json.loads(raw.decode("utf-8")), True
    while text.strip() == "":
        nxt = sys.stdin.buffer.readline()
        if not nxt:
            return None, False
        text = nxt.decode("utf-8", errors="replace")
    return json.loads(text), False


def write_stdio_message(obj: dict, framed: bool) -> None:
    raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
    if framed:
        sys.stdout.buffer.write(f"Content-Length: {len(raw)}\r\n\r\n".encode("ascii") + raw)
    else:
        sys.stdout.buffer.write(raw + b"\n")
    sys.stdout.buffer.flush()


def main() -> int:
    url = os.environ.get("CAIS_MCP_URL", DEFAULT_MCP_URL).strip()
    timeout_secs = float(os.environ.get("CAIS_TIMEOUT_SECS", "15"))
    read_only = os.environ.get("CAIS_MCP_READ_ONLY", "true").strip().lower() != "false"
    allow_wire = os.environ.get("CAIS_ALLOW_DANGEROUS_WIRE", "false").strip().lower() == "true"

    while True:
        try:
            msg, framed = read_stdio_message()
        except Exception as exc:
            write_stdio_message({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": f"JSON invalido: {exc}"}}, False)
            continue
        if msg is None:
            return 0
        method = msg.get("method", "")
        msg_id = msg.get("id")
        if method == "tools/call":
            tool_name = ((msg.get("params") or {}).get("name")) or ""
            allowed, reason = check_tool_policy(tool_name, read_only, allow_wire)
            if not allowed:
                if msg_id is not None:
                    write_stdio_message({"jsonrpc": "2.0", "id": msg_id, "error": {"code": -32003, "message": reason}}, framed)
                continue
        try:
            token = load_token()
            resp = forward_mcp(url, token, msg, timeout_secs)
        except Exception as exc:
            resp = {"jsonrpc": "2.0", "id": msg_id, "error": {"code": -32002, "message": str(exc)}}
        if msg_id is not None:
            write_stdio_message(resp, framed)


if __name__ == "__main__":
    raise SystemExit(main())
