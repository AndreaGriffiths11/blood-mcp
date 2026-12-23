# Catch a missing test command in AGENTS.md with MCP

Someone edits your repository's instructions:

```diff
- Run `blood test` from the repository root.
+ Run the tests from the repository root.
```

Both lines tell a coding agent to run tests. Only one tells it which command to use. If you reviewed the file by looking for a testing section, you'd approve both.

In this exercise you'll review that edit twice: once by reading the Markdown and once by calling an MCP tool. Then you'll try an edit the tool misses.

## Start with the instructions

[AGENTS.md](https://agents.md/) is a Markdown file for the next coding agent working on a project. You decide what belongs in it. Start with something a new contributor would otherwise have to look up.

Here's the entire [first draft](../examples/before.md):

```markdown
# blood-mcp

Build the server. Run the tests before sending changes.
```

Try to follow it from a fresh checkout. Which compiler version do you need? What builds the server? Do the language tests run the compiled binary through an MCP client?

Open the [revised instructions](../examples/after.md). The project uses Blood 0.0.20. `blood test` runs the language tests. To check what a client receives, you also need to rebuild the binary and run `blood run examples/demo/main.blood`. Without the rebuild, you could be checking yesterday's server.

## Run a client without a model

Follow the [setup instructions](../README.md#run-the-demo). From the repository root, run:

```sh
blood test
blood build -o blood-mcp
blood run examples/demo/main.blood
```

The demo is a small [Model Context Protocol](https://modelcontextprotocol.io/) client, also written in Blood. It starts the binary with `std.sys.spawn_io` and talks to it over pipes. You can follow the exchange in [the client](../examples/demo/main.blood):

1. `initialize` negotiates a protocol version. The client sends `notifications/initialized` and expects no reply.
2. `tools/list` asks what the server offers. Look for `check_agents_md` and `compare_agents_md`. Each tool describes its inputs with a JSON schema. The four `blood_*` tools follow them.
3. `tools/call` runs one of those tools. The first call sends a path relative to the repository root. The next two send Markdown strings, so you can try edits without touching a file. The last two run the installed compiler through the server: `blood_show` prints the signature of `resolve_in_root` and `blood_check` type-checks this repository.

The server reads one JSON-RPC message per line on stdin and writes responses to stdout. The client prints the text it finds in `result.content[0].text`. No model chooses the calls or interprets the results.

## Read the findings alongside the score

The first draft scores 40/100. The words “Build” and “tests” earn 20 points each. Neither tells you what to type. The checker also reports that tests are mentioned without a code example.

The second call compares the two drafts. The revised file scores 100/100. Look for `resolved:` in the output. Each of those findings disappeared between drafts. [The six scoring rules](../README.md#how-scoring-works) belong to this example server. AGENTS.md itself requires no particular sections.

The final call makes the one-line change at the top of this tutorial in memory. The testing heading survives. So does the fenced build command. All six signals still match:

```text
AGENTS.md: 100/100 -> 100/100
  new: tests mentioned without a code example: show the exact test command in backticks or a fenced block
```

Keep the original line. The command is the detail a contributor needs.

## Try an edit the checker misses

[Connect a client](clients.md) and call `compare_agents_md` with these arguments:

```json
{
  "before": "Run `blood test` from the repository root.",
  "after": "Run `blood test` from the examples directory."
}
```

Expect `20/100 -> 20/100` and only `unchanged:` findings. Both snippets include a test command. The checker has no idea which working directory the project expects. You can settle that question by reading the build steps in [the workflow](../.github/workflows/_build-and-test.yml). They run from the repository root.

## Apply it to your repository

Pick a change you make often. Find the `AGENTS.md` closest to the files you edit. Check it with `check_agents_md`, then compare the current text with a proposed revision. For a monorepo, check package instructions by path. `check_agents_md` then also reads the AGENTS.md files above that path, up to the server root, and counts criteria they supply as inherited ([nested files](../README.md#nested-agentsmd-files)). Inline text and `compare_agents_md` score only what you give them.

Ask a teammate to follow the revised instructions from a clean checkout. Record the first detail they had to guess. That's a better reason to edit the file than gaining another 15 points.

If the gap is in the tool, [open an issue with a minimal example](../CONTRIBUTING.md).
