"""CI smoke test with the official Python MCP SDK.

Runs against a built blood-mcp binary in both protocol eras the SDK speaks:
  auto   -> server/discover, 2026-07-28 (stateless)
  legacy -> initialize handshake, 2025-11-25

Also checks, on the raw stdio wire, that a notification gets no reply.

    python tools/smoke/smoke.py ./blood-mcp
"""
import asyncio
import json
import subprocess
import sys

from mcp import Client, StdioServerParameters
from mcp.shared.exceptions import MCPError

GOOD = "# P\n\n## Setup\n\n```sh\nmake\n```\n\n## Test\n\nRun `make test`\n\n## Style\n\nlint, one commit per fix\n"


def check(cond, label):
    print(("ok   " if cond else "FAIL ") + label)
    if not cond:
        raise SystemExit(1)


async def exercise(binary, mode, expected_version):
    print(f"--- mode={mode}")
    async with Client(StdioServerParameters(command=binary, cwd="."), mode=mode) as c:
        check(c.protocol_version == expected_version, f"negotiated {c.protocol_version}")
        check(c.server_info is not None and c.server_info.name == "blood-mcp", "serverInfo.name")

        tools = await c.list_tools()
        check([t.name for t in tools.tools] == ["check_agents_md", "compare_agents_md", "blood_check", "blood_show", "blood_guide", "blood_test"], "tools/list names every tool in order")
        tool = tools.tools[0]
        check(tool.annotations is not None and tool.annotations.read_only_hint is True, "readOnlyHint true")
        check(tool.input_schema.get("type") == "object", "inputSchema is an object schema")

        r = await c.call_tool("check_agents_md", {"text": GOOD})
        check(not r.is_error and "100/100" in r.content[0].text, "valid call scores 100/100")
        check(r.structured_content == {"score": 100, "lines": 15, "headings": 4, "findings": []}, "structuredContent matches")

        try:
            await c.call_tool("nope", {})
            check(False, "unknown tool raises")
        except MCPError as e:
            check(e.code == -32602, f"unknown tool is -32602 ({e.message})")

        r = await c.call_tool("check_agents_md", {"text": 123})
        check(r.is_error and r.content[0].text.startswith("Invalid arguments"), "wrong-typed argument is a tool error")

        r = await c.call_tool("check_agents_md", {"path": "docs/résumé-😀.md"})
        check(r.is_error and "résumé-😀" in r.content[0].text, "non-ASCII path is answered, not a crash")

        r = await c.call_tool("check_agents_md", {"path": "/etc/passwd"})
        check(r.is_error and "inside the server root" in r.content[0].text, "absolute path refused")

        r = await c.call_tool("check_agents_md", {"text": "é" * 70000})
        check(not r.is_error, "140 KB multibyte text answered")


def raw_notification_check(binary):
    print("--- raw stdio")
    lines = [
        json.dumps({"jsonrpc": "2.0", "method": "notifications/initialized"}),
        json.dumps({"jsonrpc": "2.0", "method": "ping"}),
        json.dumps({"jsonrpc": "2.0", "id": 1, "method": "ping"}),
    ]
    p = subprocess.run([binary], input=("\n".join(lines) + "\n").encode(), capture_output=True, timeout=20)
    out = [l for l in p.stdout.decode().split("\n") if l.strip()]
    check(p.returncode == 0, "server exits 0 on EOF")
    check(len(out) == 1, f"notifications get no reply ({len(out)} line(s) on stdout)")
    check(json.loads(out[0]) == {"jsonrpc": "2.0", "id": 1, "result": {}}, "the request after them is answered")


def main():
    binary = sys.argv[1] if len(sys.argv) > 1 else "./blood-mcp"
    asyncio.run(exercise(binary, "auto", "2026-07-28"))
    asyncio.run(exercise(binary, "legacy", "2025-11-25"))
    raw_notification_check(binary)
    print("smoke: all checks passed")


if __name__ == "__main__":
    main()
