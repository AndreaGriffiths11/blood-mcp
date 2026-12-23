# Contributing to blood-mcp

If the checker misses a useful instruction or flags a good one, open an issue with the smallest Markdown sample that reproduces it. Include the tool name, actual finding and what you expected. Remove private paths and project details. For a comparison, include both snippets.

## Make a change

Follow the [compiler setup](README.md#run-the-demo). Run these commands from the repository root:

```sh
blood check
blood lint
blood test
blood build -o blood-mcp
blood run examples/demo/main.blood
```

`blood check` and `blood test` sync source changes automatically. Rebuild before running the demo. It launches the on-disk binary.

The demo client is its own package in [examples/demo](examples/demo/), so the root `blood check` skips it. `blood run` type-checks it before running. To lint it, run `blood check && blood lint` inside that directory.

The README banner comes from [tools/banner](tools/banner/), another separate package. Run `blood pkg fetch` once inside that directory to download its `svg` and `image` dependencies, then `blood run` to rewrite `docs/assets/banner-animated.gif`. Its fonts, Anton and JetBrains Mono, are under the SIL Open Font License, with the license texts beside them in `assets/`.

For a protocol change, also run the official clients and the conformance suite against the rebuilt binary (Node 22 and Python 3.12 or newer):

```sh
npm ci --prefix tools/conformance
tools/conformance/run.sh ./blood-mcp          # @modelcontextprotocol/conformance, both protocol eras
pip install -r tools/smoke/requirements.txt
python tools/smoke/smoke.py ./blood-mcp       # official Python MCP SDK, both eras
```

Then update the row in [SPEC-CONFORMANCE.md](SPEC-CONFORMANCE.md) that your change touches. If a conformance check legitimately cannot run against this server, add it to [tools/conformance/baseline.yml](tools/conformance/baseline.yml) with the reason; a baselined check that starts passing fails CI until the entry is removed.

- For a scoring change, add a small test beside `analyze` in [check.blood](check.blood). Include a near miss: `test` should match, `latest` should not. Update the [rubric](README.md#how-scoring-works) if a rule changes.
- For an MCP change, exercise `handle` in [main.blood](main.blood). Use `std.sys.MemFs` for file reads and captured stdio for framing. Check the client-visible response, including errors.
- For a compiler tool change, test the planning and parsing functions in [toolchain.blood](toolchain.blood). `std.sys.Process.Test` refuses to spawn and answers `run_status` with exit 0 and empty output, so also try the change against the real `blood` through the demo or a client. The timeout test times out a real run whose script leaves a child of its own behind, in its own process group where the host can make one, and checks the child is stopped too.
- For a tutorial change, keep the [example files](examples/) and [walkthrough](docs/tutorial.md) in sync. The demo checks the findings it teaches.

In a pull request, show the input, the result before and after the change, and how you reproduced it. Keep examples small enough for someone else to run.

## Releases and registry

See [docs/registry.md](docs/registry.md) for version tags, GitHub release assets, and optional MCP Registry publishing. When you cut a release, bump `version` in [server.json](server.json) to match the tag.
