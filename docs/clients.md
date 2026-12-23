# Connect a local MCP client

[Build the server](../README.md#run-the-demo) once. From the checkout, `pwd` gives you the absolute path to the directory containing the `blood-mcp` binary. The executable and the project you review can live in different directories.

Use a trusted project for `BLOOD_MCP_ROOT`. The server rejects absolute paths and `..` escapes, but follows symlinks. Any readable UTF-8 file under the root can be scored. The root is a path filter, not a sandbox. Review requests before approving them in a client.

## Goose

Run `goose configure`. Select **Add Extension**, then **Command-Line Extension**. Name it `blood-mcp`. Enter the absolute path to the executable as the command, with no arguments. When prompted for environment variables, set `BLOOD_MCP_ROOT` to the absolute path of the project you want to review.

In Goose Desktop, use **Extensions > Add custom extension** with the same command and environment variable. See [Goose extension setup](https://github.com/aaif-goose/goose/blob/main/documentation/docs/getting-started/using-extensions.md).

## Claude Desktop

Add the server to `claude_desktop_config.json` (Settings > Developer > Edit Config):

```json
{
  "mcpServers": {
    "blood-mcp": {
      "command": "/absolute/path/to/blood-mcp/blood-mcp",
      "env": { "BLOOD_MCP_ROOT": "/absolute/path/to/project" }
    }
  }
}
```

## Cursor

Add the same entry to `.cursor/mcp.json` in the project (or `~/.cursor/mcp.json` for every project):

```json
{
  "mcpServers": {
    "blood-mcp": {
      "command": "/absolute/path/to/blood-mcp/blood-mcp",
      "env": { "BLOOD_MCP_ROOT": "${workspaceFolder}" }
    }
  }
}
```

## VS Code

Create `.vscode/mcp.json` in the workspace (or add to the user `mcp.json` through **MCP: Open User Configuration**):

```json
{
  "servers": {
    "blood-mcp": {
      "type": "stdio",
      "command": "/absolute/path/to/blood-mcp/blood-mcp",
      "env": { "BLOOD_MCP_ROOT": "${workspaceFolder}" }
    }
  }
}
```

## Copilot CLI

For the Copilot CLI, merge this entry into `~/.copilot/mcp-config.json` (or `$COPILOT_HOME/mcp-config.json` if set). Replace both absolute paths. Keep personal paths out of shared repository configuration.

```json
{
  "mcpServers": {
    "blood-mcp": {
      "type": "stdio",
      "command": "/absolute/path/to/blood-mcp/blood-mcp",
      "args": [],
      "env": { "BLOOD_MCP_ROOT": "/absolute/path/to/project" },
      "tools": ["check_agents_md", "compare_agents_md"]
    }
  }
}
```

See [Copilot CLI setup](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-mcp-servers) and the [VS Code configuration reference](https://code.visualstudio.com/docs/agents/reference/mcp-configuration). Other stdio clients need the same command and environment variable, but their configuration keys vary.

## Verify the connection

Start a fresh session and check that both tools appear. Try this prompt before reading any files:

> Call check_agents_md with the inline text "Run the tests." Show the result without editing anything.

Expect 20/100 and a finding about the missing code example. Then try:

> Call check_agents_md with path AGENTS.md. Compare the current text and a proposed revision with compare_agents_md. Show any new findings. Do not run commands or write files.

The checker returns findings, not the source file. For a comparison, supply both texts yourself or give the client separate permission to read the original. The server doesn't fetch a revision from Git.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| The binary appears to hang in a terminal | It waits for newline-delimited JSON on stdin. Run `python3 examples/demo.py` from the checkout to exercise it. |
| Inline checks work but a file can't be read | Set `BLOOD_MCP_ROOT` explicitly, restart the server and pass a relative path. Check permissions and UTF-8 encoding. |
| `isError: true` | The tool refused or couldn't read the path, or an argument was missing or of the wrong type. Read the text in `result.content`; it says which argument to fix. |
| JSON-RPC `-32602` | Check the tool name, and that `arguments` is an object. Under the 2026-07-28 revision, also that `_meta` carries `io.modelcontextprotocol/protocolVersion` and `io.modelcontextprotocol/clientCapabilities`. |
| JSON-RPC `-32022` | The per-request protocol version is not `2026-07-28`; `error.data.supported` lists what the server speaks. Clients on earlier revisions use `initialize` instead. |
| Only one tool appears | Rebuild the executable, confirm the configured path and reconnect the client to refresh discovery. |

## Protocol details

The server speaks the current MCP revision, [2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28), over stdio: every request carries its protocol version and client capabilities in `_meta`, `server/discover` reports `supportedVersions: ["2026-07-28"]`, every result carries `resultType` and `_meta["io.modelcontextprotocol/serverInfo"]`, and `server/discover` and `tools/list` carry `ttlMs`/`cacheScope` cache hints. `ping` and `initialize` are `-32601` under this revision, as the specification removed them.

Clients on the earlier handshake revisions still work: an `initialize` request negotiates `2025-11-25`, `2025-06-18`, or `2024-11-05` (a request for any other version gets `2025-11-25`), and `ping`, `tools/list`, and `tools/call` then answer in that revision's shape. `2025-03-26` is not offered because it requires JSON-RPC batching; a batch gets `-32600`.

Requests use string or integer IDs, echoed verbatim. Notifications have no ID and get no reply. Malformed JSON returns `-32700` with a null ID; unknown methods return `-32601`; an unknown `tools/list` cursor returns `-32602`. There are no resources, prompts or HTTP endpoints. [`SPEC-CONFORMANCE.md`](../SPEC-CONFORMANCE.md) has the requirement-by-requirement table.
