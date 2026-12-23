# MCP Registry and releases

This repository ships a [server.json](../server.json) metadata file for the [official MCP Registry](https://modelcontextprotocol.io/registry/about). There is no npm or PyPI package: you build `blood-mcp` from source (see [README](../README.md#run-the-demo)) or attach prebuilt binaries from a GitHub release.

## GitHub repository settings (once public)

Suggested **About** fields on GitHub:

- **Description:** Stdio MCP server in Blood: AGENTS.md scoring plus check, guide, show, and test for your Blood project.
- **Website:** [https://modelcontextprotocol.io/](https://modelcontextprotocol.io/)
- **Topics:** `mcp`, `blood`, `agents`, `model-context-protocol`, `agents-md`

## GitHub release (optional)

1. Set the same version in `package.blood`, `SERVER_VERSION` in `main.blood`, the server identity line in `SPEC-CONFORMANCE.md`, and `server.json`, then tag `v` plus that version (for example `0.3.0` → tag `v0.3.0`).
2. Commit, push, and create an annotated tag:

   ```sh
   git tag -a v0.3.0 -m "v0.3.0"
   git push origin v0.3.0
   ```

3. The [release workflow](../.github/workflows/release.yml) builds Linux x86-64 and macOS arm64 binaries and uploads them to the GitHub release.

4. Edit release notes to remind users to set `BLOOD_MCP_ROOT` and put `blood` on `PATH` (see [clients.md](clients.md)).

## Publish to the MCP Registry (optional)

After the repository is **public** and you own the GitHub namespace:

1. Install the registry publisher tooling from the [registry quickstart](https://modelcontextprotocol.io/registry/quickstart).
2. Validate `server.json` against the schema linked in that file.
3. Authenticate with GitHub as documented for registry publishing.
4. Publish; update `server.json` when you cut a new release.

Until you add a `packages` entry (for example MCPB or release artifacts), the registry listing is primarily **discovery metadata** plus `websiteUrl` pointing at build instructions. That matches servers distributed as source or release tarballs.