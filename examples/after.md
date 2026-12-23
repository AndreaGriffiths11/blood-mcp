# blood-mcp

## Build

Use Blood 0.0.20. From the repository root:

```sh
blood build -o blood-mcp
```

## Tests

Run `blood test` from the repository root.
If you change a tool's response, also run `blood run examples/demo/main.blood` after rebuilding.

## Review

Use `blood lint` for style checks. In the pull request, include the input
that changed and the result a client should expect.
