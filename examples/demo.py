"""Run the AGENTS.md tutorial against the native MCP server over stdio."""

import json
import os
from pathlib import Path
from subprocess import PIPE, Popen


ROOT = Path(__file__).resolve().parents[1]


def request(server, request_id, method, params):
    message = {"jsonrpc": "2.0", "method": method, "params": params}
    if request_id is not None:
        message["id"] = request_id
    print(json.dumps(message), file=server.stdin, flush=True)
    if request_id is None:
        return
    reply = json.loads(server.stdout.readline())
    if reply.get("id") != request_id or "error" in reply:
        raise RuntimeError(reply)
    return reply["result"]


def call(server, request_id, name, arguments, expected):
    result = request(server, request_id, "tools/call", {"name": name, "arguments": arguments})
    text = result["content"][0]["text"]
    print(text)
    if result["isError"] or any(fragment not in text for fragment in expected):
        raise RuntimeError(f"{name}: expected {expected}, got {result}")


def main():
    before = (ROOT / "examples/before.md").read_text(encoding="utf-8")
    after = (ROOT / "examples/after.md").read_text(encoding="utf-8")
    vague = after.replace("`blood test`", "the tests")

    with Popen(
        [ROOT / "blood-mcp"], stdin=PIPE, stdout=PIPE, encoding="utf-8",
        env={**os.environ, "BLOOD_MCP_ROOT": str(ROOT)},
    ) as server:
        request(server, 1, "initialize", {
            "protocolVersion": "2025-06-18",
            "capabilities": {},
            "clientInfo": {"name": "agents-md-demo", "version": "1"},
        })
        request(server, None, "notifications/initialized", {})
        tools = request(server, 2, "tools/list", {})["tools"]
        print("Available tools:", ", ".join(tool["name"] for tool in tools))
        print("\n1. Check the original file.")
        call(server, 3, "check_agents_md", {"path": "examples/before.md"},
             ["40/100", "tests mentioned without a code example"])
        print("2. Add the build and test commands and review guidance.")
        call(server, 4, "compare_agents_md", {"before": before, "after": after},
             ["40/100 -> 100/100", "resolved: tests mentioned without a code example"])
        print("3. Replace `blood test` with 'the tests'.")
        call(server, 5, "compare_agents_md", {"before": after, "after": vague},
             ["100/100 -> 100/100", "new: tests mentioned without a code example"])
    if server.returncode:
        raise SystemExit(server.returncode)


if __name__ == "__main__":
    main()
