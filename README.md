# blood-mcp

An MCP server written in [Blood](https://github.com/anomalyco/blood), a programming language first released in December 2026. As far as I can tell, it's the first one.

It speaks the MCP stdio transport: `initialize`, `ping`, `tools/list`, and `tools/call`. One tool so far:

- `check_agents_md` scores an `AGENTS.md` file out of 100 and lists what an agent would miss. Pass a `path` to read from disk, or `text` to score inline.

## Why

Blood functions declare the services they use. The tool handler declares `needs { std.sys.Fs }`, so what it can touch is in the signature, checked by the compiler. Tests swap in an in-memory file system instead of mocking one, and property tests are built into the language.

## Run

```sh
blood build -o blood-mcp
```

Then point any MCP client at the binary over stdio. The compiled server is about 200K.

## Test

```sh
blood test
```

9 tests, including protocol handling, a property test on the scorer, and file reads through the in-memory file system. Verified against the official Python MCP SDK client: initialize, list tools, and call the tool all work.

## Limitations

Blood is early pre-alpha with no backward compatibility before 1.0, so this will break. The scorer does keyword checks, not understanding. A file can score 100 and still be wrong. Stdio transport only, no HTTP, no resources or prompts yet.
