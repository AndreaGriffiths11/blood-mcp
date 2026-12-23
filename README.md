# blood-mcp

![CI](https://github.com/AndreaGriffiths11/blood-mcp/actions/workflows/ci.yml/badge.svg)

An [MCP](https://modelcontextprotocol.io/) server, written in [Blood](https://github.com/anomalyco/blood), for agents writing Blood. It gives any stdio client the installed compiler's diagnostics, signatures, language guide and test results, and it reviews the [AGENTS.md](https://agents.md/) that tells the agent how to work. It runs locally and never executes commands from an AGENTS.md file.

![blood-mcp: an MCP server written in Blood](docs/assets/banner-animated.gif)

<sub>The banner is drawn in Blood too, by [tools/banner](tools/banner/main.blood).</sub>

If an instruction changes from `` `blood test` `` to “the tests,” the example still scores 100. Here's what `compare_agents_md` reports:

```text
AGENTS.md: 100/100 -> 100/100
  new: tests mentioned without a code example: show the exact test command in backticks or a fenced block
```

The score measures coverage. An agent still needs the command. [Walk through the example](docs/tutorial.md) or [connect a client](docs/clients.md).

## Run the demo

You'll need **Blood 0.0.20**. The server and the demo client are both Blood. You don't need a model, account or API key.

On Apple Silicon use macOS 15+ with Xcode Command Line Tools. On Linux x86-64 use glibc 2.27+, Clang 16+ and an AVX2 CPU. Blood is pre-alpha. If you need the compiler, review the [versioned installer](https://github.com/anomalyco/blood/blob/v0.0.20/tools/install/install.sh) before running it:

```sh
curl -fsSL https://raw.githubusercontent.com/anomalyco/blood/v0.0.20/tools/install/install.sh -o install-blood.sh
sh install-blood.sh --version 0.0.20
export PATH="$HOME/.blood/bin:$PATH"
blood --version
```

```sh
git clone https://github.com/AndreaGriffiths11/blood-mcp.git
cd blood-mcp
blood build -o blood-mcp
blood run examples/demo/main.blood
```

The [demo client](examples/demo/main.blood) starts the server as a subprocess, discovers the tools, checks [the original file](examples/before.md) (40/100), compares it with [the revision](examples/after.md) (100/100), then removes the test command in memory. Finally it asks the compiler, through the server, for the signature of `resolve_in_root` and type-checks this repository. It exits with an error if the expected scores, findings or compiler output change.

On Linux, Blood targets `x86-64-v3` by default. To build a binary for older x86-64 targets, use `BLOOD_CPU=generic blood build -o blood-mcp`.

## Work with the Blood compiler

Blood is new and changes between 0.x releases, so a model's training data is a poor guide to its syntax and std. These tools ask the `blood` on the server's `PATH` instead. Each one runs in the server root with a 50-second limit, so clients that wait 60 seconds still get the timeout message. When that limit hits, the server stops `blood` and every process it started, including a test binary. A result longer than 65,536 bytes is cut on a character boundary and ends with a line saying how much was left out.

| Tool | Arguments | Runs | Result |
| --- | --- | --- | --- |
| `blood_check` | none | `blood --json check` | `blood check: ok`, or each diagnostic with its file, line and source excerpt |
| `blood_show` | `{"symbol":"std.sys.spawn_io"}` | `blood show --sig --docs SYMBOL` | Exact signature and doc comment |
| `blood_guide` | `{"topic":"traps"}`, or none for the overview | `blood guide TOPIC` | A topic from the guide that ships with the compiler. `list` shows every topic |
| `blood_test` | `{"filter":"resolve"}`, or none for every test | `blood test -k FILTER` | Pass and fail counts with failure details |

A type error or a failing test is a normal result. `isError: true` means `blood` couldn't run, timed out or refused the request, such as an unknown symbol or a root with no `package.blood`. Arguments that start with `-` are refused, so they can't reach `blood` as flags.

`blood_check` and `blood_show` write the compiler's `.blood/` cache in the root and are annotated as not read-only. `blood_test` runs the project's tests, which can do anything the server's user can, so it's annotated as destructive and open-world. Clients can use those hints to ask before a call. To turn it off, leave `blood_test` out of the tools your client enables.

## Review your own instructions

| Tool | Arguments | Result |
| --- | --- | --- |
| `check_agents_md` | `{"path":"AGENTS.md"}` or `{"text":"Run the tests."}` | Score, line and heading counts, suggested fixes. A nested `path` also counts criteria its ancestor AGENTS.md files supply |
| `compare_agents_md` | `` {"before":"Run the tests.","after":"Run `blood test`."} `` | Both scores and new, resolved and unchanged findings |

Both tools return text; `check_agents_md` also returns the same report as `structuredContent` matching its `outputSchema` (`score`, `lines`, `headings`, `findings`, plus `ownScore`, `inherited` and `ancestors` when a nested file inherits). Non-blank `text` wins over `path`. Comparison takes two **inline strings**, including empty strings for additions or deletions. It never reads Git history or writes files.

Problems the model can fix come back as tool results with `isError: true` and a message starting `Invalid arguments for tool …` (a missing or wrongly typed argument, a refused or unreadable path). Requests that are malformed at the protocol level (an unknown tool, `arguments` that is not an object) are JSON-RPC `-32602` errors.

**File access:** Set `BLOOD_MCP_ROOT` to a trusted project directory. The default is the server's working directory. `path` can select any readable UTF-8 file under that root. Absolute paths and `..` escapes are refused, but symlinks can lead outside the root. Use inline text for untrusted examples. The compiler tools read every source file in the root, and their output can quote it. See the [client guide](docs/clients.md) for configuration and error handling.

## How scoring works

[AGENTS.md has no required fields](https://agents.md/). These weights are specific to this project. The format itself doesn't define a score.

| Signal | Points | Examples |
| --- | ---: | --- |
| Setup or build | 20 | `install`, `build`, `getting started` |
| Testing | 20 | `test`, `tests`, `pytest`, `unittest` |
| Code block | 15 | Non-empty block closed with matching backticks or tildes |
| Style | 15 | `lint`, `formatter`, `conventions` |
| Review | 15 | `commit`, `pull request`, `branch` |
| Structure | 15 | At least three `#`-style headings outside fenced code |

The [scorer](check.blood) matches whole English words with ASCII case folding. It also flags missing test examples, unclosed fences, empty files and files over 300 lines without deducting extra points. A test example is a test keyword in inline backticks or a non-`#` line of a closed fence. The scanner handles common Markdown patterns, not every Markdown dialect.

### Nested AGENTS.md files

Agents read the AGENTS.md nearest to the files they edit plus the ones above it, so a nested file can leave out what the root already says. When you pass a `path`, `check_agents_md` reads the AGENTS.md in each parent directory up to the server root (`BLOOD_MCP_ROOT`, or the working directory). Setup, testing, code block, style and review count as covered when the file or any ancestor meets them. Those criteria are listed as `inherited`, with the nearest ancestor that supplies them, and `ownScore` shows the score of the file alone. Headings, line count, empty files and unclosed fences describe the file itself and never inherit.

Inline `text` has no location, so it is always scored alone, and so is a file at the root. Nothing above the server root is read, and an ancestor that is a symlink to a file outside the root is skipped. `compare_agents_md` takes two inline strings, so it compares each revision on its own.

For example, `compiler/llvm/AGENTS.md` in [anomalyco/blood](https://github.com/anomalyco/blood) scores 15/100 alone. Read with the root `AGENTS.md`, it scores 85/100: setup, tests, code block and review are inherited, and only its single heading is still a finding.

A nonexistent command can score full points. A concise, useful file in another language can score poorly. Check commands against the project before adopting them.

## Protocol and conformance

The server conforms to the current MCP revision, **2026-07-28**, and still serves clients on the earlier `initialize`-handshake revisions (`2025-11-25`, `2025-06-18`, `2024-11-05`). [`SPEC-CONFORMANCE.md`](SPEC-CONFORMANCE.md) maps every applicable MUST and SHOULD to the line or test that satisfies it, and records the decisions behind the ones that needed judgment. The [client guide](docs/clients.md#protocol-details) has the short version.

Verification beyond `blood test`: the official [MCP conformance suite](https://github.com/modelcontextprotocol/conformance) in both eras (`tools/conformance/run.sh`), the official Python SDK in both eras (`tools/smoke/smoke.py`), the official TypeScript SDK, and the MCP Inspector CLI. All four run or are reproducible from the repository; see [Contributing](CONTRIBUTING.md).

## CI

[`ci.yml`](.github/workflows/ci.yml) runs on pushes to `main`, on pull requests, and on demand, for Linux x86-64 and macOS arm64: Blood 0.0.20 from a pinned installer commit and a checksum-verified release archive, `blood check`, `lint`, `test`, `build`, the tutorial demo, a check and lint of the banner program, and on Linux a `BLOOD_CPU=generic` build, the Python SDK smoke test, and the conformance suite. [`latest.yml`](.github/workflows/latest.yml) runs the same job weekly against the newest Blood release as an early warning; it is not a required check.

## Discoverability

- **Security:** report concerns as described in [SECURITY.md](SECURITY.md).
- **MCP Registry:** [server.json](server.json) describes the server for the official registry; see [docs/registry.md](docs/registry.md) for tagging a release and optional publishing.
- **Releases:** push a `v*` tag to run [release.yml](.github/workflows/release.yml), which attaches Linux and macOS binary archives to a GitHub release.

## Contribute

The [server](main.blood) handles JSON-RPC over stdio. Blood makes side effects explicit: the server declares `needs { std.sys.Fs }` to read files and `needs { std.sys.Process }` to run the [compiler tools](toolchain.blood). The scorer and comparison run without either. Tests swap in an in-memory filesystem, a process layer that runs nothing, and captured stdio. The [demo client](examples/demo/main.blood) is a separate Blood package that drives the real binary through `std.sys.spawn_io`. The banner at the top is Blood too: [tools/banner](tools/banner/main.blood) reads glyph outlines from two OFL fonts, draws each frame with the `svg` package over the painted art, and writes the animated GIF.

Found a misleading result? Start with a small, anonymized Markdown example and the finding you expected. [Contributing](CONTRIBUTING.md) covers local checks and how to add a regression case.

## License

[MIT](LICENSE)
