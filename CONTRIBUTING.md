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

- For a scoring change, add a small test beside `analyze` in [check.blood](check.blood). Include a near miss: `test` should match, `latest` should not. Update the [rubric](README.md#how-scoring-works) if a rule changes.
- For an MCP change, exercise `handle` in [main.blood](main.blood). Use `std.sys.MemFs` for file reads and captured stdio for framing. Check the client-visible response, including errors.
- For a tutorial change, keep the [example files](examples/) and [walkthrough](docs/tutorial.md) in sync. The demo checks the findings it teaches.

In a pull request, show the input, the result before and after the change, and how you reproduced it. Keep examples small enough for someone else to run.
