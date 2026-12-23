# MCP specification conformance

Target revision: **2026-07-28**, the current MCP protocol version as of 2026-12-23 per
[Versioning](https://modelcontextprotocol.io/specification/versioning) ("The **current** protocol
version is 2026-07-28"). This server is what that revision calls
[dual-era](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning#terminology):
it serves modern (per-request `_meta`) clients statelessly under `2026-07-28` and legacy
(`initialize`-handshake) clients under `2025-11-25`, `2025-06-18`, or `2024-11-05`.

Every MUST / SHOULD in the spec sections that apply to a stdio, tools-only server is listed below
with its status and the line or test that proves it. Two tools are served: `check_agents_md` and `compare_agents_md`. Line numbers refer to `main.blood` (`M`) and
`check.blood` (`C`) at the commit that last edited this file; `T` names a `test "..."` block.
Requirements on clients, on HTTP transports, and on features this server does not declare
(resources, prompts, completion, logging, elicitation, sampling, roots, tasks, subscriptions) are
listed as n/a with the reason once per section rather than one row per requirement.

Status: **met**, **n/a** (does not apply, with reason), **not met**.

Verification other than the unit tests: the official conformance suite
(`@modelcontextprotocol/conformance` 0.2.0, `tools/conformance/run.sh`), the official Python SDK
(`mcp` 2.4.1, `tools/smoke/smoke.py`, both eras), the official TypeScript SDK (1.32.3, legacy era),
and the MCP Inspector CLI. Results are summarised at the end.

## Base protocol: messages

Source: [basic/index § Messages](https://modelcontextprotocol.io/specification/2026-07-28/basic/index#messages).

| Requirement | Status | Evidence |
|---|---|---|
| All messages MUST follow JSON-RPC 2.0 | met | Every response is `std.json.encode` of a `Reply`/`ErrorReply` struct (M52-63); `jsonrpc` is checked on input (M543-546) |
| Requests MUST include a string or integer id; id MUST NOT be null | met | `is_valid_id` (M326-332): strings and integer-shaped numbers only; null/float/bool → `-32600` (M540-542); T932 |
| Result responses MUST include the same id as the request | met | `reply()` echoes the parsed `id` `Value` verbatim (M240-242); T912 (string, >u64, negative ids) |
| `result` MUST include `resultType` | met (modern) / n/a (legacy) | `result_type(era)` (M236-238) emits `"complete"` for modern requests and omits it for legacy ones, whose revisions do not define it; T724, T770, T825 |
| Error responses MUST include the same id (except when it could not be read) | met | `error_reply(id, …)` (M244-246); `null` id only for parse errors and invalid requests where the id is unusable (M522, M528, M531, M541); T894, T932 |
| Error responses MUST include `error.code` (integer) and `error.message` | met | `ErrorBody { code: i64, message: str }` (M44-50) |
| Error codes `-32020..-32099` MUST only be emitted with their defined meanings; `-32002`, `-32042` MUST NOT be emitted | met | Only `-32022` from that range, for its defined purpose (M248-258). No other code in `-32000..-32099` is emitted |
| Notifications: the receiver MUST NOT send a response; notifications MUST NOT include an id | met | A message with no `id` member returns `.None` before any dispatch (M537-539); T923, T797, smoke `raw stdio` |

## Base protocol: statelessness and `_meta`

Source: [basic/index § Statelessness](https://modelcontextprotocol.io/specification/2026-07-28/basic/index#statelessness) and [§ `_meta`](https://modelcontextprotocol.io/specification/2026-07-28/basic/index#_meta).

| Requirement | Status | Evidence |
|---|---|---|
| Servers MUST NOT rely on prior requests over the same connection for context | met | `handle` keeps no state between calls; era and version are decided per request from `_meta` (`check_meta`, M485-513) |
| `io.modelcontextprotocol/protocolVersion` and `io.modelcontextprotocol/clientCapabilities` are required; a request missing either MUST be rejected with `-32602` | met | M496-510: missing or wrongly typed fields → `-32602` with the request id; `server/discover` without `_meta` → `-32602` (M560-562); T696; conformance `sep-2575-request-meta-invalid-*` (3/3) |
| A request whose `_meta` omits `clientInfo` MUST be served (clientInfo is SHOULD) | met | `clientInfo` is never read; T696 first assertion; conformance `sep-2575-request-meta-missing-client-info-served` |
| A server MUST NOT rely on capabilities the client has not declared; MUST return `-32021` if one is needed | met (vacuously) | No request handler needs any client capability, so no `-32021` path exists. Conformance marks the diagnostic check "not testable" (baseline.yml) |
| Servers SHOULD include `io.modelcontextprotocol/serverInfo` in every result's `_meta` | met | `result_meta(era)` (M232-234) attached to every modern result; `ResultMeta` rename at M79-83; T679, T724, T770; conformance `sep-2575-server-identifies-in-result-meta` |
| State spanning requests MUST be referenced by an explicit identifier | n/a | The tool holds no cross-request state |
| `_meta` key naming rules | met | The only keys emitted are the reserved `io.modelcontextprotocol/serverInfo` |
| OpenTelemetry `traceparent`/`tracestate`/`baggage` | n/a | Not emitted; unknown `_meta` keys on input are ignored |

## Versioning and compatibility

Source: [basic/versioning](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning), [server/discover](https://modelcontextprotocol.io/specification/2026-07-28/server/discover), [stdio § Backward Compatibility](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio#backward-compatibility).

| Requirement | Status | Evidence |
|---|---|---|
| Servers MUST implement `server/discover` | met | `discover` (M445-455): `resultType`, `supportedVersions`, `capabilities`, `instructions`, `ttlMs`, `cacheScope`, `_meta.serverInfo`; T679; conformance `sep-2575-server-implements-discover`; Python SDK `mode="auto"` negotiates `2026-07-28` |
| Unsupported requested version MUST get `UnsupportedProtocolVersionError` (`-32022`) listing `supported` and echoing `requested` | met | `unsupported_version_reply` (M248-258), `VersionErrorData` (M38-42); T710; conformance `sep-2575-server-unsupported-version-error` |
| `supportedVersions` SHOULD list what the client can use per request | met | `["2026-07-28"]` only (M448); legacy revisions are reachable through `initialize`, not `_meta`, so they are deliberately not listed |
| A dual-era server MAY implement both behaviours; selects legacy semantics on `initialize`, modern on per-request `_meta` | met | `check_meta` → `Era` (M485-513, M556-566); `initialize` served only under the legacy era (M569-571); T783 (modern `initialize` is `-32601`), T803 |
| Legacy handshake: if the server supports the requested version it MUST respond with the same; otherwise with another it supports, SHOULD be its latest ([2025-11-25 lifecycle](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle#version-negotiation)) | met | `initialize` (M458-473), `legacy_protocols` (M317-319); T803: each of the three offered versions is echoed; `2025-03-26`, `2026-07-28`, unknown, and absent → `2025-11-25`; conformance `server-initialize` 3/3 |
| A modern-only server SHOULD name its versions in any error to `initialize` | n/a | Dual-era: `initialize` succeeds |
| Extension negotiation (`extensions` in capabilities) | n/a | No extensions advertised or accepted |

## Transport: stdio

Source: [basic/transports/stdio](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio).

| Requirement | Status | Evidence |
|---|---|---|
| Messages are newline-delimited and MUST NOT contain embedded newlines | met | `std.json.encode` escapes `\n` inside strings; one `write_out("\n")` per message (M606-607); T967 asserts no byte < 0x20 in a response |
| The server MUST NOT write anything to stdout that is not a valid MCP message | met | stdout is written only in `serve` (M599-618) with `handle`'s encoded output; T967, T954; every probe line in the review parsed as JSON; conformance `wire-schema-valid` passed in every scenario that emits it |
| The server MAY write to stderr for logging | met | Nothing is written to stderr in normal operation |
| The server MUST NOT write JSON-RPC requests to stdout | met | No code path constructs a request |
| Servers SHOULD exit promptly when stdin is closed | met | `read_in` returning 0 breaks the loop (M596-598); smoke `server exits 0 on EOF` |
| A trailing message without a final newline SHOULD still be handled | met | M612-618; review probe `no_trailing_newline` |
| Cancellation: the client MUST send `notifications/cancelled`; servers SHOULD stop work and MUST NOT send further messages for it | met (vacuously) | Requests are handled synchronously and have completed before any later notification is read; the notification itself gets no reply (M537); T797 |
| Reads that split a multibyte character MUST NOT corrupt the stream | met | Byte-level buffering, newline split, then UTF-8 validation (M591-618); T990, T1011 |

## Server features: tools

Source: [server/tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools).

| Requirement | Status | Evidence |
|---|---|---|
| Servers that support tools MUST declare the `tools` capability | met | `Capabilities { tools: Empty {} }` in `server/discover` (M449) and `initialize` (M469); T679, T803 |
| `listChanged` | n/a (not declared) | The tool list is static, so `listChanged` is omitted (`{"tools":{}}`), which means "no notifications" |
| Servers MUST respond to `tools/list` with the tools currently available; the set MUST NOT vary per connection | met | `list_tools` (M430-443) returns the same `tools()` (M304-315) for every request; conformance `tools-list` 4/4 (modern) and 3/3 (legacy) |
| Servers SHOULD return tools in a deterministic order | met | `tools()` is a fixed two-element list: `check_agents_md`, then `compare_agents_md` (M304-315) |
| `tools/list` supports pagination; invalid cursors SHOULD be `-32602` | met | No `nextCursor` is ever issued, so every cursor is unknown → `-32602` (M431-435); T842 |
| `tools/list` MUST include `ttlMs` (>= 0) and `cacheScope` ([caching](https://modelcontextprotocol.io/specification/2026-07-28/server/utilities/caching#cacheable-results)) | met (modern) | `ttl_ms: 86400000`, `cache_scope: "public"` (M21, M439-440); T724; conformance `caching` tools/list and discover checks pass. Omitted on legacy results, whose revisions do not define them (T825) |
| Tool `name` SHOULD be 1-128 chars of `[A-Za-z0-9_.-]` | met | `check_agents_md`, `compare_agents_md`; conformance `tools-name-format` and uniqueness checks |
| `inputSchema` MUST be a valid JSON Schema object with root `type: "object"` | met | `tool()` (M279-288): root `type: "object"`, `properties`, `required`, `additionalProperties: false` so each schema states exactly what its handler accepts; T724 |
| Default dialect 2020-12 when `$schema` is absent | met | No `$schema`; only core keywords used |
| `title` (optional, display name precedence `title` > `annotations.title` > `name`) | met | `"Check AGENTS.md"`, `"Compare AGENTS.md revisions"` (M312-313) |
| `annotations` (optional hints) | met | `readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false` (`read_only`, M270-277), on both tools; T724 |
| If `outputSchema` is provided, servers MUST provide `structuredContent` conforming to it; SHOULD also return the serialized form as text | met | `check_agents_md` declares `outputSchema` (`report_schema`, M290-302) mirroring `Report` (`C3-10`, `@derive(std.Json)`); every successful check sets `structuredContent` (M411-427) and a `text` block. `compare_agents_md` declares no `outputSchema` and returns text only (M313, M392-399). TypeScript SDK validated `structuredContent` against `outputSchema` client-side without error; T770, T754 |
| `tools/call` result: `content` array, optional `isError` | met | `CallToolResult` (M196-206); `isError` always explicit |
| Protocol errors (`-32602`) for unknown tool and requests that fail the `CallToolRequest` schema | met | Unknown tool (M386), `params` not an object / `name` missing or not a string / `arguments` not an object (M375-391); T894; Python and TypeScript SDKs both raise `-32602 Unknown tool: nope` |
| Tool execution errors (input validation) SHOULD be reported with `isError: true`, not as protocol errors | met | Missing/empty/wrongly typed `text`/`path` → `isError: true` with `"Invalid arguments for tool check_agents_md: …"` (M400-415 for `check_agents_md`, M392-399 for `compare_agents_md`), the form the [CallToolResult example](https://modelcontextprotocol.io/specification/2026-07-28/schema#calltoolresult) uses; refused or unreadable paths likewise (M416-425); T883, T868, T754 |
| Security: servers MUST validate all tool inputs | met | Type checks (M392-408), whitespace-only text rejected (M409), path confinement (`resolve_in_root`, M344-353) |
| Security: servers MUST implement proper access controls | met | Reads confined to `BLOOD_MCP_ROOT` or the working directory; absolute paths and `..` escapes refused; symlinks not followed lexically (documented caveat in README) |
| Security: servers MUST rate limit tool invocations | n/a | A local stdio subprocess owned by one host process; the host controls invocation rate. No network surface |
| Security: servers MUST sanitize tool outputs | met | Output is a computed score and fixed finding strings plus the client-supplied path; file contents are never echoed |
| `x-mcp-header`, MRTR / `InputRequiredResult`, icons, `resource_link`/embedded resources, stateful handles | n/a | Not used |

## Utilities

| Requirement | Status | Evidence |
|---|---|---|
| `ping` ([2025-11-25 utilities/ping](https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/ping)): receiver MUST respond promptly with an empty result | met (legacy) | M582-584; T825; conformance `ping` 2/2 at 2025-11-25. Under `2026-07-28` the method was removed ([changelog § 5](https://modelcontextprotocol.io/specification/2026-07-28/changelog)); a modern `ping` is `-32601` (T783; conformance `sep-2575-removed-method-ping`) |
| Progress ([basic/patterns/progress](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/progress)): notifications MUST only reference active tokens, MUST increase, MUST stop after completion | met (vacuously) | The server never emits `notifications/progress` (it MAY not); a `progressToken` in `_meta` is accepted and ignored (T825 `with_meta`) |
| Cancellation ([basic/patterns/cancellation](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/cancellation)): servers MUST NOT send `notifications/cancelled` except for `subscriptions/listen`; MAY ignore unknown/completed requests | met | Never sent; incoming cancellations are ignored as notifications (M537) |
| Pagination ([server/utilities/pagination](https://modelcontextprotocol.io/specification/2026-07-28/server/utilities/pagination)) | met | See tools table |
| Caching ([server/utilities/caching](https://modelcontextprotocol.io/specification/2026-07-28/server/utilities/caching)): `ttlMs >= 0` and `cacheScope` on `server/discover` and `tools/list`; same `cacheScope` across pages | met | M451-452, M439-440; one page |
| Completion, logging (`io.modelcontextprotocol/logLevel`), subscriptions/listen | n/a | Capabilities not declared; methods answer `-32601`. Logging is deprecated in this revision (SEP-2577) and is not adopted |

## Capabilities negotiation

| Requirement | Status | Evidence |
|---|---|---|
| `DiscoverResult.capabilities` / `InitializeResult.capabilities` advertise only what is served | met | `{"tools":{}}` in both (M449, M469); conformance `sep-2575-discover-capabilities-match-handlers` and `sep-2575-server-declares-prompts-in-discover` pass |
| `serverInfo` (`Implementation`): `name` and `version` required; `title`, `description`, `websiteUrl` optional | met | `server_info()` (M222-230): all five; in `_meta` for modern results and in the `initialize` body for legacy |
| `instructions` (optional) | met | `INSTRUCTIONS` (M8) in both `server/discover` and `initialize` |

## Decisions re-examined under 2026-07-28

- **Batching.** `2026-07-28` defines no batching ([basic/index § Messages](https://modelcontextprotocol.io/specification/2026-07-28/basic/index#messages) lists requests, responses, notifications only); it was removed in `2025-06-18`. The only revision that mandated receiving batches, `2025-03-26`, is therefore not offered in `initialize` (M317-319, T803), and an array message is `-32600` (M530-532). The conformance suite's own mock server likewise never negotiates `2025-03-26`.
- **`null` / fractional ids.** The spec keeps "the ID MUST NOT be `null`" and "string or integer". A request with a `null`, fractional, or boolean id is an invalid request, answered `-32600` with `id: null` because no valid id exists to echo (M540-542, T932). Unchanged.
- **Server identity.** `name: "blood-mcp"`, `title: "Blood MCP"`, `version: "0.3.0"`, `description`, `websiteUrl` (M3-7). Under `2026-07-28` identity lives in `_meta["io.modelcontextprotocol/serverInfo"]` on every result (SHOULD, met); under legacy revisions it stays in `InitializeResult.serverInfo`.
- **Argument validation errors.** Earlier on this branch, wrongly typed or missing `text`/`path` were `-32602`. The tools page classifies "Input validation errors" as tool execution errors reported with `isError: true` so the model can self-correct, and reserves `-32602` for "Malformed requests (requests that fail to satisfy CallToolRequest schema)" and unknown tools ([server/tools § Error Handling](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#error-handling); the `CallToolResult` schema's "Missing required tool argument" example is an `isError: true` result). The server now follows that split for both tools (M374-427); the `compare_agents_md` argument checks that landed on `main` as `-32602` were aligned with it. The Python SDK itself refuses to send `arguments: "str"`, confirming that case is a request-schema failure.
- **`ping`.** Kept for legacy clients, `-32601` for modern ones, per the changelog's removal and the conformance suite's removed-method checks.

## Results

| Check | Result |
|---|---|
| `blood check` / `blood lint` / `blood test` | ok / 0 findings / 31 passed, 0 failed |
| Conformance 2026-07-28: `server-stateless` | 21/25; the 4 others need diagnostic tools the suite's reference server ships (`test_missing_capability`, `test_streaming_elicitation`, `test_logging_tool`) and are baselined as not testable |
| Conformance 2026-07-28: `tools-list`, `caching` | 4/4; 4/7 (the 3 others are `prompts/list`, `resources/list`, `resources/templates/list`, which are `-32601` by design and baselined) |
| Conformance 2025-11-25: `server-initialize`, `server-session-lifecycle`, `ping`, `tools-list` | 3/3, 3/3, 2/2, 3/3 |
| `wire-schema-valid` (every message validated against the revision's JSON schema) | passed in every scenario that emitted it, both eras |
| Python SDK 2.4.1, `mode="auto"` | negotiates `2026-07-28` via `server/discover`; all calls behave as documented |
| Python SDK 2.4.1, `mode="legacy"` | negotiates `2025-11-25`; same |
| TypeScript SDK 1.32.3 | negotiates `2025-11-25`; `structuredContent` validated against `outputSchema`; `-32602` on unknown tool |
| MCP Inspector CLI | `tools/list`, valid / refused / non-ASCII / no-argument / unknown-tool calls all answered |

Not met: none of the requirements that apply. Scenarios for resources, prompts, completion,
logging, elicitation, sampling, MRTR, and the suite's `test_*` diagnostic tools are outside what
this server declares and are not listed as gaps; adding any of those features would bring their
rows into scope.
