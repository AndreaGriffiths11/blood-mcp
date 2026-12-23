# Security

blood-mcp runs locally on your machine. It reads UTF-8 files under `BLOOD_MCP_ROOT`, scores AGENTS.md-style instructions, and can invoke the `blood` compiler on that project for `blood_*` tools. It does not call the network as an MCP server.

## Reporting a vulnerability

If you believe you have found a security issue, please **do not** open a public issue with exploit details.

1. Use [GitHub private vulnerability reporting](https://github.com/AndreaGriffiths11/blood-mcp/security/advisories/new) for this repository (available once the repository is public), or
2. Email **andreagriffiths11@gmail.com** with a concise description, steps to reproduce, and impact.

We will acknowledge receipt and work toward a fix on a reasonable timeline. Coordinated disclosure is appreciated.

## Threat model (short)

- **Path confinement:** Tool inputs are resolved relative to `BLOOD_MCP_ROOT`; absolute paths and `..` escapes above the root are rejected. Symlinks are followed; treat the root as a trust boundary.
- **`blood_test`:** Runs project tests via the installed compiler. Only enable this tool in clients when you trust the codebase under the root.
- **AGENTS.md tools:** Heuristic scoring only; they do not execute instructions from the file.

See [docs/clients.md](docs/clients.md) and [README.md](README.md) for client setup and compiler tools.