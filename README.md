# blood-mcp

Review an [AGENTS.md](https://agents.md/) file and compare proposed edits from any [MCP](https://modelcontextprotocol.io/) client that supports stdio. The server is written in [Blood](https://github.com/anomalyco/blood). It runs locally and never executes commands from the file.

![A tiny paper landscape of two AGENTS.md files connected by a red thread through blood-mcp; a magnifying glass examines a test command as both scores remain 100.](docs/assets/readme-overview.jpg)

If an instruction changes from `` `blood test` `` to “the tests,” the example still scores 100. Here's what `compare_agents_md` reports:

```text
AGENTS.md: 100/100 -> 100/100
  new: tests mentioned without a code example: show the exact test command in backticks or a fenced block
```

The score measures coverage. An agent still needs the command. [Walk through the example](docs/tutorial.md) or [connect a client](docs/clients.md).

## Run the demo

You'll need **Blood 0.0.19** and **Python 3.9+**. Only the demo uses Python, with no packages to install. You don't need a model, account or API key.

On Apple Silicon use macOS 15+ with Xcode Command Line Tools. On Linux x86-64 use glibc 2.27+, Clang 16+ and an AVX2 CPU. Blood is pre-alpha. If you need the compiler, review the [versioned installer](https://github.com/anomalyco/blood/blob/v0.0.19/tools/install/install.sh) before running it:

```sh
curl -fsSL https://raw.githubusercontent.com/anomalyco/blood/v0.0.19/tools/install/install.sh -o install-blood.sh
sh install-blood.sh --version 0.0.19
export PATH="$HOME/.blood/bin:$PATH"
blood --version
```

```sh
git clone https://github.com/AndreaGriffiths11/blood-mcp.git
cd blood-mcp
blood build -o blood-mcp
python3 examples/demo.py
```

The [demo client](examples/demo.py) discovers the tools, checks [the original file](examples/before.md) (40/100), compares it with [the revision](examples/after.md) (100/100), then removes the test command in memory. It exits with an error if the expected scores or findings change.

On Linux, Blood targets `x86-64-v3` by default. To build a binary for older x86-64 targets, use `BLOOD_CPU=generic blood build -o blood-mcp`.

## Review your own instructions

| Tool | Arguments | Result |
| --- | --- | --- |
| `check_agents_md` | `{"path":"AGENTS.md"}` or `{"text":"Run the tests."}` | Score, line and heading counts, suggested fixes |
| `compare_agents_md` | `` {"before":"Run the tests.","after":"Run `blood test`."} `` | Both scores and new, resolved and unchanged findings |

Both tools return text; `check_agents_md` also returns the same report as `structuredContent` matching its `outputSchema` (`score`, `lines`, `headings`, `findings`). Non-blank `text` wins over `path`. Comparison takes two **inline strings**, including empty strings for additions or deletions. It never reads Git history or writes files.

Problems the model can fix come back as tool results with `isError: true` and a message starting `Invalid arguments for tool …` (a missing or wrongly typed argument, a refused or unreadable path). Requests that are malformed at the protocol level (an unknown tool, `arguments` that is not an object) are JSON-RPC `-32602` errors.

**File access:** Set `BLOOD_MCP_ROOT` to a trusted project directory. The default is the server's working directory. `path` can select any readable UTF-8 file under that root. Absolute paths and `..` escapes are refused, but symlinks can lead outside the root. Use inline text for untrusted examples. See the [client guide](docs/clients.md) for configuration and error handling.

## How scoring works

[AGENTS.md has no required fields](https://agents.md/). These weights are local to this project. Neither AAIF nor the AGENTS.md project defines this score.

| Signal | Points | Examples |
| --- | ---: | --- |
| Setup or build | 20 | `install`, `build`, `getting started` |
| Testing | 20 | `test`, `tests`, `pytest`, `unittest` |
| Code block | 15 | Non-empty block closed with matching backticks or tildes |
| Style | 15 | `lint`, `formatter`, `conventions` |
| Review | 15 | `commit`, `pull request`, `branch` |
| Structure | 15 | At least three `#`-style headings outside fenced code |

The [scorer](check.blood) matches whole English words with ASCII case folding. It also flags missing test examples, unclosed fences, empty files and files over 300 lines without deducting extra points. A test example is a test keyword in inline backticks or a non-`#` line of a closed fence. The scanner handles common Markdown patterns, not every Markdown dialect.

A nonexistent command can score full points. A concise, useful file in another language can score poorly. Check commands against the project before adopting them.

## Protocol and conformance

The server conforms to the current MCP revision, **2026-07-28**, and still serves clients on the earlier `initialize`-handshake revisions (`2025-11-25`, `2025-06-18`, `2024-11-05`). [`SPEC-CONFORMANCE.md`](SPEC-CONFORMANCE.md) maps every applicable MUST and SHOULD to the line or test that satisfies it, and records the decisions behind the ones that needed judgment. The [client guide](docs/clients.md#protocol-details) has the short version.

Verification beyond `blood test`: the official [MCP conformance suite](https://github.com/modelcontextprotocol/conformance) in both eras (`tools/conformance/run.sh`), the official Python SDK in both eras (`tools/smoke/smoke.py`), the official TypeScript SDK, and the MCP Inspector CLI. All four run or are reproducible from the repository; see [Contributing](CONTRIBUTING.md).

## CI

[`ci.yml`](.github/workflows/ci.yml) runs on pushes to `main`, on pull requests, and on demand, for Linux x86-64 and macOS arm64: Blood 0.0.19 from a pinned installer commit and a checksum-verified release archive, `blood check`, `lint`, `test`, `build`, the tutorial demo, and on Linux a `BLOOD_CPU=generic` build, the Python SDK smoke test, and the conformance suite. [`latest.yml`](.github/workflows/latest.yml) runs the same job weekly against the newest Blood release as an early warning; it is not a required check.

## Contribute

The [server](main.blood) handles JSON-RPC over stdio. Blood makes filesystem access explicit with `needs { std.sys.Fs }`. The scorer and comparison run without file access. Tests swap in an in-memory filesystem and captured stdio.

Found a misleading result? Start with a small, anonymized Markdown example and the finding you expected. [Contributing](CONTRIBUTING.md) covers local checks and how to add a regression case.

## License

This project is licensed under the [MIT License](LICENSE). AGENTS.md scoring and contributor guidance are specific to this project and aren't requirements of the AGENTS.md format.
