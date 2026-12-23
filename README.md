# blood-mcp

An MCP server written in [Blood](https://github.com/anomalyco/blood), a programming language first released in December 2026. As far as I can tell, it's the first one.

It speaks the MCP stdio transport: `initialize`, `ping`, `tools/list`, and `tools/call`. One tool so far:

- `check_agents_md` scores an `AGENTS.md` file out of 100 and lists what an agent would miss. Pass `text` to score inline, or `path` to read a file from disk. One of the two is required.

## Why

Blood functions declare the services they use. The tool handler declares `needs { std.sys.Fs }`, so what it can touch is in the signature, checked by the compiler. Tests swap in an in-memory file system and an in-memory stdin/stdout instead of mocking them, and property tests are built into the language.

## Install the toolchain

Blood is a pre-alpha compiler. Linux x86-64 needs glibc 2.27+, Clang 16+, and an AVX2 CPU (Intel Haswell / AMD Zen or newer); macOS needs 15+ on Apple Silicon with the Xcode Command Line Tools.

```sh
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh && sh install.sh
export PATH="$HOME/.blood/bin:$PATH"
blood --version   # this repo was last built with blood 0.0.19
```

## Build

```sh
blood build -o blood-mcp
```

Then point any MCP client at the binary over stdio. The compiled server is about 300K.

By default `blood build` targets `x86-64-v3` (AVX2/BMI2) on Linux x86-64, so the binary will not run on CPUs older than Haswell/Zen. To build for baseline x86-64:

```sh
BLOOD_CPU=generic blood build -o blood-mcp
```

## Path root

`path` arguments are resolved relative to a root directory and may not leave it: absolute paths and `..` segments that climb above the root are refused with a tool error (`isError: true`). Symlinks are not resolved, so a symlink inside the root can still point outside it.

The root is the server's working directory. Set `BLOOD_MCP_ROOT=/some/dir` in the server's environment to use a different directory. MCP hosts choose the working directory they launch servers with, so set `BLOOD_MCP_ROOT` when you want the tool to read a specific project.

`text` takes precedence over `path` when it is non-empty.

## Protocol notes

- Advertises MCP `2025-06-18`. If a client asks for `2024-11-05` the server answers with that; any other requested version gets `2025-06-18`.
- JSON-RPC batches are not accepted (they were removed in `2025-06-18`); a batch gets `-32600`.
- Requests with a string or integer `id` are answered with that `id` echoed verbatim. Messages without an `id` are notifications and never get a reply.
- Unknown tools, missing or wrongly typed arguments, and calls with neither `path` nor non-empty `text` are JSON-RPC `-32602` errors. Unreadable or escaping paths are tool results with `isError: true`.
- Every response is built from typed structs and serialized with `std.json.encode`, so non-ASCII and control characters in client input come back correctly escaped.

## Test

```sh
blood test
```

22 tests: protocol handling (ids, notifications, error codes, version negotiation), a property test that checks the score equals the sum of the sections present, the stdin framing loop fed through an in-memory stdio (including a multibyte character split across a 4096-byte read and an invalid UTF-8 line), path confinement, and file reads through the in-memory file system. Also verified against the MCP Inspector CLI and the official Python MCP SDK client.

## Limitations

Blood is early pre-alpha with no backward compatibility before 1.0, so this will break. The scorer matches whole words against a small keyword list; it does not understand the file. A file can score 100 and still be wrong. Stdio transport only, no HTTP, no resources or prompts yet.
